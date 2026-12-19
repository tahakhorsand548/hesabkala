import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Ruler, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatNumberFa } from '../lib/jalali';
import type { UnitDefinition } from '../types';
import { Modal, NumberInput, useToast } from '../components/UiPrimitives';

const INPUT_CLS =
  'w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 text-xs text-slate-900 dark:text-slate-100 brand-ring focus:outline-none';

export function UnitsPage() {
  const { showToast } = useToast();
  const [units, setUnits] = useState<UnitDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UnitDefinition | null>(null);
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [multiplier, setMultiplier] = useState(1);
  const [desc, setDesc] = useState('');
  const [isActive, setIsActive] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setUnits(await api<UnitDefinition[]>('/api/units'));
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setName('');
    setSymbol('');
    setMultiplier(1);
    setDesc('');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (u: UnitDefinition) => {
    setEditing(u);
    setName(u.name);
    setSymbol(u.symbol);
    setMultiplier(u.default_multiplier);
    setDesc(u.description);
    setIsActive(Boolean(u.is_active));
    setModalOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = { name: name.trim(), symbol: symbol.trim() || name.trim(), default_multiplier: Math.max(1, multiplier), description: desc.trim(), is_active: isActive };
      if (editing) {
        await api(`/api/units/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('واحد اندازه‌گیری ویرایش شد.');
      } else {
        await api('/api/units', { method: 'POST', body: JSON.stringify(payload) });
        showToast('واحد جدید ثبت شد.');
      }
      setModalOpen(false);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const remove = async (u: UnitDefinition) => {
    try {
      await api(`/api/units/${u.id}`, { method: 'DELETE' });
      showToast('واحد حذف شد.');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md px-3 py-2">
        <div className="flex items-center gap-2 text-xs">
          <Ruler className="w-4 h-4 brand-text" />
          <span className="font-bold text-slate-900 dark:text-slate-100">واحدهای اندازه‌گیری و بسته‌بندی</span>
          <span className="text-slate-400">|</span>
          <span className="text-slate-500 dark:text-slate-400">قابل انتخاب در تعریف کالا، خرید و ورود کالا</span>
        </div>
        <button type="button" onClick={openNew} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded brand-btn text-xs font-semibold cursor-pointer">
          <Plus className="w-3.5 h-3.5" />
          واحد جدید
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
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">نام واحد</th>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">نماد</th>
                  <th className="py-2 px-3 text-center border-l border-slate-200 dark:border-slate-700">ضریب پیش‌فرض</th>
                  <th className="py-2 px-3 border-l border-slate-200 dark:border-slate-700">توضیحات</th>
                  <th className="py-2 px-3 text-center border-l border-slate-200 dark:border-slate-700">وضعیت</th>
                  <th className="py-2 px-3 text-left">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {units.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-3 font-bold text-slate-900 dark:text-slate-100 border-l border-slate-100 dark:border-slate-800">
                      {u.name}
                      {u.is_base === 1 && (
                        <span className="mr-2 px-1.5 py-0.5 rounded brand-soft-bg text-[10px]">پایه</span>
                      )}
                    </td>
                    <td className="py-2 px-3 border-l border-slate-100 dark:border-slate-800">{u.symbol}</td>
                    <td className="py-2 px-3 text-center tabular-nums font-semibold border-l border-slate-100 dark:border-slate-800">
                      {formatNumberFa(u.default_multiplier)}
                    </td>
                    <td className="py-2 px-3 text-slate-500 dark:text-slate-400 border-l border-slate-100 dark:border-slate-800">{u.description || '—'}</td>
                    <td className="py-2 px-3 text-center border-l border-slate-100 dark:border-slate-800">
                      <span className={u.is_active ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-slate-400'}>
                        {u.is_active ? 'فعال' : 'غیرفعال'}
                      </span>
                    </td>
                    <td className="py-1.5 px-3 text-left whitespace-nowrap">
                      <button type="button" onClick={() => openEdit(u)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500">
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {!u.is_base && (
                        <button type="button" onClick={() => remove(u)} className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-700 mr-1">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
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
        title={editing ? 'ویرایش واحد اندازه‌گیری' : 'تعریف واحد جدید'}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-xs">
              انصراف
            </button>
            <button type="submit" form="unit-form" className="px-4 py-1.5 rounded brand-btn text-xs font-semibold">
              ذخیره
            </button>
          </>
        }
      >
        <form id="unit-form" onSubmit={save} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">نام واحد *</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً: کیسه، پالت، جعبه..." className={INPUT_CLS} />
            </div>
            <div>
              <label className="block font-medium mb-1">نماد کوتاه</label>
              <input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="مثلاً: کیسه" className={INPUT_CLS} />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">ضریب تبدیل پیش‌فرض (معادل چند عدد)</label>
            <NumberInput value={multiplier} onChange={setMultiplier} min={1} className={INPUT_CLS} />
          </div>
          <div>
            <label className="block font-medium mb-1">توضیحات</label>
            <input value={desc} onChange={(e) => setDesc(e.target.value)} className={INPUT_CLS} />
          </div>
          {editing && !editing.is_base && (
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
              واحد فعال باشد
            </label>
          )}
        </form>
      </Modal>
    </div>
  );
}
