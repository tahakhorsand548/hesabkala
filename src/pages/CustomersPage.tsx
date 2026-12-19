import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Edit3, Eye, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';
import {
  formatCustomerDisplay,
  formatJalali,
  formatNumberFa,
  formatToman,
  toPersianDigits,
} from '../lib/jalali';
import type { Cheque, Customer, SalesInvoice } from '../types';
import { EmptyState, Modal, NumberInput, useToast } from '../components/UiPrimitives';

const CHEQUE_STATUS_LABELS: Record<string, string> = {
  pending: 'در جریان',
  cleared: 'پاس‌شده',
  bounced: 'برگشتی',
};

const INPUT_CLS =
  'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm brand-ring focus:outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500';

export function CustomersPage() {
  const { showToast } = useToast();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [name, setName] = useState('');
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [creditLimit, setCreditLimit] = useState(0);
  const [note, setNote] = useState('');

  const [profile, setProfile] = useState<{
    customer: Customer;
    invoices: SalesInvoice[];
    cheques: Cheque[];
    product_breakdown: Array<{ product_id: number; product_name: string; qty: number; total_amount: number }>;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const data = await api<Customer[]>(`/api/customers${qs}`);
      setCustomers(data);
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [search, showToast]);

  useEffect(() => {
    const t = window.setTimeout(load, 150);
    return () => window.clearTimeout(t);
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setName('');
    setShopName('');
    setPhone('');
    setAddress('');
    setCreditLimit(0);
    setNote('');
    setFormOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setName(c.name);
    setShopName(c.shop_name);
    setPhone(c.phone);
    setAddress(c.address);
    setCreditLimit(c.credit_limit);
    setNote(c.note);
    setFormOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) {
      showToast('شمارهٔ تماس مشتری الزامی است.', 'error');
      return;
    }
    try {
      const payload = {
        name: name.trim(),
        shop_name: shopName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        credit_limit: creditLimit,
        note: note.trim(),
      };
      if (editing) {
        await api(`/api/customers/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('اطلاعات مشتری ذخیره شد.');
      } else {
        await api('/api/customers', { method: 'POST', body: JSON.stringify(payload) });
        showToast('مشتری جدید ثبت شد.');
      }
      setFormOpen(false);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const openProfile = async (id: number) => {
    try {
      const p = await api<typeof profile>(`/api/customers/${id}`);
      setProfile(p);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جست‌وجو با نام، نام فروشگاه یا شمارهٔ تماس..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 py-2 pr-9 pl-3 text-sm brand-ring focus:outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg brand-btn text-sm font-medium whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          مشتری جدید
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">در حال بارگذاری...</div>
        ) : customers.length === 0 ? (
          <EmptyState
            title="مشتری یافت نشد"
            description="مشتری جدید تعریف کنید یا هنگام ثبت فاکتور در صندوق شمارهٔ تماس او را وارد نمایید."
            action={
              <button type="button" onClick={openNew} className="px-4 py-2 rounded-lg brand-btn text-sm">
                ثبت مشتری
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">مشتری / فروشگاه</th>
                  <th className="py-3 px-3">شمارهٔ تماس</th>
                  <th className="py-3 px-3">مجموع خرید</th>
                  <th className="py-3 px-3">سقف اعتبار چکی</th>
                  <th className="py-3 px-3">چک در جریان</th>
                  <th className="py-3 px-3">اعتبار باقی‌مانده</th>
                  <th className="py-3 px-4 text-left">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {customers.map((c) => {
                  const hasBounced = (c.bounced_cheques_count ?? 0) > 0;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openProfile(c.id)}
                            className="font-semibold text-slate-900 dark:text-slate-100 hover:brand-text"
                          >
                            {formatCustomerDisplay(c)}
                          </button>
                          {hasBounced && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 dark:text-rose-400">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              چک برگشتی ({toPersianDigits(c.bounced_cheques_count)})
                            </span>
                          )}
                        </div>
                        {c.shop_name && <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{c.shop_name}</div>}
                      </td>
                      <td className="py-3 px-3 tabular-nums text-xs text-slate-700 dark:text-slate-300" dir="ltr">
                        {toPersianDigits(c.phone)}
                      </td>
                      <td className="py-3 px-3 tabular-nums text-xs">
                        <div className="font-medium text-slate-900 dark:text-slate-100">{formatToman(c.total_purchases ?? 0)}</div>
                        <div className="text-slate-500 dark:text-slate-400">{formatNumberFa(c.invoice_count ?? 0)} فاکتور</div>
                      </td>
                      <td className="py-3 px-3 tabular-nums text-xs text-slate-700 dark:text-slate-300">{formatToman(c.credit_limit)}</td>
                      <td className="py-3 px-3 tabular-nums text-xs text-amber-700 dark:text-amber-400 font-medium">
                        {formatToman(c.pending_cheques_total ?? 0)}
                      </td>
                      <td
                        className={`py-3 px-3 tabular-nums text-xs font-bold ${
                          (c.available_credit ?? 0) === 0 && c.credit_limit > 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatToman(c.available_credit ?? 0)}
                      </td>
                      <td className="py-3 px-4 text-left whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openProfile(c.id)}
                            aria-label={`پروفایل ${formatCustomerDisplay(c)}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            پروفایل
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            aria-label={`ویرایش ${formatCustomerDisplay(c)}`}
                            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="w-4 h-4" />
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

      {/* Add/Edit Customer Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'ویرایش مشتری' : 'ثبت مشتری جدید'}
        subtitle="اگر نام وارد نشود، شمارهٔ تماس به‌جای نام در همه‌جا نمایش داده می‌شود."
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200"
            >
              انصراف
            </button>
            <button type="submit" form="cust-form" className="px-4 py-2 rounded-lg brand-btn text-sm font-medium">
              ذخیره
            </button>
          </>
        }
      >
        <form id="cust-form" onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">شمارهٔ تماس (شناسه اصلی) *</label>
              <input
                required
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09123456789"
                className={`${INPUT_CLS} text-left tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">نام و نام خانوادگی</label>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="اختیاری" className={INPUT_CLS} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">نام فروشگاه / مغازه</label>
              <input value={shopName} onChange={(e) => setShopName(e.target.value)} className={INPUT_CLS} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">سقف اعتبار چکی (تومان)</label>
              <NumberInput value={creditLimit} onChange={setCreditLimit} className={INPUT_CLS} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">آدرس</label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">یادداشت</label>
            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={INPUT_CLS} />
          </div>
        </form>
      </Modal>

      {/* Customer Profile Modal */}
      <Modal
        open={Boolean(profile)}
        onClose={() => setProfile(null)}
        title={profile ? formatCustomerDisplay(profile.customer) : ''}
        subtitle={
          profile
            ? `${profile.customer.shop_name ? profile.customer.shop_name + ' · ' : ''}${toPersianDigits(profile.customer.phone)}${
                profile.customer.address ? ' · ' + profile.customer.address : ''
              }`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {profile && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">مجموع خرید</div>
                <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {formatToman(profile.customer.total_purchases ?? 0)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {formatNumberFa(profile.customer.invoice_count ?? 0)} فاکتور
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">سقف اعتبار چکی</div>
                <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {formatToman(profile.customer.credit_limit)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">چک در جریان</div>
                <div className="text-base font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
                  {formatToman(profile.customer.pending_cheques_total ?? 0)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">اعتبار باقی‌مانده</div>
                <div className="text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                  {formatToman(profile.customer.available_credit ?? 0)}
                </div>
              </div>
            </div>

            {profile.customer.credit_limit > 0 && (
              <div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      (profile.customer.pending_cheques_total ?? 0) >= profile.customer.credit_limit ? 'bg-rose-600' : 'brand-btn'
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        ((profile.customer.pending_cheques_total ?? 0) / profile.customer.credit_limit) * 100,
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div>
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">خرید به تفکیک محصول</h4>
              {profile.product_breakdown.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">هنوز خریدی ثبت نشده است.</p>
              ) : (
                <table className="w-full text-right text-xs border-b border-slate-200 dark:border-slate-700">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                      <th className="py-2">محصول</th>
                      <th className="py-2 text-center">تعداد</th>
                      <th className="py-2 text-left">مبلغ خرید</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {profile.product_breakdown.map((pb) => (
                      <tr key={pb.product_id}>
                        <td className="py-2 font-medium text-slate-800 dark:text-slate-200">{pb.product_name}</td>
                        <td className="py-2 text-center tabular-nums">{formatNumberFa(pb.qty)}</td>
                        <td className="py-2 text-left tabular-nums">{formatToman(pb.total_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">چک‌های دریافتی</h4>
              {profile.cheques.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">چکی برای این مشتری ثبت نشده است.</p>
              ) : (
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                      <th className="py-2">شماره / بانک</th>
                      <th className="py-2">سررسید</th>
                      <th className="py-2">مبلغ</th>
                      <th className="py-2 text-left">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {profile.cheques.map((ch) => (
                      <tr key={ch.id}>
                        <td className="py-2 tabular-nums">
                          {toPersianDigits(ch.cheque_number)} · {ch.bank_name}
                        </td>
                        <td className="py-2 tabular-nums">{formatJalali(ch.due_date)}</td>
                        <td className="py-2 tabular-nums font-medium">{formatToman(ch.amount)}</td>
                        <td
                          className={`py-2 text-left font-medium ${
                            ch.status === 'cleared'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : ch.status === 'bounced'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {CHEQUE_STATUS_LABELS[ch.status]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">فهرست فاکتورها</h4>
              {profile.invoices.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">فاکتوری ثبت نشده است.</p>
              ) : (
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                      <th className="py-2">شماره</th>
                      <th className="py-2">تاریخ</th>
                      <th className="py-2">مبلغ کل</th>
                      <th className="py-2 text-left">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {profile.invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="py-2 font-mono" dir="ltr">
                          {inv.invoice_number}
                        </td>
                        <td className="py-2 tabular-nums">{formatJalali(inv.sale_date)}</td>
                        <td className="py-2 tabular-nums font-medium">{formatToman(inv.total_amount)}</td>
                        <td
                          className={`py-2 text-left ${
                            inv.status === 'voided'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {inv.status === 'voided' ? 'باطل‌شده' : 'نهایی'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
