import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Printer,
  TrendingUp,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  type DatePreset,
  daysBetweenIso,
  formatCustomerDisplay,
  formatJalali,
  formatNumberFa,
  formatToman,
  getJalaliRangePreset,
  todayIso,
  toPersianDigits,
} from '../lib/jalali';
import type { Cheque, ChequeStatus, DashboardData } from '../types';
import { JalaliDatePicker } from '../components/JalaliDatePicker';
import { useToast } from '../components/UiPrimitives';

const PRESETS: Array<{ id: DatePreset; label: string }> = [
  { id: 'today', label: 'امروز' },
  { id: 'this_week', label: 'این هفته' },
  { id: 'this_month', label: 'این ماه شمسی' },
  { id: 'prev_month', label: 'ماه قبل' },
  { id: 'custom', label: 'دلخواه' },
];

type TopSortMode = 'profit' | 'sales' | 'qty';

export function DashboardPage({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { showToast } = useToast();
  const [preset, setPreset] = useState<DatePreset>('this_month');
  const initial = getJalaliRangePreset('this_month');
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [topSort, setTopSort] = useState<TopSortMode>('sales');
  const [chequeTab, setChequeTab] = useState<'received' | 'paid'>('received');
  const [busyChequeId, setBusyChequeId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await api<DashboardData>(
        `/api/dashboard?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      );
      setData(d);
      setChequeTab((prev) => {
        if (prev === 'received' && d.due_cheques.received.length === 0 && d.due_cheques.paid.length > 0) {
          return 'paid';
        }
        return prev;
      });
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [from, to, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const applyPreset = (p: DatePreset) => {
    setPreset(p);
    if (p !== 'custom') {
      const r = getJalaliRangePreset(p);
      setFrom(r.from);
      setTo(r.to);
    }
  };

  const handleChequeAction = async (ch: Cheque, status: ChequeStatus) => {
    setBusyChequeId(ch.id);
    try {
      await api(`/api/cheques/${ch.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(
        status === 'cleared'
          ? `چک شماره ${ch.cheque_number} به عنوان «پاس شده» ثبت شد.`
          : `چک شماره ${ch.cheque_number} به عنوان «برگشت خورده» ثبت شد.`,
      );
      await load();
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در تغییر وضعیت چک', 'error');
    } finally {
      setBusyChequeId(null);
    }
  };

  const topProducts = useMemo(() => {
    if (!data) return [];
    const copy = [...data.top_products_chart];
    copy.sort((a, b) => b[topSort] - a[topSort]);
    return copy.slice(0, 10);
  }, [data, topSort]);

  const today = todayIso();
  const activeDueCheques = data
    ? chequeTab === 'received'
      ? data.due_cheques.received
      : data.due_cheques.paid
    : [];

  return (
    <div className="space-y-5">
      {/* Range selector bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-200/80 dark:bg-slate-800 rounded-xl overflow-x-auto">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  preset === p.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {preset === 'custom' && (
            <div className="flex items-center gap-2">
              <JalaliDatePicker value={from} onChange={(iso) => iso && setFrom(iso)} className="w-36" />
              <span className="text-xs text-slate-400">تا</span>
              <JalaliDatePicker value={to} onChange={(iso) => iso && setTo(iso)} className="w-36" />
            </div>
          )}
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums hidden xl:inline">
            {formatJalali(from)} تا {formatJalali(to)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('accounting')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl brand-soft-bg text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            گزارش کامل سود و زیان
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            چاپ
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">در حال محاسبه آمار داشبورد...</div>
      ) : data ? (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">فروش کل بازه</div>
              <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                {formatNumberFa(data.summary.total_sales)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                تومان · {toPersianDigits(data.summary.invoice_count)} فاکتور
              </div>
            </div>
            <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">سود ناخالص کل</div>
              <div
                className={`text-xl font-bold tabular-nums mt-1 ${
                  data.summary.gross_profit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {formatNumberFa(data.summary.gross_profit)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                خالص: {formatNumberFa(data.summary.net_profit)} ت
              </div>
            </div>
            <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">مجموع خرید کالا</div>
              <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                {formatNumberFa(data.summary.total_purchases)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                ضایعات: {formatNumberFa(data.summary.total_waste_loss)} ت
                {(data.summary.total_expenses ?? 0) > 0 && ` · هزینه: ${formatNumberFa(data.summary.total_expenses ?? 0)}`}
              </div>
            </div>
            <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">میانگین فاکتور</div>
              <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                {formatNumberFa(data.summary.avg_invoice)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">تومان</div>
            </div>
            <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 col-span-2 lg:col-span-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">ارزش انبار (خرید)</div>
              <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                {formatNumberFa(data.summary.inventory_value)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                {formatNumberFa(data.summary.total_items_in_stock)} عدد موجود
              </div>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">روند فروش و سود روزانه</h3>
                <div className="flex items-center gap-4 text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: 'var(--brand-primary)' }} />
                    فروش
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-amber-500 inline-block" />
                    سود ناخالص
                  </span>
                </div>
              </div>
              {data.daily_series.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                  داده‌ای در این بازه ثبت نشده است.
                </div>
              ) : (
                <div className="h-64 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.daily_series} margin={{ top: 8, right: 16, left: 12, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" strokeOpacity={0.25} />
                      <XAxis dataKey="jalali_label" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis
                        tick={{ fontSize: 10, fill: '#64748B' }}
                        tickFormatter={(v) => `${toPersianDigits(Math.round(v / 1000000))}م`}
                      />
                      <Tooltip
                        formatter={(value: any, name: any) => [
                          formatToman(Number(value)),
                          name === 'sales' ? 'فروش' : 'سود ناخالص',
                        ]}
                        contentStyle={{
                          fontFamily: 'Vazirmatn',
                          fontSize: 12,
                          direction: 'rtl',
                          borderRadius: 10,
                        }}
                      />
                      <Line type="monotone" dataKey="sales" stroke="var(--brand-primary)" strokeWidth={2.5} dot={{ r: 3 }} />
                      <Line type="monotone" dataKey="profit" stroke="#F59E0B" strokeWidth={2} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Top 10 Products WITH Sort Switch (Profit / Sales / Qty) */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">۱۰ محصول برتر</h3>
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px]" role="tablist" aria-label="مرتب‌سازی ۱۰ محصول پرفروش">
                  {(
                    [
                      { id: 'profit', label: 'سود' },
                      { id: 'sales', label: 'مبلغ فروش' },
                      { id: 'qty', label: 'تعداد فروش' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={topSort === m.id}
                      onClick={() => setTopSort(m.id)}
                      className={`px-2.5 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                        topSort === m.id
                          ? 'brand-btn shadow-sm font-semibold'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {topProducts.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-xs text-slate-500">فروشی ثبت نشده است.</div>
              ) : (
                <div className="space-y-2 max-h-[360px] overflow-y-auto pl-1 flex-1">
                  {(() => {
                    const maxVal = Math.max(...topProducts.map((x) => Math.max(0, x[topSort])), 1);
                    return topProducts.map((item, idx) => {
                      const val = item[topSort];
                      const pct = Math.max(4, (Math.max(0, val) / maxVal) * 100);
                      return (
                        <div key={`${item.name}-${idx}`} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              <span className="text-slate-400 tabular-nums ml-1.5">{toPersianDigits(idx + 1)}.</span>
                              {item.name}
                            </span>
                            <span className="text-slate-700 dark:text-slate-300 font-semibold tabular-nums shrink-0">
                              {topSort === 'qty' ? `${formatNumberFa(val)} عدد` : formatToman(val)}
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: topSort === 'profit' ? '#10B981' : topSort === 'qty' ? '#F59E0B' : 'var(--brand-primary)',
                              }}
                            />
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </div>
          </div>

          {/* LARGE INTERACTIVE CHEQUES BOX */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">وضعیت و هشدار سررسید چک‌ها</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  چک‌های دریافتی و چک‌های پرداختی خودمان با امکان تغییر وضعیت فوری (پاس شد / برگشت خورد)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('cheques')}
                className="inline-flex items-center gap-1 text-xs font-semibold brand-text hover:underline cursor-pointer"
              >
                <span>مدیریت کامل چک‌ها</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Summary KPI comparison: Received vs Paid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs tabular-nums">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-slate-900 dark:text-white">چک‌های دریافتی (مشتریان)</span>
                  <span className="text-slate-500">در جریان: {formatToman(data.cheque_summary.received.pending)}</span>
                </div>
                <div className="grid grid-cols-4 gap-2 pt-1">
                  <div>
                    <div className="text-[11px] text-slate-500">سررسید هفته</div>
                    <div className="font-bold text-amber-700 dark:text-amber-400 mt-0.5">{formatNumberFa(data.cheque_summary.received.due_this_week)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">گذشته پاس‌نشده</div>
                    <div className="font-bold text-rose-700 dark:text-rose-400 mt-0.5">{formatNumberFa(data.cheque_summary.received.overdue)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">پاس‌شده</div>
                    <div className="font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">{formatNumberFa(data.cheque_summary.received.cleared)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">برگشتی</div>
                    <div className="font-semibold text-rose-600 dark:text-rose-400 mt-0.5">{formatNumberFa(data.cheque_summary.received.bounced)}</div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-slate-900 dark:text-white">چک‌های پرداختی (خودمان)</span>
                  <span className="text-slate-500">در جریان: {formatToman(data.cheque_summary.paid.pending)}</span>
                </div>
                <div className="grid grid-cols-4 gap-2 pt-1">
                  <div>
                    <div className="text-[11px] text-slate-500">سررسید هفته</div>
                    <div className="font-bold text-amber-700 dark:text-amber-400 mt-0.5">{formatNumberFa(data.cheque_summary.paid.due_this_week)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">گذشته پاس‌نشده</div>
                    <div className="font-bold text-rose-700 dark:text-rose-400 mt-0.5">{formatNumberFa(data.cheque_summary.paid.overdue)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">پاس‌شده</div>
                    <div className="font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">{formatNumberFa(data.cheque_summary.paid.cleared)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">برگشتی</div>
                    <div className="font-semibold text-rose-600 dark:text-rose-400 mt-0.5">{formatNumberFa(data.cheque_summary.paid.bounced)}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive due-date action list */}
            <div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit mb-3">
                <button
                  type="button"
                  onClick={() => setChequeTab('received')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    chequeTab === 'received'
                      ? 'brand-btn shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  چک‌های دریافتی سررسیددار ({toPersianDigits(data.due_cheques.received.length)})
                </button>
                <button
                  type="button"
                  onClick={() => setChequeTab('paid')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    chequeTab === 'paid'
                      ? 'brand-btn shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  چک‌های پرداختی خودمان ({toPersianDigits(data.due_cheques.paid.length)})
                </button>
              </div>

              {activeDueCheques.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  در حال حاضر چک در جریان سررسیدداری در این بخش وجود ندارد.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-right text-xs tabular-nums">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">طرف حساب</th>
                        <th className="py-2.5 px-3 font-semibold">شماره چک / بانک</th>
                        <th className="py-2.5 px-3 font-semibold">بابت فاکتور</th>
                        <th className="py-2.5 px-3 font-semibold">مبلغ</th>
                        <th className="py-2.5 px-3 font-semibold">سررسید</th>
                        <th className="no-print py-2.5 px-3 font-semibold text-left">تغییر وضعیت فوری</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {activeDueCheques.map((ch) => {
                        const daysLeft = daysBetweenIso(today, ch.due_date);
                        const isOverdue = daysLeft < 0;
                        const isDueSoon = daysLeft >= 0 && daysLeft <= 7;
                        return (
                          <tr
                            key={ch.id}
                            className={
                              isOverdue
                                ? 'bg-rose-50/60 dark:bg-rose-950/25'
                                : isDueSoon
                                ? 'bg-amber-50/60 dark:bg-amber-950/20'
                                : ''
                            }
                          >
                            <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                              {ch.customer_id
                                ? formatCustomerDisplay({ name: ch.customer_name, phone: ch.customer_phone })
                                : ch.supplier_name || ch.party_name || '—'}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="font-mono font-medium" dir="ltr">{ch.cheque_number}</span> · {ch.bank_name}
                            </td>
                            <td className="py-2.5 px-3 text-slate-500 font-mono" dir="ltr">
                              {ch.reference_invoice_no || ch.invoice_number || ch.purchase_invoice_number || '—'}
                            </td>
                            <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">{formatToman(ch.amount)}</td>
                            <td className="py-2.5 px-3">
                              <span className={isOverdue ? 'text-rose-700 dark:text-rose-400 font-bold' : isDueSoon ? 'text-amber-700 dark:text-amber-400 font-bold' : ''}>
                                {formatJalali(ch.due_date)}
                              </span>
                              {isOverdue && (
                                <div className="text-[11px] text-rose-600 dark:text-rose-400">
                                  {toPersianDigits(Math.abs(daysLeft))} روز گذشته
                                </div>
                              )}
                              {isDueSoon && (
                                <div className="text-[11px] text-amber-700 dark:text-amber-400">
                                  {daysLeft === 0 ? 'سررسید امروز' : `${toPersianDigits(daysLeft)} روز مانده`}
                                </div>
                              )}
                            </td>
                            <td className="no-print py-2.5 px-3 text-left whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyChequeId === ch.id}
                                  onClick={() => handleChequeAction(ch, 'cleared')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  پاس شد
                                </button>
                                <button
                                  type="button"
                                  disabled={busyChequeId === ch.id}
                                  onClick={() => handleChequeAction(ch, 'bounced')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  برگشت خورد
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
            </div>
          </div>

          {/* Bottom alerts summary row: Expiry quick card + Low Stock */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4 brand-text" />
                  <span>خلاصه هشدار انقضا</span>
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('expiry')}
                  className="inline-flex items-center gap-1 text-xs font-semibold brand-text hover:underline cursor-pointer"
                >
                  <span>باز کردن صفحه کامل انقضا</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2.5 text-center tabular-nums">
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/60 p-3">
                  <div className="text-[11px] text-rose-700 dark:text-rose-300">منقضی</div>
                  <div className="text-lg font-bold text-rose-800 dark:text-rose-200 mt-0.5">{toPersianDigits(data.expiry_alerts.counts.expired)}</div>
                </div>
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 p-3">
                  <div className="text-[11px] text-amber-800 dark:text-amber-300">تا ۳۰ روز</div>
                  <div className="text-lg font-bold text-amber-900 dark:text-amber-200 mt-0.5">{toPersianDigits(data.expiry_alerts.counts.d30)}</div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3">
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">تا ۶۰ روز</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">{toPersianDigits(data.expiry_alerts.counts.d60)}</div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3">
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">تا ۹۰ روز</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">{toPersianDigits(data.expiry_alerts.counts.d90)}</div>
                </div>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                ارزش کالای منقضی و نزدیک به انقضا (۳۰ روز آینده):{' '}
                <strong className="text-rose-700 dark:text-rose-400">
                  {formatToman(data.expiry_alerts.values.expired + data.expiry_alerts.values.d30)}
                </strong>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">کالاهای دارای کمبود موجودی</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="inline-flex items-center gap-1 text-xs font-semibold brand-text hover:underline cursor-pointer"
                >
                  <span>مشاهده انبار</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {data.low_stock_alerts.length === 0 ? (
                  <div className="text-slate-400 py-6 text-center">موجودی همه کالاها بالای حداقل تعیین‌شده است.</div>
                ) : (
                  data.low_stock_alerts.map((item) => (
                    <div key={item.product_id} className="py-2 flex justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">{item.product_name}</div>
                        <div className="text-[11px] text-slate-500">{item.category}</div>
                      </div>
                      <div className="text-left tabular-nums shrink-0">
                        <div className="font-bold text-rose-700 dark:text-rose-400">{formatNumberFa(item.total_qty)} عدد</div>
                        <div className="text-[11px] text-slate-400">حداقل هشدار: {formatNumberFa(item.min_stock)}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
