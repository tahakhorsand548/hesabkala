import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, Edit3, Landmark, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { formatJalali, formatToman, todayIso } from '../lib/jalali';
import type { AccountTransfer, CashAccount } from '../types';
import { Modal, NumberInput, useToast } from '../components/UiPrimitives';
import { JalaliDatePicker } from '../components/JalaliDatePicker';

const TYPE_LABELS = { cash: 'صندوق نقدی', pos: 'کارت‌خوان / پوز', bank: 'حساب بانکی' };
const INPUT_CLS =
  'w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-900 dark:text-slate-100 brand-ring focus:outline-none';

export function AccountsPage() {
  const { showToast } = useToast();
  const [accounts, setAccounts] = useState<CashAccount[]>([]);
  const [transfers, setTransfers] = useState<AccountTransfer[]>([]);

  const [accOpen, setAccOpen] = useState(false);
  const [editing, setEditing] = useState<CashAccount | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<'cash' | 'bank' | 'pos'>('bank');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [opening, setOpening] = useState(0);
  const [note, setNote] = useState('');

  const [trOpen, setTrOpen] = useState(false);
  const [fromId, setFromId] = useState<number | ''>('');
  const [toId, setToId] = useState<number | ''>('');
  const [trAmount, setTrAmount] = useState(0);
  const [trDate, setTrDate] = useState(todayIso());
  const [trNote, setTrNote] = useState('');

  const load = useCallback(async () => {
    try {
      const [accs, trs] = await Promise.all([
        api<CashAccount[]>('/api/accounts'),
        api<AccountTransfer[]>('/api/account-transfers'),
      ]);
      setAccounts(accs);
      setTransfers(trs);
      if (accs.length >= 2 && fromId === '' && toId === '') {
        setFromId(accs[0].id);
        setToId(accs[1].id);
      }
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  }, [showToast, fromId, toId]);

  useEffect(() => {
    load();
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setName('');
    setType('bank');
    setBankName('');
    setAccountNumber('');
    setOpening(0);
    setNote('');
    setAccOpen(true);
  };

  const openEdit = (a: CashAccount) => {
    setEditing(a);
    setName(a.name);
    setType(a.type);
    setBankName(a.bank_name);
    setAccountNumber(a.account_number);
    setOpening(a.opening_balance);
    setNote(a.note);
    setAccOpen(true);
  };

  const saveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = { name, type, bank_name: bankName, account_number: accountNumber, opening_balance: opening, note };
      if (editing) {
        await api(`/api/accounts/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('حساب ویرایش شد.');
      } else {
        await api('/api/accounts', { method: 'POST', body: JSON.stringify(payload) });
        showToast('حساب جدید ثبت شد.');
      }
      setAccOpen(false);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const saveTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/account-transfers', {
        method: 'POST',
        body: JSON.stringify({
          from_account_id: Number(fromId),
          to_account_id: Number(toId),
          amount: trAmount,
          transfer_date: trDate,
          note: trNote,
        }),
      });
      showToast('انتقال بین حساب‌ها ثبت شد.');
      setTrOpen(false);
      setTrAmount(0);
      setTrNote('');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const totalBalance = accounts.reduce((s, a) => s + a.current_balance, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md px-3 py-2">
        <div className="flex items-center gap-2 text-xs">
          <Landmark className="w-4 h-4 brand-text" />
          <span className="font-bold text-slate-900 dark:text-slate-100">صندوق و حساب‌های بانکی</span>
          <span className="text-slate-400">|</span>
          <span className="tabular-nums font-bold brand-text">جمع موجودی نقد و بانک: {formatToman(totalBalance)}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {accounts.length >= 2 && (
            <button type="button" onClick={() => setTrOpen(true)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-medium cursor-pointer">
              <ArrowLeftRight className="w-3.5 h-3.5" /> انتقال وجه
            </button>
          )}
          <button type="button" onClick={openNew} className="inline-flex items-center gap-1 px-3 py-1.5 rounded brand-btn text-xs font-semibold cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> حساب جدید
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {accounts.map((a) => (
          <div key={a.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md p-3.5 flex flex-col justify-between gap-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{a.name}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {TYPE_LABELS[a.type]}
                  {a.bank_name ? ` · ${a.bank_name}` : ''}
                </div>
              </div>
              <button type="button" onClick={() => openEdit(a)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700">
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-baseline justify-between">
              <span className="text-[11px] text-slate-500">مانده فعلی</span>
              <span className={`text-base font-bold tabular-nums ${a.current_balance < 0 ? 'text-rose-700 dark:text-rose-400' : 'brand-text'}`}>
                {formatToman(a.current_balance)}
              </span>
            </div>
            <div className="text-[10px] text-slate-400 tabular-nums flex justify-between">
              <span>موجودی افتتاحیه: {formatToman(a.opening_balance)}</span>
              {a.account_number && <span dir="ltr" className="font-mono">{a.account_number}</span>}
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden">
        <div className="px-3 py-2 bg-slate-100/80 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200">
          تاریخچه انتقال بین حساب‌ها
        </div>
        {transfers.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">هنوز انتقالی ثبت نشده است.</div>
        ) : (
          <table className="w-full text-right text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                <th className="py-2 px-3">از حساب</th>
                <th className="py-2 px-3">به حساب</th>
                <th className="py-2 px-3">مبلغ</th>
                <th className="py-2 px-3">تاریخ</th>
                <th className="py-2 px-3">توضیحات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {transfers.map((t) => (
                <tr key={t.id}>
                  <td className="py-2 px-3">{t.from_name}</td>
                  <td className="py-2 px-3 font-medium">{t.to_name}</td>
                  <td className="py-2 px-3 tabular-nums font-bold">{formatToman(t.amount)}</td>
                  <td className="py-2 px-3 tabular-nums">{formatJalali(t.transfer_date, 'numeric')}</td>
                  <td className="py-2 px-3 text-slate-500">{t.note || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal
        open={accOpen}
        onClose={() => setAccOpen(false)}
        title={editing ? 'ویرایش حساب' : 'تعریف حساب / صندوق جدید'}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button type="button" onClick={() => setAccOpen(false)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs">انصراف</button>
            <button type="submit" form="acc-form" className="px-4 py-1.5 rounded brand-btn text-xs font-semibold">ذخیره</button>
          </>
        }
      >
        <form id="acc-form" onSubmit={saveAccount} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">نام حساب / صندوق *</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className={INPUT_CLS} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">نوع حساب</label>
              <select value={type} onChange={(e) => setType(e.target.value as any)} className={INPUT_CLS}>
                <option value="cash">صندوق نقدی</option>
                <option value="pos">کارت‌خوان / پوز</option>
                <option value="bank">حساب بانکی</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">نام بانک</label>
              <input value={bankName} onChange={(e) => setBankName(e.target.value)} className={INPUT_CLS} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">شماره حساب / کارت</label>
              <input dir="ltr" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} className={`${INPUT_CLS} font-mono text-left`} />
            </div>
            <div>
              <label className="block font-medium mb-1">موجودی افتتاحیه (تومان)</label>
              <NumberInput value={opening} onChange={setOpening} className={INPUT_CLS} />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">توضیحات</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} className={INPUT_CLS} />
          </div>
        </form>
      </Modal>

      <Modal
        open={trOpen}
        onClose={() => setTrOpen(false)}
        title="انتقال وجه بین حساب‌ها"
        maxWidthClass="max-w-md"
        footer={
          <>
            <button type="button" onClick={() => setTrOpen(false)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs">انصراف</button>
            <button type="submit" form="tr-form" className="px-4 py-1.5 rounded brand-btn text-xs font-semibold">ثبت انتقال</button>
          </>
        }
      >
        <form id="tr-form" onSubmit={saveTransfer} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">از حساب</label>
              <select value={fromId} onChange={(e) => setFromId(Number(e.target.value))} className={INPUT_CLS}>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">به حساب</label>
              <select value={toId} onChange={(e) => setToId(Number(e.target.value))} className={INPUT_CLS}>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">مبلغ (تومان)</label>
              <NumberInput value={trAmount} onChange={setTrAmount} className={INPUT_CLS} />
            </div>
            <div>
              <label className="block font-medium mb-1">تاریخ</label>
              <JalaliDatePicker value={trDate} onChange={(iso) => setTrDate(iso || todayIso())} />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">توضیحات</label>
            <input value={trNote} onChange={(e) => setTrNote(e.target.value)} className={INPUT_CLS} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
