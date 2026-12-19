import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Plus, Save, Eye } from 'lucide-react';
import { api } from '../lib/api';
import { formatJalali, formatNumberFa, formatToman, todayIso, toPersianDigits } from '../lib/jalali';
import type { CategoryRecord, StocktakeSession } from '../types';
import { EmptyState, Modal, NumberInput, useToast } from '../components/UiPrimitives';
import { JalaliDatePicker } from '../components/JalaliDatePicker';

const INPUT_CLS =
  'w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-900 dark:text-slate-100 brand-ring focus:outline-none';

export function StocktakesPage() {
  const { showToast } = useToast();
  const [sessions, setSessions] = useState<StocktakeSession[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [activeSession, setActiveSession] = useState<StocktakeSession | null>(null);
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [saving, setSaving] = useState(false);

  const [newOpen, setNewOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([
        api<StocktakeSession[]>('/api/stocktakes'),
        api<CategoryRecord[]>('/api/categories/detailed'),
      ]);
      setSessions(s);
      setCategories(c);
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openSession = async (id: number) => {
    try {
      const s = await api<StocktakeSession>(`/api/stocktakes/${id}`);
      setActiveSession(s);
      const map: Record<number, number> = {};
      (s.items ?? []).forEach((it) => {
        map[it.id] = it.counted_qty;
      });
      setCounts(map);
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const createSession = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api<StocktakeSession>('/api/stocktakes', {
        method: 'POST',
        body: JSON.stringify({ title, category_filter: catFilter, stocktake_date: date, note }),
      });
      showToast('سند انبارگردانی ایجاد شد.');
      setNewOpen(false);
      setTitle('');
      setNote('');
      load();
      openSession(created.id);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const saveCounts = async () => {
    if (!activeSession) return;
    setSaving(true);
    try {
      const payload = (activeSession.items ?? []).map((it) => ({
        item_id: it.id,
        counted_qty: counts[it.id] ?? it.counted_qty,
      }));
      const updated = await api<StocktakeSession>(`/api/stocktakes/${activeSession.id}/counts`, {
        method: 'PUT',
        body: JSON.stringify({ counts: payload }),
      });
      setActiveSession(updated);
      showToast('شمارش‌ها ذخیره شد.');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const applyAdjustments = async () => {
    if (!activeSession) return;
    setSaving(true);
    try {
      await api(`/api/stocktakes/${activeSession.id}/counts`, {
        method: 'PUT',
        body: JSON.stringify({
          counts: (activeSession.items ?? []).map((it) => ({
            item_id: it.id,
            counted_qty: counts[it.id] ?? it.counted_qty,
          })),
        }),
      });
      const updated = await api<StocktakeSession>(`/api/stocktakes/${activeSession.id}/apply`, { method: 'POST' });
      setActiveSession(updated);
      showToast('مغایرت‌های انبارگردانی با موفقیت در انبار و کاردکس اعمال شد.');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md px-3 py-2">
        <div className="flex items-center gap-2 text-xs">
          <ClipboardCheck className="w-4 h-4 brand-text" />
          <span className="font-bold text-slate-900 dark:text-slate-100">انبارگردانی و تعدیل رسمی موجودی</span>
        </div>
        <button type="button" onClick={() => setNewOpen(true)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded brand-btn text-xs font-semibold cursor-pointer">
          <Plus className="w-3.5 h-3.5" /> شروع انبارگردانی جدید
        </button>
      </div>

      {activeSession ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden space-y-0">
          <div className="px-3 py-2 bg-slate-100/80 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <strong className="text-slate-900 dark:text-white">{activeSession.title}</strong>
              <span className="mx-2 text-slate-400">·</span>
              <span className="font-mono text-[11px]" dir="ltr">{activeSession.code}</span>
              <span className="mx-2 text-slate-400">·</span>
              <span className={activeSession.status === 'applied' ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-amber-700 dark:text-amber-400 font-bold'}>
                {activeSession.status === 'applied' ? 'اعمال‌شده در انبار' : 'پیش‌نویس در حال شمارش'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => setActiveSession(null)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600 text-xs">
                بازگشت به لیست
              </button>
              {activeSession.status === 'draft' && (
                <>
                  <button type="button" disabled={saving} onClick={saveCounts} className="inline-flex items-center gap-1 px-3 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold cursor-pointer">
                    <Save className="w-3.5 h-3.5" /> ذخیره شمارش
                  </button>
                  <button type="button" disabled={saving} onClick={applyAdjustments} className="inline-flex items-center gap-1 px-3 py-1 rounded brand-btn text-xs font-semibold cursor-pointer">
                    <CheckCircle2 className="w-3.5 h-3.5" /> تأیید و اعمال تعدیل انبار
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="overflow-x-auto max-h-[65vh] overflow-y-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">محصول / بچ</th>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">دسته</th>
                  <th className="py-2 px-3 text-center border-l border-slate-200 dark:border-slate-700">موجودی سیستم</th>
                  <th className="py-2 px-3 text-center border-l border-slate-200 dark:border-slate-700 w-32">شمارش واقعی</th>
                  <th className="py-2 px-3 text-center border-l border-slate-200 dark:border-slate-700">مغایرت تعدادی</th>
                  <th className="py-2 px-3 text-left">ارزش مغایرت (خرید)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(activeSession.items ?? []).map((it) => {
                  const counted = counts[it.id] ?? it.counted_qty;
                  const diff = counted - it.system_qty;
                  const diffVal = diff * it.buy_price;
                  return (
                    <tr key={it.id} className={diff !== 0 ? 'bg-amber-50/40 dark:bg-amber-950/15' : ''}>
                      <td className="py-2 px-3 border-l border-slate-100 dark:border-slate-800">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{it.product_name}</div>
                        <div className="text-[10px] text-slate-400 tabular-nums">بچ {toPersianDigits(it.batch_number)} · {it.batch_barcode}</div>
                      </td>
                      <td className="py-2 px-3 border-l border-slate-100 dark:border-slate-800">{it.category}</td>
                      <td className="py-2 px-3 text-center tabular-nums font-semibold border-l border-slate-100 dark:border-slate-800">
                        {formatNumberFa(it.system_qty)}
                      </td>
                      <td className="py-1.5 px-2 border-l border-slate-100 dark:border-slate-800">
                        {activeSession.status === 'draft' ? (
                          <NumberInput
                            value={counted}
                            onChange={(v) => setCounts((prev) => ({ ...prev, [it.id]: v }))}
                            className="w-full h-7 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 text-center text-xs font-bold tabular-nums"
                          />
                        ) : (
                          <div className="text-center font-bold tabular-nums">{formatNumberFa(counted)}</div>
                        )}
                      </td>
                      <td className={`py-2 px-3 text-center tabular-nums font-bold border-l border-slate-100 dark:border-slate-800 ${diff > 0 ? 'text-emerald-700 dark:text-emerald-400' : diff < 0 ? 'text-rose-700 dark:text-rose-400' : 'text-slate-400'}`} dir="ltr">
                        {diff > 0 ? `+${formatNumberFa(diff)}` : formatNumberFa(diff)}
                      </td>
                      <td className={`py-2 px-3 text-left tabular-nums font-semibold ${diffVal > 0 ? 'text-emerald-700 dark:text-emerald-400' : diffVal < 0 ? 'text-rose-700 dark:text-rose-400' : 'text-slate-400'}`}>
                        {diffVal === 0 ? '—' : formatToman(diffVal)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden">
          {sessions.length === 0 ? (
            <EmptyState title="سند انبارگردانی ثبت نشده" description="با دکمه بالا یک جلسه انبارگردانی جدید برای کل انبار یا یک دسته‌بندی خاص ایجاد کنید." />
          ) : (
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/80 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">شماره سند</th>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">عنوان</th>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">دامنه</th>
                  <th className="py-2 px-3 text-center border-l border-slate-200 dark:border-slate-700">تعداد بچ</th>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">ارزش مغایرت</th>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">تاریخ</th>
                  <th className="py-2 px-3 text-center border-l border-slate-200 dark:border-slate-700">وضعیت</th>
                  <th className="py-2 px-3 text-left">باز کردن</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-3 font-mono text-[11px] border-l border-slate-100 dark:border-slate-800" dir="ltr">{s.code}</td>
                    <td className="py-2 px-3 font-bold border-l border-slate-100 dark:border-slate-800">{s.title}</td>
                    <td className="py-2 px-3 border-l border-slate-100 dark:border-slate-800">{s.category_filter || 'کل انبار'}</td>
                    <td className="py-2 px-3 text-center tabular-nums border-l border-slate-100 dark:border-slate-800">{formatNumberFa(s.items_count)}</td>
                    <td className={`py-2 px-3 tabular-nums font-bold border-l border-slate-100 dark:border-slate-800 ${s.total_discrepancy_value < 0 ? 'text-rose-700 dark:text-rose-400' : s.total_discrepancy_value > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}`}>
                      {s.total_discrepancy_value === 0 ? 'بدون مغایرت' : formatToman(s.total_discrepancy_value)}
                    </td>
                    <td className="py-2 px-3 tabular-nums border-l border-slate-100 dark:border-slate-800">{formatJalali(s.stocktake_date, 'numeric')}</td>
                    <td className="py-2 px-3 text-center border-l border-slate-100 dark:border-slate-800">
                      <span className={s.status === 'applied' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-amber-700 dark:text-amber-400 font-semibold'}>
                        {s.status === 'applied' ? 'اعمال‌شده' : 'پیش‌نویس'}
                      </span>
                    </td>
                    <td className="py-1.5 px-3 text-left">
                      <button type="button" onClick={() => openSession(s.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800">
                        <Eye className="w-3 h-3" /> مشاهده / شمارش
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <Modal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="شروع سند انبارگردانی جدید"
        maxWidthClass="max-w-md"
        footer={
          <>
            <button type="button" onClick={() => setNewOpen(false)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs">انصراف</button>
            <button type="submit" form="stk-form" className="px-4 py-1.5 rounded brand-btn text-xs font-semibold">ایجاد سند</button>
          </>
        }
      >
        <form id="stk-form" onSubmit={createSession} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">عنوان انبارگردانی *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً: انبارگردانی پایان آذر ۱۴۰۵" className={INPUT_CLS} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">دامنه (دسته‌بندی)</label>
              <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className={INPUT_CLS}>
                <option value="">کل انبار (همه دسته‌ها)</option>
                {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">تاریخ</label>
              <JalaliDatePicker value={date} onChange={(iso) => setDate(iso || todayIso())} />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">توضیحات</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} className={INPUT_CLS} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
