import React, { useCallback, useEffect, useState } from 'react';
import { Printer, Save, Plus, Trash2, Upload } from 'lucide-react';
import { api } from '../lib/api';
import { todayIso } from '../lib/jalali';
import type { InvoiceTemplate, InvoiceTemplateConfig, SalesInvoice } from '../types';
import { InvoicePreview, triggerInvoicePrint } from '../components/InvoicePreview';
import { NumberInput, useToast } from '../components/UiPrimitives';

const SAMPLE_INVOICE: SalesInvoice = {
  id: 0,
  invoice_number: 'INV-1024-8842',
  customer_id: 1,
  customer_display_name: 'مرتضی رضایی',
  customer_phone: '09123456789',
  customer_shop_name: 'سوپرمارکت رضایی',
  sale_date: todayIso(),
  subtotal: 1290000,
  item_discount_total: 40000,
  invoice_discount: 0,
  total_amount: 1250000,
  total_cost: 980000,
  gross_profit: 270000,
  status: 'active',
  void_reason: null,
  note: 'تحویل در محل فروشگاه',
  created_at: new Date().toISOString(),
  items: [
    {
      id: 1,
      sales_invoice_id: 0,
      product_id: 1,
      batch_id: 1,
      product_name: 'روغن آفتابگردان ۱ لیتری',
      batch_number: 1,
      batch_barcode: 'SP000100150',
      expiry_date: todayIso(),
      qty: 6,
      returned_qty: 0,
      unit_price: 90000,
      default_sell_price: 88000,
      buy_price_snapshot: 72000,
      discount_amount: 40000,
      line_total: 500000,
      line_profit: 68000,
    },
    {
      id: 2,
      sales_invoice_id: 0,
      product_id: 2,
      batch_id: 2,
      product_name: 'برنج طارم هاشمی ۵ کیلویی',
      batch_number: 1,
      batch_barcode: 'SP000300124',
      expiry_date: todayIso(),
      qty: 1,
      returned_qty: 0,
      unit_price: 540000,
      default_sell_price: 540000,
      buy_price_snapshot: 460000,
      discount_amount: 0,
      line_total: 540000,
      line_profit: 80000,
    },
    {
      id: 3,
      sales_invoice_id: 0,
      product_id: 3,
      batch_id: 3,
      product_name: 'چای سیاه ممتاز ۵۰۰ گرمی',
      batch_number: 1,
      batch_barcode: 'SP000400161',
      expiry_date: todayIso(),
      qty: 1,
      returned_qty: 0,
      unit_price: 210000,
      default_sell_price: 215000,
      buy_price_snapshot: 165000,
      discount_amount: 0,
      line_total: 210000,
      line_profit: 45000,
    },
  ],
  payments: [
    { id: 1, sales_invoice_id: 0, method: 'card', amount: 750000, cheque_id: null, created_at: '' },
    { id: 2, sales_invoice_id: 0, method: 'cash', amount: 500000, cheque_id: null, created_at: '' },
  ],
};

const FIELD_LABELS: Array<[keyof InvoiceTemplateConfig['fields'], string]> = [
  ['invoiceNumber', 'شماره فاکتور'],
  ['jalaliDate', 'تاریخ شمسی'],
  ['customerInfo', 'مشخصات مشتری'],
  ['paymentBreakdown', 'جزئیات روش پرداخت'],
  ['rowIndex', 'شماره ردیف'],
  ['productName', 'نام کالا'],
  ['batchCode', 'کد بچ / بارکد'],
  ['qty', 'تعداد'],
  ['unitPrice', 'قیمت واحد'],
  ['discount', 'تخفیف'],
  ['lineTotal', 'جمع ردیف'],
  ['subtotalSummary', 'جمع کل و خلاصه'],
  ['notes', 'توضیحات'],
  ['signatureLine', 'جای مهر و امضا'],
  ['invoiceBarcode', 'بارکد شماره فاکتور'],
];

