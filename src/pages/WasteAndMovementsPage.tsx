import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../lib/api';
import { formatJalali, formatNumberFa, formatToman, todayIso, toPersianDigits } from '../lib/jalali';
import type { Batch, StockMovement, WasteRecord } from '../types';
import { EmptyState, Modal, NumberInput, useToast } from '../components/UiPrimitives';
import { JalaliDatePicker } from '../components/JalaliDatePicker';

const MOVEMENT_LABELS: Record<string, string> = {
  purchase: 'خرید / ورود',
  sale: 'فروش',
  sale_return: 'مرجوعی فروش',
  sale_void: 'ابطال فاکتور',
  purchase_return: 'مرجوعی خرید',
  adjustment: 'تعدیل انبارگردانی',
  waste: 'ضایعات',
};

const INPUT_CLS =
  'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-sm brand-ring focus:outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500';

export function WasteAndMovementsPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'waste' | 'kardex'>('waste');
  const [waste, setWaste] = useState<WasteRecord[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);

  const [addOpen, setAddOpen] = useState(false);
  const [batchId, setBatchId] = useState<string>('');
  const [qty, setQty] = useState(1);
  const [reason, setReason] = useState('');
  const [wasteDate, setWasteDate] = useState(todayIso());

  const load = useCallback(async () => {
    try {
      const [w, m, b] = await Promise.all([
        api<WasteRecord[]>('/api/waste'),
        api<StockMovement[]>('/api/stock-movements?limit=200'),
        api<Batch[]>('/api/batches?onlyInStock=true'),
      ]);
      setWaste(w);
      setMovements(m);
      setBatches(b);
      if (b.length > 0 && !batchId) setBatchId(String(b[0].id));
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  }, [showToast, batchId]);

  useEffect(() => {
    load();
  }, [load]);

  const submitWaste = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/api/waste', {
        method: 'POST',
        body: JSON.stringify({ batch_id: Number(batchId), qty, reason: reason.trim(), waste_date: wasteDate }),
      });
      showToast('ضایعات ثبت و از موجودی و سود خالص کسر شد.');
      setAddOpen(false);
      setQty(1);
      setReason('');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const selectedBatch = batches.find((b) => String(b.id) === batchId);
  const totalLoss = waste.reduce((s, w) => s + w.total_loss, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setTab('waste')}
            className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
              tab === 'waste'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            ضایعات ({formatNumberFa(waste.length)})
          </button>
          <button
            type="button"
            onClick={() => setTab('kardex')}
            className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
              tab === 'kardex'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            کاردکس کل انبار
          </button>
        </div>

        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-700 text-sm font-medium text-white hover:bg-rose-800 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          ثبت ضایعات جدید
        </button>
      </div>

      {tab === 'waste' ? (
        <div className="space-y-3">
          <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            مجموع زیان ضایعات ثبت‌شده: <strong className="text-rose-700 dark:text-rose-400">{formatToman(totalLoss)}</strong>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {waste.length === 0 ? (
              <EmptyState
                title="ضایعاتی ثبت نشده است"
                description="کالاهای تاریخ‌گذشته یا خراب را اینجا ثبت کنید تا در گزارش سود خالص لحاظ شود."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <th className="py-3 px-4">کالا / سری</th>
                      <th className="py-3 px-3 text-center">تعداد</th>
                      <th className="py-3 px-3">قیمت خرید واحد</th>
                      <th className="py-3 px-3">زیان کل</th>
                      <th className="py-3 px-3">تاریخ</th>
                      <th className="py-3 px-4">دلیل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {waste.map((w) => (
                      <tr key={w.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{w.product_name}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            بچ {toPersianDigits(w.batch_number)} · {w.batch_barcode}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center tabular-nums">{formatNumberFa(w.qty)}</td>
                        <td className="py-3 px-3 tabular-nums text-xs">{formatToman(w.unit_cost)}</td>
                        <td className="py-3 px-3 tabular-nums font-bold text-rose-700 dark:text-rose-400">{formatToman(w.total_loss)}</td>
                        <td className="py-3 px-3 tabular-nums text-xs">{formatJalali(w.waste_date)}</td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">{w.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4">کالا / سری</th>
                  <th className="py-3 px-3">نوع عملیات</th>
                  <th className="py-3 px-3 text-center">تغییر موجودی</th>
                  <th className="py-3 px-3 text-center">مانده پس از حرکت</th>
                  <th className="py-3 px-3">تاریخ</th>
                  <th className="py-3 px-4">شرح / دلیل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {movements.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{m.product_name}</div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                        بچ {toPersianDigits(m.batch_number)} · {m.batch_barcode}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-700 dark:text-slate-300">
                      {MOVEMENT_LABELS[m.type] ?? m.type}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-center font-bold tabular-nums ${
                        m.qty_change > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                      }`}
                      dir="ltr"
                    >
                      {m.qty_change > 0 ? `+${formatNumberFa(m.qty_change)}` : formatNumberFa(m.qty_change)}
                    </td>
                    <td className="py-2.5 px-3 text-center tabular-nums">{formatNumberFa(m.qty_after)}</td>
                    <td className="py-2.5 px-3 tabular-nums text-slate-600 dark:text-slate-400">{formatJalali(m.created_at)}</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="ثبت ضایعات کالا"
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200"
            >
              انصراف
            </button>
            <button type="submit" form="w-page-form" className="px-4 py-2 rounded-lg bg-rose-700 text-sm text-white hover:bg-rose-800">
              ثبت ضایعات
            </button>
          </>
        }
      >
        <form id="w-page-form" onSubmit={submitWaste} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">انتخاب بچ</label>
            <select value={batchId} onChange={(e) => setBatchId(e.target.value)} className={INPUT_CLS}>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.product_name} — بچ {toPersianDigits(b.batch_number)} (مانده: {formatNumberFa(b.remaining_qty)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">تعداد</label>
              <NumberInput value={qty} onChange={setQty} min={1} className={INPUT_CLS} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">تاریخ</label>
              <JalaliDatePicker value={wasteDate} onChange={(iso) => setWasteDate(iso || todayIso())} />
            </div>
          </div>
          {selectedBatch && (
            <div className="text-xs text-rose-700 dark:text-rose-400 tabular-nums">
              زیان محاسبه‌شده (به قیمت خرید): {formatToman(qty * selectedBatch.buy_price)}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">دلیل ضایعات *</label>
            <input required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="تاریخ‌گذشته / آسیب‌دیده" className={INPUT_CLS} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
