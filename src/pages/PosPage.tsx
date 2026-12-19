import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Printer,
  Search,
  Trash2,
  User,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  allocateBatches,
  calculateInvoiceSummary,
  checkChequeCreditAllowance,
  convertToBaseQty,
  sortBatchesByStrategy,
} from '../lib/accounting';
import {
  addDaysIso,
  daysBetweenIso,
  formatCustomerDisplay,
  formatJalali,
  formatNumberFa,
  formatToman,
  todayIso,
  toPersianDigits,
} from '../lib/jalali';
import type {
  AppSettings,
  Batch,
  Customer,
  InvoiceTemplate,
  PaymentInput,
  ProductWithBatches,
  SalesInvoice,
  UnitType,
} from '../types';
import { Modal, NumberInput, useToast } from '../components/UiPrimitives';
import { JalaliDatePicker } from '../components/JalaliDatePicker';
import { InvoicePreview } from '../components/InvoicePreview';
import { PrintCenterModal } from '../components/PrintCenterModal';

interface CartLine {
  key: string;
  product_id: number;
  product_name: string;
  batch_id: number;
  batch_number: number;
  batch_barcode: string;
  expiry_date: string | null;
  available_qty: number;
  buy_price: number;
  default_sell_price: number;
  pack_multiplier: number | null;
  carton_multiplier: number | null;
  unit_type: UnitType;
  input_qty: number;
  unit_price: number;
  discount_amount: number;
}

