import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  Edit3,
  History,
  Plus,
  Search,
  Trash2,
  SlidersHorizontal,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../lib/api';
import { daysBetweenIso, formatJalali, formatNumberFa, formatToman, todayIso, toPersianDigits } from '../lib/jalali';
import type { Batch, CategoryRecord, ProductWithBatches, StockMovement, UnitDefinition } from '../types';
import { EmptyState, Modal, NumberInput, useToast } from '../components/UiPrimitives';
import { JalaliDatePicker } from '../components/JalaliDatePicker';

const MOVEMENT_LABELS: Record<string, string> = {
  purchase: 'خرید / ورود',
  sale: 'فروش',
  sale_return: 'مرجوعی فروش',
  sale_void: 'ابطال فاکتور',
  purchase_return: 'مرجوعی خرید',
  adjustment: 'تعدیل انبارگردانی',
  waste: 'ضایعات',
};

const INPUT_CLS =
  'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm brand-ring focus:outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500';

export function InventoryPage({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { showToast } = useToast();
  const [products, setProducts] = useState<ProductWithBatches[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [units, setUnits] = useState<UnitDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [showInactive, setShowInactive] = useState(false);

  // Product modal
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductWithBatches | null>(null);
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState('خواربار');
  const [pSku, setPSku] = useState('');
  const [pMinStock, setPMinStock] = useState(10);
  const [pPack, setPPack] = useState(0);
  const [pCarton, setPCarton] = useState(0);
  const [pActive, setPActive] = useState(true);
  const [pNote, setPNote] = useState('');
  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [quickCatName, setQuickCatName] = useState('');

  // Batch edit modal
  const [editingBatch, setEditingBatch] = useState<Batch | null>(null);
  const [bBuy, setBBuy] = useState(0);
  const [bSell, setBSell] = useState(0);
  const [bExpiry, setBExpiry] = useState<string | null>(null);
  const [bQty, setBQty] = useState(0);
  const [bNote, setBNote] = useState('');
  const [bReason, setBReason] = useState('');

  // Stock adjustment modal
  const [adjustBatch, setAdjustBatch] = useState<Batch | null>(null);
  const [adjQty, setAdjQty] = useState(0);
  const [adjReason, setAdjReason] = useState('');

  // Waste modal
  const [wasteBatch, setWasteBatch] = useState<Batch | null>(null);
  const [wQty, setWQty] = useState(1);
  const [wReason, setWReason] = useState('');

  // Kardex modal
  const [kardexBatch, setKardexBatch] = useState<Batch | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<ProductWithBatches | null>(null);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (showInactive) qs.set('includeInactive', 'true');
      if (search.trim()) qs.set('search', search.trim());
      const [data, cats, unitRows] = await Promise.all([
        api<ProductWithBatches[]>(`/api/products?${qs.toString()}`),
        api<CategoryRecord[]>('/api/categories/detailed?includeInactive=false').catch(() => []),
        api<UnitDefinition[]>('/api/units?includeInactive=false').catch(() => []),
      ]);
      setProducts(data);
      setCategories(cats);
      setUnits(unitRows);
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [search, showInactive, showToast]);

  useEffect(() => {
    const t = window.setTimeout(loadProducts, 150);
    return () => window.clearTimeout(t);
  }, [loadProducts]);

  const openNewProduct = () => {
    setEditingProduct(null);
    setPName('');
    setPCategory(categories[0]?.name || 'خواربار');
    setPSku('');
    setPMinStock(10);
    setPPack(0);
    setPCarton(0);
    setPActive(true);
    setPNote('');
    setQuickCatOpen(false);
    setQuickCatName('');
    setProdModalOpen(true);
  };

  const handleQuickCreateCategory = async () => {
    if (!quickCatName.trim()) return;
    try {
      const created = await api<CategoryRecord>('/api/categories', {
        method: 'POST',
        body: JSON.stringify({ name: quickCatName.trim() }),
      });
      setCategories((prev) => [...prev, created]);
      setPCategory(created.name);
      setQuickCatName('');
      setQuickCatOpen(false);
      showToast(`دسته‌بندی «${created.name}» ایجاد شد.`);
    } catch (err: any) {
      showToast(err?.message ?? 'خطا در ایجاد دسته‌بندی', 'error');
    }
  };

  const openEditProduct = (p: ProductWithBatches) => {
    setEditingProduct(p);
    setPName(p.name);
    setPCategory(p.category);
    setPSku(p.sku);
    setPMinStock(p.min_stock);
    setPPack(p.pack_multiplier ?? 0);
    setPCarton(p.carton_multiplier ?? 0);
    setPActive(Boolean(p.is_active));
    setPNote(p.note);
    setProdModalOpen(true);
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) {
      showToast('نام محصول الزامی است.', 'error');
      return;
    }
    try {
      const payload = {
        name: pName.trim(),
        category: pCategory.trim() || 'عمومی',
        sku: pSku.trim(),
        min_stock: pMinStock,
        pack_multiplier: pPack > 1 ? pPack : null,
        carton_multiplier: pCarton > 1 ? pCarton : null,
        is_active: pActive,
        note: pNote.trim(),
      };
      if (editingProduct) {
        await api(`/api/products/${editingProduct.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('اطلاعات محصول ویرایش شد.');
      } else {
        await api('/api/products', { method: 'POST', body: JSON.stringify(payload) });
        showToast('محصول جدید ثبت شد.');
      }
      setProdModalOpen(false);
      loadProducts();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const saveBatchEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBatch) return;
    try {
      await api(`/api/batches/${editingBatch.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          buy_price: bBuy,
          sell_price: bSell,
          expiry_date: bExpiry,
          remaining_qty: bQty,
          note: bNote,
          reason: bReason || 'ویرایش اطلاعات بچ',
        }),
      });
      showToast('اطلاعات سری (بچ) به‌روزرسانی شد.');
      setEditingBatch(null);
      loadProducts();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const saveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustBatch) return;
    if (!adjReason.trim()) {
      showToast('ثبت دلیل تعدیل موجودی الزامی است.', 'error');
      return;
    }
    try {
      await api(`/api/batches/${adjustBatch.id}/adjust`, {
        method: 'POST',
        body: JSON.stringify({ new_qty: adjQty, reason: adjReason.trim() }),
      });
      showToast('تعدیل موجودی و لاگ انبارگردانی ثبت شد.');
      setAdjustBatch(null);
      loadProducts();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const saveWaste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wasteBatch) return;
    if (!wReason.trim()) {
      showToast('ثبت دلیل ضایعات الزامی است.', 'error');
      return;
    }
    try {
      await api('/api/waste', {
        method: 'POST',
        body: JSON.stringify({ batch_id: wasteBatch.id, qty: wQty, reason: wReason.trim() }),
      });
      showToast('ضایعات ثبت و از موجودی بچ کسر شد.');
      setWasteBatch(null);
      loadProducts();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const openKardex = async (b: Batch) => {
    setKardexBatch(b);
    try {
      const rows = await api<StockMovement[]>(`/api/stock-movements?batchId=${b.id}`);
      setMovements(rows);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api(`/api/products/${deleteTarget.id}`, { method: 'DELETE' });
      showToast('محصول غیرفعال (حذف نرم) شد.');
      setDeleteTarget(null);
      loadProducts();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const today = todayIso();
  const totalValue = products.reduce((s, p) => s + p.inventory_value, 0);
  const totalQty = products.reduce((s, p) => s + p.total_qty, 0);
  const lowCount = products.filter((p) => p.is_active && p.total_qty <= p.min_stock).length;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 max-w-xl">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جست‌وجو با نام، کد کالا، دسته یا بارکد بچ..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 py-2 pr-9 pl-3 text-sm brand-ring focus:outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap shrink-0 cursor-pointer">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-600"
            />
            نمایش غیرفعال‌ها
          </label>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('purchases')}
            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            خرید / ورود کالا
          </button>
          <button
            type="button"
            onClick={openNewProduct}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg brand-btn text-sm font-medium transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            محصول جدید
          </button>
        </div>
      </div>

      {/* Summary line */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
        <span>
          تعداد کالاها: <strong className="text-slate-900 dark:text-slate-100 tabular-nums">{formatNumberFa(products.length)}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          جمع موجودی کل: <strong className="text-slate-900 dark:text-slate-100 tabular-nums">{formatNumberFa(totalQty)}</strong> عدد
        </span>
        <span aria-hidden="true">·</span>
        <span>
          ارزش انبار (به قیمت خرید):{' '}
          <strong className="text-slate-900 dark:text-slate-100 tabular-nums">{formatToman(totalValue)}</strong>
        </span>
        {lowCount > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-rose-700 dark:text-rose-400 font-semibold tabular-nums">
              کمبود موجودی: {formatNumberFa(lowCount)} کالا
            </span>
          </>
        )}
      </div>

      {/* Product rows with expandable batches */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">در حال بارگذاری موجودی انبار...</div>
        ) : products.length === 0 ? (
          <EmptyState
            title="محصولی یافت نشد"
            description="برای شروع، محصول جدید تعریف کنید یا عبارت جست‌وجو را تغییر دهید."
            action={
              <button type="button" onClick={openNewProduct} className="px-4 py-2 rounded-lg brand-btn text-sm font-medium">
                تعریف اولین محصول
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-right text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 pr-4 pl-2 w-10"></th>
                  <th className="py-3 px-3">نام محصول</th>
                  <th className="py-3 px-3">دسته‌بندی / کد</th>
                  <th className="py-3 px-3">ضرایب واحد</th>
                  <th className="py-3 px-3 text-center">موجودی / آستانه</th>
                  <th className="py-3 px-3">قیمت فروش</th>
                  <th className="py-3 px-3">نزدیک‌ترین انقضا</th>
                  <th className="py-3 pl-4 pr-2 text-left">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {products.map((p) => {
                  const isOpen = Boolean(expanded[p.id]);
                  const isLow = p.total_qty <= p.min_stock;
                  return (
                    <React.Fragment key={p.id}>
                      <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 pr-4 pl-2">
                          <button
                            type="button"
                            onClick={() => setExpanded((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                            aria-expanded={isOpen}
                            aria-label={`${isOpen ? 'بستن' : 'باز کردن'} سری‌های ${p.name}`}
                            className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400"
                          >
                            {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                          </button>
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            onClick={() => setExpanded((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                            className="font-semibold text-slate-900 dark:text-slate-100 hover:brand-text text-right"
                          >
                            {p.name}
                          </button>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {toPersianDigits(p.batches.length)} سری (بچ)
                            {p.has_multiple_prices && (
                              <>
                                <span className="mx-1.5" aria-hidden="true">·</span>
                                <span className="text-amber-700 dark:text-amber-400 font-medium">چند نرخی</span>
                              </>
                            )}
                            {!p.is_active && (
                              <>
                                <span className="mx-1.5" aria-hidden="true">·</span>
                                <span className="text-rose-700 dark:text-rose-400">غیرفعال</span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300">
                          <div>{p.category}</div>
                          <div className="font-mono text-slate-400 dark:text-slate-500 mt-0.5" dir="ltr">
                            {p.sku}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                          {!p.pack_multiplier && !p.carton_multiplier ? (
                            <span className="text-slate-400 dark:text-slate-500">فقط عدد</span>
                          ) : (
                            <div className="space-y-0.5">
                              {p.pack_multiplier && <div>شل = {formatNumberFa(p.pack_multiplier)} عدد</div>}
                              {p.carton_multiplier && <div>کارتن = {formatNumberFa(p.carton_multiplier)} عدد</div>}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center tabular-nums">
                          <span className={`font-bold text-base ${isLow ? 'text-rose-700 dark:text-rose-400' : 'text-slate-900 dark:text-slate-100'}`}>
                            {formatNumberFa(p.total_qty)}
                          </span>
                          <div className={`text-[11px] ${isLow ? 'text-rose-700 dark:text-rose-400 font-medium' : 'text-slate-400 dark:text-slate-500'}`}>
                            {isLow ? `کمبود · حداقل ${formatNumberFa(p.min_stock)}` : `حداقل: ${formatNumberFa(p.min_stock)}`}
                          </div>
                        </td>
                        <td className="py-3 px-3 tabular-nums text-xs">
                          {p.min_sell_price === null ? (
                            <span className="text-slate-400 dark:text-slate-500">—</span>
                          ) : p.min_sell_price === p.max_sell_price ? (
                            <span className="font-medium text-slate-800 dark:text-slate-200">{formatToman(p.min_sell_price)}</span>
                          ) : (
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {formatNumberFa(p.min_sell_price)} تا {formatToman(p.max_sell_price)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs tabular-nums">
                          {p.nearest_expiry ? (
                            (() => {
                              const dl = daysBetweenIso(today, p.nearest_expiry);
                              return (
                                <span
                                  className={
                                    dl < 0
                                      ? 'text-rose-700 dark:text-rose-400 font-semibold'
                                      : dl <= 30
                                      ? 'text-amber-700 dark:text-amber-400 font-medium'
                                      : 'text-slate-700 dark:text-slate-300'
                                  }
                                >
                                  {formatJalali(p.nearest_expiry)}
                                  {dl < 0 ? ' (منقضی)' : dl <= 30 ? ` (${toPersianDigits(dl)} روز)` : ''}
                                </span>
                              );
                            })()
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-3 pl-4 pr-2 text-left whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditProduct(p)}
                              aria-label={`ویرایش ${p.name}`}
                              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              aria-label={`حذف ${p.name}`}
                              className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-400"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isOpen && (
                        <tr className="bg-slate-50/80 dark:bg-slate-800/35">
                          <td colSpan={8} className="px-6 py-3">
                            {p.batches.length === 0 ? (
                              <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
                                هنوز خریدی برای این کالا ثبت نشده است. از بخش «خرید / ورود کالا» سری جدید ثبت کنید.
                              </div>
                            ) : (
                              <div className="overflow-x-auto">
                                <table className="w-full text-right text-xs">
                                  <thead>
                                    <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                                      <th className="py-2 pl-2">سری (بچ)</th>
                                      <th className="py-2 px-2">بارکد یکتا</th>
                                      <th className="py-2 px-2">قیمت خرید</th>
                                      <th className="py-2 px-2">قیمت فروش</th>
                                      <th className="py-2 px-2">تاریخ ورود</th>
                                      <th className="py-2 px-2">تاریخ انقضا</th>
                                      <th className="py-2 px-2 text-center">خرید / مانده</th>
                                      <th className="py-2 pr-2 text-left">عملیات سری</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-700/60">
                                    {p.batches.map((b) => {
                                      const dl = b.expiry_date ? daysBetweenIso(today, b.expiry_date) : null;
                                      return (
                                        <tr key={b.id} className="text-slate-700 dark:text-slate-300">
                                          <td className="py-2.5 pl-2 font-semibold tabular-nums">
                                            بچ {toPersianDigits(b.batch_number)}
                                          </td>
                                          <td className="py-2.5 px-2 font-mono text-[11px] text-slate-600 dark:text-slate-400" dir="ltr">
                                            {b.barcode}
                                          </td>
                                          <td className="py-2.5 px-2 tabular-nums">{formatToman(b.buy_price)}</td>
                                          <td className="py-2.5 px-2 tabular-nums font-medium text-slate-900 dark:text-slate-100">
                                            {formatToman(b.sell_price)}
                                          </td>
                                          <td className="py-2.5 px-2 tabular-nums">{formatJalali(b.entry_date)}</td>
                                          <td className="py-2.5 px-2 tabular-nums">
                                            {b.expiry_date ? (
                                              <span
                                                className={
                                                  dl !== null && dl < 0
                                                    ? 'text-rose-700 dark:text-rose-400 font-semibold'
                                                    : dl !== null && dl <= 30
                                                    ? 'text-amber-700 dark:text-amber-400 font-medium'
                                                    : ''
                                                }
                                              >
                                                {formatJalali(b.expiry_date)}
                                                {dl !== null && dl < 0 ? ' · منقضی' : ''}
                                              </span>
                                            ) : (
                                              '—'
                                            )}
                                          </td>
                                          <td className="py-2.5 px-2 text-center tabular-nums">
                                            <span className="text-slate-400 dark:text-slate-500">{formatNumberFa(b.initial_qty)} / </span>
                                            <strong
                                              className={
                                                b.remaining_qty === 0
                                                  ? 'text-slate-400 dark:text-slate-500'
                                                  : 'text-slate-900 dark:text-slate-100'
                                              }
                                            >
                                              {formatNumberFa(b.remaining_qty)}
                                            </strong>
                                          </td>
                                          <td className="py-2.5 pr-2 text-left whitespace-nowrap">
                                            <div className="inline-flex items-center gap-1.5">
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setEditingBatch(b);
                                                  setBBuy(b.buy_price);
                                                  setBSell(b.sell_price);
                                                  setBExpiry(b.expiry_date);
                                                  setBQty(b.remaining_qty);
                                                  setBNote(b.note);
                                                  setBReason('');
                                                }}
                                                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                                              >
                                                ویرایش
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setAdjustBatch(b);
                                                  setAdjQty(b.remaining_qty);
                                                  setAdjReason('');
                                                }}
                                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                                              >
                                                <SlidersHorizontal className="w-3 h-3" />
                                                تعدیل
                                              </button>
                                              {b.remaining_qty > 0 && (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setWasteBatch(b);
                                                    setWQty(1);
                                                    setWReason(dl !== null && dl < 0 ? 'تاریخ‌گذشته' : '');
                                                  }}
                                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-400"
                                                >
                                                  <AlertTriangle className="w-3 h-3" />
                                                  ضایعات
                                                </button>
                                              )}
                                              <button
                                                type="button"
                                                onClick={() => openKardex(b)}
                                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                                              >
                                                <History className="w-3 h-3" />
                                                کاردکس
                                              </button>
                                            </div>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Product Create / Edit Modal */}
      <Modal
        open={prodModalOpen}
        onClose={() => setProdModalOpen(false)}
        title={editingProduct ? 'ویرایش محصول' : 'تعریف محصول جدید'}
        subtitle="هر محصول فقط یک‌بار تعریف می‌شود و آستانهٔ هشدار کمبود موجودی برای همین کالا تعیین می‌گردد."
        footer={
          <>
            <button
              type="button"
              onClick={() => setProdModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              انصراف
            </button>
            <button type="submit" form="product-form" className="px-4 py-2 rounded-lg brand-btn text-sm font-medium">
              ذخیره محصول
            </button>
          </>
        }
      >
        <form id="product-form" onSubmit={saveProduct} className="space-y-4">
          <div>
            <label htmlFor="p-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              نام محصول *
            </label>
            <input
              id="p-name"
              required
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              placeholder="مثلاً: روغن آفتابگردان ۱ لیتری"
              className={INPUT_CLS}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="p-cat" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  دسته‌بندی
                </label>
                <button
                  type="button"
                  onClick={() => setQuickCatOpen((v) => !v)}
                  className="text-[11px] brand-text font-semibold cursor-pointer"
                >
                  {quickCatOpen ? 'بستن' : '+ دسته جدید'}
                </button>
              </div>
              <select
                id="p-cat"
                value={pCategory}
                onChange={(e) => setPCategory(e.target.value)}
                className={INPUT_CLS}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
                {!categories.some((c) => c.name === pCategory) && (
                  <option value={pCategory}>{pCategory}</option>
                )}
              </select>
              {quickCatOpen && (
                <div className="mt-1.5 flex gap-1.5">
                  <input
                    value={quickCatName}
                    onChange={(e) => setQuickCatName(e.target.value)}
                    placeholder="نام دسته جدید"
                    className="flex-1 h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleQuickCreateCategory}
                    className="brand-btn h-8 px-2.5 rounded text-xs font-semibold cursor-pointer"
                  >
                    افزودن
                  </button>
                </div>
              )}
            </div>
            <div>
              <label htmlFor="p-sku" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                کد کالا (SKU)
              </label>
              <input
                id="p-sku"
                dir="ltr"
                value={pSku}
                onChange={(e) => setPSku(e.target.value)}
                placeholder="خودکار"
                className={`${INPUT_CLS} font-mono text-left`}
              />
            </div>
          </div>

          <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 p-3">
            <label htmlFor="p-min" className="block text-xs font-semibold text-amber-900 dark:text-amber-300 mb-1">
              حداقل موجودی هشدار کمبود (تعداد) *
            </label>
            <NumberInput id="p-min" value={pMinStock} onChange={setPMinStock} className={INPUT_CLS} />
            <p className="text-[11px] text-amber-800/90 dark:text-amber-300/80 mt-1">
              اگر مجموع موجودی بچ‌های این کالا به این عدد یا کمتر برسد، در داشبورد و انبار هشدار کمبود نمایش داده می‌شود.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="p-pack" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                تعداد در شل (اختیاری)
              </label>
              <NumberInput id="p-pack" value={pPack} onChange={setPPack} placeholder="مثلاً ۶" className={INPUT_CLS} />
            </div>
            <div>
              <label htmlFor="p-carton" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                تعداد در کارتن (اختیاری)
              </label>
              <NumberInput id="p-carton" value={pCarton} onChange={setPCarton} placeholder="مثلاً ۱۲" className={INPUT_CLS} />
            </div>
          </div>
          {units.length > 0 && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
              <span className="truncate">
                واحدهای فعال سیستم: {units.map((u) => u.name).slice(0, 6).join('، ')}
                {units.length > 6 ? ' ...' : ''}
              </span>
              <button
                type="button"
                onClick={() => {
                  setProdModalOpen(false);
                  onNavigate('units');
                }}
                className="brand-text font-semibold whitespace-nowrap cursor-pointer"
              >
                مدیریت واحدها
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <input
              id="p-active"
              type="checkbox"
              checked={pActive}
              onChange={(e) => setPActive(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-600"
            />
            <label htmlFor="p-active" className="text-sm text-slate-700 dark:text-slate-300">
              محصول فعال و قابل فروش در صندوق
            </label>
          </div>
          <div>
            <label htmlFor="p-note" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              یادداشت
            </label>
            <textarea id="p-note" rows={2} value={pNote} onChange={(e) => setPNote(e.target.value)} className={INPUT_CLS} />
          </div>
        </form>
      </Modal>

      {/* Edit Batch Modal */}
      <Modal
        open={Boolean(editingBatch)}
        onClose={() => setEditingBatch(null)}
        title={`ویرایش بچ ${editingBatch ? toPersianDigits(editingBatch.batch_number) : ''}`}
        subtitle={editingBatch ? `${editingBatch.product_name ?? ''} · بارکد ${editingBatch.barcode}` : undefined}
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditingBatch(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-700 dark:text-slate-200"
            >
              انصراف
            </button>
            <button type="submit" form="batch-edit-form" className="px-4 py-2 rounded-lg brand-btn text-sm font-medium">
              ذخیره تغییرات
            </button>
          </>
        }
      >
        <form id="batch-edit-form" onSubmit={saveBatchEdit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">قیمت خرید (تومان)</label>
              <NumberInput value={bBuy} onChange={setBBuy} className={INPUT_CLS} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">قیمت فروش (تومان)</label>
              <NumberInput value={bSell} onChange={setBSell} className={INPUT_CLS} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">تاریخ انقضا (شمسی)</label>
              <JalaliDatePicker value={bExpiry} onChange={setBExpiry} allowClear />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">موجودی باقی‌مانده (عدد)</label>
              <NumberInput value={bQty} onChange={setBQty} className={INPUT_CLS} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">دلیل تغییر (برای لاگ کاردکس)</label>
            <input value={bReason} onChange={(e) => setBReason(e.target.value)} placeholder="اصلاح قیمت یا شمارش انبار" className={INPUT_CLS} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">یادداشت بچ</label>
            <input value={bNote} onChange={(e) => setBNote(e.target.value)} className={INPUT_CLS} />
          </div>
        </form>
      </Modal>

      {/* Adjust Stock Modal */}
      <Modal
        open={Boolean(adjustBatch)}
        onClose={() => setAdjustBatch(null)}
        title="تعدیل موجودی (انبارگردانی)"
        subtitle={
          adjustBatch
            ? `${adjustBatch.product_name ?? ''} · بچ ${toPersianDigits(adjustBatch.batch_number)} · موجودی فعلی: ${formatNumberFa(adjustBatch.remaining_qty)}`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAdjustBatch(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200"
            >
              انصراف
            </button>
            <button type="submit" form="adjust-form" className="px-4 py-2 rounded-lg brand-btn text-sm font-medium">
              ثبت تعدیل
            </button>
          </>
        }
      >
        <form id="adjust-form" onSubmit={saveAdjustment} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">موجودی واقعی شمارش‌شده (عدد)</label>
            <NumberInput value={adjQty} onChange={setAdjQty} className={INPUT_CLS} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">دلیل تعدیل *</label>
            <input
              required
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="مثلاً: اختلاف شمارش انبارگردانی پایان ماه"
              className={INPUT_CLS}
            />
          </div>
        </form>
      </Modal>

      {/* Waste Modal */}
      <Modal
        open={Boolean(wasteBatch)}
        onClose={() => setWasteBatch(null)}
        title="ثبت ضایعات کالا"
        subtitle={
          wasteBatch
            ? `${wasteBatch.product_name ?? ''} · بچ ${toPersianDigits(wasteBatch.batch_number)} · قیمت خرید هر عدد: ${formatToman(wasteBatch.buy_price)}`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setWasteBatch(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200"
            >
              انصراف
            </button>
            <button type="submit" form="waste-form" className="px-4 py-2 rounded-lg bg-rose-700 text-sm font-medium text-white hover:bg-rose-800">
              ثبت ضایعات
            </button>
          </>
        }
      >
        <form id="waste-form" onSubmit={saveWaste} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              تعداد ضایعات (حداکثر {wasteBatch ? formatNumberFa(wasteBatch.remaining_qty) : '۰'} عدد)
            </label>
            <NumberInput value={wQty} onChange={setWQty} min={1} className={INPUT_CLS} />
            {wasteBatch && (
              <p className="text-xs text-rose-700 dark:text-rose-400 mt-1 tabular-nums">
                زیان مالی قابل ثبت در سود خالص: {formatToman(wQty * wasteBatch.buy_price)}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">دلیل ضایعات *</label>
            <input
              required
              value={wReason}
              onChange={(e) => setWReason(e.target.value)}
              placeholder="تاریخ‌گذشته، آسیب در حمل‌ونقل، ..."
              className={INPUT_CLS}
            />
          </div>
        </form>
      </Modal>

      {/* Kardex Modal */}
      <Modal
        open={Boolean(kardexBatch)}
        onClose={() => setKardexBatch(null)}
        title={`کاردکس گردش بچ ${kardexBatch ? toPersianDigits(kardexBatch.batch_number) : ''}`}
        subtitle={kardexBatch ? `${kardexBatch.product_name ?? ''} · بارکد ${kardexBatch.barcode}` : undefined}
        maxWidthClass="max-w-2xl"
      >
        {movements.length === 0 ? (
          <div className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">گردشی ثبت نشده است.</div>
        ) : (
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                <th className="py-2 px-2">نوع حرکت</th>
                <th className="py-2 px-2 text-center">تغییر</th>
                <th className="py-2 px-2 text-center">مانده پس از حرکت</th>
                <th className="py-2 px-2">تاریخ</th>
                <th className="py-2 px-2">شرح / دلیل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {movements.map((m) => (
                <tr key={m.id}>
                  <td className="py-2 px-2 font-medium text-slate-800 dark:text-slate-200">{MOVEMENT_LABELS[m.type] ?? m.type}</td>
                  <td
                    className={`py-2 px-2 text-center font-bold tabular-nums ${
                      m.qty_change > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                    }`}
                    dir="ltr"
                  >
                    {m.qty_change > 0 ? `+${formatNumberFa(m.qty_change)}` : formatNumberFa(m.qty_change)}
                  </td>
                  <td className="py-2 px-2 text-center tabular-nums font-medium">{formatNumberFa(m.qty_after)}</td>
                  <td className="py-2 px-2 tabular-nums text-slate-600 dark:text-slate-400">{formatJalali(m.created_at)}</td>
                  <td className="py-2 px-2 text-slate-600 dark:text-slate-400">{m.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Modal>

      {/* Soft Delete Confirm */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="غیرفعال کردن محصول"
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200"
            >
              انصراف
            </button>
            <button type="button" onClick={confirmDelete} className="px-4 py-2 rounded-lg bg-rose-700 text-sm font-medium text-white">
              بله، غیرفعال شود
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          آیا مطمئن هستید که می‌خواهید محصول <strong>«{deleteTarget?.name}»</strong> را حذف نرم کنید؟ تاریخچهٔ فاکتورها و
          گزارش‌های قبلی کاملاً حفظ می‌شوند.
        </p>
      </Modal>
    </div>
  );
}
