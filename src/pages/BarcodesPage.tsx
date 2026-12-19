import React, { useCallback, useEffect, useState } from 'react';
import { Printer, Save, Search, FileSpreadsheet } from 'lucide-react';
import { api, downloadCsvFile } from '../lib/api';
import { formatJalali, formatNumberFa, formatToman, toPersianDigits } from '../lib/jalali';
import type { Batch, LabelShape, LabelTemplate, LabelTemplateConfig } from '../types';
import { BarcodeSvg } from '../components/BarcodeSvg';
import { NumberInput, useToast } from '../components/UiPrimitives';
import { PrintCenterModal } from '../components/PrintCenterModal';

const SHAPE_OPTIONS: Array<{ id: LabelShape; label: string }> = [
  { id: 'rect', label: 'مستطیل استاندارد' },
  { id: 'rounded', label: 'گرد گوشه' },
  { id: 'pill', label: 'کپسولی (Pill)' },
  { id: 'circle', label: 'دایره‌ای' },
  { id: 'shelf', label: 'لیبل قفسه (Shelf Tag)' },
];

function LabelCard({ batch, config }: { batch: Batch; config: LabelTemplateConfig }) {
  const shape = config.shape ?? 'rect';
  const radius =
    shape === 'circle'
      ? '9999px'
      : shape === 'pill'
      ? `${Math.max(8, config.labelHeightMm / 2)}mm`
      : shape === 'rounded'
      ? `${config.borderRadiusMm ?? 4}mm`
      : `${config.borderRadiusMm ?? 0}mm`;

  const showBorder = config.showBorder !== false;
  const barW = config.barWidth ?? (config.labelWidthMm <= 42 ? 1.0 : 1.25);

  return (
    <div
      dir="rtl"
      className={`bg-white text-slate-900 flex flex-col justify-between items-center text-center overflow-hidden box-border ${
        showBorder
          ? shape === 'shelf'
            ? 'border-2 border-slate-900'
            : 'border border-slate-300'
          : 'border border-transparent'
      }`}
      style={{
        width: `${config.labelWidthMm}mm`,
        height: `${config.labelHeightMm}mm`,
        borderRadius: radius,
        padding: shape === 'circle' ? '3.5mm' : '1.5mm 2mm',
        fontSize: `${config.fontSizePx}px`,
        lineHeight: 1.25,
        breakInside: 'avoid',
        pageBreakInside: 'avoid',
      }}
    >
      {config.showProductName && (
        <div
          className={`w-full font-bold text-slate-900 truncate ${
            shape === 'shelf' ? 'bg-slate-900 text-white py-0.5 px-1 rounded-sm' : ''
          }`}
        >
          {config.storePrefix ? `${config.storePrefix} · ` : ''}
          {batch.product_name}
        </div>
      )}

      {config.showBarcode && (
        <div className="flex flex-col items-center justify-center my-0.5 w-full overflow-hidden">
          <BarcodeSvg
            value={batch.barcode}
            height={config.barcodeHeightPx}
            width={barW}
            displayValue={false}
            className="max-w-full"
          />
          {config.showBarcodeText && (
            <div className="font-mono text-[0.85em] tracking-wider text-slate-800 mt-0.5" dir="ltr">
              {batch.barcode}
            </div>
          )}
        </div>
      )}

      {(config.showSellPrice || config.showExpiryDate || config.showBatchNumber) && (
        <div className="w-full flex items-center justify-between gap-1 text-[0.9em] text-slate-800 border-t border-slate-200 pt-0.5 tabular-nums">
          <div className="truncate">
            {config.showExpiryDate && batch.expiry_date && <span>انقضا: {formatJalali(batch.expiry_date)}</span>}
            {!config.showExpiryDate && config.showBatchNumber && <span>سری {toPersianDigits(batch.batch_number)}</span>}
          </div>
          {config.showSellPrice && (
            <div
              className={`whitespace-nowrap ${config.boldPrice !== false ? 'font-bold' : 'font-medium'} ${
                shape === 'shelf' ? 'text-[1.25em]' : ''
              }`}
            >
              {formatToman(batch.sell_price)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function BarcodesPage() {
  const { showToast } = useToast();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [templates, setTemplates] = useState<LabelTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
  const [templateName, setTemplateName] = useState('');
  const [config, setConfig] = useState<LabelTemplateConfig | null>(null);
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [search, setSearch] = useState('');
  const [printOpen, setPrintOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [bs, ts] = await Promise.all([
        api<Batch[]>('/api/batches?onlyInStock=false'),
        api<LabelTemplate[]>('/api/templates/label'),
      ]);
      setBatches(bs);
      setTemplates(ts);
      if (ts.length > 0 && !selectedTemplateId) {
        const def = ts.find((x) => x.is_default === 1) ?? ts[0];
        setSelectedTemplateId(def.id);
        setTemplateName(def.name);
        setConfig({ ...def.config });
      }
      if (bs.length > 0) {
        setCounts((prev) => (Object.keys(prev).length === 0 ? { [bs[0].id]: 2 } : prev));
      }
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  }, [showToast, selectedTemplateId]);

  useEffect(() => {
    load();
  }, [load]);

  const selectTemplate = (id: number) => {
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    setSelectedTemplateId(t.id);
    setTemplateName(t.name);
    setConfig({ ...t.config });
  };

  const saveTemplate = async () => {
    if (!config || !templateName.trim()) return;
    try {
      const saved = await api<LabelTemplate>('/api/templates/label', {
        method: 'POST',
        body: JSON.stringify({ id: selectedTemplateId ?? undefined, name: templateName.trim(), is_default: true, config }),
      });
      showToast('تنظیمات قالب برچسب ذخیره شد.');
      setTemplates((prev) => prev.map((t) => (t.id === saved.id ? saved : { ...t, is_default: 0 })));
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  };

  const expandedLabels: Array<{ batch: Batch; idx: number }> = [];
  for (const b of batches) {
    const c = counts[b.id] ?? 0;
    for (let i = 0; i < c; i++) {
      expandedLabels.push({ batch: b, idx: i });
    }
  }

  const handlePrint = () => {
    if (!config) return;
    if (expandedLabels.length === 0) {
      showToast('حداقل یک برچسب برای چاپ انتخاب کنید.', 'error');
      return;
    }
    setPrintOpen(true);
  };

  const handleExportBarTender = () => {
    const selectedBatches = batches.filter((b) => (counts[b.id] ?? 0) > 0);
    if (selectedBatches.length === 0) {
      showToast('ابتدا حداقل یک سری با تعداد بیشتر از صفر انتخاب کنید.', 'error');
      return;
    }
    downloadCsvFile(
      'bartender-labels.csv',
      ['Barcode', 'ProductName', 'BatchNumber', 'SellPrice', 'ExpiryJalali', 'Copies'],
      selectedBatches.map((b) => [
        b.barcode,
        b.product_name ?? '',
        b.batch_number,
        b.sell_price,
        b.expiry_date ? formatJalali(b.expiry_date, 'numeric') : '',
        counts[b.id] ?? 1,
      ]),
    );
    showToast('فایل خروجی استاندارد BarTender (CSV UTF-8) دریافت شد.');
  };

  const filteredBatches = batches.filter(
    (b) =>
      !search.trim() ||
      (b.product_name ?? '').toLowerCase().includes(search.toLowerCase()) ||
      b.barcode.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <>
      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Right: Batch selection (4 cols) */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">انتخاب سری‌ها (بچ‌ها) و تعداد برچسب</h3>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جست‌وجوی نام کالا یا بارکد..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 py-1.5 pr-9 pl-3 text-xs focus:outline-none brand-ring"
              />
            </div>
          </div>
          <div className="max-h-[580px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {filteredBatches.map((b) => {
              const qty = counts[b.id] ?? 0;
              return (
                <div
                  key={b.id}
                  className={`p-3 flex items-center justify-between gap-2 ${qty > 0 ? 'brand-soft-bg' : ''}`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{b.product_name}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      بچ {toPersianDigits(b.batch_number)} · {b.barcode} · مانده: {formatNumberFa(b.remaining_qty)}
                    </div>
                  </div>
                  <NumberInput
                    value={qty}
                    onChange={(v) => setCounts((prev) => ({ ...prev, [b.id]: v }))}
                    className="w-16 rounded-lg border px-2 py-1 text-xs shrink-0"
                    ariaLabel={`تعداد برچسب برای ${b.product_name} بچ ${b.batch_number}`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Left: Settings + Live Preview (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          {config && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={selectedTemplateId ?? ''}
                    onChange={(e) => selectTemplate(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white"
                  >
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={saveTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    ذخیره قالب
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleExportBarTender}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    خروجی BarTender (CSV)
                  </button>
                  <button
                    type="button"
                    onClick={handlePrint}
                    className="brand-btn inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-semibold cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    چاپ ({formatNumberFa(expandedLabels.length)} برچسب)
                  </button>
                </div>
              </div>

              {/* Shape selector */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs text-slate-500 ml-1">شکل برچسب:</span>
                {SHAPE_OPTIONS.map((sh) => {
                  const active = (config.shape ?? 'rect') === sh.id;
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() =>
                        setConfig({
                          ...config,
                          shape: sh.id,
                          borderRadiusMm:
                            sh.id === 'rounded' ? 4 : sh.id === 'pill' ? Math.round(config.labelHeightMm / 2) : sh.id === 'circle' ? 25 : 0,
                        })
                      }
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                        active
                          ? 'brand-btn'
                          : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {sh.label}
                    </button>
                  );
                })}
              </div>

              {/* Dimensions & Rail / Margins */}
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">عرض (mm)</label>
                  <NumberInput value={config.labelWidthMm} min={20} onChange={(v) => setConfig({ ...config, labelWidthMm: v })} className="w-full rounded border px-2 py-1.5" />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">ارتفاع (mm)</label>
                  <NumberInput value={config.labelHeightMm} min={15} onChange={(v) => setConfig({ ...config, labelHeightMm: v })} className="w-full rounded border px-2 py-1.5" />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">ستون</label>
                  <NumberInput value={config.columns} min={1} onChange={(v) => setConfig({ ...config, columns: Math.max(1, v) })} className="w-full rounded border px-2 py-1.5" />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">فاصله افقی (mm)</label>
                  <NumberInput value={config.gapXMm} onChange={(v) => setConfig({ ...config, gapXMm: v })} className="w-full rounded border px-2 py-1.5" />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">فاصله عمودی (mm)</label>
                  <NumberInput value={config.gapYMm} onChange={(v) => setConfig({ ...config, gapYMm: v })} className="w-full rounded border px-2 py-1.5" />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">ارتفاع بارکد (px)</label>
                  <NumberInput value={config.barcodeHeightPx} min={16} onChange={(v) => setConfig({ ...config, barcodeHeightPx: v })} className="w-full rounded border px-2 py-1.5" />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">ریل چپ (mm)</label>
                  <NumberInput value={config.marginLeftMm} onChange={(v) => setConfig({ ...config, marginLeftMm: v })} className="w-full rounded border px-2 py-1.5" />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">ریل راست (mm)</label>
                  <NumberInput value={config.marginRightMm} onChange={(v) => setConfig({ ...config, marginRightMm: v })} className="w-full rounded border px-2 py-1.5" />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">حاشیه بالا (mm)</label>
                  <NumberInput value={config.marginTopMm} onChange={(v) => setConfig({ ...config, marginTopMm: v })} className="w-full rounded border px-2 py-1.5" />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">اندازه فونت (px)</label>
                  <NumberInput value={config.fontSizePx} min={6} onChange={(v) => setConfig({ ...config, fontSizePx: v })} className="w-full rounded border px-2 py-1.5" />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">گردی گوشه (mm)</label>
                  <NumberInput value={config.borderRadiusMm ?? 0} onChange={(v) => setConfig({ ...config, borderRadiusMm: v })} className="w-full rounded border px-2 py-1.5" />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">ضخامت خطوط بارکد</label>
                  <select
                    value={String(config.barWidth ?? 1.25)}
                    onChange={(e) => setConfig({ ...config, barWidth: Number(e.target.value) })}
                    className="w-full rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1.5"
                  >
                    <option value="0.9">باریک (0.9)</option>
                    <option value="1">استاندارد ظریف (1.0)</option>
                    <option value="1.25">استاندارد (1.25)</option>
                    <option value="1.5">درشت (1.5)</option>
                    <option value="1.8">خیلی درشت (1.8)</option>
                  </select>
                </div>
              </div>

              {/* Toggles */}
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-700 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800">
                {(
                  [
                    ['showProductName', 'نام محصول'],
                    ['showBarcode', 'بارکد Code128'],
                    ['showBarcodeText', 'کد متنی زیر بارکد'],
                    ['showSellPrice', 'قیمت فروش'],
                    ['boldPrice', 'قیمت درشت / Bold'],
                    ['showExpiryDate', 'تاریخ انقضا (شمسی)'],
                    ['showBatchNumber', 'شماره سری'],
                    ['showBorder', 'نمایش کادر دور برچسب'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={key === 'showBorder' || key === 'boldPrice' ? config[key] !== false : config[key]}
                      onChange={(e) => setConfig({ ...config, [key]: e.target.checked })}
                      className="rounded border-slate-300"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Live preview */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/70 p-5 overflow-auto min-h-[300px]">
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              پیش‌نمایش زنده (مقیاس میلی‌متری واقعی هنگام چاپ و خروجی استاندارد برای نرم‌افزار BarTender)
            </div>
            {config && expandedLabels.length > 0 ? (
              <div
                className="grid w-fit mx-auto"
                style={{
                  gridTemplateColumns: `repeat(${config.columns}, ${config.labelWidthMm}mm)`,
                  columnGap: `${config.gapXMm}mm`,
                  rowGap: `${config.gapYMm}mm`,
                }}
              >
                {expandedLabels.slice(0, 60).map(({ batch, idx }) => (
                  <LabelCard key={`${batch.id}-${idx}`} batch={batch} config={config} />
                ))}
              </div>
            ) : (
              <div className="text-center text-sm text-slate-500 py-12">
                از ستون سمت راست حداقل برای یک بچ تعداد برچسب را بزرگ‌تر از صفر وارد کنید.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* PrintCenterModal for Barcodes (OS Printer Picker + PDF Download) */}
      {config && expandedLabels.length > 0 && (
        <PrintCenterModal
          open={printOpen}
          onClose={() => setPrintOpen(false)}
          title={`برچسب بارکد (${formatNumberFa(expandedLabels.length)} عدد)`}
          filename="barcode-labels.pdf"
          defaultPaper="custom"
          defaultWidthMm={config.pageWidthMm}
          defaultHeightMm={config.pageHeightMm || null}
        >
          <div
            className="bg-white p-1"
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${config.columns}, ${config.labelWidthMm}mm)`,
              columnGap: `${config.gapXMm}mm`,
              rowGap: `${config.gapYMm}mm`,
              paddingTop: `${config.marginTopMm}mm`,
              paddingRight: `${config.marginRightMm}mm`,
              paddingBottom: `${config.marginBottomMm}mm`,
              paddingLeft: `${config.marginLeftMm}mm`,
            }}
          >
            {expandedLabels.map(({ batch, idx }) => (
              <LabelCard key={`p-${batch.id}-${idx}`} batch={batch} config={config} />
            ))}
          </div>
        </PrintCenterModal>
      )}
    </>
  );
}
