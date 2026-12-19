import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, FileSpreadsheet, Printer, Search, Trash2, SlidersHorizontal } from 'lucide-react';
import { api, downloadCsvFile } from '../lib/api';
import { daysBetweenIso, formatJalali, formatNumberFa, formatToman, todayIso, toPersianDigits } from '../lib/jalali';
import type { Batch } from '../types';
import { Modal, NumberInput, printWithPageCss, useToast } from '../components/UiPrimitives';

type ExpiryFilter = 'all' | 'expired' | '30' | '60' | '90';

export function ExpiryAlertsPage() {
  const { showToast } = useToast();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<ExpiryFilter>('90');
  const [search, setSearch] = useState('');

  // Quick waste modal
  const [wasteTarget, setWasteTarget] = useState<Batch | null>(null);
  const [wasteQty, setWasteQty] = useState(1);
  const [wasteReason, setWasteReason] = useState('تاریخ انقضا گذشته / نزدیک به انقضا');

  // Quick adjust modal
  const [adjTarget, setAdjTarget] = useState<Batch | null>(null);
  const [adjQty, setAdjQty] = useState(0);
  const [adjReason, setAdjReason] = useState('بازبینی انبار تاریخ انقضا');

  const load = async () => {
    setLoading(true);
    try {
      const list = await api<Batch[]>('/api/batches?onlyInStock=true');
      setBatches(list.filter((b) => Boolean(b.expiry_date)));
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در دریافت لیست انقضا', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const enriched = useMemo(() => {
    const today = todayIso();
    return batches
      .map((b) => {
        const daysLeft = b.expiry_date ? daysBetweenIso(today, b.expiry_date) : 9999;
        return { ...b, daysLeft, costValue: b.remaining_qty * b.buy_price };
      })
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [batches]);

  const counts = useMemo(() => {
    return {
      expired: enriched.filter((b) => b.daysLeft < 0).length,
      d30: enriched.filter((b) => b.daysLeft >= 0 && b.daysLeft <= 30).length,
      d60: enriched.filter((b) => b.daysLeft >= 0 && b.daysLeft <= 60).length,
      d90: enriched.filter((b) => b.daysLeft >= 0 && b.daysLeft <= 90).length,
    };
  }, [enriched]);

  const filtered = useMemo(() => {
    return enriched.filter((b) => {
      if (filter === 'expired' && b.daysLeft >= 0) return false;
      if (filter === '30' && b.daysLeft > 30) return false;
      if (filter === '60' && b.daysLeft > 60) return false;
      if (filter === '90' && b.daysLeft > 90) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${b.product_name ?? ''} ${b.barcode} ${b.category ?? ''} ${b.product_sku ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enriched, filter, search]);

  const totalAtRiskValue = useMemo(() => filtered.reduce((s, b) => s + b.costValue, 0), [filtered]);
  const totalAtRiskQty = useMemo(() => filtered.reduce((s, b) => s + b.remaining_qty, 0), [filtered]);

  const submitWaste = async () => {
    if (!wasteTarget) return;
    try {
      await api('/api/waste', {
        method: 'POST',
        body: JSON.stringify({
          batch_id: wasteTarget.id,
          qty: wasteQty,
          reason: wasteReason.trim() || 'ضایعات انقضا',
        }),
      });
      showToast('ضایعات با موفقیت ثبت شد.');
      setWasteTarget(null);
      await load();
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در ثبت ضایعات', 'error');
    }
  };

  const submitAdjust = async () => {
    if (!adjTarget) return;
    try {
      await api(`/api/batches/${adjTarget.id}/adjust`, {
        method: 'POST',
        body: JSON.stringify({ new_qty: adjQty, reason: adjReason.trim() || 'تعدیل موجودی' }),
      });
      showToast('موجودی سری به‌روزرسانی شد.');
      setAdjTarget(null);
      await load();
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در تعدیل موجودی', 'error');
    }
  };

  const exportCsv = () => {
    downloadCsvFile(
      'expiry-alerts.csv',
      ['محصول', 'دسته‌بندی', 'شماره سری', 'بارکد', 'تاریخ انقضا شمسی', 'روز مانده', 'موجودی', 'قیمت خرید', 'ارزش کل خرید'],
      filtered.map((b) => [
        b.product_name,
        b.category,
        b.batch_number,
        b.barcode,
        b.expiry_date ? formatJalali(b.expiry_date, 'numeric') : '',
        b.daysLeft,
        b.remaining_qty,
        b.buy_price,
        b.costValue,
      ]),
    );
    showToast('گزارش اکسل تاریخ انقضا دریافت شد.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarClock className="w-5 h-5 brand-text" />
            <span>هشدار انقضای کالاها</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            پایش کامل سری‌های منقضی‌شده و نزدیک به انقضا، ارزش ریالی در معرض خطر و ثبت سریع ضایعات
          </p>
        </div>
        <div className="no-print flex items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> خروجی اکسل
          </button>
          <button
            type="button"
            onClick={() => printWithPageCss('@page { size: A4 landscape; margin: 10mm; }')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> چاپ لیست
          </button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 p-4">
          <div className="text-xs text-rose-700 dark:text-rose-300 font-medium">منقضی‌شده</div>
          <div className="text-2xl font-bold text-rose-800 dark:text-rose-200 mt-1 tabular-nums">
            {toPersianDigits(counts.expired)} <span className="text-xs font-normal">سری</span>
          </div>
        </div>
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-4">
          <div className="text-xs text-amber-800 dark:text-amber-300 font-medium">تا ۳۰ روز آینده</div>
          <div className="text-2xl font-bold text-amber-900 dark:text-amber-200 mt-1 tabular-nums">
            {toPersianDigits(counts.d30)} <span className="text-xs font-normal">سری</span>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">مجموع موجودی فیلترشده</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatNumberFa(totalAtRiskQty)} <span className="text-xs font-normal text-slate-500">عدد</span>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">ارزش در معرض خطر (قیمت خرید)</div>
          <div className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatToman(totalAtRiskValue)}
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-sm">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'expired', label: `منقضی‌شده (${toPersianDigits(counts.expired)})` },
            { id: '30', label: `تا ۳۰ روز (${toPersianDigits(counts.d30)})` },
            { id: '60', label: `تا ۶۰ روز (${toPersianDigits(counts.d60)})` },
            { id: '90', label: `تا ۹۰ روز (${toPersianDigits(counts.d90)})` },
            { id: 'all', label: `همه دارای انقضا (${toPersianDigits(enriched.length)})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id as ExpiryFilter)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                filter === f.id
                  ? 'brand-btn shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجو در کالا، بارکد یا دسته..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pr-9 pl-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none brand-ring"
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right tabular-nums">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-semibold">محصول / سری</th>
                <th className="py-3 px-3 font-semibold">دسته‌بندی</th>
                <th className="py-3 px-3 font-semibold">تاریخ انقضا</th>
                <th className="py-3 px-3 font-semibold text-center">وضعیت زمانی</th>
                <th className="py-3 px-3 font-semibold text-center">موجودی</th>
                <th className="py-3 px-3 font-semibold">ارزش (خرید)</th>
                <th className="no-print py-3 px-4 font-semibold text-left">اقدام سریع</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    در حال بارگذاری...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    هیچ کالایی در این بازه انقضا قرار ندارد.
                  </td>
                </tr>
              ) : (
                filtered.map((b) => {
                  const isExpired = b.daysLeft < 0;
                  const isUrgent = b.daysLeft >= 0 && b.daysLeft <= 15;
                  return (
                    <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{b.product_name}</div>
                        <div className="text-xs text-slate-500 font-mono">
                          سری {toPersianDigits(b.batch_number)} · {b.barcode}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300">{b.category}</td>
                      <td className="py-3 px-3 font-medium">
                        {b.expiry_date ? formatJalali(b.expiry_date, 'numeric') : '—'}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {isExpired ? (
                          <span className="inline-flex rounded-md bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 px-2.5 py-0.5 text-xs font-semibold">
                            {toPersianDigits(Math.abs(b.daysLeft))} روز گذشته
                          </span>
                        ) : isUrgent ? (
                          <span className="inline-flex rounded-md bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 px-2.5 py-0.5 text-xs font-semibold">
                            {toPersianDigits(b.daysLeft)} روز مانده
                          </span>
                        ) : (
                          <span className="inline-flex rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2.5 py-0.5 text-xs font-medium">
                            {toPersianDigits(b.daysLeft)} روز مانده
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center font-semibold">{formatNumberFa(b.remaining_qty)}</td>
                      <td className="py-3 px-3 font-medium">{formatToman(b.costValue)}</td>
                      <td className="no-print py-3 px-4 text-left whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setWasteTarget(b);
                            setWasteQty(b.remaining_qty);
                            setWasteReason(isExpired ? 'منقضی‌شده' : 'خروج به دلیل نزدیک شدن به انقضا');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 px-2.5 py-1.5 text-xs font-medium hover:bg-rose-100 dark:hover:bg-rose-900/60 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> ضایعات
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAdjTarget(b);
                            setAdjQty(b.remaining_qty);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer mr-1.5"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" /> تعدیل
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Waste Modal */}
      <Modal
        open={Boolean(wasteTarget)}
        onClose={() => setWasteTarget(null)}
        title="ثبت ضایعات انقضا"
        subtitle={wasteTarget ? `${wasteTarget.product_name} — سری ${toPersianDigits(wasteTarget.batch_number)}` : ''}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setWasteTarget(null)}
              className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs font-medium"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={submitWaste}
              className="rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              ثبت قطعی ضایعات
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">تعداد ضایعات (حداکثر {formatNumberFa(wasteTarget?.remaining_qty ?? 0)})</label>
            <NumberInput
              value={wasteQty}
              min={1}
              onChange={(v) => setWasteQty(Math.min(wasteTarget?.remaining_qty ?? v, v))}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">دلیل ثبت ضایعات</label>
            <input
              type="text"
              value={wasteReason}
              onChange={(e) => setWasteReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>
          {wasteTarget && (
            <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-800 dark:text-rose-200 tabular-nums">
              زیان محاسبه‌شده (به قیمت خرید): <strong>{formatToman(wasteQty * wasteTarget.buy_price)}</strong>
            </div>
          )}
        </div>
      </Modal>

      {/* Quick Adjust Modal */}
      <Modal
        open={Boolean(adjTarget)}
        onClose={() => setAdjTarget(null)}
        title="تعدیل سریع موجودی سری"
        subtitle={adjTarget ? `${adjTarget.product_name} — سری ${toPersianDigits(adjTarget.batch_number)}` : ''}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAdjTarget(null)}
              className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs font-medium"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={submitAdjust}
              className="brand-btn rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              ذخیره تعدیل
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">موجودی جدید (تعداد)</label>
            <NumberInput value={adjQty} min={0} onChange={setAdjQty} className="w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">دلیل تعدیل</label>
            <input
              type="text"
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
