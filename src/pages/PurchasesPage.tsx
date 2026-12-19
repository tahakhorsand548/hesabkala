import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  RotateCcw,
  Eye,
  Printer,
  FileSpreadsheet,
  Search,
  TrendingUp,
  PackagePlus,
  Edit3,
  Layers,
  Ruler,
  Check,
} from 'lucide-react';
import { api, downloadCsvFile } from '../lib/api';
import { formatJalali, formatNumberFa, formatToman, todayIso, toPersianDigits } from '../lib/jalali';
import type {
  CategoryRecord,
  ProductWithBatches,
  PurchaseInvoice,
  Supplier,
  UnitDefinition,
} from '../types';
import { EmptyState, Modal, NumberInput, useToast } from '../components/UiPrimitives';
import { JalaliDatePicker } from '../components/JalaliDatePicker';
import { PrintCenterModal } from '../components/PrintCenterModal';

interface PurchaseRowDraft {
  key: string;
  product_id: number;
  unit_label: string;
  unit_multiplier: number;
  input_qty: number;
  buy_price: number;
  sell_price: number;
  expiry_date: string | null;
  apply_price_to_all: boolean;
  note: string;
}

interface UnitOption {
  value: string;
  label: string;
  multiplier: number;
}

function buildUnitOptions(product: ProductWithBatches | undefined, units: UnitDefinition[]): UnitOption[] {
  const opts: UnitOption[] = [{ value: 'base:عدد', label: 'عدد (واحد پایه)', multiplier: 1 }];
  if (product?.pack_multiplier && product.pack_multiplier > 1) {
    opts.push({
      value: `prod_pack:شل (${product.pack_multiplier})`,
      label: `شل — ${formatNumberFa(product.pack_multiplier)} عددی (تعریف کالا)`,
      multiplier: product.pack_multiplier,
    });
  }
  if (product?.carton_multiplier && product.carton_multiplier > 1) {
    opts.push({
      value: `prod_carton:کارتن (${product.carton_multiplier})`,
      label: `کارتن — ${formatNumberFa(product.carton_multiplier)} عددی (تعریف کالا)`,
      multiplier: product.carton_multiplier,
    });
  }
  for (const u of units) {
    if (!u.is_active) continue;
    const isBaseDuplicate = u.name === 'عدد' && u.default_multiplier === 1;
    if (isBaseDuplicate) continue;
    opts.push({
      value: `unit:${u.id}:${u.name}`,
      label: u.default_multiplier > 1 ? `${u.name} (${formatNumberFa(u.default_multiplier)} عددی)` : u.name,
      multiplier: Math.max(1, u.default_multiplier || 1),
    });
  }
  return opts;
}

