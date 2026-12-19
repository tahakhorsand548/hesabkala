import React, { useRef, useState } from 'react';
import { FileDown, Printer, Loader2 } from 'lucide-react';
import { Modal, useToast } from './UiPrimitives';
import {
  downloadElementAsPdf,
  PAPER_DIMENSIONS,
  printElementIsolated,
  type PrintPaperPreset,
} from '../lib/print';

export function PrintCenterModal({
  open,
  onClose,
  title,
  filename,
  defaultPaper = 'thermal80',
  defaultWidthMm,
  defaultHeightMm,
  defaultPrinterName = '',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  filename: string;
  defaultPaper?: PrintPaperPreset;
  defaultWidthMm?: number;
  defaultHeightMm?: number | null;
  defaultPrinterName?: string;
  children: React.ReactNode;
}) {
  const { showToast } = useToast();
  const previewRef = useRef<HTMLDivElement>(null);
  const [paper, setPaper] = useState<PrintPaperPreset>(defaultPaper);
  const [widthMm, setWidthMm] = useState<number>(
    defaultWidthMm ?? (defaultPaper === 'custom' ? 80 : PAPER_DIMENSIONS[defaultPaper].w),
  );
  const [heightMm, setHeightMm] = useState<number | null>(
    defaultHeightMm !== undefined ? defaultHeightMm : defaultPaper === 'custom' ? null : PAPER_DIMENSIONS[defaultPaper].h,
  );
  const [landscape, setLandscape] = useState(false);
  const [marginMm, setMarginMm] = useState(defaultPaper === 'thermal80' || defaultPaper === 'thermal58' ? 1 : 5);
  const [copies, setCopies] = useState(1);
  const [busyPdf, setBusyPdf] = useState(false);
  const [busyPrint, setBusyPrint] = useState(false);

  const handlePaperChange = (next: PrintPaperPreset) => {
    setPaper(next);
    if (next !== 'custom') {
      setWidthMm(PAPER_DIMENSIONS[next].w);
      setHeightMm(PAPER_DIMENSIONS[next].h);
      setMarginMm(next === 'thermal80' || next === 'thermal58' ? 1 : 5);
    }
  };

  const handlePrint = async () => {
    if (!previewRef.current) return;
    setBusyPrint(true);
    try {
      await printElementIsolated(previewRef.current, {
        title,
        paperWidthMm: widthMm,
        paperHeightMm: heightMm,
        landscape,
        marginMm,
        copies,
      });
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در ارسال به پرینتر', 'error');
    } finally {
      setBusyPrint(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!previewRef.current) return;
    setBusyPdf(true);
    try {
      await downloadElementAsPdf(previewRef.current, {
        filename,
        paperWidthMm: widthMm,
        paperHeightMm: heightMm,
        landscape,
        marginMm,
      });
      showToast('فایل PDF با موفقیت دانلود شد.');
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در ساخت فایل PDF', 'error');
    } finally {
      setBusyPdf(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`پیش‌نمایش چاپ و خروجی PDF — ${title}`}
      subtitle={
        defaultPrinterName
          ? `پرینتر پیش‌فرض پیشنهادی: ${defaultPrinterName} (در پنجرهٔ چاپ سیستم قابل انتخاب است)`
          : 'از پنجرهٔ چاپ سیستم می‌توانید پرینتر مورد نظر (فیش‌پرینتر، لیبل‌پرینتر یا پرینتر معمولی) را انتخاب کنید.'
      }
      maxWidthClass="max-w-5xl"
      zIndexClass="z-[70]"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            بستن
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busyPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 cursor-pointer"
            >
              {busyPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5 text-rose-600" />}
              دانلود فایل PDF
            </button>
            <button
              type="button"
              disabled={busyPrint}
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded brand-btn text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              {busyPrint ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
              چاپ (انتخاب پرینتر سیستم)
            </button>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Controls strip */}
        <div className="lg:col-span-4 space-y-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-md p-3 text-xs">
          <div className="font-bold text-slate-800 dark:text-slate-100 border-b border-slate-200 dark:border-slate-700 pb-1.5">
            تنظیمات چاپگر و کاغذ
          </div>
          <div>
            <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">اندازهٔ کاغذ</label>
            <select
              value={paper}
              onChange={(e) => handlePaperChange(e.target.value as PrintPaperPreset)}
              className="w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="thermal80">{PAPER_DIMENSIONS.thermal80.label}</option>
              <option value="thermal58">{PAPER_DIMENSIONS.thermal58.label}</option>
              <option value="a5">{PAPER_DIMENSIONS.a5.label}</option>
              <option value="a4">{PAPER_DIMENSIONS.a4.label}</option>
              <option value="custom">ابعاد دلخواه (mm)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">عرض (mm)</label>
              <input
                type="number"
                min={30}
                max={420}
                value={widthMm}
                onChange={(e) => {
                  setPaper('custom');
                  setWidthMm(Math.max(30, Number(e.target.value) || 80));
                }}
                className="w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">ارتفاع (mm)</label>
              <input
                type="number"
                min={0}
                max={600}
                placeholder="خودکار"
                value={heightMm ?? ''}
                onChange={(e) => {
                  setPaper('custom');
                  setHeightMm(e.target.value ? Math.max(20, Number(e.target.value)) : null);
                }}
                className="w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 text-xs tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">حاشیه (mm)</label>
              <input
                type="number"
                min={0}
                max={30}
                value={marginMm}
                onChange={(e) => setMarginMm(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">تعداد نسخه</label>
              <input
                type="number"
                min={1}
                max={20}
                value={copies}
                onChange={(e) => setCopies(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                className="w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 text-xs tabular-nums"
              />
            </div>
          </div>
          {heightMm && (
            <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={landscape} onChange={(e) => setLandscape(e.target.checked)} />
              چاپ افقی (Landscape)
            </label>
          )}
          <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-200 dark:border-slate-700">
            با فشردن <strong>«چاپ»</strong>، تنها همین سند بدون منوهای برنامه به پنجرهٔ چاپگر سیستم فرستاده می‌شود تا
            پرینتر مورد نظر را انتخاب کنید. با <strong>«دانلود فایل PDF»</strong> یک فایل استاندارد با فونت فارسی دقیق
            ذخیره می‌شود.
          </div>
        </div>

        {/* Isolated Preview */}
        <div className="lg:col-span-8 bg-slate-200/80 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md p-4 overflow-auto max-h-[65vh]">
          <div ref={previewRef} className="bg-white text-slate-900 mx-auto w-full max-w-[760px] shadow-sm">
            {children}
          </div>
        </div>
      </div>
    </Modal>
  );
}
