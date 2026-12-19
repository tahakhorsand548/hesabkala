import React, { useCallback, useEffect, useState } from 'react';
import { Plus, CheckCircle2, AlertTriangle, Search } from 'lucide-react';
import { api } from '../lib/api';
import {
  addDaysIso,
  daysBetweenIso,
  formatCustomerDisplay,
  formatJalali,
  formatToman,
  todayIso,
  toPersianDigits,
} from '../lib/jalali';
import type { Cheque, ChequeStatus, ChequeType, Customer, Supplier } from '../types';
import { EmptyState, Modal, NumberInput, useToast } from '../components/UiPrimitives';
import { JalaliDatePicker } from '../components/JalaliDatePicker';

const STATUS_LABELS: Record<ChequeStatus, string> = {
  pending: 'در جریان',
  cleared: 'پاس‌شده',
  bounced: 'برگشتی',
};

export function ChequesPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<ChequeType>('received');
  const [statusFilter, setStatusFilter] = useState<ChequeStatus | ''>('');
  const [customerFilter, setCustomerFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState<string>('');
  const [to, setTo] = useState<string>('');
  const [cheques, setCheques] = useState<Cheque[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  const [addOpen, setAddOpen] = useState(false);
  const [chCustomerId, setChCustomerId] = useState<string>('');
  const [chSupplierId, setChSupplierId] = useState<string>('');
  const [chParty, setChParty] = useState('');
  const [chRefInvoice, setChRefInvoice] = useState('');
  const [chAmount, setChAmount] = useState(0);
  const [chNumber, setChNumber] = useState('');
  const [chBank, setChBank] = useState('ملی');
  const [chIssue, setChIssue] = useState(todayIso());
  const [chDue, setChDue] = useState(addDaysIso(todayIso(), 30));
  const [chNote, setChNote] = useState('');

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ type: tab });
      if (statusFilter) qs.set('status', statusFilter);
      if (customerFilter && tab === 'received') qs.set('customerId', customerFilter);
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      if (search.trim()) qs.set('search', search.trim());
      const [chs, custs, sups] = await Promise.all([
        api<Cheque[]>(`/api/cheques?${qs.toString()}`),
        api<Customer[]>('/api/customers'),
        api<Supplier[]>('/api/suppliers'),
      ]);
      setCheques(chs);
      setCustomers(custs);
      setSuppliers(sups);
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  }, [tab, statusFilter, customerFilter, from, to, search, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const changeStatus = async (id: number, next: ChequeStatus) => {
    try {
      await api(`/api/cheques/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      showToast(
        next === 'cleared'
          ? 'چک به عنوان «پاس‌شده» ثبت شد و سقف اعتبار آزاد گردید.'
          : next === 'bounced'
          ? 'وضعیت چک به «برگشتی» تغییر کرد.'
          : 'وضعیت چک به «در جریان» بازگشت.',
      );
      load();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const createCheque = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const selectedSup = suppliers.find((s) => String(s.id) === chSupplierId);
      await api('/api/cheques', {
        method: 'POST',
        body: JSON.stringify({
          type: tab,
          customer_id: tab === 'received' && chCustomerId ? Number(chCustomerId) : null,
          supplier_id: tab === 'paid' && chSupplierId ? Number(chSupplierId) : null,
          party_name: chParty.trim() || selectedSup?.name || '',
          reference_invoice_no: chRefInvoice.trim(),
          amount: chAmount,
          cheque_number: chNumber.trim(),
          bank_name: chBank.trim(),
          issue_date: chIssue,
          due_date: chDue,
          note: chNote.trim(),
        }),
      });
      showToast('چک جدید با موفقیت ثبت شد.');
      setAddOpen(false);
      setChAmount(0);
      setChNumber('');
      setChParty('');
      setChSupplierId('');
      setChCustomerId('');
      setChRefInvoice('');
      setChNote('');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const today = todayIso();
  const pendingTotal = cheques.filter((c) => c.status === 'pending').reduce((s, c) => s + c.amount, 0);
  const dueSoonTotal = cheques
    .filter((c) => c.status === 'pending' && c.due_date >= today && daysBetweenIso(today, c.due_date) <= 7)
    .reduce((s, c) => s + c.amount, 0);
  const overdueTotal = cheques
    .filter((c) => c.status === 'pending' && c.due_date < today)
    .reduce((s, c) => s + c.amount, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/80 dark:bg-slate-800 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setTab('received')}
            className={`px-4 py-1.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'received'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            چک‌های دریافتی (مشتریان)
          </button>
          <button
            type="button"
            onClick={() => setTab('paid')}
            className={`px-4 py-1.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'paid'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            چک‌های پرداختی (خودمان / تأمین‌کنندگان)
          </button>
        </div>

        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="brand-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          ثبت چک {tab === 'received' ? 'دریافتی' : 'پرداختی'}
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            جستجو (نام، شماره چک، بانک، شماره فاکتور، یادداشت)
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو در چک‌ها..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 pr-9 pl-3 py-2 text-xs focus:outline-none brand-ring"
            />
          </div>
        </div>
        <div className="w-36">
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">وضعیت چک</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ChequeStatus | '')}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs"
          >
            <option value="">همه وضعیت‌ها</option>
            <option value="pending">در جریان</option>
            <option value="cleared">پاس‌شده</option>
            <option value="bounced">برگشتی</option>
          </select>
        </div>
        {tab === 'received' && (
          <div className="w-44">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">مشتری</label>
            <select
              value={customerFilter}
              onChange={(e) => setCustomerFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs"
            >
              <option value="">همه مشتریان</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatCustomerDisplay(c)}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="w-40">
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">سررسید از</label>
          <JalaliDatePicker value={from} onChange={(iso) => setFrom(iso || '')} allowClear />
        </div>
        <div className="w-40">
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">سررسید تا</label>
          <JalaliDatePicker value={to} onChange={(iso) => setTo(iso || '')} allowClear />
        </div>
      </div>

      {/* Summary line */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
        <span>جمع در جریان: <strong className="text-slate-900 dark:text-white">{formatToman(pendingTotal)}</strong></span>
        <span aria-hidden="true">·</span>
        <span>سررسید ۷ روز آینده: <strong className="text-amber-700 dark:text-amber-400">{formatToman(dueSoonTotal)}</strong></span>
        <span aria-hidden="true">·</span>
        <span>گذشتهٔ پاس‌نشده: <strong className="text-rose-700 dark:text-rose-400">{formatToman(overdueTotal)}</strong></span>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        {cheques.length === 0 ? (
          <EmptyState title="چکی با این فیلتر یافت نشد" description="برای ثبت چک جدید روی دکمهٔ «ثبت چک» کلیک کنید." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">{tab === 'received' ? 'مشتری' : 'طرف حساب / تأمین‌کننده'}</th>
                  <th className="py-3 px-3">شماره / بانک</th>
                  <th className="py-3 px-3">بابت فاکتور</th>
                  <th className="py-3 px-3">مبلغ</th>
                  <th className="py-3 px-3">تاریخ سررسید</th>
                  <th className="py-3 px-3">وضعیت</th>
                  <th className="py-3 px-4 text-left">تغییر سریع</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {cheques.map((ch) => {
                  const daysLeft = daysBetweenIso(today, ch.due_date);
                  const isOverdue = ch.status === 'pending' && daysLeft < 0;
                  const isDueSoon = ch.status === 'pending' && daysLeft >= 0 && daysLeft <= 7;
                  return (
                    <tr
                      key={ch.id}
                      className={
                        isOverdue
                          ? 'bg-rose-50/60 dark:bg-rose-950/25'
                          : isDueSoon
                          ? 'bg-amber-50/60 dark:bg-amber-950/20'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {ch.customer_id
                            ? formatCustomerDisplay({ name: ch.customer_name, phone: ch.customer_phone })
                            : ch.supplier_name || ch.party_name || '—'}
                        </div>
                        {ch.customer_shop_name && <div className="text-[11px] text-slate-500">{ch.customer_shop_name}</div>}
                        {ch.note && <div className="text-[11px] text-slate-400 mt-0.5">{ch.note}</div>}
                      </td>
                      <td className="py-3 px-3 text-xs tabular-nums">
                        <div className="font-mono font-medium" dir="ltr">{ch.cheque_number}</div>
                        <div className="text-slate-500">بانک {ch.bank_name}</div>
                      </td>
                      <td className="py-3 px-3 text-xs font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                        {ch.reference_invoice_no || ch.invoice_number || ch.purchase_invoice_number || '—'}
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatToman(ch.amount)}
                      </td>
                      <td className="py-3 px-3 text-xs tabular-nums">
                        <div className={isOverdue ? 'text-rose-700 dark:text-rose-400 font-bold' : isDueSoon ? 'text-amber-700 dark:text-amber-400 font-bold' : ''}>
                          {formatJalali(ch.due_date)}
                        </div>
                        {isOverdue && (
                          <div className="text-[11px] text-rose-700 dark:text-rose-400">{toPersianDigits(Math.abs(daysLeft))} روز گذشته</div>
                        )}
                        {isDueSoon && (
                          <div className="text-[11px] text-amber-700 dark:text-amber-400">
                            {daysLeft === 0 ? 'سررسید امروز' : `${toPersianDigits(daysLeft)} روز مانده`}
                          </div>
                        )}
                      </td>
                      <td
                        className={`py-3 px-3 text-xs font-semibold ${
                          ch.status === 'cleared'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : ch.status === 'bounced'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {STATUS_LABELS[ch.status]}
                      </td>
                      <td className="py-3 px-4 text-left whitespace-nowrap">
                        {ch.status === 'pending' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => changeStatus(ch.id, 'cleared')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              پاس شد
                            </button>
                            <button
                              type="button"
                              onClick={() => changeStatus(ch.id, 'bounced')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                              برگشت خورد
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => changeStatus(ch.id, 'pending')}
                            className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
                          >
                            بازگردانی به در جریان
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

      {/* Add Cheque Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={`ثبت چک ${tab === 'received' ? 'دریافتی' : 'پرداختی'}`}
        subtitle="مبلغ به‌صورت خودکار سه‌رقم‌سه‌رقم جدا می‌شود."
        footer={
          <>
            <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-sm">
              انصراف
            </button>
            <button type="submit" form="add-cheque-form" className="brand-btn px-5 py-2 rounded-lg text-sm font-semibold cursor-pointer">
              ثبت چک
            </button>
          </>
        }
      >
        <form id="add-cheque-form" onSubmit={createCheque} className="space-y-4">
          {tab === 'received' ? (
            <div>
              <label className="block text-xs font-medium mb-1">مشتری</label>
              <select
                value={chCustomerId}
                onChange={(e) => setChCustomerId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              >
                <option value="">انتخاب مشتری (یا خالی برای متفرقه)</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {formatCustomerDisplay(c)} — اعتبار باقی‌مانده: {formatToman(c.available_credit ?? 0)}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">تأمین‌کننده ثبت‌شده</label>
                <select
                  value={chSupplierId}
                  onChange={(e) => {
                    setChSupplierId(e.target.value);
                    const s = suppliers.find((x) => String(x.id) === e.target.value);
                    if (s) setChParty(s.name);
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  <option value="">انتخاب یا ورود دستی...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">نام طرف حساب / تأمین‌کننده *</label>
                <input
                  required
                  value={chParty}
                  onChange={(e) => setChParty(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">مبلغ (تومان) *</label>
              <NumberInput
                value={chAmount}
                onChange={setChAmount}
                min={1}
                placeholder="مثلاً ۱۰,۰۰۰,۰۰۰"
                className="w-full rounded-lg border px-3 py-2 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">شماره چک *</label>
              <input
                required
                dir="ltr"
                value={chNumber}
                onChange={(e) => setChNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono text-left"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">بابت فاکتور (اختیاری)</label>
              <input
                value={chRefInvoice}
                onChange={(e) => setChRefInvoice(e.target.value)}
                placeholder="مثلاً: INV-1024 یا PO-1002"
                dir="ltr"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono text-right"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">نام بانک *</label>
              <input
                required
                value={chBank}
                onChange={(e) => setChBank(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">تاریخ دریافت / صدور</label>
              <JalaliDatePicker value={chIssue} onChange={(iso) => setChIssue(iso || todayIso())} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">تاریخ سررسید *</label>
              <JalaliDatePicker value={chDue} onChange={(iso) => setChDue(iso || todayIso())} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">یادداشت</label>
            <input
              value={chNote}
              onChange={(e) => setChNote(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
