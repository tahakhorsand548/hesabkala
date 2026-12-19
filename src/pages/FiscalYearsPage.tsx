import React, { useCallback, useEffect, useState } from 'react';
import { CalendarRange, CheckCircle2, Lock, Plus, Unlock } from 'lucide-react';
import { api } from '../lib/api';
import { formatJalali, formatNumberFa, formatToman, todayIso } from '../lib/jalali';
import type { FiscalYear } from '../types';
import { Modal, NumberInput, useToast } from '../components/UiPrimitives';
import { JalaliDatePicker } from '../components/JalaliDatePicker';

const INPUT_CLS =
  'w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-900 dark:text-slate-100 brand-ring focus:outline-none';

export function FiscalYearsPage({ onChanged }: { onChanged?: () => void }) {
  const { showToast } = useToast();
  const [years, setYears] = useState<FiscalYear[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState(todayIso());
  const [openingCash, setOpeningCash] = useState(0);
  const [openingInv, setOpeningInv] = useState(0);
  const [setActive, setSetActive] = useState(true);
  const [note, setNote] = useState('');

  const [summaryModal, setSummaryModal] = useState<FiscalYear | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setYears(await api<FiscalYear[]>('/api/fiscal-years'));
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/fiscal-years', {
        method: 'POST',
        body: JSON.stringify({
          title,
          start_date: startDate,
          end_date: endDate,
          opening_cash: openingCash,
          opening_inventory_value: openingInv,
          set_active: setActive,
          note,
        }),
      });
      showToast('سال مالی جدید ایجاد شد.');
      setCreateOpen(false);
      setTitle('');
      setNote('');
      load();
      onChanged?.();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const activate = async (id: number) => {
    try {
      await api(`/api/fiscal-years/${id}/activate`, { method: 'POST' });
      showToast('سال مالی فعال تغییر کرد.');
      load();
      onChanged?.();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const closeYear = async (id: number) => {
    try {
      const updated = await api<FiscalYear>(`/api/fiscal-years/${id}/close`, { method: 'POST' });
      showToast('سال مالی با ثبت تراز اختتامیه بسته شد.');
      setSummaryModal(updated);
      load();
      onChanged?.();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const reopenYear = async (id: number) => {
    try {
      await api(`/api/fiscal-years/${id}/reopen`, { method: 'POST' });
      showToast('سال مالی مجدداً بازگشایی شد.');
      load();
      onChanged?.();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const parseSummary = (json: string): Record<string, any> | null => {
    try {
      const obj = JSON.parse(json || '{}');
      return Object.keys(obj).length ? obj : null;
    } catch {
      return null;
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md px-3 py-2">
        <div className="flex items-center gap-2 text-xs">
          <CalendarRange className="w-4 h-4 brand-text" />
          <span className="font-bold text-slate-900 dark:text-slate-100">مدیریت سال‌های مالی</span>
          <span className="text-slate-400">|</span>
          <span className="text-slate-500 dark:text-slate-400">تعریف دوره، فعال‌سازی و بستن حساب‌ها</span>
        </div>
        <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded brand-btn text-xs font-semibold cursor-pointer">
          <Plus className="w-3.5 h-3.5" />
          سال مالی جدید
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden">
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-500">در حال بارگذاری...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/80 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">عنوان دوره</th>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">شروع تا پایان (شمسی)</th>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">افتتاحیه صندوق</th>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">افتتاحیه انبار</th>
                  <th className="py-2 px-3 text-center border-l border-slate-200 dark:border-slate-700">وضعیت</th>
                  <th className="py-2 px-3 text-left">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {years.map((fy) => {
                  const summary = parseSummary(fy.closed_summary_json);
                  return (
                    <tr key={fy.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-slate-100 border-l border-slate-100 dark:border-slate-800">
                        {fy.title}
                        {fy.is_active === 1 && (
                          <span className="mr-2 px-1.5 py-0.5 rounded brand-soft-bg text-[10px] font-semibold">فعال</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums border-l border-slate-100 dark:border-slate-800">
                        {formatJalali(fy.start_date, 'numeric')} تا {formatJalali(fy.end_date, 'numeric')}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums border-l border-slate-100 dark:border-slate-800">{formatToman(fy.opening_cash)}</td>
                      <td className="py-2.5 px-3 tabular-nums border-l border-slate-100 dark:border-slate-800">{formatToman(fy.opening_inventory_value)}</td>
                      <td className="py-2.5 px-3 text-center border-l border-slate-100 dark:border-slate-800">
                        {fy.is_closed ? (
                          <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400 font-semibold">
                            <Lock className="w-3 h-3" /> بسته‌شده
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                            <CheckCircle2 className="w-3 h-3" /> باز
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-left whitespace-nowrap space-x-1 space-x-reverse">
                        {!fy.is_active && (
                          <button
                            type="button"
                            onClick={() => activate(fy.id)}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            فعال کردن
                          </button>
                        )}
                        {summary && (
                          <button
                            type="button"
                            onClick={() => setSummaryModal(fy)}
                            className="px-2 py-1 rounded brand-soft-bg text-[11px] font-semibold"
                          >
                            تراز اختتامیه
                          </button>
                        )}
                        {!fy.is_closed ? (
                          <button
                            type="button"
                            onClick={() => closeYear(fy.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 text-[11px] hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          >
                            <Lock className="w-3 h-3" /> بستن سال
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => reopenYear(fy.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-600 text-[11px]"
                          >
                            <Unlock className="w-3 h-3" /> بازگشایی
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Fiscal Year Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="ایجاد سال مالی جدید"
        maxWidthClass="max-w-md"
        footer={
          <>
            <button type="button" onClick={() => setCreateOpen(false)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs">
              انصراف
            </button>
            <button type="submit" form="fy-form" className="px-4 py-1.5 rounded brand-btn text-xs font-semibold">
              ایجاد سال مالی
            </button>
          </>
        }
      >
        <form id="fy-form" onSubmit={create} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">عنوان سال مالی *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً: سال مالی ۱۴۰۶" className={INPUT_CLS} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">تاریخ شروع (شمسی)</label>
              <JalaliDatePicker value={startDate} onChange={(iso) => setStartDate(iso || todayIso())} />
            </div>
            <div>
              <label className="block font-medium mb-1">تاریخ پایان (شمسی)</label>
              <JalaliDatePicker value={endDate} onChange={(iso) => setEndDate(iso || todayIso())} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">موجودی افتتاحیه نقدی (تومان)</label>
              <NumberInput value={openingCash} onChange={setOpeningCash} className={INPUT_CLS} />
            </div>
            <div>
              <label className="block font-medium mb-1">ارزش افتتاحیه انبار (تومان)</label>
              <NumberInput value={openingInv} onChange={setOpeningInv} className={INPUT_CLS} />
            </div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={setActive} onChange={(e) => setSetActive(e.target.checked)} />
            بلافاصله به‌عنوان سال مالی فعال انتخاب شود
          </label>
          <div>
            <label className="block font-medium mb-1">یادداشت</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} className={INPUT_CLS} />
          </div>
        </form>
      </Modal>

      {/* Closing Summary Modal */}
      <Modal
        open={Boolean(summaryModal)}
        onClose={() => setSummaryModal(null)}
        title={`تراز اختتامیه — ${summaryModal?.title ?? ''}`}
        maxWidthClass="max-w-md"
      >
        {summaryModal &&
          (() => {
            const s = parseSummary(summaryModal.closed_summary_json);
            if (!s) return <div className="text-xs text-slate-500">اطلاعات اختتامیه ثبت نشده است.</div>;
            return (
              <div className="space-y-2 text-xs tabular-nums">
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span>فروش کل ({formatNumberFa(s.invoice_count ?? 0)} فاکتور)</span>
                  <strong>{formatToman(s.total_sales ?? 0)}</strong>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span>مجموع خرید کالا</span>
                  <strong>{formatToman(s.total_purchases ?? 0)}</strong>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span>بهای تمام‌شده کالای فروش‌رفته</span>
                  <strong className="text-rose-700 dark:text-rose-400">{formatToman(s.total_cost ?? 0)}</strong>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span>زیان ضایعات</span>
                  <strong className="text-rose-700 dark:text-rose-400">{formatToman(s.total_waste ?? 0)}</strong>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span>هزینه‌های جاری</span>
                  <strong className="text-rose-700 dark:text-rose-400">{formatToman(s.total_expenses ?? 0)}</strong>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span>سایر درآمدها</span>
                  <strong className="text-emerald-700 dark:text-emerald-400">{formatToman(s.total_other_income ?? 0)}</strong>
                </div>
                <div className="flex justify-between py-2 px-2 rounded brand-soft-bg font-bold text-sm">
                  <span>سود خالص دوره</span>
                  <span>{formatToman(s.net_profit ?? 0)}</span>
                </div>
                <div className="flex justify-between py-1.5 text-slate-600 dark:text-slate-400">
                  <span>ارزش موجودی انبار در زمان بستن</span>
                  <strong>{formatToman(s.closing_inventory_value ?? 0)}</strong>
                </div>
              </div>
            );
          })()}
      </Modal>
    </div>
  );
}
