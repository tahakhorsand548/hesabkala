import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Search, TrendingUp, Building2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatToman, toPersianDigits } from '../lib/jalali';
import type { Supplier } from '../types';
import { Modal, NumberInput, useToast } from '../components/UiPrimitives';

export function SuppliersPage() {
  const { showToast } = useToast();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [name, setName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [creditLimit, setCreditLimit] = useState(0);
  const [note, setNote] = useState('');

  // Quick credit increase modal
  const [incTarget, setIncTarget] = useState<Supplier | null>(null);
  const [newLimit, setNewLimit] = useState(0);

  const load = async (q = search) => {
    setLoading(true);
    try {
      const qs = q.trim() ? `?search=${encodeURIComponent(q.trim())}` : '';
      setSuppliers(await api<Supplier[]>(`/api/suppliers${qs}`));
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در دریافت تأمین‌کنندگان', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(search);
  }, [search]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setContactName('');
    setPhone('');
    setAddress('');
    setCreditLimit(0);
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setEditing(s);
    setName(s.name);
    setContactName(s.contact_name);
    setPhone(s.phone);
    setAddress(s.address);
    setCreditLimit(s.credit_limit);
    setNote(s.note);
    setModalOpen(true);
  };

  const saveSupplier = async () => {
    if (!name.trim()) {
      showToast('نام تأمین‌کننده الزامی است.', 'error');
      return;
    }
    try {
      const payload = {
        name: name.trim(),
        contact_name: contactName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        credit_limit: creditLimit,
        note: note.trim(),
      };
      if (editing) {
        await api(`/api/suppliers/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('اطلاعات تأمین‌کننده به‌روزرسانی شد.');
      } else {
        await api('/api/suppliers', { method: 'POST', body: JSON.stringify(payload) });
        showToast('تأمین‌کننده جدید ثبت شد.');
      }
      setModalOpen(false);
      await load();
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در ذخیره تأمین‌کننده', 'error');
    }
  };

  const saveCreditLimitIncrease = async () => {
    if (!incTarget) return;
    try {
      await api(`/api/suppliers/${incTarget.id}`, {
        method: 'PUT',
        body: JSON.stringify({ credit_limit: newLimit }),
      });
      showToast(`سقف اعتبار «${incTarget.name}» به ${formatToman(newLimit)} افزایش یافت.`);
      setIncTarget(null);
      await load();
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در تغییر سقف اعتبار', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="w-5 h-5 brand-text" />
            <span>تأمین‌کنندگان و سقف اعتبار</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            مدیریت شرکت‌های پخش، بررسی چک‌های پرداختی در جریان و افزایش سریع سقف اعتبار
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="brand-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>تأمین‌کننده جدید</span>
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-sm">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجو بر اساس نام شرکت، مسئول یا شماره تماس..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pr-9 pl-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none brand-ring"
          />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right tabular-nums">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-semibold">نام تأمین‌کننده</th>
                <th className="py-3 px-3 font-semibold">تماس</th>
                <th className="py-3 px-3 font-semibold">کل خرید</th>
                <th className="py-3 px-3 font-semibold">چک پرداختی در جریان</th>
                <th className="py-3 px-3 font-semibold">سقف اعتبار</th>
                <th className="py-3 px-3 font-semibold">اعتبار باقی‌مانده</th>
                <th className="py-3 px-4 font-semibold text-left">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">در حال بارگذاری...</td>
                </tr>
              ) : suppliers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">تأمین‌کننده‌ای ثبت نشده است.</td>
                </tr>
              ) : (
                suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{s.name}</div>
                      {s.contact_name && <div className="text-xs text-slate-500">{s.contact_name}</div>}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                      {s.phone ? <span dir="ltr" className="inline-block">{toPersianDigits(s.phone)}</span> : '—'}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium">{formatToman(s.total_purchases)}</div>
                      <div className="text-[11px] text-slate-500">{toPersianDigits(s.invoice_count)} فاکتور</div>
                    </td>
                    <td className="py-3 px-3 text-amber-700 dark:text-amber-400 font-medium">
                      {formatToman(s.pending_cheques_total)}
                    </td>
                    <td className="py-3 px-3 font-semibold">
                      {s.credit_limit > 0 ? formatToman(s.credit_limit) : <span className="text-xs text-slate-400">نامحدود / تعریف‌نشده</span>}
                    </td>
                    <td className="py-3 px-3 font-semibold">
                      {s.credit_limit > 0 ? (
                        <span className={(s.available_credit ?? 0) <= 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}>
                          {formatToman(s.available_credit ?? 0)}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-4 text-left whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setIncTarget(s);
                          setNewLimit(s.credit_limit + 10_000_000);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg brand-soft-bg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ml-1.5"
                      >
                        <TrendingUp className="w-3.5 h-3.5" /> افزایش اعتبار
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" /> ویرایش
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create/Edit Supplier Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'ویرایش تأمین‌کننده' : 'ثبت تأمین‌کننده جدید'}
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs">
              انصراف
            </button>
            <button type="button" onClick={saveSupplier} className="brand-btn rounded-lg px-5 py-2 text-xs font-semibold cursor-pointer">
              ذخیره
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium mb-1">نام شرکت / تأمین‌کننده *</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">نام ویزیتور / مسئول</label>
            <input type="text" value={contactName} onChange={(e) => setContactName(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">شماره تماس</label>
            <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} dir="ltr" className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-right" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">سقف اعتبار چکی (تومان)</label>
            <NumberInput value={creditLimit} onChange={setCreditLimit} className="w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">آدرس</label>
            <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">یادداشت</label>
            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm" />
          </div>
        </div>
      </Modal>

      {/* Quick Increase Credit Limit Modal */}
      <Modal
        open={Boolean(incTarget)}
        onClose={() => setIncTarget(null)}
        title="افزایش سقف اعتبار تأمین‌کننده"
        subtitle={incTarget ? `${incTarget.name} — سقف فعلی: ${formatToman(incTarget.credit_limit)}` : ''}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button type="button" onClick={() => setIncTarget(null)} className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs">
              انصراف
            </button>
            <button type="button" onClick={saveCreditLimitIncrease} className="brand-btn rounded-lg px-5 py-2 text-xs font-semibold cursor-pointer">
              ثبت سقف جدید
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">سقف اعتبار جدید (تومان)</label>
            <NumberInput value={newLimit} onChange={setNewLimit} className="w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[10_000_000, 25_000_000, 50_000_000, 100_000_000].map((inc) => (
              <button
                key={inc}
                type="button"
                onClick={() => setNewLimit((incTarget?.credit_limit ?? 0) + inc)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                + {formatToman(inc)}
              </button>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
