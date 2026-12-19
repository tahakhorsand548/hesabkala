import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  GitCompareArrows,
  PieChart,
  TrendingUp,
  Users,
  ShoppingBag,
  Printer,
  ArrowUpDown,
} from 'lucide-react';
import { api, downloadCsvFile } from '../lib/api';
import {
  type DatePreset,
  formatCustomerDisplay,
  formatJalali,
  formatNumberFa,
  formatPercentFa,
  formatToman,
  getJalaliRangePreset,
  toPersianDigits,
} from '../lib/jalali';
import type { Customer, DashboardData } from '../types';
import { JalaliDatePicker } from '../components/JalaliDatePicker';
import { useToast } from '../components/UiPrimitives';
import { PrintCenterModal } from '../components/PrintCenterModal';

type SubTab = 'pnl' | 'product_profit' | 'batch_compare' | 'top_customers' | 'customer_products';

export function AccountingPage() {
  const { showToast } = useToast();
  const initialRange = getJalaliRangePreset('this_month');
  const [subTab, setSubTab] = useState<SubTab>('pnl');
  const [preset, setPreset] = useState<DatePreset>('this_month');
  const [from, setFrom] = useState<string>(initialRange.from);
  const [to, setTo] = useState<string>(initialRange.to);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [printOpen, setPrintOpen] = useState(false);

  const [sortBy, setSortBy] = useState<'profit' | 'sales_amount' | 'qty_sold' | 'margin_percent'>('profit');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustId, setSelectedCustId] = useState<number>(0);
  const [custProdRows, setCustProdRows] = useState<
    Array<{ product_id: number; product_name: string; qty: number; total_amount: number; profit: number }>
  >([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const [dash, custs] = await Promise.all([
        api<DashboardData>(`/api/dashboard?${qs.toString()}`),
        api<Customer[]>('/api/customers'),
      ]);
      setData(dash);
      setCustomers(custs);
      if (custs.length > 0 && selectedCustId === 0) {
        setSelectedCustId(custs[0].id);
      }
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در دریافت گزارش حسابداری', 'error');
    } finally {
      setLoading(false);
    }
  }, [from, to, showToast, selectedCustId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (subTab !== 'customer_products' || !selectedCustId) return;
    const qs = new URLSearchParams({ customer_id: String(selectedCustId) });
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    api<typeof custProdRows>(`/api/reports/customer-products?${qs.toString()}`)
      .then(setCustProdRows)
      .catch(() => {});
  }, [subTab, selectedCustId, from, to]);

  const applyPreset = (p: Exclude<DatePreset, 'custom'>) => {
    setPreset(p);
    const r = getJalaliRangePreset(p);
    setFrom(r.from);
    setTo(r.to);
  };

  const sortedProfits = useMemo(() => {
    if (!data) return [];
    const copy = [...data.product_profits];
    copy.sort((a, b) => (sortDir === 'desc' ? b[sortBy] - a[sortBy] : a[sortBy] - b[sortBy]));
    return copy;
  }, [data, sortBy, sortDir]);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const exportProductProfitCsv = () => {
    if (!data) return;
    downloadCsvFile(
      `product-profit-${from}-to-${to}.csv`,
      ['نام محصول', 'دسته‌بندی', 'تعداد فروش', 'میانگین خرید واحد', 'میانگین فروش واحد', 'سود هر عدد', 'مبلغ فروش کل', 'بهای تمام شده', 'تخفیف', 'سود کل', 'حاشیه سود درصد'],
      sortedProfits.map((r) => [
        r.product_name,
        r.category,
        r.qty_sold,
        r.avg_buy_price,
        r.avg_sell_price,
        r.profit_per_unit,
        r.sales_amount,
        r.cost_amount,
        r.discount_amount,
        r.profit,
        r.margin_percent,
      ]),
    );
    showToast('فایل اکسل سود هر محصول دریافت شد.');
  };

  const s = data?.summary;
  const totalCost = data ? data.product_profits.reduce((sum, r) => sum + r.cost_amount, 0) : 0;
  const totalDiscount = data ? data.product_profits.reduce((sum, r) => sum + r.discount_amount, 0) : 0;
  const grossMarginPct = s && s.total_sales > 0 ? ((s.gross_profit / s.total_sales) * 100).toFixed(1) : '0';
  const netMarginPct = s && s.total_sales > 0 ? ((s.net_profit / s.total_sales) * 100).toFixed(1) : '0';

  const tabs: Array<{ id: SubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'pnl', label: 'صورت سود و زیان', icon: PieChart },
    { id: 'product_profit', label: 'سود به تفکیک محصول', icon: TrendingUp },
    { id: 'batch_compare', label: 'مقایسه سری قدیم / جدید', icon: GitCompareArrows },
    { id: 'top_customers', label: 'پرخریدترین مشتری‌ها', icon: Users },
    { id: 'customer_products', label: 'خرید مشتری به تفکیک کالا', icon: ShoppingBag },
  ];

  return (
    <div className="space-y-5">
      {/* Top Sub-Tab Navigation Bar */}
      <div className="no-print rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-sm flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="تب‌های حسابداری">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'brand-btn shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setPrintOpen(true)}
          className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" /> چاپ و دانلود PDF
        </button>
      </div>

      {/* Date Range Filters */}
      <div className="no-print rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'today', label: 'امروز' },
              { id: 'this_week', label: 'این هفته' },
              { id: 'this_month', label: 'این ماه شمسی' },
              { id: 'prev_month', label: 'ماه قبل' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                preset === p.id
                  ? 'brand-soft-bg border-slate-300 dark:border-slate-600 font-semibold'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">از:</span>
          <JalaliDatePicker
            value={from}
            onChange={(iso) => {
              if (iso) {
                setFrom(iso);
                setPreset('custom');
              }
            }}
            className="w-36"
            ariaLabel="از تاریخ"
          />
          <span className="text-xs text-slate-500">تا:</span>
          <JalaliDatePicker
            value={to}
            onChange={(iso) => {
              if (iso) {
                setTo(iso);
                setPreset('custom');
              }
            }}
            className="w-36"
            ariaLabel="تا تاریخ"
          />
        </div>
      </div>

      {loading && !data ? (
        <div className="py-12 text-center text-sm text-slate-400">در حال محاسبهٔ گزارش‌های مالی...</div>
      ) : data && s ? (
        <>
          {subTab === 'pnl' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Main Profit & Loss Statement */}
              <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">صورت سود و زیان فروشگاه</h3>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {formatJalali(from)} تا {formatJalali(to)}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm tabular-nums">
                  <div className="flex justify-between py-2.5">
                    <span className="text-slate-600 dark:text-slate-300">
                      مجموع فروش خالص ({toPersianDigits(s.invoice_count)} فاکتور)
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">{formatToman(s.total_sales)}</span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="text-slate-600 dark:text-slate-300">جمع تخفیف‌های داده‌شده (اطلاعاتی)</span>
                    <span className="text-amber-700 dark:text-amber-400">{formatToman(totalDiscount)}</span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="text-slate-600 dark:text-slate-300">بهای تمام‌شدهٔ کالای فروش‌رفته (قیمت خرید واقعی سری‌ها)</span>
                    <span className="text-slate-800 dark:text-slate-200">- {formatToman(totalCost)}</span>
                  </div>
                  <div className="flex justify-between py-3 px-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 font-bold">
                    <span className="text-slate-800 dark:text-slate-100">سود ناخالص (حاشیه: {toPersianDigits(grossMarginPct)}٪)</span>
                    <span className={s.gross_profit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                      {formatToman(s.gross_profit)}
                    </span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="text-slate-600 dark:text-slate-300">کسر زیان ضایعات و خرابی انبار</span>
                    <span className="text-rose-600 dark:text-rose-400">- {formatToman(s.total_waste_loss)}</span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="text-slate-600 dark:text-slate-300">کسر هزینه‌های جاری (اجاره، حقوق، حمل و ...)</span>
                    <span className="text-rose-600 dark:text-rose-400">- {formatToman(s.total_expenses ?? 0)}</span>
                  </div>
                  {(s.total_other_income ?? 0) > 0 && (
                    <div className="flex justify-between py-2.5">
                      <span className="text-slate-600 dark:text-slate-300">افزودن سایر درآمدها</span>
                      <span className="text-emerald-700 dark:text-emerald-400">+ {formatToman(s.total_other_income ?? 0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between py-3.5 px-3 rounded brand-soft-bg font-bold text-base mt-2">
                    <span>سود خالص نهایی (حاشیه: {toPersianDigits(netMarginPct)}٪)</span>
                    <span>{formatToman(s.net_profit)}</span>
                  </div>
                </div>
              </div>

              {/* Financial Summary Cards */}
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
                  <div className="text-xs text-slate-500 dark:text-slate-400">مجموع خرید کالا در این بازه</div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {formatToman(s.total_purchases)}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
                  <div className="text-xs text-slate-500 dark:text-slate-400">ارزش فعلی کل انبار (قیمت خرید)</div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                    {formatToman(s.inventory_value)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    مجموع موجودی: {formatNumberFa(s.total_items_in_stock)} عدد
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-2.5">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">خلاصه چک‌ها (کل سیستم)</div>
                  <div className="flex justify-between text-xs tabular-nums">
                    <span className="text-slate-500">دریافتی در جریان:</span>
                    <span className="font-semibold text-amber-700 dark:text-amber-400">{formatToman(data.cheque_summary.received.pending)}</span>
                  </div>
                  <div className="flex justify-between text-xs tabular-nums">
                    <span className="text-slate-500">پرداختی در جریان:</span>
                    <span className="font-semibold text-rose-700 dark:text-rose-400">{formatToman(data.cheque_summary.paid.pending)}</span>
                  </div>
                  <div className="flex justify-between text-xs tabular-nums pt-1 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">میانگین هر فاکتور فروش:</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{formatToman(s.avg_invoice)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {subTab === 'product_profit' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
              <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">سود شفاف به تفکیک هر محصول</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    نحوه محاسبه ساده: سود هر عدد = میانگین قیمت فروش − میانگین قیمت خرید واقعی سری · سود کل = سود هر عدد × تعداد فروش
                  </p>
                </div>
                <button
                  type="button"
                  onClick={exportProductProfitCsv}
                  className="no-print inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> خروجی اکسل
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right tabular-nums">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4 font-semibold">نام محصول</th>
                      <th className="py-3 px-3 font-semibold text-center">
                        <button type="button" onClick={() => toggleSort('qty_sold')} className="inline-flex items-center gap-1 cursor-pointer">
                          تعداد فروش <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3 font-semibold">میانگین خرید واحد</th>
                      <th className="py-3 px-3 font-semibold">میانگین فروش واحد</th>
                      <th className="py-3 px-3 font-semibold">سود هر عدد</th>
                      <th className="py-3 px-3 font-semibold">
                        <button type="button" onClick={() => toggleSort('sales_amount')} className="inline-flex items-center gap-1 cursor-pointer">
                          فروش کل <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3 font-semibold">
                        <button type="button" onClick={() => toggleSort('profit')} className="inline-flex items-center gap-1 cursor-pointer">
                          سود کل محصول <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3 font-semibold text-center">
                        <button type="button" onClick={() => toggleSort('margin_percent')} className="inline-flex items-center gap-1 cursor-pointer">
                          حاشیه سود <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3 font-semibold text-center">ارزیابی</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {sortedProfits.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-10 text-center text-slate-400">
                          در این بازه فروشی ثبت نشده است.
                        </td>
                      </tr>
                    ) : (
                      sortedProfits.map((r) => (
                        <tr key={r.product_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-white">{r.product_name}</div>
                            <div className="text-[11px] text-slate-500">{r.category}</div>
                          </td>
                          <td className="py-3 px-3 text-center font-medium">{formatNumberFa(r.qty_sold)}</td>
                          <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{formatToman(r.avg_buy_price)}</td>
                          <td className="py-3 px-3 text-slate-800 dark:text-slate-100">{formatToman(r.avg_sell_price)}</td>
                          <td className={`py-3 px-3 font-semibold ${r.profit_per_unit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                            {formatToman(r.profit_per_unit)}
                          </td>
                          <td className="py-3 px-3">{formatToman(r.sales_amount)}</td>
                          <td className={`py-3 px-3 font-bold ${r.profit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                            {formatToman(r.profit)}
                          </td>
                          <td className="py-3 px-3 text-center font-semibold">{formatPercentFa(r.margin_percent)}</td>
                          <td className="py-3 px-3 text-center">
                            {r.status === 'good' ? (
                              <span className="inline-flex rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-xs font-medium">
                                سود خوب
                              </span>
                            ) : r.status === 'weak' ? (
                              <span className="inline-flex rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 px-2 py-0.5 text-xs font-medium">
                                سود ضعیف
                              </span>
                            ) : (
                              <span className="inline-flex rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 px-2 py-0.5 text-xs font-medium">
                                متوسط
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {subTab === 'batch_compare' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">مقایسه سودآوری سری (بچ) قدیم و جدید</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right tabular-nums">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4 font-semibold">محصول</th>
                      <th className="py-3 px-3 font-semibold">سری (بچ)</th>
                      <th className="py-3 px-3 font-semibold">قیمت خرید بچ</th>
                      <th className="py-3 px-3 font-semibold">میانگین فروش واقعی</th>
                      <th className="py-3 px-3 font-semibold text-center">تعداد فروش</th>
                      <th className="py-3 px-3 font-semibold">مبلغ فروش</th>
                      <th className="py-3 px-4 font-semibold text-left">سود این سری</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.batch_comparisons.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-400">
                          اطلاعاتی برای مقایسه وجود ندارد.
                        </td>
                      </tr>
                    ) : (
                      data.batch_comparisons.flatMap((prod) =>
                        prod.batches.map((b, idx) => (
                          <tr key={b.batch_id} className={idx === 0 ? 'border-t border-slate-200 dark:border-slate-700' : ''}>
                            <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">
                              {idx === 0 ? prod.product_name : ''}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                              بچ {toPersianDigits(b.batch_number)}
                              {b.expiry_date && <span className="text-slate-400 mr-1.5">· {formatJalali(b.expiry_date)}</span>}
                            </td>
                            <td className="py-2.5 px-3">{formatToman(b.buy_price)}</td>
                            <td className="py-2.5 px-3">{formatToman(b.avg_actual_price)}</td>
                            <td className="py-2.5 px-3 text-center">{formatNumberFa(b.qty_sold)}</td>
                            <td className="py-2.5 px-3">{formatToman(b.sales_amount)}</td>
                            <td className={`py-2.5 px-4 text-left font-bold ${b.profit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                              {formatToman(b.profit)}
                            </td>
                          </tr>
                        )),
                      )
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {subTab === 'top_customers' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">پرخریدترین مشتریان بازه</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right tabular-nums">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4 font-semibold">رتبه</th>
                      <th className="py-3 px-4 font-semibold">نام مشتری / فروشگاه</th>
                      <th className="py-3 px-4 font-semibold">تلفن</th>
                      <th className="py-3 px-4 font-semibold text-center">تعداد فاکتور</th>
                      <th className="py-3 px-4 font-semibold">مبلغ کل خرید</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.top_customers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-400">
                          داده‌ای برای نمایش وجود ندارد.
                        </td>
                      </tr>
                    ) : (
                      data.top_customers.map((c, idx) => (
                        <tr key={c.customer_id ?? idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4 font-bold brand-text">{toPersianDigits(idx + 1)}</td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-white">{c.display_name}</div>
                            {c.shop_name && <div className="text-xs text-slate-500">{c.shop_name}</div>}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                            {c.phone ? <span dir="ltr" className="inline-block">{toPersianDigits(c.phone)}</span> : '—'}
                          </td>
                          <td className="py-3 px-4 text-center">{formatNumberFa(c.invoice_count)}</td>
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{formatToman(c.total_spent)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {subTab === 'customer_products' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">خرید مشتری به تفکیک کالا</h3>
                <select
                  value={selectedCustId}
                  onChange={(e) => setSelectedCustId(Number(e.target.value))}
                  aria-label="انتخاب مشتری"
                  className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {formatCustomerDisplay(c)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right tabular-nums">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4 font-semibold">نام محصول</th>
                      <th className="py-3 px-4 font-semibold text-center">تعداد کل خرید</th>
                      <th className="py-3 px-4 font-semibold">مجموع مبلغ خرید</th>
                      <th className="py-3 px-4 font-semibold">سود حاصل برای فروشگاه</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {custProdRows.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-10 text-center text-slate-400">
                          این مشتری در بازه انتخابی خریدی ثبت نکرده است.
                        </td>
                      </tr>
                    ) : (
                      custProdRows.map((r) => (
                        <tr key={r.product_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{r.product_name}</td>
                          <td className="py-3 px-4 text-center">{formatNumberFa(r.qty)}</td>
                          <td className="py-3 px-4">{formatToman(r.total_amount)}</td>
                          <td className="py-3 px-4 font-semibold text-emerald-700 dark:text-emerald-400">{formatToman(r.profit)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : null}

      {data && s && (
        <PrintCenterModal
          open={printOpen}
          onClose={() => setPrintOpen(false)}
          title={`صورت سود و زیان (${formatJalali(from, 'numeric')} تا ${formatJalali(to, 'numeric')})`}
          filename={`pnl-${from}-${to}.pdf`}
          defaultPaper="a4"
        >
          <div className="p-6 text-slate-900 bg-white w-full max-w-[740px] mx-auto space-y-5" dir="rtl">
            <div className="flex justify-between items-start border-b-2 border-slate-800 pb-3">
              <div>
                <h1 className="text-lg font-bold">گزارش صورت سود و زیان</h1>
                <div className="text-xs text-slate-600 mt-0.5">نرم‌افزار حسابداری و انبارداری حساب کالا</div>
              </div>
              <div className="text-left text-xs tabular-nums">
                <div>بازه گزارش: {formatJalali(from, 'numeric')} تا {formatJalali(to, 'numeric')}</div>
                <div className="mt-0.5">تعداد فاکتور فروش: {toPersianDigits(s.invoice_count)}</div>
              </div>
            </div>
            <table className="w-full text-right text-xs border-collapse tabular-nums">
              <tbody className="divide-y divide-slate-300">
                <tr><td className="py-2">فروش خالص</td><td className="py-2 text-left font-bold">{formatToman(s.total_sales)}</td></tr>
                <tr><td className="py-2">بهای تمام‌شده کالای فروش‌رفته</td><td className="py-2 text-left">- {formatToman(totalCost)}</td></tr>
                <tr className="bg-slate-100 font-bold"><td className="py-2 px-2">سود ناخالص ({toPersianDigits(grossMarginPct)}٪)</td><td className="py-2 px-2 text-left">{formatToman(s.gross_profit)}</td></tr>
                <tr><td className="py-2">زیان ضایعات</td><td className="py-2 text-left text-rose-700">- {formatToman(s.total_waste_loss)}</td></tr>
                <tr><td className="py-2">هزینه‌های جاری</td><td className="py-2 text-left text-rose-700">- {formatToman(s.total_expenses ?? 0)}</td></tr>
                <tr><td className="py-2">سایر درآمدها</td><td className="py-2 text-left text-emerald-700">+ {formatToman(s.total_other_income ?? 0)}</td></tr>
                <tr className="border-t-2 border-slate-800 font-bold text-sm"><td className="py-2.5">سود خالص نهایی ({toPersianDigits(netMarginPct)}٪)</td><td className="py-2.5 text-left">{formatToman(s.net_profit)}</td></tr>
              </tbody>
            </table>
          </div>
        </PrintCenterModal>
      )}
    </div>
  );
}