const ACCENT_SWATCHES = ['#0F766E', '#0369A1', '#BE123C', '#B45309', '#6D28D9', '#1E293B'];

export function InvoiceTemplatesPage() {
  const { showToast } = useToast();
  const [templates, setTemplates] = useState<InvoiceTemplate[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [config, setConfig] = useState<InvoiceTemplateConfig | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await api<InvoiceTemplate[]>('/api/templates/invoice');
      setTemplates(list);
      if (list.length > 0 && activeId === null) {
        const def = list.find((t) => t.is_default === 1) ?? list[0];
        setActiveId(def.id);
        setName(def.name);
        setIsDefault(def.is_default === 1);
        setConfig({ ...def.config, fields: { ...def.config.fields } });
      }
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  }, [showToast, activeId]);

  useEffect(() => {
    load();
  }, [load]);

  const selectTemplate = (t: InvoiceTemplate) => {
    setActiveId(t.id);
    setName(t.name);
    setIsDefault(t.is_default === 1);
    setConfig({ ...t.config, fields: { ...t.config.fields } });
  };

  const handleSave = async (asNew = false) => {
    if (!config || !name.trim()) return;
    try {
      const saved = await api<InvoiceTemplate>('/api/templates/invoice', {
        method: 'POST',
        body: JSON.stringify({
          id: asNew ? undefined : activeId ?? undefined,
          name: asNew ? `${name.trim()} (جدید)` : name.trim(),
          is_default: isDefault,
          config,
        }),
      });
      showToast(asNew ? 'قالب جدید ساخته شد.' : 'قالب فاکتور ذخیره شد.');
      const fresh = await api<InvoiceTemplate[]>('/api/templates/invoice');
      setTemplates(fresh);
      setActiveId(saved.id);
      setName(saved.name);
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const handleDelete = async () => {
    if (!activeId) return;
    try {
      await api(`/api/templates/invoice/${activeId}`, { method: 'DELETE' });
      showToast('قالب حذف شد.');
      setActiveId(null);
      load();
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const handleLogoUpload = (file: File | undefined) => {
    if (!file || !config) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setConfig({ ...config, logoDataUrl: reader.result, showLogo: true });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <>
      <div className="no-print space-y-5">
        {/* Template selector bar */}
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="flex items-center gap-1 p-1 bg-slate-200/80 dark:bg-slate-800 rounded-xl overflow-x-auto">
            {templates.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => selectTemplate(t)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  activeId === t.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.name}
                {t.is_default === 1 && <span className="brand-text mr-1">· پیش‌فرض</span>}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              کپی به قالب جدید
            </button>
            <button
              type="button"
              onClick={() => config && triggerInvoicePrint(config)}
              className="brand-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              چاپ آزمایشی
            </button>
          </div>
        </div>

        {config && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Designer Controls */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">تنظیمات قالب فاکتور</h3>
                {templates.length > 1 && (
                  <button type="button" onClick={handleDelete} className="text-rose-700 dark:text-rose-400 inline-flex items-center gap-1 hover:underline cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                    حذف قالب
                  </button>
                )}
              </div>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">نام قالب</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} className="rounded border-slate-300" />
                استفاده به عنوان قالب پیش‌فرض چاپ فاکتور
              </label>

              {/* Style options */}
              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">سبک سربرگ</label>
                  <select
                    value={config.headerStyle ?? 'centered'}
                    onChange={(e) => setConfig({ ...config, headerStyle: e.target.value as any })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-1.5"
                  >
                    <option value="centered">وسط‌چین کلاسیک</option>
                    <option value="split">دوستونه (چپ/راست)</option>
                    <option value="boxed">کادردار رنگی</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">سبک خطوط</label>
                  <select
                    value={config.borderStyle ?? 'dashed'}
                    onChange={(e) => setConfig({ ...config, borderStyle: e.target.value as any })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-1.5"
                  >
                    <option value="dashed">خط‌چین (حرارتی)</option>
                    <option value="solid">خط صاف (رسمی)</option>
                    <option value="none">ساده بدون خط</option>
                  </select>
                </div>
              </div>

              {/* Accent color swatches */}
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">رنگ اصلی فاکتور:</span>
                <div className="flex items-center gap-1.5">
                  {ACCENT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setConfig({ ...config, accentColor: hex })}
                      aria-label={`رنگ ${hex}`}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                        (config.accentColor || '#0F766E') === hex ? 'scale-110 border-slate-900 dark:border-white' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">عرض کاغذ (mm)</label>
                  <NumberInput value={config.paperWidthMm} min={50} onChange={(v) => setConfig({ ...config, paperWidthMm: v })} className="w-full rounded border px-2 py-1.5" />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">اندازه فونت (px)</label>
                  <NumberInput value={config.fontSizePx} min={8} onChange={(v) => setConfig({ ...config, fontSizePx: v })} className="w-full rounded border px-2 py-1.5" />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">حاشیه (mm)</label>
                  <NumberInput value={config.paddingMm} onChange={(v) => setConfig({ ...config, paddingMm: v })} className="w-full rounded border px-2 py-1.5" />
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <input
                  value={config.storeName}
                  onChange={(e) => setConfig({ ...config, storeName: e.target.value })}
                  placeholder="نام فروشگاه"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
                />
                <input
                  value={config.storeSlogan ?? ''}
                  onChange={(e) => setConfig({ ...config, storeSlogan: e.target.value })}
                  placeholder="شعار / زیرعنوان فروشگاه (اختیاری)"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
                />
                <input
                  value={config.storePhone}
                  onChange={(e) => setConfig({ ...config, storePhone: e.target.value })}
                  placeholder="شماره تلفن"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
                />
                <input
                  value={config.storeAddress}
                  onChange={(e) => setConfig({ ...config, storeAddress: e.target.value })}
                  placeholder="آدرس فروشگاه"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
                />
                <textarea
                  rows={2}
                  value={config.footerText}
                  onChange={(e) => setConfig({ ...config, footerText: e.target.value })}
                  placeholder="متن پایین فاکتور"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
                />
                <input
                  value={config.footerNote2 ?? ''}
                  onChange={(e) => setConfig({ ...config, footerNote2: e.target.value })}
                  placeholder="متن ثانویه پایین فاکتور (مثلاً شرایط مرجوعی یا شماره حساب)"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
                />
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.showLogo}
                      onChange={(e) => setConfig({ ...config, showLogo: e.target.checked })}
                      className="rounded border-slate-300"
                    />
                    نمایش لوگو
                  </label>
                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700">
                    <Upload className="w-3.5 h-3.5" />
                    آپلود لوگو
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleLogoUpload(e.target.files?.[0])} />
                  </label>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="font-semibold text-slate-800 dark:text-slate-200 mb-2">فیلدهای قابل نمایش</div>
                <div className="grid grid-cols-2 gap-2">
                  {FIELD_LABELS.map(([key, label]) => (
                    <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={Boolean(config.fields[key])}
                        onChange={(e) => setConfig({ ...config, fields: { ...config.fields, [key]: e.target.checked } })}
                        className="rounded border-slate-300"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleSave(false)}
                className="brand-btn w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
              >
                <Save className="w-4 h-4" />
                ذخیره تغییرات قالب
              </button>
            </div>

            {/* Live Preview */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/70 p-6 overflow-auto shadow-sm">
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-3 text-center">
                پیش‌نمایش زنده فاکتور (کاغذ {config.paperWidthMm}mm)
              </div>
              <InvoicePreview invoice={SAMPLE_INVOICE} config={config} />
            </div>
          </div>
        )}
      </div>

      {config && (
        <div className="print-only">
          <InvoicePreview invoice={SAMPLE_INVOICE} config={config} forPrint />
        </div>
      )}
    </>
  );
}
