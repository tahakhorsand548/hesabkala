import React, { useCallback, useEffect, useState } from 'react';
import { Printer, RotateCcw, Ban, Eye, Search } from 'lucide-react';
import { api } from '../lib/api';
import { formatJalali, formatNumberFa, formatToman, getJalaliRangePreset, toPersianDigits } from '../lib/jalali';
import type { InvoiceTemplate, SalesInvoice } from '../types';
import { EmptyState, Modal, NumberInput, useToast } from '../components/UiPrimitives';
import { JalaliDatePicker } from '../components/JalaliDatePicker';
import { InvoicePreview } from '../components/InvoicePreview';
import { PrintCenterModal } from '../components/PrintCenterModal';

export function SalesHistoryPage() {
  const { showToast } = useToast();
  const initialRange = getJalaliRangePreset('this_month');
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [sales, setSales] = useState<SalesInvoice[]>([]);
  const [templates, setTemplates] = useState<InvoiceTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
  const [detail, setDetail] = useState<SalesInvoice | null>(null);
  const [printOpen, setPrintOpen] = useState(false);

  const [voidTarget, setVoidTarget] = useState<SalesInvoice | null>(null);
  const [voidReason, setVoidReason] = useState('');

  const [returnTarget, setReturnTarget] = useState<{ id: number; name: string; maxQty: number } | null>(null);
  const [retQty, setRetQty] = useState(1);
  const [retReason, setRetReason] = useState('');

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      if (status) qs.set('status', status);
      if (search.trim()) qs.set('search', search.trim());
      const [s, t] = await Promise.all([
        api<SalesInvoice[]>(`/api/sales?${qs.toString()}`),
        api<InvoiceTemplate[]>('/api/templates/invoice'),
      ]);
      setSales(s);
      setTemplates(t);
      if (t.length > 0 && !selectedTemplateId) {
        setSelectedTemplateId((t.find((x) => x.is_default === 1) ?? t[0]).id);
      }
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  }, [from, to, status, search, showToast, selectedTemplateId]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = async (id: number) => {
    try {
      const inv = await api<SalesInvoice>(`/api/sales/${id}`);
      setDetail(inv);
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const confirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    try {
      await api(`/api/sales/${voidTarget.id}/void`, {
        method: 'POST',
        body: JSON.stringify({ reason: voidReason.trim() }),
      });
      showToast('فاکتور باطل شد و موجودی کالاها به بچ‌های مربوطه بازگشت.');
      setVoidTarget(null);
      setVoidReason('');
      if (detail?.id === voidTarget.id) setDetail(null);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const confirmReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget || !detail) return;
    try {
      const updated = await api<SalesInvoice>('/api/sales/return-item', {
        method: 'POST',
        body: JSON.stringify({ sale_item_id: returnTarget.id, qty: retQty, reason: retReason.trim() }),
      });
      showToast('مرجوعی کالا ثبت و به موجودی بچ اضافه شد.');
      setReturnTarget(null);
      setRetReason('');
      setDetail(updated);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const activeTemplate = templates.find((t) => t.id === selectedTemplateId) ?? templates[0];

  return (
    <>
      <div className="no-print space-y-5">
        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              جستجو (نام مشتری، تلفن، شماره فاکتور، نام کالا)
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جستجو در فاکتورهای فروش..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 pr-9 pl-3 py-2 text-xs focus:outline-none brand-ring"
              />
            </div>
          </div>
          <div className="w-40">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">از تاریخ (شمسی)</label>
            <JalaliDatePicker value={from} onChange={(iso) => setFrom(iso || '')} allowClear />
          </div>
          <div className="w-40">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">تا تاریخ (شمسی)</label>
            <JalaliDatePicker value={to} onChange={(iso) => setTo(iso || '')} allowClear />
          </div>
          <div className="w-32">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">وضعیت</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs"
            >
              <option value="">همه</option>
              <option value="active">نهایی</option>
              <option value="voided">باطل‌شده</option>
            </select>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
          {sales.length === 0 ? (
            <EmptyState
              title="فاکتوری در این بازه یافت نشد"
              description="عبارت جستجو یا بازهٔ تاریخ را تغییر دهید یا از صفحهٔ صندوق فاکتور جدید ثبت کنید."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4">شماره فاکتور</th>
                    <th className="py-3 px-3">مشتری</th>
                    <th className="py-3 px-3">کالاها</th>
                    <th className="py-3 px-3">تاریخ</th>
                    <th className="py-3 px-3">مبلغ کل</th>
                    <th className="py-3 px-3">سود ناخالص</th>
                    <th className="py-3 px-3">وضعیت</th>
                    <th className="py-3 px-4 text-left">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sales.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono text-xs font-semibold" dir="ltr">
                        {s.invoice_number}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-slate-900 dark:text-white">{s.customer_display_name}</div>
                        {s.customer_shop_name && <div className="text-[11px] text-slate-500">{s.customer_shop_name}</div>}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-500 dark:text-slate-400 max-w-xs truncate">
                        {s.product_names || '—'}
                      </td>
                      <td className="py-3 px-3 tabular-nums text-xs">{formatJalali(s.sale_date)}</td>
                      <td className="py-3 px-3 tabular-nums font-medium">{formatToman(s.total_amount)}</td>
                      <td
                        className={`py-3 px-3 tabular-nums text-xs font-semibold ${
                          s.gross_profit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {formatToman(s.gross_profit)}
                      </td>
                      <td
                        className={`py-3 px-3 text-xs font-medium ${
                          s.status === 'voided' ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {s.status === 'voided' ? 'باطل‌شده' : 'نهایی'}
                      </td>
                      <td className="py-3 px-4 text-left whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDetail(s.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            مشاهده / چاپ
                          </button>
                          {s.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidTarget(s);
                                setVoidReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-xs text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              ابطال
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Detail / Print / Return Modal */}
      <Modal
        open={Boolean(detail) && !printOpen}
        onClose={() => setDetail(null)}
        title={`فاکتور ${detail?.invoice_number ?? ''}`}
        subtitle={detail ? `${detail.customer_display_name} · ${formatJalali(detail.sale_date)}` : undefined}
        maxWidthClass="max-w-4xl"
        footer={
          <>
            <select
              value={selectedTemplateId ?? ''}
              onChange={(e) => setSelectedTemplateId(Number(e.target.value))}
              className="rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs ml-auto"
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <button type="button" onClick={() => setDetail(null)} className="px-4 py-1.5 rounded border border-slate-300 dark:border-slate-600 text-xs">
              بستن
            </button>
            <button
              type="button"
              onClick={() => activeTemplate && setPrintOpen(true)}
              className="brand-btn inline-flex items-center gap-1.5 px-4 py-1.5 rounded text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              چاپ و دانلود PDF
            </button>
          </>
        }
      >
        {detail && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">اقلام فاکتور و مرجوعی</h4>
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                    <th className="py-2">کالا</th>
                    <th className="py-2 text-center">تعداد</th>
                    <th className="py-2 text-center">مرجوع</th>
                    <th className="py-2 text-left">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(detail.items ?? []).map((it) => {
                    const maxRet = it.qty - it.returned_qty;
                    return (
                      <tr key={it.id}>
                        <td className="py-2">
                          <div className="font-medium text-slate-900 dark:text-white">{it.product_name}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            بچ {toPersianDigits(it.batch_number)} · فروش {formatToman(it.unit_price)} · خرید {formatToman(it.buy_price_snapshot)}
                          </div>
                        </td>
                        <td className="py-2 text-center tabular-nums">{formatNumberFa(it.qty)}</td>
                        <td className="py-2 text-center tabular-nums text-rose-700 dark:text-rose-400">{formatNumberFa(it.returned_qty)}</td>
                        <td className="py-2 text-left">
                          {detail.status === 'active' && maxRet > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setReturnTarget({ id: it.id, name: it.product_name, maxQty: maxRet });
                                setRetQty(1);
                                setRetReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              مرجوع
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {detail.status === 'voided' && detail.void_reason && (
                <div className="text-xs text-rose-700 dark:text-rose-400 border-t border-slate-200 dark:border-slate-800 pt-2">
                  دلیل ابطال: {detail.void_reason}
                </div>
              )}
            </div>
            <div className="bg-slate-100 dark:bg-slate-800 p-3 rounded-xl overflow-auto max-h-[60vh]">
              {activeTemplate && <InvoicePreview invoice={detail} config={activeTemplate.config} />}
            </div>
          </div>
        )}
      </Modal>

      {/* Void modal */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={`ابطال فاکتور ${voidTarget?.invoice_number ?? ''}`}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        footer={
          <>
            <button type="button" onClick={() => setVoidTarget(null)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-sm">
              انصراف
            </button>
            <button type="submit" form="void-form" className="px-4 py-2 rounded-lg bg-rose-700 text-sm text-white cursor-pointer">
              تأیید ابطال
            </button>
          </>
        }
      >
        <form id="void-form" onSubmit={confirmVoid} className="space-y-3">
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            با ابطال این فاکتور، تمامی اقلام آن به موجودی بچ‌های مربوطه برگردانده می‌شوند و در تاریخچه باقی می‌ماند.
          </p>
          <input
            required
            value={voidReason}
            onChange={(e) => setVoidReason(e.target.value)}
            placeholder="دلیل ابطال فاکتور..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
          />
        </form>
      </Modal>

      {/* Return item modal */}
      <Modal
        open={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        title={`مرجوعی فروش: ${returnTarget?.name ?? ''}`}
        maxWidthClass="max-w-md"
        zIndexClass="z-50"
        footer={
          <>
            <button type="button" onClick={() => setReturnTarget(null)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-sm">
              انصراف
            </button>
            <button type="submit" form="ret-sale-form" className="px-4 py-2 rounded-lg bg-rose-700 text-sm text-white cursor-pointer">
              ثبت مرجوعی
            </button>
          </>
        }
      >
        <form id="ret-sale-form" onSubmit={confirmReturn} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">
              تعداد برگشتی (حداکثر {returnTarget ? formatNumberFa(returnTarget.maxQty) : '۰'})
            </label>
            <NumberInput value={retQty} onChange={setRetQty} min={1} className="w-full rounded-lg border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">دلیل مرجوعی *</label>
            <input
              required
              value={retReason}
              onChange={(e) => setRetReason(e.target.value)}
              placeholder="برگشت کالا به انبار"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>
        </form>
      </Modal>

      {detail && activeTemplate && (
        <PrintCenterModal
          open={printOpen}
          onClose={() => setPrintOpen(false)}
          title={`فاکتور فروش ${detail.invoice_number}`}
          filename={`sale-${detail.invoice_number}.pdf`}
          defaultPaper={
            activeTemplate.config.paperType === 'a5'
              ? 'a5'
              : activeTemplate.config.paperType === 'a4'
              ? 'a4'
              : activeTemplate.config.paperType === 'thermal58'
              ? 'thermal58'
              : 'thermal80'
          }
        >
          <InvoicePreview invoice={detail} config={activeTemplate.config} forPrint />
        </PrintCenterModal>
      )}
    </>
  );
}
