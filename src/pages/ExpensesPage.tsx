import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Receipt, Trash2, Search } from 'lucide-react';
import { api } from '../lib/api';
import { formatJalali, formatToman, todayIso } from '../lib/jalali';
import type { CashAccount, ExpenseRecord } from '../types';
import { EmptyState, Modal, NumberInput, useToast } from '../components/UiPrimitives';
import { JalaliDatePicker } from '../components/JalaliDatePicker';

const EXPENSE_CATS = ['اجاره', 'حقوق و دستمزد', 'آب و برق و گاز', 'حمل‌ونقل و کرایه', 'بسته‌بندی', 'تعمیرات و نگهداری', 'تبلیغات', 'سایر هزینه‌ها'];
const INCOME_CATS = ['درآمد خدمات', 'کمیسیون و پورسانت', 'فروش کارتن و ضایعات', 'سایر درآمدها'];
const INPUT_CLS =
  'w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-900 dark:text-slate-100 brand-ring focus:outline-none';

export function ExpensesPage() {
  const { showToast } = useToast();
  const [rows, setRows] = useState<ExpenseRecord[]>([]);
  const [accounts, setAccounts] = useState<CashAccount[]>([]);
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [category, setCategory] = useState(EXPENSE_CATS[0]);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState(0);
  const [accountId, setAccountId] = useState<number | ''>('');
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (typeFilter !== 'all') qs.set('type', typeFilter);
      if (search.trim()) qs.set('search', search.trim());
      const [exp, accs] = await Promise.all([
        api<ExpenseRecord[]>(`/api/expenses?${qs.toString()}`),
        api<CashAccount[]>('/api/accounts'),
      ]);
      setRows(exp);
      setAccounts(accs);
      if (accs.length > 0 && accountId === '') setAccountId(accs[0].id);
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [typeFilter, search, showToast, accountId]);

  useEffect(() => {
    const t = window.setTimeout(load, 150);
    return () => window.clearTimeout(t);
  }, [load]);

  const openModal = (t: 'expense' | 'income') => {
    setType(t);
    setCategory(t === 'expense' ? EXPENSE_CATS[0] : INCOME_CATS[0]);
    setTitle('');
    setAmount(0);
    setDate(todayIso());
    setNote('');
    setModalOpen(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const acc = accounts.find((a) => a.id === Number(accountId));
      await api('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          type,
          category,
          title,
          amount,
          account_id: accountId === '' ? null : Number(accountId),
          payment_method: acc?.type === 'bank' ? 'bank' : acc?.type === 'pos' ? 'card' : 'cash',
          expense_date: date,
          note,
        }),
      });
      showToast(type === 'expense' ? 'هزینه ثبت و از سود خالص کسر شد.' : 'درآمد متفرقه ثبت شد.');
      setModalOpen(false);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const remove = async (id: number) => {
    try {
      await api(`/api/expenses/${id}`, { method: 'DELETE' });
      showToast('سند حذف شد.');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const totalExp = rows.filter((r) => r.type === 'expense').reduce((s, r) => s + r.amount, 0);
  const totalInc = rows.filter((r) => r.type === 'income').reduce((s, r) => s + r.amount, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md px-3 py-2">
        <div className="flex items-center gap-2 text-xs">
          <Receipt className="w-4 h-4 brand-text" />
          <span className="font-bold text-slate-900 dark:text-slate-100">هزینه‌های جاری و درآمدهای متفرقه</span>
          <span className="text-slate-400">|</span>
          <span className="text-rose-700 dark:text-rose-400 tabular-nums font-semibold">هزینه: {formatToman(totalExp)}</span>
          <span className="text-slate-400">·</span>
          <span className="text-emerald-700 dark:text-emerald-400 tabular-nums font-semibold">درآمد: {formatToman(totalInc)}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => openModal('expense')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> ثبت هزینه
          </button>
          <button type="button" onClick={() => openModal('income')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded brand-btn text-xs font-semibold cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> ثبت درآمد متفرقه
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md px-3 py-2">
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded text-xs">
          {(
            [
              { id: 'all', label: 'همه' },
              { id: 'expense', label: 'هزینه‌ها' },
              { id: 'income', label: 'درآمدها' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`px-3 py-1 rounded text-[11px] font-medium ${typeFilter === t.id ? 'bg-white dark:bg-slate-900 shadow-sm text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="جست‌وجوی شرح یا دسته..." className={`${INPUT_CLS} pr-7`} />
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md overflow-hidden">
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-500">در حال بارگذاری...</div>
        ) : rows.length === 0 ? (
          <EmptyState title="سندی ثبت نشده است" description="هزینه‌های فروشگاه مانند اجاره، حقوق و حمل‌ونقل را اینجا ثبت کنید تا سود خالص واقعی محاسبه شود." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/80 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">نوع</th>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">شرح</th>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">سرفصل</th>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">حساب / صندوق</th>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">مبلغ</th>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">تاریخ</th>
                  <th className="py-2 px-3 text-left">حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-3 border-l border-slate-100 dark:border-slate-800">
                      <span className={`font-bold ${r.type === 'expense' ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                        {r.type === 'expense' ? 'هزینه' : 'درآمد'}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100 border-l border-slate-100 dark:border-slate-800">
                      {r.title}
                      {r.note && <div className="text-[10px] text-slate-400">{r.note}</div>}
                    </td>
                    <td className="py-2 px-3 border-l border-slate-100 dark:border-slate-800">{r.category}</td>
                    <td className="py-2 px-3 text-slate-500 border-l border-slate-100 dark:border-slate-800">{r.account_name || '—'}</td>
                    <td className={`py-2 px-3 font-bold tabular-nums border-l border-slate-100 dark:border-slate-800 ${r.type === 'expense' ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                      {formatToman(r.amount)}
                    </td>
                    <td className="py-2 px-3 tabular-nums border-l border-slate-100 dark:border-slate-800">{formatJalali(r.expense_date, 'numeric')}</td>
                    <td className="py-1.5 px-3 text-left">
                      <button type="button" onClick={() => remove(r.id)} className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-700">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={type === 'expense' ? 'ثبت هزینه جاری' : 'ثبت درآمد متفرقه'}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs">
              انصراف
            </button>
            <button type="submit" form="exp-form" className={`px-4 py-1.5 rounded text-white text-xs font-semibold ${type === 'expense' ? 'bg-rose-700 hover:bg-rose-800' : 'brand-btn'}`}>
              ثبت سند
            </button>
          </>
        }
      >
        <form id="exp-form" onSubmit={submit} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">شرح سند *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً: اجاره مغازه آذر ماه" className={INPUT_CLS} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">سرفصل</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={INPUT_CLS}>
                {(type === 'expense' ? EXPENSE_CATS : INCOME_CATS).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">مبلغ (تومان) *</label>
              <NumberInput value={amount} onChange={setAmount} className={INPUT_CLS} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">حساب / صندوق</label>
              <select value={accountId} onChange={(e) => setAccountId(e.target.value ? Number(e.target.value) : '')} className={INPUT_CLS}>
                <option value="">بدون کسر از حساب</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">تاریخ (شمسی)</label>
              <JalaliDatePicker value={date} onChange={(iso) => setDate(iso || todayIso())} />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">یادداشت</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} className={INPUT_CLS} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