export function PurchasesPage() {
  const { showToast } = useToast();
  const [products, setProducts] = useState<ProductWithBatches[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [units, setUnits] = useState<UnitDefinition[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<PurchaseInvoice[]>([]);
  const [tab, setTab] = useState<'new' | 'history'>('new');

  // History search & filter
  const [histSearch, setHistSearch] = useState('');
  const [histFrom, setHistFrom] = useState<string | null>(null);
  const [histTo, setHistTo] = useState<string | null>(null);

  // Form header
  const [supplierId, setSupplierId] = useState<number | null>(null);
  const [supplierName, setSupplierName] = useState('');
  const [supplierInvNo, setSupplierInvNo] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(todayIso());
  const [headerNote, setHeaderNote] = useState('');
  const [rows, setRows] = useState<PurchaseRowDraft[]>([]);
  const [saving, setSaving] = useState(false);

  // === Add / Edit Row Popup State ===
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingRowKey, setEditingRowKey] = useState<string | null>(null);
  const [modalCat, setModalCat] = useState<string>('همه');
  const [modalSearch, setModalSearch] = useState('');
  const [modalProductId, setModalProductId] = useState<number | null>(null);
  const [modalUnitValue, setModalUnitValue] = useState<string>('base:عدد');
  const [modalUnitLabel, setModalUnitLabel] = useState<string>('عدد');
  const [modalUnitMult, setModalUnitMult] = useState<number>(1);
  const [modalQty, setModalQty] = useState<number>(1);
  const [modalBuy, setModalBuy] = useState<number>(0);
  const [modalSell, setModalSell] = useState<number>(0);
  const [modalExpiry, setModalExpiry] = useState<string | null>(null);
  const [modalApplyAll, setModalApplyAll] = useState<boolean>(false);
  const [modalNote, setModalNote] = useState<string>('');

  // Quick inline new unit inside Item Popup
  const [quickUnitOpen, setQuickUnitOpen] = useState(false);
  const [quName, setQuName] = useState('');
  const [quMult, setQuMult] = useState(1);
  const [quSaving, setQuSaving] = useState(false);

  // Inline «+ محصول جدید» modal
  const [newProdOpen, setNewProdOpen] = useState(false);
  const [npName, setNpName] = useState('');
  const [npCategory, setNpCategory] = useState('عمومی');
  const [npSku, setNpSku] = useState('');
  const [npMinStock, setNpMinStock] = useState(10);
  const [npPack, setNpPack] = useState(0);
  const [npCarton, setNpCarton] = useState(0);
  const [npSaving, setNpSaving] = useState(false);

  // Quick inline category inside new product modal
  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [qcName, setQcName] = useState('');

  // Quick supplier credit limit increase modal
  const [incModalOpen, setIncModalOpen] = useState(false);
  const [incLimitVal, setIncLimitVal] = useState(0);

  // Detail, Print Center & Return modal
  const [selectedPurchase, setSelectedPurchase] = useState<PurchaseInvoice | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [returnItem, setReturnItem] = useState<{ id: number; name: string; maxQty: number } | null>(null);
  const [retQty, setRetQty] = useState(1);
  const [retReason, setRetReason] = useState('');

  const selectedSupplier = suppliers.find((s) => s.id === supplierId) ?? null;

  const loadData = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (histSearch.trim()) qs.set('search', histSearch.trim());
      if (histFrom) qs.set('from', histFrom);
      if (histTo) qs.set('to', histTo);

      const [prods, purs, sups, cats, unitRows] = await Promise.all([
        api<ProductWithBatches[]>('/api/products?includeInactive=false'),
        api<PurchaseInvoice[]>(`/api/purchases?${qs.toString()}`),
        api<Supplier[]>('/api/suppliers'),
        api<CategoryRecord[]>('/api/categories/detailed?includeInactive=false').catch(() => []),
        api<UnitDefinition[]>('/api/units?includeInactive=false').catch(() => []),
      ]);
      setProducts(prods);
      setPurchases(purs);
      setSuppliers(sups);
      setCategories(cats);
      setUnits(unitRows);
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  }, [showToast, histSearch, histFrom, histTo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // All distinct category names from categories table + products fallback
  const categoryNames = useMemo(() => {
    const set = new Set<string>();
    for (const c of categories) set.add(c.name);
    for (const p of products) if (p.category) set.add(p.category);
    return Array.from(set);
  }, [categories, products]);

  const filteredModalProducts = useMemo(() => {
    const q = modalSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (modalCat !== 'همه' && p.category !== modalCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      );
    });
  }, [products, modalCat, modalSearch]);

  const modalProduct = useMemo(
    () => products.find((p) => p.id === modalProductId) ?? null,
    [products, modalProductId],
  );

  const modalUnitOptions = useMemo(
    () => buildUnitOptions(modalProduct ?? undefined, units),
    [modalProduct, units],
  );

  const selectProductInModal = (prod: ProductWithBatches) => {
    setModalProductId(prod.id);
    const latest = [...prod.batches].sort((a, b) => b.batch_number - a.batch_number)[0];
    setModalBuy(latest?.buy_price ?? 0);
    setModalSell(latest?.sell_price ?? 0);
    setModalUnitValue('base:عدد');
    setModalUnitLabel('عدد');
    setModalUnitMult(1);
  };

  const openAddItemPopup = () => {
    setEditingRowKey(null);
    setModalCat('همه');
    setModalSearch('');
    setQuickUnitOpen(false);
    setModalQty(1);
    setModalExpiry(null);
    setModalApplyAll(false);
    setModalNote('');
    if (products.length > 0) {
      const first = products[0];
      selectProductInModal(first);
    } else {
      setModalProductId(null);
      setModalBuy(0);
      setModalSell(0);
      setModalUnitValue('base:عدد');
      setModalUnitLabel('عدد');
      setModalUnitMult(1);
    }
    setItemModalOpen(true);
  };

  const openEditRowPopup = (r: PurchaseRowDraft) => {
    const prod = products.find((p) => p.id === r.product_id);
    setEditingRowKey(r.key);
    setModalCat(prod?.category || 'همه');
    setModalSearch('');
    setQuickUnitOpen(false);
    setModalProductId(r.product_id);
    setModalUnitLabel(r.unit_label);
    setModalUnitMult(r.unit_multiplier);
    const opts = buildUnitOptions(prod, units);
    const matchOpt = opts.find((o) => o.multiplier === r.unit_multiplier && o.label.includes(r.unit_label));
    setModalUnitValue(matchOpt?.value ?? 'base:عدد');
    setModalQty(r.input_qty);
    setModalBuy(r.buy_price);
    setModalSell(r.sell_price);
    setModalExpiry(r.expiry_date);
    setModalApplyAll(r.apply_price_to_all);
    setModalNote(r.note);
    setItemModalOpen(true);
  };

  const confirmModalItem = (keepOpenForNext: boolean) => {
    if (!modalProductId) {
      showToast('ابتدا یک کالا انتخاب کنید یا محصول جدید بسازید.', 'error');
      return;
    }
    if (modalQty <= 0) {
      showToast('تعداد باید بزرگ‌تر از صفر باشد.', 'error');
      return;
    }
    const cleanMult = Math.max(1, modalUnitMult || 1);
    const cleanLabel = modalUnitLabel.trim() || 'عدد';

    if (editingRowKey) {
      setRows((prev) =>
        prev.map((x) =>
          x.key === editingRowKey
            ? {
                ...x,
                product_id: modalProductId,
                unit_label: cleanLabel,
                unit_multiplier: cleanMult,
                input_qty: modalQty,
                buy_price: modalBuy,
                sell_price: modalSell,
                expiry_date: modalExpiry,
                apply_price_to_all: modalApplyAll,
                note: modalNote,
              }
            : x,
        ),
      );
      showToast('ردیف کالا ویرایش شد.');
      setItemModalOpen(false);
    } else {
      const nextDraft: PurchaseRowDraft = {
        key: `r-${Date.now()}-${Math.random()}`,
        product_id: modalProductId,
        unit_label: cleanLabel,
        unit_multiplier: cleanMult,
        input_qty: modalQty,
        buy_price: modalBuy,
        sell_price: modalSell,
        expiry_date: modalExpiry,
        apply_price_to_all: modalApplyAll,
        note: modalNote,
      };
      setRows((prev) => [...prev, nextDraft]);
      showToast(`«${modalProduct?.name ?? 'کالا'}» به فاکتور خرید اضافه شد.`);
      if (keepOpenForNext) {
        setModalQty(1);
        setModalExpiry(null);
        setModalNote('');
        setModalApplyAll(false);
      } else {
        setItemModalOpen(false);
      }
    }
  };

  const handleQuickCreateUnit = async () => {
    if (!quName.trim()) {
      showToast('نام واحد را وارد کنید.', 'error');
      return;
    }
    setQuSaving(true);
    try {
      const created = await api<UnitDefinition>('/api/units', {
        method: 'POST',
        body: JSON.stringify({
          name: quName.trim(),
          symbol: quName.trim(),
          default_multiplier: Math.max(1, quMult || 1),
        }),
      });
      setUnits((prev) => [...prev, created]);
      setModalUnitValue(`unit:${created.id}:${created.name}`);
      setModalUnitLabel(created.name);
      setModalUnitMult(Math.max(1, created.default_multiplier || 1));
      setQuName('');
      setQuMult(1);
      setQuickUnitOpen(false);
      showToast(`واحد «${created.name}» ایجاد و انتخاب شد.`);
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در ایجاد واحد', 'error');
    } finally {
      setQuSaving(false);
    }
  };

  const openNewProductModal = () => {
    setNpName('');
    setNpCategory(modalCat !== 'همه' ? modalCat : categoryNames[0] || 'عمومی');
    setNpSku('');
    setNpMinStock(10);
    setNpPack(0);
    setNpCarton(0);
    setQuickCatOpen(false);
    setQcName('');
    setNewProdOpen(true);
  };

  const handleQuickCreateCategory = async () => {
    if (!qcName.trim()) return;
    try {
      const created = await api<CategoryRecord>('/api/categories', {
        method: 'POST',
        body: JSON.stringify({ name: qcName.trim() }),
      });
      setCategories((prev) => [...prev, created]);
      setNpCategory(created.name);
      setQcName('');
      setQuickCatOpen(false);
      showToast(`دسته‌بندی «${created.name}» ایجاد شد.`);
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در ایجاد دسته‌بندی', 'error');
    }
  };

  const handleCreateProductInline = async () => {
    if (!npName.trim()) {
      showToast('نام محصول جدید را وارد کنید.', 'error');
      return;
    }
    setNpSaving(true);
    try {
      const created = await api<ProductWithBatches>('/api/products', {
        method: 'POST',
        body: JSON.stringify({
          name: npName.trim(),
          category: npCategory.trim() || 'عمومی',
          sku: npSku.trim() || undefined,
          min_stock: npMinStock,
          pack_multiplier: npPack > 1 ? npPack : null,
          carton_multiplier: npCarton > 1 ? npCarton : null,
        }),
      });
      setProducts((prev) => [...prev, created]);
      // Open item popup with newly created product selected if not already open
      setModalCat(created.category || 'همه');
      setModalProductId(created.id);
      setModalBuy(0);
      setModalSell(0);
      setModalUnitValue('base:عدد');
      setModalUnitLabel('عدد');
      setModalUnitMult(1);
      setItemModalOpen(true);
      showToast(`محصول جدید «${created.name}» ثبت و انتخاب شد.`);
      setNewProdOpen(false);
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در ایجاد محصول', 'error');
    } finally {
      setNpSaving(false);
    }
  };

  const calcBaseQty = (r: PurchaseRowDraft) => r.input_qty * Math.max(1, r.unit_multiplier || 1);
  const grandTotal = rows.reduce((sum, r) => sum + calcBaseQty(r) * r.buy_price, 0);

  const submitPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rows.length === 0) {
      showToast('حداقل یک قلم کالا اضافه کنید.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        supplier_id: supplierId,
        supplier_name: selectedSupplier?.name || supplierName.trim(),
        supplier_invoice_no: supplierInvNo.trim(),
        purchase_date: purchaseDate,
        note: headerNote.trim(),
        items: rows.map((r) => ({
          product_id: r.product_id,
          qty: calcBaseQty(r),
          buy_price: r.buy_price,
          sell_price: r.sell_price,
          expiry_date: r.expiry_date,
          apply_price_to_all: r.apply_price_to_all,
          note: r.note.trim() || (r.unit_multiplier > 1 ? `${r.input_qty} ${r.unit_label}` : ''),
        })),
      };
      const created = await api<PurchaseInvoice>('/api/purchases', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast(`فاکتور خرید ${created.invoice_number} ثبت و سری‌های جدید ساخته شد.`);
      setSupplierId(null);
      setSupplierName('');
      setSupplierInvNo('');
      setHeaderNote('');
      setRows([]);
      await loadData();
      setTab('history');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleIncreaseSupplierCredit = async () => {
    if (!selectedSupplier) return;
    try {
      await api(`/api/suppliers/${selectedSupplier.id}`, {
        method: 'PUT',
        body: JSON.stringify({ credit_limit: incLimitVal }),
      });
      showToast(`سقف اعتبار «${selectedSupplier.name}» به ${formatToman(incLimitVal)} به‌روزرسانی شد.`);
      setIncModalOpen(false);
      await loadData();
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در افزایش اعتبار', 'error');
    }
  };

  const openDetail = async (id: number) => {
    try {
      const d = await api<PurchaseInvoice>(`/api/purchases/${id}`);
      setSelectedPurchase(d);
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const exportPurchasesCsv = () => {
    downloadCsvFile(
      'purchase-invoices.csv',
      ['شماره سند', 'تأمین‌کننده', 'شماره فاکتور فروشنده', 'تاریخ ورود شمسی', 'تعداد اقلام', 'نام کالاها', 'مبلغ کل تومان', 'یادداشت'],
      purchases.map((p) => [
        p.invoice_number,
        p.supplier_name,
        p.supplier_invoice_no,
        formatJalali(p.purchase_date, 'numeric'),
        p.item_count ?? 0,
        p.product_names ?? '',
        p.total_amount,
        p.note,
      ]),
    );
    showToast('خروجی اکسل فاکتورهای خرید دریافت شد.');
  };

  const exportSinglePurchaseCsv = (po: PurchaseInvoice) => {
    if (!po.items) return;
    downloadCsvFile(
      `purchase-${po.invoice_number}.csv`,
      ['شماره سند', 'نام کالا', 'شماره سری', 'بارکد', 'تعداد خرید', 'مرجوعی', 'قیمت خرید واحد', 'قیمت فروش واحد', 'جمع ردیف', 'تاریخ انقضا شمسی'],
      po.items.map((it) => [
        po.invoice_number,
        it.product_name,
        it.batch_number,
        it.batch_barcode,
        it.qty,
        it.returned_qty,
        it.buy_price,
        it.sell_price,
        it.line_total,
        it.expiry_date ? formatJalali(it.expiry_date, 'numeric') : '',
      ]),
    );
    showToast(`خروجی اکسل فاکتور ${po.invoice_number} دریافت شد.`);
  };

  const submitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnItem || !selectedPurchase) return;
    try {
      await api('/api/purchases/return-item', {
        method: 'POST',
        body: JSON.stringify({ purchase_item_id: returnItem.id, qty: retQty, reason: retReason.trim() }),
      });
      showToast('مرجوعی خرید با موفقیت ثبت شد.');
      setReturnItem(null);
      setRetReason('');
      await openDetail(selectedPurchase.id);
      loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const modalBaseQty = modalQty * Math.max(1, modalUnitMult || 1);
  const modalLineTotal = modalBaseQty * modalBuy;

  return (
    <>
      <div className="space-y-4">
        {/* Desktop Toolbar Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 dark:border-slate-700 pb-2.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTab('new')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded border transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'new'
                  ? 'brand-btn border-transparent'
                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              ثبت فاکتور خرید جدید
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded border transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'history'
                  ? 'brand-btn border-transparent'
                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              سابقهٔ فاکتورهای خرید ({formatNumberFa(purchases.length)})
            </button>
          </div>
          {tab === 'history' && purchases.length > 0 && (
            <button
              type="button"
              onClick={exportPurchasesCsv}
              className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              خروجی اکسل لیست خریدها
            </button>
          )}
        </div>

        {tab === 'new' ? (
          <form onSubmit={submitPurchase} className="space-y-4">
            {/* Header fields */}
            <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800 pb-2">
                مشخصات سند خرید از تأمین‌کننده
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    تأمین‌کننده ثبت‌شده
                  </label>
                  <select
                    value={supplierId ?? ''}
                    onChange={(e) => {
                      const id = e.target.value ? Number(e.target.value) : null;
                      setSupplierId(id);
                      const found = suppliers.find((s) => s.id === id);
                      if (found) setSupplierName(found.name);
                    }}
                    className="w-full h-9 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">تأمین‌کننده متفرقه / نام دستی</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {s.credit_limit > 0 ? ` (اعتبار: ${formatNumberFa(s.available_credit ?? 0)})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">نام تأمین‌کننده</label>
                  <input
                    value={supplierName}
                    onChange={(e) => {
                      setSupplierName(e.target.value);
                      if (selectedSupplier && e.target.value !== selectedSupplier.name) setSupplierId(null);
                    }}
                    placeholder="مثلاً: شرکت پخش آفتاب"
                    className="w-full h-9 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-900 dark:text-white focus:outline-none brand-ring"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    شماره فاکتور فروشنده
                  </label>
                  <input
                    dir="ltr"
                    value={supplierInvNo}
                    onChange={(e) => setSupplierInvNo(e.target.value)}
                    placeholder="اختیاری"
                    className="w-full h-9 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 text-xs font-mono text-left focus:outline-none brand-ring"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">تاریخ ورود (شمسی)</label>
                  <JalaliDatePicker value={purchaseDate} onChange={(iso) => setPurchaseDate(iso || todayIso())} />
                </div>
              </div>

              {selectedSupplier && selectedSupplier.credit_limit > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs tabular-nums">
                  <div className="flex flex-wrap items-center gap-4">
                    <span>
                      سقف اعتبار <strong>{selectedSupplier.name}</strong>: <strong>{formatToman(selectedSupplier.credit_limit)}</strong>
                    </span>
                    <span>
                      چک پرداختی در جریان: <strong className="text-amber-700 dark:text-amber-400">{formatToman(selectedSupplier.pending_cheques_total ?? 0)}</strong>
                    </span>
                    <span>
                      اعتبار آزاد:{' '}
                      <strong className={(selectedSupplier.available_credit ?? 0) <= 0 ? 'text-rose-600' : 'text-emerald-700 dark:text-emerald-400'}>
                        {formatToman(selectedSupplier.available_credit ?? 0)}
                      </strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIncLimitVal(selectedSupplier.credit_limit + 10_000_000);
                      setIncModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded brand-soft-bg px-2.5 py-1 text-xs font-semibold cursor-pointer"
                  >
                    <TrendingUp className="w-3.5 h-3.5" />
                    افزایش سقف اعتبار
                  </button>
                </div>
              )}

              <div>
                <input
                  value={headerNote}
                  onChange={(e) => setHeaderNote(e.target.value)}
                  placeholder="یادداشت فاکتور خرید (اختیاری)"
                  className="w-full h-8 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Draft Items Grid */}
            <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                  اقلام فاکتور خرید ({formatNumberFa(rows.length)} ردیف) — هر ردیف یک سری/بچ جدید می‌سازد
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openNewProductModal}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <PackagePlus className="w-3.5 h-3.5 brand-text" />
                    تعریف محصول جدید
                  </button>
                  <button
                    type="button"
                    onClick={openAddItemPopup}
                    className="brand-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    افزودن ردیف کالا
                  </button>
                </div>
              </div>

              {rows.length === 0 ? (
                <EmptyState
                  title="ردیفی اضافه نشده است"
                  description="برای انتخاب دسته‌بندی، کالا، واحد و وارد کردن قیمت خرید و انقضا، روی «افزودن ردیف کالا» کلیک کنید."
                  action={
                    <button
                      type="button"
                      onClick={openAddItemPopup}
                      className="brand-btn inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      افزودن ردیف کالا
                    </button>
                  }
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs border-collapse tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        <th className="py-2 px-3 w-10 text-center border-l border-slate-200 dark:border-slate-700">#</th>
                        <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">دسته‌بندی / کالا</th>
                        <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">واحد و مقدار</th>
                        <th className="py-2 px-3 text-center border-l border-slate-200 dark:border-slate-700">تعداد پایه</th>
                        <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">قیمت خرید واحد</th>
                        <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">قیمت فروش جدید</th>
                        <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">انقضا</th>
                        <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">جمع ردیف</th>
                        <th className="py-2 px-2 w-20 text-center">عملیات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {rows.map((r, idx) => {
                        const prod = products.find((p) => p.id === r.product_id);
                        const baseQty = calcBaseQty(r);
                        const lineTotal = baseQty * r.buy_price;
                        return (
                          <tr key={r.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="py-2 px-3 text-center text-slate-500 border-l border-slate-200 dark:border-slate-800">
                              {toPersianDigits(idx + 1)}
                            </td>
                            <td className="py-2 px-3 border-l border-slate-200 dark:border-slate-800">
                              <div className="font-semibold text-slate-900 dark:text-white">{prod?.name ?? 'کالای حذف‌شده'}</div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {prod?.category ?? '—'}
                                {r.apply_price_to_all && <span className="mr-2 brand-text font-medium">· اعمال قیمت روی بچ‌های قبلی</span>}
                                {r.note && <span className="mr-2">· {r.note}</span>}
                              </div>
                            </td>
                            <td className="py-2 px-3 border-l border-slate-200 dark:border-slate-800">
                              {formatNumberFa(r.input_qty)} {r.unit_label}
                              {r.unit_multiplier > 1 && (
                                <span className="text-[10px] text-slate-500 mr-1">(×{formatNumberFa(r.unit_multiplier)})</span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-center font-semibold border-l border-slate-200 dark:border-slate-800">
                              {formatNumberFa(baseQty)}
                            </td>
                            <td className="py-2 px-3 border-l border-slate-200 dark:border-slate-800">{formatToman(r.buy_price)}</td>
                            <td className="py-2 px-3 border-l border-slate-200 dark:border-slate-800">{formatToman(r.sell_price)}</td>
                            <td className="py-2 px-3 border-l border-slate-200 dark:border-slate-800">
                              {r.expiry_date ? formatJalali(r.expiry_date, 'numeric') : '—'}
                            </td>
                            <td className="py-2 px-3 font-bold text-slate-900 dark:text-white border-l border-slate-200 dark:border-slate-800">
                              {formatToman(lineTotal)}
                            </td>
                            <td className="py-2 px-2 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditRowPopup(r)}
                                aria-label="ویرایش ردیف"
                                className="p-1 rounded text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label="حذف ردیف"
                                onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}
                                className="p-1 rounded text-slate-400 hover:bg-rose-100 dark:hover:bg-rose-950/50 hover:text-rose-700 cursor-pointer mr-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-4 py-3">
                <div className="text-xs text-slate-700 dark:text-slate-300">
                  جمع کل فاکتور خرید:{' '}
                  <strong className="text-base text-slate-900 dark:text-white tabular-nums">{formatToman(grandTotal)}</strong>
                </div>
                <button
                  type="submit"
                  disabled={saving || rows.length === 0}
                  className="brand-btn px-5 py-2 rounded text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'در حال ثبت...' : 'ثبت نهایی فاکتور خرید و ساخت بچ‌ها'}
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            {/* Search & Date filter */}
            <div className="flex flex-wrap items-end gap-3 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
              <div className="flex-1 min-w-[220px]">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  جستجو (تأمین‌کننده، شماره فاکتور، نام کالا)
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={histSearch}
                    onChange={(e) => setHistSearch(e.target.value)}
                    placeholder="مثلاً: PO- یا نام کالا یا شرکت پخش..."
                    className="w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 pr-8 pl-2.5 text-xs text-slate-900 dark:text-white focus:outline-none brand-ring"
                  />
                </div>
              </div>
              <div className="w-40">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">از تاریخ</label>
                <JalaliDatePicker value={histFrom} onChange={setHistFrom} allowClear />
              </div>
              <div className="w-40">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">تا تاریخ</label>
                <JalaliDatePicker value={histTo} onChange={setHistTo} allowClear />
              </div>
            </div>

            <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
              {purchases.length === 0 ? (
                <EmptyState title="فاکتور خریدی یافت نشد" description="فیلتر جستجو را تغییر دهید یا فاکتور خرید جدیدی ثبت کنید." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs border-collapse tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        <th className="py-2.5 px-3 border-l border-slate-200 dark:border-slate-700">شماره سند</th>
                        <th className="py-2.5 px-3 border-l border-slate-200 dark:border-slate-700">تأمین‌کننده</th>
                        <th className="py-2.5 px-3 border-l border-slate-200 dark:border-slate-700">کالاهای خریداری‌شده</th>
                        <th className="py-2.5 px-3 border-l border-slate-200 dark:border-slate-700">تاریخ ورود</th>
                        <th className="py-2.5 px-3 text-center border-l border-slate-200 dark:border-slate-700">اقلام</th>
                        <th className="py-2.5 px-3 border-l border-slate-200 dark:border-slate-700">مبلغ کل</th>
                        <th className="py-2.5 px-3 text-left">عملیات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {purchases.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 dark:text-white border-l border-slate-200 dark:border-slate-800" dir="ltr">
                            {p.invoice_number}
                          </td>
                          <td className="py-2.5 px-3 border-l border-slate-200 dark:border-slate-800">
                            <div>{p.supplier_name || <span className="text-slate-400">ثبت‌نشده</span>}</div>
                            {p.supplier_invoice_no && (
                              <div className="font-mono text-[10px] text-slate-400" dir="ltr">
                                فاکتور فروشنده: {p.supplier_invoice_no}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 max-w-xs truncate border-l border-slate-200 dark:border-slate-800">
                            {p.product_names || '—'}
                          </td>
                          <td className="py-2.5 px-3 border-l border-slate-200 dark:border-slate-800">{formatJalali(p.purchase_date)}</td>
                          <td className="py-2.5 px-3 text-center border-l border-slate-200 dark:border-slate-800">{formatNumberFa(p.item_count ?? 0)}</td>
                          <td className="py-2.5 px-3 font-semibold border-l border-slate-200 dark:border-slate-800">{formatToman(p.total_amount)}</td>
                          <td className="py-2.5 px-3 text-left whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openDetail(p.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              مشاهده / چاپ / PDF
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* === POPUP: Add / Edit Purchase Item (Category -> Product -> Unit -> Details) === */}
      <Modal
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={editingRowKey ? 'ویرایش ردیف کالای خرید' : 'افزودن ردیف کالا به فاکتور خرید'}
        subtitle="ابتدا دسته‌بندی و محصول را انتخاب کنید، سپس واحد، مقدار، قیمت و تاریخ انقضا را وارد نمایید."
        maxWidthClass="max-w-4xl"
        zIndexClass="z-50"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <div className="text-xs text-slate-700 dark:text-slate-300 tabular-nums">
              {modalProduct ? (
                <>
                  مقدار پایه: <strong>{formatNumberFa(modalBaseQty)} عدد</strong> · جمع ردیف:{' '}
                  <strong className="brand-text">{formatToman(modalLineTotal)}</strong>
                </>
              ) : (
                <span className="text-slate-400">محصولی انتخاب نشده است</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="rounded border border-slate-300 dark:border-slate-600 px-3.5 py-1.5 text-xs font-medium cursor-pointer"
              >
                انصراف
              </button>
              {!editingRowKey && (
                <button
                  type="button"
                  onClick={() => confirmModalItem(true)}
                  className="rounded border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  تأیید و افزودن بعدی
                </button>
              )}
              <button
                type="button"
                onClick={() => confirmModalItem(false)}
                className="brand-btn inline-flex items-center gap-1 rounded px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {editingRowKey ? 'ذخیره تغییرات ردیف' : 'تأیید و افزودن به فاکتور'}
              </button>
            </div>
          </div>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Right pane: Category & Product picker */}
          <div className="lg:col-span-5 space-y-2.5 border border-slate-200 dark:border-slate-700 rounded-md p-2.5 bg-slate-50/70 dark:bg-slate-800/40">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-800 dark:text-slate-100">
                <Layers className="w-3.5 h-3.5 brand-text" />
                ۱. انتخاب دسته و کالا
              </span>
              <button
                type="button"
                onClick={openNewProductModal}
                className="inline-flex items-center gap-1 rounded brand-soft-bg px-2 py-1 text-[11px] font-semibold cursor-pointer"
              >
                <PackagePlus className="w-3 h-3" />
                محصول جدید
              </button>
            </div>

            {/* Category filter strip */}
            <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
              <button
                type="button"
                onClick={() => setModalCat('همه')}
                className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                  modalCat === 'همه'
                    ? 'brand-btn border-transparent'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300'
                }`}
              >
                همه ({formatNumberFa(products.length)})
              </button>
              {categoryNames.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setModalCat(cat)}
                  className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                    modalCat === cat
                      ? 'brand-btn border-transparent'
                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={modalSearch}
                onChange={(e) => setModalSearch(e.target.value)}
                placeholder="جستجوی نام یا کد کالا..."
                className="w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 pr-8 pl-2 text-xs focus:outline-none brand-ring"
              />
            </div>

            <div className="max-h-60 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900">
              {filteredModalProducts.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  کالایی در این دسته پیدا نشد.
                  <button type="button" onClick={openNewProductModal} className="block mx-auto mt-2 brand-text font-semibold underline cursor-pointer">
                    + ثبت محصول جدید
                  </button>
                </div>
              ) : (
                filteredModalProducts.map((p) => {
                  const selected = p.id === modalProductId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => selectProductInModal(p)}
                      className={`w-full text-right px-2.5 py-2 text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        selected ? 'brand-soft-bg font-bold' : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate">{p.name}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 font-normal">
                          {p.category} · {p.sku}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                        موجودی: {formatNumberFa(p.total_qty)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Left pane: Unit, Qty, Prices, Expiry, Note */}
          <div className="lg:col-span-7 space-y-3 text-xs">
            <div className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-3 py-2 flex items-center justify-between">
              <div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">کالای انتخاب‌شده</div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {modalProduct ? modalProduct.name : 'لطفاً از ستون کنار یک کالا انتخاب کنید'}
                </div>
              </div>
              {modalProduct && (
                <div className="text-left text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  <div>دسته: {modalProduct.category}</div>
                  <div>موجودی فعلی: {formatNumberFa(modalProduct.total_qty)} عدد</div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                    <Ruler className="w-3 h-3" />
                    واحد اندازه‌گیری ورود
                  </label>
                  <button
                    type="button"
                    onClick={() => setQuickUnitOpen((v) => !v)}
                    className="text-[10px] brand-text font-semibold cursor-pointer"
                  >
                    {quickUnitOpen ? 'بستن' : '+ واحد جدید'}
                  </button>
                </div>
                <select
                  value={modalUnitValue}
                  onChange={(e) => {
                    const opt = modalUnitOptions.find((o) => o.value === e.target.value);
                    if (opt) {
                      setModalUnitValue(opt.value);
                      setModalUnitMult(opt.multiplier);
                      const cleanName = opt.label.split('—')[0].split('(')[0].trim();
                      setModalUnitLabel(cleanName || 'عدد');
                    }
                  }}
                  className="w-full h-9 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 text-xs"
                >
                  {modalUnitOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                {quickUnitOpen && (
                  <div className="mt-2 p-2 rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 flex items-end gap-1.5">
                    <div className="flex-1">
                      <label className="block text-[10px] mb-0.5">نام واحد</label>
                      <input
                        value={quName}
                        onChange={(e) => setQuName(e.target.value)}
                        placeholder="مثلاً: کیسه"
                        className="w-full h-7 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 text-xs"
                      />
                    </div>
                    <div className="w-20">
                      <label className="block text-[10px] mb-0.5">ضریب به عدد</label>
                      <NumberInput value={quMult} min={1} onChange={setQuMult} className="w-full h-7 rounded border px-2 text-xs" />
                    </div>
                    <button
                      type="button"
                      disabled={quSaving}
                      onClick={handleQuickCreateUnit}
                      className="brand-btn h-7 px-2.5 rounded text-[11px] font-semibold cursor-pointer"
                    >
                      ثبت
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  مقدار ({modalUnitLabel}) *
                </label>
                <NumberInput value={modalQty} min={1} onChange={setModalQty} className="w-full h-9 rounded border px-2.5 text-sm font-semibold" />
                {modalUnitMult > 1 && (
                  <div className="text-[11px] brand-text mt-1 tabular-nums">
                    معادل {formatNumberFa(modalBaseQty)} عدد در انبار
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">قیمت خرید هر عدد (تومان) *</label>
                <NumberInput value={modalBuy} onChange={setModalBuy} className="w-full h-9 rounded border px-2.5 text-sm" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">قیمت فروش جدید هر عدد (تومان) *</label>
                <NumberInput value={modalSell} onChange={setModalSell} className="w-full h-9 rounded border px-2.5 text-sm" />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer bg-slate-50 dark:bg-slate-800/40 rounded border border-slate-200 dark:border-slate-700 px-3 py-2">
              <input
                type="checkbox"
                checked={modalApplyAll}
                onChange={(e) => setModalApplyAll(e.target.checked)}
                className="rounded border-slate-300"
              />
              اعمال قیمت فروش جدید روی تمامی بچ‌های قبلی این محصول
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">تاریخ انقضا (شمسی - اختیاری)</label>
                <JalaliDatePicker value={modalExpiry} onChange={setModalExpiry} placeholder="بدون انقضا" allowClear />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">یادداشت بچ (اختیاری)</label>
                <input
                  value={modalNote}
                  onChange={(e) => setModalNote(e.target.value)}
                  placeholder="مثلاً: سری تولید جدید"
                  className="w-full h-9 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      </Modal>

      {/* Inline New Product Modal */}
      <Modal
        open={newProdOpen}
        onClose={() => setNewProdOpen(false)}
        title="ثبت سریع محصول جدید"
        subtitle="پس از ذخیره، این محصول بلافاصله در پنجرهٔ افزودن ردیف انتخاب می‌شود."
        zIndexClass="z-[60]"
        footer={
          <>
            <button type="button" onClick={() => setNewProdOpen(false)} className="rounded border border-slate-300 dark:border-slate-600 px-4 py-1.5 text-xs">
              انصراف
            </button>
            <button
              type="button"
              disabled={npSaving}
              onClick={handleCreateProductInline}
              className="brand-btn rounded px-5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {npSaving ? 'در حال ثبت...' : 'ثبت و انتخاب کالا'}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">نام محصول *</label>
            <input
              autoFocus
              value={npName}
              onChange={(e) => setNpName(e.target.value)}
              placeholder="مثلاً: نوشابه کوکا ۱.۵ لیتری"
              className="w-full h-9 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-xs"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold">دسته‌بندی</label>
              <button type="button" onClick={() => setQuickCatOpen((v) => !v)} className="text-[10px] brand-text font-semibold cursor-pointer">
                {quickCatOpen ? 'بستن' : '+ دسته جدید'}
              </button>
            </div>
            <select
              value={npCategory}
              onChange={(e) => setNpCategory(e.target.value)}
              className="w-full h-9 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 text-xs"
            >
              {categoryNames.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
              {!categoryNames.includes(npCategory) && <option value={npCategory}>{npCategory}</option>}
            </select>
            {quickCatOpen && (
              <div className="mt-1.5 flex gap-1.5">
                <input
                  value={qcName}
                  onChange={(e) => setQcName(e.target.value)}
                  placeholder="نام دسته جدید"
                  className="flex-1 h-7 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 text-xs"
                />
                <button type="button" onClick={handleQuickCreateCategory} className="brand-btn h-7 px-2.5 rounded text-[11px] font-semibold cursor-pointer">
                  افزودن
                </button>
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">حداقل موجودی هشدار (کمبود موجودی) *</label>
            <NumberInput value={npMinStock} min={0} onChange={setNpMinStock} className="w-full h-9 rounded border px-3 text-xs" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">کد کالا / SKU (اختیاری)</label>
            <input
              value={npSku}
              onChange={(e) => setNpSku(e.target.value)}
              dir="ltr"
              className="w-full h-9 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-xs text-right"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold mb-1">تعداد در شل</label>
              <NumberInput value={npPack} min={0} onChange={setNpPack} className="w-full h-9 rounded border px-2.5 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">تعداد در کارتن</label>
              <NumberInput value={npCarton} min={0} onChange={setNpCarton} className="w-full h-9 rounded border px-2.5 text-xs" />
            </div>
          </div>
        </div>
      </Modal>

      {/* Quick Increase Supplier Credit Limit Modal */}
      <Modal
        open={incModalOpen}
        onClose={() => setIncModalOpen(false)}
        title="افزایش سقف اعتبار تأمین‌کننده"
        subtitle={selectedSupplier ? `${selectedSupplier.name} — سقف فعلی: ${formatToman(selectedSupplier.credit_limit)}` : ''}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button type="button" onClick={() => setIncModalOpen(false)} className="rounded border border-slate-300 dark:border-slate-600 px-4 py-1.5 text-xs">
              انصراف
            </button>
            <button type="button" onClick={handleIncreaseSupplierCredit} className="brand-btn rounded px-5 py-1.5 text-xs font-semibold cursor-pointer">
              ثبت سقف جدید
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">سقف اعتبار جدید (تومان)</label>
            <NumberInput value={incLimitVal} onChange={setIncLimitVal} className="w-full h-9 rounded border px-3 text-sm" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[10_000_000, 25_000_000, 50_000_000].map((inc) => (
              <button
                key={inc}
                type="button"
                onClick={() => setIncLimitVal((selectedSupplier?.credit_limit ?? 0) + inc)}
                className="rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-medium cursor-pointer"
              >
                + {formatToman(inc)}
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* Purchase detail, Print Center, Excel & Return modal */}
      <Modal
        open={Boolean(selectedPurchase) && !printOpen}
        onClose={() => setSelectedPurchase(null)}
        title={`جزئیات فاکتور خرید ${selectedPurchase?.invoice_number ?? ''}`}
        subtitle={
          selectedPurchase
            ? `${selectedPurchase.supplier_name || 'تأمین‌کننده نامشخص'} · تاریخ ${formatJalali(selectedPurchase.purchase_date)}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
        footer={
          selectedPurchase ? (
            <>
              <button
                type="button"
                onClick={() => exportSinglePurchaseCsv(selectedPurchase)}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-slate-600 px-3.5 py-1.5 text-xs font-medium cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                خروجی اکسل
              </button>
              <button
                type="button"
                onClick={() => setPrintOpen(true)}
                className="brand-btn inline-flex items-center gap-1.5 rounded px-4 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                چاپ و دانلود PDF
              </button>
            </>
          ) : undefined
        }
      >
        {selectedPurchase?.items && (
          <table className="w-full text-right text-xs border-collapse tabular-nums">
            <thead>
              <tr className="border-b border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <th className="py-2 px-2">کالا</th>
                <th className="py-2 px-2">سری / بارکد</th>
                <th className="py-2 px-2 text-center">خرید</th>
                <th className="py-2 px-2 text-center">مرجوعی</th>
                <th className="py-2 px-2 text-center">مانده</th>
                <th className="py-2 px-2">خرید واحد</th>
                <th className="py-2 px-2">فروش واحد</th>
                <th className="py-2 px-2 text-left">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {selectedPurchase.items.map((it) => {
                const maxRet = Math.min(it.qty - it.returned_qty, it.remaining_qty);
                return (
                  <tr key={it.id}>
                    <td className="py-2 px-2 font-medium text-slate-900 dark:text-white">{it.product_name}</td>
                    <td className="py-2 px-2">
                      <div>بچ {toPersianDigits(it.batch_number)}</div>
                      <div className="font-mono text-[10px] text-slate-400" dir="ltr">{it.batch_barcode}</div>
                    </td>
                    <td className="py-2 px-2 text-center">{formatNumberFa(it.qty)}</td>
                    <td className="py-2 px-2 text-center text-rose-700 dark:text-rose-400">{formatNumberFa(it.returned_qty)}</td>
                    <td className="py-2 px-2 text-center">{formatNumberFa(it.remaining_qty)}</td>
                    <td className="py-2 px-2">{formatToman(it.buy_price)}</td>
                    <td className="py-2 px-2">{formatToman(it.sell_price)}</td>
                    <td className="py-2 px-2 text-left">
                      {maxRet > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setReturnItem({ id: it.id, name: it.product_name, maxQty: maxRet });
                            setRetQty(1);
                            setRetReason('');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          مرجوعی
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Modal>

      {/* PrintCenterModal for Purchase Invoice (OS Printer Picker + PDF Download) */}
      {selectedPurchase && (
        <PrintCenterModal
          open={printOpen}
          onClose={() => setPrintOpen(false)}
          title={`فاکتور خرید ${selectedPurchase.invoice_number}`}
          filename={`purchase-${selectedPurchase.invoice_number}.pdf`}
          defaultPaper="a4"
        >
          <div className="p-6 text-slate-900 bg-white w-full max-w-[740px] mx-auto" dir="rtl">
            <div className="flex justify-between items-start border-b-2 border-slate-800 pb-4 mb-4">
              <div>
                <h1 className="text-xl font-bold">فاکتور خرید از تأمین‌کننده</h1>
                <div className="text-sm mt-1">
                  تأمین‌کننده: <strong>{selectedPurchase.supplier_name || 'نامشخص'}</strong>
                </div>
                {selectedPurchase.supplier_invoice_no && (
                  <div className="text-xs mt-0.5">شماره فاکتور فروشنده: {selectedPurchase.supplier_invoice_no}</div>
                )}
              </div>
              <div className="text-left text-sm tabular-nums">
                <div>
                  شماره سند: <strong dir="ltr">{selectedPurchase.invoice_number}</strong>
                </div>
                <div className="mt-1">تاریخ: {formatJalali(selectedPurchase.purchase_date, 'long')}</div>
              </div>
            </div>
            <table className="w-full text-right text-xs border-collapse tabular-nums">
              <thead>
                <tr className="border-b-2 border-slate-700 bg-slate-100">
                  <th className="py-2 px-2">#</th>
                  <th className="py-2 px-2">نام کالا</th>
                  <th className="py-2 px-2">سری / بارکد</th>
                  <th className="py-2 px-2 text-center">تعداد</th>
                  <th className="py-2 px-2">قیمت خرید واحد</th>
                  <th className="py-2 px-2">تاریخ انقضا</th>
                  <th className="py-2 px-2 text-left">جمع ردیف</th>
                </tr>
              </thead>
              <tbody>
                {(selectedPurchase.items ?? []).map((it, idx) => (
                  <tr key={it.id} className="border-b border-slate-300">
                    <td className="py-2 px-2">{toPersianDigits(idx + 1)}</td>
                    <td className="py-2 px-2 font-semibold">{it.product_name}</td>
                    <td className="py-2 px-2 font-mono">{it.batch_barcode}</td>
                    <td className="py-2 px-2 text-center">{formatNumberFa(it.qty)}</td>
                    <td className="py-2 px-2">{formatToman(it.buy_price)}</td>
                    <td className="py-2 px-2">{it.expiry_date ? formatJalali(it.expiry_date, 'numeric') : '—'}</td>
                    <td className="py-2 px-2 text-left font-bold">{formatToman(it.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-4 pt-3 border-t-2 border-slate-800 flex justify-between text-base font-bold tabular-nums">
              <span>جمع کل فاکتور خرید:</span>
              <span>{formatToman(selectedPurchase.total_amount)}</span>
            </div>
            {selectedPurchase.note && <div className="mt-3 text-xs text-slate-600">یادداشت: {selectedPurchase.note}</div>}
          </div>
        </PrintCenterModal>
      )}

      {/* Purchase Return Modal */}
      <Modal
        open={Boolean(returnItem)}
        onClose={() => setReturnItem(null)}
        title={`مرجوعی خرید: ${returnItem?.name ?? ''}`}
        maxWidthClass="max-w-md"
        zIndexClass="z-[60]"
        footer={
          <>
            <button type="button" onClick={() => setReturnItem(null)} className="px-4 py-1.5 rounded border border-slate-300 dark:border-slate-600 text-xs">
              انصراف
            </button>
            <button type="submit" form="ret-purchase-form" className="px-4 py-1.5 rounded bg-rose-700 text-xs text-white cursor-pointer">
              ثبت مرجوعی خرید
            </button>
          </>
        }
      >
        <form id="ret-purchase-form" onSubmit={submitReturn} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">
              تعداد مرجوعی (حداکثر {returnItem ? formatNumberFa(returnItem.maxQty) : '۰'})
            </label>
            <NumberInput value={retQty} onChange={setRetQty} min={1} className="w-full h-9 rounded border px-3 text-xs" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">دلیل مرجوعی *</label>
            <input
              required
              value={retReason}
              onChange={(e) => setRetReason(e.target.value)}
              placeholder="کالای معیوب یا عدم تطابق سفارش"
              className="w-full h-9 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-xs"
            />
          </div>
        </form>
      </Modal>
    </>
  );
}
