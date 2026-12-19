import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Edit3, FolderPlus, Layers, PackagePlus, Search, Trash2, Check } from 'lucide-react';
import { api } from '../lib/api';
import { formatNumberFa } from '../lib/jalali';
import type { CategoryRecord, ProductWithBatches } from '../types';
import { EmptyState, Modal, useToast } from '../components/UiPrimitives';

const PRESET_COLORS = ['#0F766E', '#0369A1', '#B45309', '#BE123C', '#6D28D9', '#047857', '#4338CA', '#334155'];
const INPUT_CLS =
  'w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-900 dark:text-slate-100 brand-ring focus:outline-none';

export function CategoriesPage() {
  const { showToast } = useToast();
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [products, setProducts] = useState<ProductWithBatches[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Create / edit category modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryRecord | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [color, setColor] = useState('#0F766E');
  const [desc, setDesc] = useState('');

  // Assign products modal
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignSearch, setAssignSearch] = useState('');
  const [pickedProductIds, setPickedProductIds] = useState<number[]>([]);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<CategoryRecord | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cats, prods] = await Promise.all([
        api<CategoryRecord[]>('/api/categories/detailed'),
        api<ProductWithBatches[]>('/api/products?includeInactive=true'),
      ]);
      setCategories(cats);
      setProducts(prods);
      setSelectedId((prev) => {
        if (prev && cats.some((c) => c.id === prev)) return prev;
        return cats[0]?.id ?? null;
      });
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedId) ?? null,
    [categories, selectedId],
  );

  const productsInCategory = useMemo(() => {
    if (!selectedCategory) return [];
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (p.category !== selectedCategory.name) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    });
  }, [products, selectedCategory, search]);

  const assignableProducts = useMemo(() => {
    if (!selectedCategory) return [];
    const q = assignSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (p.category === selectedCategory.name) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategory, assignSearch]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCode(`CAT-${String(categories.length + 1).padStart(2, '0')}`);
    setColor(PRESET_COLORS[categories.length % PRESET_COLORS.length]);
    setDesc('');
    setModalOpen(true);
  };

  const openEdit = (cat: CategoryRecord) => {
    setEditing(cat);
    setName(cat.name);
    setCode(cat.code);
    setColor(cat.color || '#0F766E');
    setDesc(cat.description);
    setModalOpen(true);
  };

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api(`/api/categories/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({ name, code, color, description: desc }),
        });
        showToast('دسته‌بندی ویرایش شد.');
      } else {
        const created = await api<CategoryRecord>('/api/categories', {
          method: 'POST',
          body: JSON.stringify({ name, code, color, description: desc }),
        });
        setSelectedId(created.id);
        showToast('دسته‌بندی جدید ایجاد شد.');
      }
      setModalOpen(false);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api(`/api/categories/${deleteTarget.id}`, { method: 'DELETE' });
      showToast('دسته‌بندی حذف شد.');
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const submitAssign = async () => {
    if (!selectedCategory || pickedProductIds.length === 0) return;
    try {
      await api(`/api/categories/${selectedCategory.id}/assign-products`, {
        method: 'POST',
        body: JSON.stringify({ product_ids: pickedProductIds }),
      });
      showToast(`${formatNumberFa(pickedProductIds.length)} محصول به دسته «${selectedCategory.name}» منتقل شد.`);
      setAssignOpen(false);
      setPickedProductIds([]);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const quickMoveProduct = async (productId: number, targetCategoryId: number) => {
    try {
      await api(`/api/categories/${targetCategoryId}/assign-products`, {
        method: 'POST',
        body: JSON.stringify({ product_ids: [productId] }),
      });
      showToast('دسته‌بندی محصول تغییر کرد.');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-3">
      {/* Compact Desktop Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md px-3 py-2">
        <div className="flex items-center gap-2 text-xs">
          <Layers className="w-4 h-4 brand-text" />
          <span className="font-bold text-slate-900 dark:text-slate-100">مدیریت دسته‌بندی کالاها</span>
          <span className="text-slate-400">|</span>
          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
            {formatNumberFa(categories.length)} دسته · {formatNumberFa(products.length)} محصول
          </span>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded brand-btn text-xs font-semibold cursor-pointer"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          دسته‌بندی جدید
        </button>
      </div>

      {/* Split Desktop Pane */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Right pane: Category tree/list */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden flex flex-col">
          <div className="px-3 py-2 bg-slate-100/80 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300">
            فهرست دسته‌بندی‌ها
          </div>
          {loading ? (
            <div className="p-6 text-center text-xs text-slate-500">در حال بارگذاری...</div>
          ) : categories.length === 0 ? (
            <EmptyState title="دسته‌ای ثبت نشده" description="اولین دسته‌بندی را ایجاد کنید." />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[68vh] overflow-y-auto">
              {categories.map((cat) => {
                const active = cat.id === selectedId;
                return (
                  <div
                    key={cat.id}
                    onClick={() => setSelectedId(cat.id)}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 cursor-pointer transition-colors ${
                      active
                        ? 'brand-soft-bg'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 border border-black/10"
                        style={{ backgroundColor: cat.color || '#0F766E' }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{cat.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatNumberFa(cat.product_count)} کالا · موجودی: {formatNumberFa(cat.total_qty)}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => openEdit(cat)}
                        aria-label={`ویرایش ${cat.name}`}
                        className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-500"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(cat)}
                        aria-label={`حذف ${cat.name}`}
                        className="p-1 rounded hover:bg-rose-100 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Left pane: Products inside selected category */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden flex flex-col">
          <div className="px-3 py-2 bg-slate-100/80 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
              {selectedCategory ? (
                <>
                  <span
                    className="w-2.5 h-2.5 rounded-sm"
                    style={{ backgroundColor: selectedCategory.color || '#0F766E' }}
                  />
                  <span>کالاهای دسته «{selectedCategory.name}»</span>
                  {selectedCategory.code && (
                    <span className="font-mono text-[10px] text-slate-400" dir="ltr">
                      {selectedCategory.code}
                    </span>
                  )}
                </>
              ) : (
                <span>یک دسته‌بندی انتخاب کنید</span>
              )}
            </div>
            {selectedCategory && (
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="فیلتر کالا..."
                    className="h-7 w-44 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 pr-7 pl-2 text-[11px]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAssignSearch('');
                    setPickedProductIds([]);
                    setAssignOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 h-7 rounded brand-btn text-[11px] font-semibold cursor-pointer"
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  افزودن محصول به این دسته
                </button>
              </div>
            )}
          </div>

          {!selectedCategory ? (
            <EmptyState title="دسته‌بندی انتخاب نشده" description="از ستون سمت راست یک دسته را انتخاب کنید." />
          ) : productsInCategory.length === 0 ? (
            <EmptyState
              title="کالایی در این دسته‌بندی نیست"
              description="با دکمه «افزودن محصول به این دسته» کالاهای موجود را به این دسته منتقل کنید."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                    <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">نام محصول</th>
                    <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">کد کالا</th>
                    <th className="py-2 px-3 text-center border-l border-slate-200 dark:border-slate-700">موجودی کل</th>
                    <th className="py-2 px-3">انتقال سریع به دسته دیگر</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {productsInCategory.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100 border-l border-slate-100 dark:border-slate-800">
                        {p.name}
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-500 border-l border-slate-100 dark:border-slate-800" dir="ltr">
                        {p.sku}
                      </td>
                      <td className="py-2 px-3 text-center tabular-nums font-bold border-l border-slate-100 dark:border-slate-800">
                        {formatNumberFa(p.total_qty)}
                      </td>
                      <td className="py-1.5 px-3">
                        <select
                          value={selectedCategory.id}
                          onChange={(e) => {
                            const tid = Number(e.target.value);
                            if (tid && tid !== selectedCategory.id) quickMoveProduct(p.id, tid);
                          }}
                          className="h-7 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 text-[11px]"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Create/Edit Category Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'ویرایش دسته‌بندی' : 'ایجاد دسته‌بندی جدید'}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs">
              انصراف
            </button>
            <button type="submit" form="cat-form" className="px-4 py-1.5 rounded brand-btn text-xs font-semibold">
              ذخیره
            </button>
          </>
        }
      >
        <form id="cat-form" onSubmit={saveCategory} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">نام دسته‌بندی *</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً: خشکبار، آرایشی، بهداشتی..." className={INPUT_CLS} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">کد دسته (اختیاری)</label>
              <input dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} className={`${INPUT_CLS} font-mono text-left`} />
            </div>
            <div>
              <label className="block font-medium mb-1">رنگ برچسب</label>
              <div className="flex items-center gap-1 pt-1">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-5 h-5 rounded-sm border ${color === c ? 'ring-2 ring-offset-1 ring-slate-800 dark:ring-white' : 'border-black/15'}`}
                    style={{ backgroundColor: c }}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">توضیحات</label>
            <textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} className="w-full rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 p-2 text-xs" />
          </div>
        </form>
      </Modal>

      {/* Assign Products Modal */}
      <Modal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title={`افزودن محصول به دسته «${selectedCategory?.name ?? ''}»`}
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button type="button" onClick={() => setAssignOpen(false)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs">
              انصراف
            </button>
            <button
              type="button"
              disabled={pickedProductIds.length === 0}
              onClick={submitAssign}
              className="px-4 py-1.5 rounded brand-btn text-xs font-semibold disabled:opacity-50"
            >
              انتقال ({formatNumberFa(pickedProductIds.length)} کالا)
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <input
            value={assignSearch}
            onChange={(e) => setAssignSearch(e.target.value)}
            placeholder="جست‌وجوی نام کالا، کد یا دسته فعلی..."
            className={INPUT_CLS}
          />
          <div className="border border-slate-200 dark:border-slate-700 rounded max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {assignableProducts.length === 0 ? (
              <div className="p-6 text-center text-slate-400">همه محصولات در این دسته قرار دارند یا نتیجه‌ای یافت نشد.</div>
            ) : (
              assignableProducts.map((p) => {
                const checked = pickedProductIds.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer ${
                      checked ? 'brand-soft-bg' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setPickedProductIds((prev) =>
                            prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id],
                          )
                        }
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">{p.name}</div>
                        <div className="text-[10px] text-slate-500">دسته فعلی: {p.category}</div>
                      </div>
                    </div>
                    {checked && <Check className="w-3.5 h-3.5 brand-text shrink-0" />}
                  </label>
                );
              })
            )}
          </div>
        </div>
      </Modal>

      {/* Delete Confirm */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="حذف دسته‌بندی"
        maxWidthClass="max-w-sm"
        footer={
          <>
            <button type="button" onClick={() => setDeleteTarget(null)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs">
              انصراف
            </button>
            <button type="button" onClick={confirmDelete} className="px-4 py-1.5 rounded bg-rose-700 text-white text-xs font-semibold">
              حذف
            </button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          آیا دسته‌بندی <strong>«{deleteTarget?.name}»</strong> حذف شود؟ اگر محصولی به این دسته متصل باشد، ابتدا باید
          منتقل شود.
        </p>
      </Modal>
    </div>
  );
}