export function PosPage() {
  const { showToast } = useToast();
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [products, setProducts] = useState<ProductWithBatches[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [templates, setTemplates] = useState<InvoiceTemplate[]>([]);

  const [barcodeText, setBarcodeText] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [invoiceDiscount, setInvoiceDiscount] = useState(0);
  const [saleDate, setSaleDate] = useState(todayIso());
  const [note, setNote] = useState('');

  // Customer selection
  const [customerQuery, setCustomerQuery] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [showCustDropdown, setShowCustDropdown] = useState(false);

  // Payment fields
  const [cashAmount, setCashAmount] = useState(0);
  const [cardAmount, setCardAmount] = useState(0);
  const [chequeAmount, setChequeAmount] = useState(0);
  const [chequeNumber, setChequeNumber] = useState('');
  const [chequeBank, setChequeBank] = useState('ملی');
  const [chequeDueDate, setChequeDueDate] = useState(addDaysIso(todayIso(), 30));
  const [submitting, setSubmitting] = useState(false);

  const [batchChooserProduct, setBatchChooserProduct] = useState<ProductWithBatches | null>(null);
  const [expiredConfirm, setExpiredConfirm] = useState<{
    product: ProductWithBatches;
    batch: Batch;
    daysLeft: number;
  } | null>(null);

  const [completedSale, setCompletedSale] = useState<SalesInvoice | null>(null);
  const [printTemplateId, setPrintTemplateId] = useState<number | null>(null);
  const [printOpen, setPrintOpen] = useState(false);

  const focusBarcode = useCallback(() => {
    window.setTimeout(() => barcodeInputRef.current?.focus(), 60);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [s, p, c, t] = await Promise.all([
        api<AppSettings>('/api/settings'),
        api<ProductWithBatches[]>('/api/products?includeInactive=false&forPos=true'),
        api<Customer[]>('/api/customers'),
        api<InvoiceTemplate[]>('/api/templates/invoice'),
      ]);
      setSettings(s);
      setProducts(p);
      setCustomers(c);
      setTemplates(t);
      if (t.length > 0 && !printTemplateId) {
        setPrintTemplateId((t.find((x) => x.is_default === 1) ?? t[0]).id);
      }
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  }, [showToast, printTemplateId]);

  useEffect(() => {
    loadAll();
    focusBarcode();
  }, [loadAll, focusBarcode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fa'));
  }, [products]);

  const today = todayIso();

  const addBatchToCart = useCallback(
    (product: ProductWithBatches, batch: Batch, skipExpiryWarning = false) => {
      const daysLeft = batch.expiry_date ? daysBetweenIso(today, batch.expiry_date) : null;
      if (!skipExpiryWarning && daysLeft !== null && daysLeft < 0) {
        setExpiredConfirm({ product, batch, daysLeft });
        return;
      }
      if (daysLeft !== null && daysLeft >= 0 && daysLeft <= (settings?.expiry_warning_days ?? 30)) {
        showToast(
          `هشدار انقضا: بچ ${toPersianDigits(batch.batch_number)} از «${product.name}» تنها ${toPersianDigits(daysLeft)} روز تا انقضا دارد.`,
          'info',
        );
      }

      if (batch.remaining_qty <= 0 && !settings?.allow_negative_stock) {
        showToast(`موجودی بچ ${toPersianDigits(batch.batch_number)} تمام شده است.`, 'error');
        return;
      }

      setCart((prev) => {
        const existingIdx = prev.findIndex((line) => line.batch_id === batch.id);
        if (existingIdx >= 0) {
          const copy = [...prev];
          const cur = copy[existingIdx];
          const nextInputQty = cur.input_qty + 1;
          const baseQty = convertToBaseQty(nextInputQty, cur.unit_type, cur.pack_multiplier, cur.carton_multiplier);
          if (baseQty > batch.remaining_qty && !settings?.allow_negative_stock) {
            showToast(
              `موجودی این بچ (${formatNumberFa(batch.remaining_qty)} عدد) کافی نیست. می‌توانید بچ دیگری اضافه کنید.`,
              'error',
            );
            return prev;
          }
          copy[existingIdx] = { ...cur, input_qty: nextInputQty };
          return copy;
        }
        return [
          ...prev,
          {
            key: `l-${batch.id}-${Date.now()}`,
            product_id: product.id,
            product_name: product.name,
            batch_id: batch.id,
            batch_number: batch.batch_number,
            batch_barcode: batch.barcode,
            expiry_date: batch.expiry_date,
            available_qty: batch.remaining_qty,
            buy_price: batch.buy_price,
            default_sell_price: batch.sell_price,
            pack_multiplier: product.pack_multiplier,
            carton_multiplier: product.carton_multiplier,
            unit_type: 'count',
            input_qty: 1,
            unit_price: batch.sell_price,
            discount_amount: 0,
          },
        ];
      });
      focusBarcode();
    },
    [today, settings, showToast, focusBarcode],
  );

  const handleBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeText.trim();
    if (!code) return;
    setBarcodeText('');
    try {
      const batch = await api<Batch>(`/api/batches/by-barcode/${encodeURIComponent(code)}?forPos=true`);
      const prod = products.find((p) => p.id === batch.product_id);
      if (!prod) {
        showToast('محصول مربوط به این بارکد غیرفعال یا خارج از دسته‌بندی مجاز شماست.', 'error');
        return;
      }
      addBatchToCart(prod, batch);
    } catch (err: any) {
      showToast(err?.message ?? `بارکد «${code}» در سیستم یافت نشد.`, 'error');
      focusBarcode();
    }
  };

  const handlePickProduct = (product: ProductWithBatches) => {
    const inStock = product.batches.filter((b) => b.remaining_qty > 0);
    if (inStock.length === 0) {
      if (settings?.allow_negative_stock && product.batches.length > 0) {
        addBatchToCart(product, product.batches[0]);
      } else {
        showToast(`موجودی «${product.name}» صفر است.`, 'error');
      }
      return;
    }
    const distinctPrices = new Set(inStock.map((b) => b.sell_price));
    if (distinctPrices.size > 1) {
      setBatchChooserProduct(product);
      return;
    }
    const strategy = settings?.default_batch_strategy ?? 'fefo';
    const sorted = sortBatchesByStrategy(inStock, strategy);
    addBatchToCart(product, sorted[0]);
  };

  const splitLineAcrossBatches = (line: CartLine) => {
    const prod = products.find((p) => p.id === line.product_id);
    if (!prod) return;
    const desiredQty = convertToBaseQty(line.input_qty, line.unit_type, line.pack_multiplier, line.carton_multiplier);
    const { allocations, shortfall } = allocateBatches(
      prod.batches,
      desiredQty,
      settings?.default_batch_strategy ?? 'fefo',
      line.batch_id,
    );
    if (allocations.length <= 1 && shortfall === 0) return;

    setCart((prev) => {
      const idx = prev.findIndex((x) => x.key === line.key);
      if (idx < 0) return prev;
      const newLines: CartLine[] = allocations.map((al, i) => ({
        key: `split-${al.batch.id}-${Date.now()}-${i}`,
        product_id: prod.id,
        product_name: prod.name,
        batch_id: al.batch.id,
        batch_number: al.batch.batch_number,
        batch_barcode: al.batch.barcode,
        expiry_date: al.batch.expiry_date,
        available_qty: al.batch.remaining_qty,
        buy_price: al.batch.buy_price,
        default_sell_price: al.batch.sell_price,
        pack_multiplier: prod.pack_multiplier,
        carton_multiplier: prod.carton_multiplier,
        unit_type: 'count',
        input_qty: al.qty,
        unit_price: i === 0 ? line.unit_price : al.batch.sell_price,
        discount_amount: i === 0 ? line.discount_amount : 0,
      }));
      const copy = [...prev];
      copy.splice(idx, 1, ...newLines);
      return copy;
    });

    if (shortfall > 0) {
      showToast(`موجودی کل سری‌ها ${formatNumberFa(shortfall)} عدد کمتر از مقدار درخواستی است.`, 'info');
    } else {
      showToast('تعداد بین سری‌های موجود به‌صورت خودکار تقسیم شد.', 'success');
    }
  };

  const summary = useMemo(() => {
    return calculateInvoiceSummary(
      cart.map((l) => ({
        qty: convertToBaseQty(l.input_qty, l.unit_type, l.pack_multiplier, l.carton_multiplier),
        unitPrice: l.unit_price,
        buyPrice: l.buy_price,
        discountAmount: l.discount_amount,
      })),
      invoiceDiscount,
    );
  }, [cart, invoiceDiscount]);

  const paidTotal = cashAmount + cardAmount + chequeAmount;
  const remainingToPay = summary.totalAmount - paidTotal;

  const creditCheck = useMemo(() => {
    if (chequeAmount <= 0) return { allowed: true, available: selectedCustomer?.available_credit ?? 0, deficit: 0 };
    if (!selectedCustomer) return { allowed: false, available: 0, deficit: chequeAmount };
    return checkChequeCreditAllowance(
      selectedCustomer.credit_limit,
      selectedCustomer.pending_cheques_total ?? 0,
      chequeAmount,
    );
  }, [chequeAmount, selectedCustomer]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'ALL' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.batches.some((b) => b.barcode.toLowerCase().includes(q))
      );
    });
  }, [products, productSearch, selectedCategory]);

  const filteredCustomers = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    if (!q) return customers.slice(0, 6);
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.shop_name.toLowerCase().includes(q) ||
        c.phone.includes(q),
    );
  }, [customers, customerQuery]);

  const submitSale = async () => {
    if (cart.length === 0) {
      showToast('فاکتور خالی است.', 'error');
      return;
    }
    if (remainingToPay !== 0) {
      showToast('جمع پرداخت‌ها باید دقیقاً برابر مبلغ کل فاکتور باشد (فروش نسیه مجاز نیست).', 'error');
      return;
    }
    if (chequeAmount > 0) {
      const hasCustomer = Boolean(selectedCustomer || customerQuery.trim());
      if (!hasCustomer) {
        showToast('برای پرداخت با چک، انتخاب مشتری یا وارد کردن شمارهٔ تماس الزامی است.', 'error');
        return;
      }
      if (selectedCustomer && !creditCheck.allowed) {
        showToast(
          `سقف اعتبار چکی کافی نیست. اعتبار قابل استفاده: ${formatToman(creditCheck.available)}`,
          'error',
        );
        return;
      }
      if (!chequeNumber.trim() || !chequeBank.trim() || !chequeDueDate) {
        showToast('شمارهٔ چک، نام بانک و تاریخ سررسید را کامل کنید.', 'error');
        return;
      }
    }

    const payments: PaymentInput[] = [];
    if (cashAmount > 0) payments.push({ method: 'cash', amount: cashAmount });
    if (cardAmount > 0) payments.push({ method: 'card', amount: cardAmount });
    if (chequeAmount > 0) {
      payments.push({
        method: 'cheque',
        amount: chequeAmount,
        cheque: {
          cheque_number: chequeNumber.trim(),
          bank_name: chequeBank.trim(),
          issue_date: saleDate,
          due_date: chequeDueDate,
        },
      });
    }

    setSubmitting(true);
    try {
      const created = await api<SalesInvoice>('/api/sales', {
        method: 'POST',
        body: JSON.stringify({
          customer_id: selectedCustomer?.id ?? null,
          customer_phone: !selectedCustomer && customerQuery.trim() ? customerQuery.trim() : undefined,
          sale_date: saleDate,
          invoice_discount: invoiceDiscount,
          note: note.trim(),
          items: cart.map((l) => ({
            product_id: l.product_id,
            batch_id: l.batch_id,
            qty: convertToBaseQty(l.input_qty, l.unit_type, l.pack_multiplier, l.carton_multiplier),
            unit_price: l.unit_price,
            discount_amount: l.discount_amount,
          })),
          payments,
        }),
      });
      showToast(`فاکتور ${created.invoice_number} با موفقیت ثبت شد.`);
      setCompletedSale(created);
      setCart([]);
      setInvoiceDiscount(0);
      setCashAmount(0);
      setCardAmount(0);
      setChequeAmount(0);
      setChequeNumber('');
      setNote('');
      setSelectedCustomer(null);
      setCustomerQuery('');
      loadAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const activeTemplate = templates.find((t) => t.id === printTemplateId) ?? templates[0];

  return (
    <>
      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Main POS Column (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          {/* Barcode scanner & Category product browser */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
            <form onSubmit={handleBarcodeSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Barcode className="w-5 h-5 brand-text absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={barcodeInputRef}
                  type="text"
                  autoFocus
                  value={barcodeText}
                  onChange={(e) => setBarcodeText(e.target.value)}
                  placeholder="بارکد بچ را اسکن کنید یا بنویسید و Enter بزنید (کلید F2)"
                  aria-label="اسکن بارکد بچ"
                  dir={barcodeText ? 'ltr' : 'rtl'}
                  className={`w-full rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-slate-50/70 dark:bg-slate-800 py-2.5 pr-11 pl-3 text-sm text-right text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-800 focus:outline-none brand-ring ${
                    barcodeText ? 'font-mono' : 'font-sans'
                  }`}
                />
              </div>
              <button
                type="submit"
                className="brand-btn px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap cursor-pointer"
              >
                افزودن با بارکد
              </button>
            </form>

            {/* Category filter tabs + Product search */}
            <div className="mt-3.5 pt-3.5 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="دسته‌بندی کالاها در صندوق">
                <Layers className="w-3.5 h-3.5 text-slate-400 ml-1" />
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === 'ALL'}
                  onClick={() => setSelectedCategory('ALL')}
                  className={`rounded-lg px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                    selectedCategory === 'ALL'
                      ? 'brand-btn shadow-sm font-semibold'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  همه ({toPersianDigits(products.length)})
                </button>
                {categories.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedCategory(cat)}
                      className={`rounded-lg px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                        active
                          ? 'brand-btn shadow-sm font-semibold'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="جست‌وجوی دستی کالا با نام یا کد..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 py-2 pr-9 pl-3 text-xs text-slate-900 dark:text-white focus:outline-none brand-ring"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-72 overflow-y-auto pl-0.5">
                {filteredProducts.length === 0 ? (
                  <div className="col-span-full py-6 text-center text-xs text-slate-400">
                    کالایی در این دسته‌بندی یافت نشد.
                  </div>
                ) : (
                  filteredProducts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handlePickProduct(p)}
                      className="text-right rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 px-3 py-2.5 hover:border-slate-400 dark:hover:border-slate-500 transition-all cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{p.name}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5 truncate">{p.category}</div>
                      <div className="flex items-center justify-between mt-1.5 text-[11px] tabular-nums">
                        <span className={p.total_qty <= 0 ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-slate-500 dark:text-slate-400'}>
                          موجودی: {formatNumberFa(p.total_qty)}
                        </span>
                        <span className="font-bold brand-text">
                          {p.min_sell_price ? formatNumberFa(p.min_sell_price) : '—'}
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Cart Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                اقلام فاکتور ({formatNumberFa(cart.length)})
              </h3>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  پاک کردن سبد
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="py-12 px-4 text-center text-sm text-slate-500 dark:text-slate-400">
                بارکد یک سری (بچ) را اسکن کنید یا از دسته‌بندی‌های بالا کالا انتخاب نمایید.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                      <th className="py-2.5 px-3 min-w-[160px]">کالا / سری</th>
                      <th className="py-2.5 px-2 w-24">واحد</th>
                      <th className="py-2.5 px-2 w-20">تعداد</th>
                      <th className="py-2.5 px-2 min-w-[110px]">قیمت فروش دستی</th>
                      <th className="py-2.5 px-2 min-w-[100px]">تخفیف ردیف</th>
                      <th className="py-2.5 px-2 min-w-[100px] text-left">جمع ردیف</th>
                      <th className="py-2.5 px-2 w-9"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {cart.map((line) => {
                      const baseQty = convertToBaseQty(
                        line.input_qty,
                        line.unit_type,
                        line.pack_multiplier,
                        line.carton_multiplier,
                      );
                      const lineTotal = Math.max(0, baseQty * line.unit_price - line.discount_amount);
                      const overBatch = baseQty > line.available_qty;
                      const prod = products.find((p) => p.id === line.product_id);
                      const canSplit = overBatch && prod && prod.batches.filter((b) => b.remaining_qty > 0).length > 1;
                      const dl = line.expiry_date ? daysBetweenIso(today, line.expiry_date) : null;

                      return (
                        <tr key={line.key} className="align-top">
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900 dark:text-white">{line.product_name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              بچ {toPersianDigits(line.batch_number)} · مانده: {formatNumberFa(line.available_qty)}
                              {dl !== null && dl < 0 && <span className="text-rose-700 dark:text-rose-400 font-semibold"> · منقضی</span>}
                            </div>
                            <div className="mt-1 flex flex-wrap gap-2">
                              {prod && prod.batches.filter((b) => b.remaining_qty > 0).length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setBatchChooserProduct(prod)}
                                  className="text-[11px] brand-text hover:underline cursor-pointer"
                                >
                                  تعویض سری
                                </button>
                              )}
                              {canSplit && (
                                <button
                                  type="button"
                                  onClick={() => splitLineAcrossBatches(line)}
                                  className="text-[11px] text-amber-700 dark:text-amber-400 font-medium hover:underline cursor-pointer"
                                >
                                  تقسیم خودکار بین بچ‌ها
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-2">
                            <select
                              value={line.unit_type}
                              onChange={(e) =>
                                setCart((prev) =>
                                  prev.map((x) =>
                                    x.key === line.key ? { ...x, unit_type: e.target.value as UnitType } : x,
                                  ),
                                )
                              }
                              className="w-full rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-1.5 py-1.5 text-xs"
                            >
                              <option value="count">عدد</option>
                              {line.pack_multiplier && <option value="pack">شل ({toPersianDigits(line.pack_multiplier)})</option>}
                              {line.carton_multiplier && <option value="carton">کارتن ({toPersianDigits(line.carton_multiplier)})</option>}
                            </select>
                          </td>
                          <td className="py-2.5 px-2">
                            <NumberInput
                              value={line.input_qty}
                              min={1}
                              onChange={(v) =>
                                setCart((prev) => prev.map((x) => (x.key === line.key ? { ...x, input_qty: v } : x)))
                              }
                              className={`w-full rounded border px-2 py-1.5 text-xs ${
                                overBatch ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/30' : ''
                              }`}
                            />
                            {line.unit_type !== 'count' && (
                              <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                                = {formatNumberFa(baseQty)} عدد
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-2">
                            <NumberInput
                              value={line.unit_price}
                              onChange={(v) =>
                                setCart((prev) => prev.map((x) => (x.key === line.key ? { ...x, unit_price: v } : x)))
                              }
                              className="w-full rounded border px-2 py-1.5 text-xs"
                            />
                            {line.unit_price !== line.default_sell_price && (
                              <div className="text-[10px] text-amber-700 dark:text-amber-400 mt-0.5 tabular-nums">
                                پیش‌فرض: {formatNumberFa(line.default_sell_price)}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-2">
                            <NumberInput
                              value={line.discount_amount}
                              onChange={(v) =>
                                setCart((prev) =>
                                  prev.map((x) => (x.key === line.key ? { ...x, discount_amount: v } : x)),
                                )
                              }
                              className="w-full rounded border px-2 py-1.5 text-xs"
                            />
                          </td>
                          <td className="py-2.5 px-2 text-left font-bold text-slate-900 dark:text-white tabular-nums pt-3.5">
                            {formatNumberFa(lineTotal)}
                          </td>
                          <td className="py-2.5 px-2 pt-3">
                            <button
                              type="button"
                              aria-label={`حذف ${line.product_name}`}
                              onClick={() => setCart((prev) => prev.filter((x) => x.key !== line.key))}
                              className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Checkout Sidebar (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          {/* Customer */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <User className="w-4 h-4 text-slate-500" />
                مشتری (اختیاری)
              </h3>
              {selectedCustomer && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCustomer(null);
                    setCustomerQuery('');
                  }}
                  className="text-xs text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  حذف انتخاب
                </button>
              )}
            </div>

            <div className="relative">
              <input
                type="text"
                value={selectedCustomer ? formatCustomerDisplay(selectedCustomer) : customerQuery}
                onFocus={() => setShowCustDropdown(true)}
                onBlur={() => window.setTimeout(() => setShowCustDropdown(false), 180)}
                onChange={(e) => {
                  setSelectedCustomer(null);
                  setCustomerQuery(e.target.value);
                  setShowCustDropdown(true);
                }}
                placeholder="جست‌وجو نام/فروشگاه یا ورود شماره تماس..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none brand-ring"
              />
              {showCustDropdown && !selectedCustomer && (
                <div className="absolute right-0 left-0 top-full z-20 mt-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl max-h-48 overflow-y-auto">
                  {filteredCustomers.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setSelectedCustomer(c);
                        setCustomerQuery('');
                        setShowCustDropdown(false);
                      }}
                      className="w-full text-right px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 border-b border-slate-100 dark:border-slate-800 last:border-b-0 cursor-pointer"
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">{formatCustomerDisplay(c)}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {c.shop_name ? `${c.shop_name} · ` : ''}{toPersianDigits(c.phone)}
                      </div>
                    </button>
                  ))}
                  {filteredCustomers.length === 0 && customerQuery.trim() && (
                    <div className="px-3 py-2 text-xs text-slate-500">
                      مشتری جدید با شماره «{toPersianDigits(customerQuery.trim())}» هنگام ثبت ساخته می‌شود.
                    </div>
                  )}
                </div>
              )}
            </div>

            {selectedCustomer ? (
              <div className="text-xs space-y-1 pt-1 border-t border-slate-100 dark:border-slate-800 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-500">سقف اعتبار چکی:</span>
                  <span className="font-medium">{formatToman(selectedCustomer.credit_limit)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">چک در جریان:</span>
                  <span className="text-amber-700 dark:text-amber-400 font-medium">{formatToman(selectedCustomer.pending_cheques_total ?? 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">قابل استفاده برای چک:</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">{formatToman(selectedCustomer.available_credit ?? 0)}</span>
                </div>
                {(selectedCustomer.bounced_cheques_count ?? 0) > 0 && (
                  <div className="flex items-center gap-1.5 text-rose-700 dark:text-rose-400 font-medium pt-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    این مشتری {toPersianDigits(selectedCustomer.bounced_cheques_count)} چک برگشتی دارد.
                  </div>
                )}
              </div>
            ) : (
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                در صورت عدم انتخاب مشتری، سیستم به‌صورت خودکار یک <strong>شماره فاکتور تصادفی و یکتا (INV-XXXX-XXXX)</strong> تخصیص می‌دهد.
              </div>
            )}
          </div>

          {/* Totals & Payment */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 shadow-sm">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">تاریخ فاکتور (شمسی)</label>
                <JalaliDatePicker value={saleDate} onChange={(iso) => setSaleDate(iso || todayIso())} />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">تخفیف کل فاکتور</label>
                <NumberInput value={invoiceDiscount} onChange={setInvoiceDiscount} className="w-full rounded-lg border px-2.5 py-2 text-xs" />
              </div>
            </div>

            <div className="border-t border-b border-slate-200 dark:border-slate-800 py-3 space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>جمع قبل از تخفیف:</span>
                <span>{formatToman(summary.subtotal)}</span>
              </div>
              {(summary.itemDiscountTotal > 0 || summary.invoiceDiscount > 0) && (
                <div className="flex justify-between text-amber-700 dark:text-amber-400">
                  <span>جمع تخفیف‌ها:</span>
                  <span>{formatToman(summary.itemDiscountTotal + summary.invoiceDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline pt-1">
                <span className="text-sm font-bold text-slate-900 dark:text-white">مبلغ قابل پرداخت:</span>
                <span className="text-xl font-bold brand-text">{formatToman(summary.totalAmount)}</span>
              </div>
            </div>

            {/* Quick payment buttons */}
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCashAmount(summary.totalAmount);
                  setCardAmount(0);
                  setChequeAmount(0);
                }}
                className="flex-1 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                کل نقد
              </button>
              <button
                type="button"
                onClick={() => {
                  setCashAmount(0);
                  setCardAmount(summary.totalAmount);
                  setChequeAmount(0);
                }}
                className="flex-1 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                کل کارت
              </button>
              <button
                type="button"
                onClick={() => {
                  setCashAmount(0);
                  setCardAmount(0);
                  setChequeAmount(summary.totalAmount);
                }}
                className="flex-1 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                کل چک
              </button>
            </div>

            {/* Mixed payments */}
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">پرداخت نقدی (تومان)</label>
                <NumberInput value={cashAmount} onChange={setCashAmount} className="w-full rounded-lg border px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">پرداخت با کارت‌خوان (تومان)</label>
                <NumberInput value={cardAmount} onChange={setCardAmount} className="w-full rounded-lg border px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">پرداخت با چک (تومان)</label>
                <NumberInput value={chequeAmount} onChange={setChequeAmount} className="w-full rounded-lg border px-3 py-2 text-sm" />
              </div>
            </div>

            {chequeAmount > 0 && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2.5 text-xs">
                <div className="font-bold text-slate-800 dark:text-slate-200">مشخصات چک دریافتی</div>
                {!creditCheck.allowed && (
                  <div className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-rose-800 dark:text-rose-200 leading-relaxed">
                    {!selectedCustomer
                      ? 'برای ثبت چک، یک مشتری با سقف اعتبار کافی انتخاب کنید.'
                      : `سقف اعتبار کافی نیست! ماندهٔ اعتبار قابل استفاده: ${formatToman(creditCheck.available)}`}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">شماره چک *</label>
                    <input
                      dir="ltr"
                      value={chequeNumber}
                      onChange={(e) => setChequeNumber(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-left font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">نام بانک *</label>
                    <input
                      value={chequeBank}
                      onChange={(e) => setChequeBank(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-1.5"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">تاریخ سررسید (شمسی) *</label>
                  <JalaliDatePicker value={chequeDueDate} onChange={(iso) => setChequeDueDate(iso || todayIso())} />
                </div>
              </div>
            )}

            {cart.length > 0 && (
              <div
                className={`text-xs flex justify-between font-medium tabular-nums ${
                  remainingToPay === 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                <span>{remainingToPay === 0 ? 'تسویه کامل آمادهٔ ثبت' : remainingToPay > 0 ? 'مانده پرداخت‌نشده:' : 'مازاد پرداخت:'}</span>
                {remainingToPay !== 0 && <span>{formatToman(Math.abs(remainingToPay))}</span>}
              </div>
            )}

            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="یادداشت فاکتور (اختیاری)"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
            />

            <button
              type="button"
              disabled={submitting || cart.length === 0 || remainingToPay !== 0 || (chequeAmount > 0 && !creditCheck.allowed)}
              onClick={submitSale}
              className="brand-btn w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? 'در حال ثبت فاکتور...' : 'ثبت نهایی فاکتور فروش'}
            </button>
          </div>
        </div>
      </div>

      {/* Batch chooser dialog */}
      <Modal
        open={Boolean(batchChooserProduct)}
        onClose={() => setBatchChooserProduct(null)}
        title={`از کدام سری؟ — ${batchChooserProduct?.name ?? ''}`}
        subtitle="این کالا دارای چند سری خرید است. سری مورد نظر برای فروش را انتخاب کنید."
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-2">
          {batchChooserProduct &&
            sortBatchesByStrategy(
              batchChooserProduct.batches.filter((b) => b.remaining_qty > 0),
              settings?.default_batch_strategy ?? 'fefo',
            ).map((b, idx) => {
              const dl = b.expiry_date ? daysBetweenIso(today, b.expiry_date) : null;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    addBatchToCart(batchChooserProduct, b);
                    setBatchChooserProduct(null);
                  }}
                  className="w-full text-right rounded-xl border border-slate-200 dark:border-slate-700 p-3 hover:border-slate-400 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      بچ {toPersianDigits(b.batch_number)}
                      {idx === 0 && <span className="text-xs font-medium brand-text mr-2">(پیشنهاد FEFO)</span>}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      مانده: {formatNumberFa(b.remaining_qty)} عدد · انقضا:{' '}
                      <span className={dl !== null && dl < 0 ? 'text-rose-700 dark:text-rose-400 font-semibold' : ''}>
                        {b.expiry_date ? formatJalali(b.expiry_date) : 'بدون انقضا'}
                      </span>
                    </div>
                  </div>
                  <div className="text-left tabular-nums">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{formatToman(b.sell_price)}</div>
                    <div className="text-[11px] font-mono text-slate-400" dir="ltr">{b.barcode}</div>
                  </div>
                </button>
              );
            })}
        </div>
      </Modal>

      {/* Expired confirmation */}
      <Modal
        open={Boolean(expiredConfirm)}
        onClose={() => setExpiredConfirm(null)}
        title="هشدار فروش کالای منقضی‌شده"
        maxWidthClass="max-w-md"
        footer={
          <>
            <button type="button" onClick={() => setExpiredConfirm(null)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-sm">
              انصراف
            </button>
            <button
              type="button"
              onClick={() => {
                if (expiredConfirm) {
                  addBatchToCart(expiredConfirm.product, expiredConfirm.batch, true);
                  setExpiredConfirm(null);
                }
              }}
              className="px-4 py-2 rounded-lg bg-rose-700 text-sm font-medium text-white cursor-pointer"
            >
              با مسئولیت خودم اضافه شود
            </button>
          </>
        }
      >
        <p className="text-sm leading-relaxed">
          سری <strong>{expiredConfirm ? toPersianDigits(expiredConfirm.batch.batch_number) : ''}</strong> از محصول{' '}
          <strong>«{expiredConfirm?.product.name}»</strong> در تاریخ{' '}
          <strong>{expiredConfirm?.batch.expiry_date ? formatJalali(expiredConfirm.batch.expiry_date) : ''}</strong> منقضی شده است. آیا مطمئن هستید؟
        </p>
      </Modal>

      {/* Completed Sale Print Modal */}
      <Modal
        open={Boolean(completedSale) && !printOpen}
        onClose={() => {
          setCompletedSale(null);
          focusBarcode();
        }}
        title={`فاکتور ${completedSale?.invoice_number ?? ''} ثبت شد`}
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <select
              value={printTemplateId ?? ''}
              onChange={(e) => setPrintTemplateId(Number(e.target.value))}
              className="rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs ml-auto"
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setCompletedSale(null);
                focusBarcode();
              }}
              className="px-4 py-1.5 rounded border border-slate-300 dark:border-slate-600 text-xs font-medium cursor-pointer"
            >
              فروش جدید
            </button>
            <button
              type="button"
              onClick={() => activeTemplate && setPrintOpen(true)}
              className="brand-btn inline-flex items-center gap-1.5 px-4 py-1.5 rounded text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              چاپ و دانلود PDF
            </button>
          </>
        }
      >
        {completedSale && activeTemplate && (
          <div className="bg-slate-100 dark:bg-slate-800 p-4 rounded-md overflow-auto max-h-[60vh]">
            <InvoicePreview invoice={completedSale} config={activeTemplate.config} />
          </div>
        )}
      </Modal>

      {completedSale && activeTemplate && (
        <PrintCenterModal
          open={printOpen}
          onClose={() => setPrintOpen(false)}
          title={`فاکتور فروش ${completedSale.invoice_number}`}
          filename={`sale-${completedSale.invoice_number}.pdf`}
          defaultPaper={
            activeTemplate.config.paperType === 'a5'
              ? 'a5'
              : activeTemplate.config.paperType === 'a4'
              ? 'a4'
              : activeTemplate.config.paperType === 'thermal58'
              ? 'thermal58'
              : 'thermal80'
          }
          defaultPrinterName={settings?.default_printer_name ?? ''}
        >
          <InvoicePreview invoice={completedSale} config={activeTemplate.config} forPrint />
        </PrintCenterModal>
      )}
    </>
  );
}
