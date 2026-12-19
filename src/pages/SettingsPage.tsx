import React, { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  Database,
  Download,
  FileJson,
  Layers,
  Moon,
  Palette,
  Play,
  Printer,
  Ruler,
  Save,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  CalendarRange,
} from 'lucide-react';
import { api, downloadAuthenticatedFile } from '../lib/api';
import { formatJalaliDateTime, formatNumberFa } from '../lib/jalali';
import type { AppSettings, BackupLog, SavedBackupFile, ThemePresetId } from '../types';
import { NumberInput, useToast } from '../components/UiPrimitives';

const THEME_PRESETS: Array<{ id: ThemePresetId; label: string; hex: string }> = [
  { id: 'emerald', label: 'زمردی', hex: '#0F766E' },
  { id: 'ocean', label: 'اقیانوسی', hex: '#0369A1' },
  { id: 'ruby', label: 'یاقوتی', hex: '#BE123C' },
  { id: 'amber', label: 'کهربایی', hex: '#B45309' },
  { id: 'violet', label: 'بنفش', hex: '#6D28D9' },
  { id: 'slate', label: 'سربی کلاسیک', hex: '#334155' },
];

export function SettingsPage({
  onSettingsChanged,
  onForceLogout,
  onNavigate,
}: {
  onSettingsChanged?: (s: AppSettings) => void;
  onForceLogout?: () => void;
  onNavigate?: (tab: string) => void;
}) {
  const { showToast } = useToast();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [logs, setLogs] = useState<BackupLog[]>([]);
  const [scheduledFiles, setScheduledFiles] = useState<SavedBackupFile[]>([]);
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [downloading, setDownloading] = useState<'db' | 'json' | null>(null);
  const [runningAuto, setRunningAuto] = useState(false);

  const loadLogs = useCallback(() => {
    api<BackupLog[]>('/api/backup/logs')
      .then(setLogs)
      .catch(() => {});
  }, []);

  const loadScheduled = useCallback(() => {
    api<SavedBackupFile[]>('/api/backup/scheduled')
      .then(setScheduledFiles)
      .catch(() => {});
  }, []);

  useEffect(() => {
    api<AppSettings>('/api/settings')
      .then(setSettings)
      .catch((e: any) => showToast(e.message, 'error'));
    loadLogs();
    loadScheduled();
  }, [showToast, loadLogs, loadScheduled]);

  const applyAndSaveTheme = async (patch: Partial<AppSettings>) => {
    if (!settings) return;
    const optimistic = { ...settings, ...patch };
    setSettings(optimistic);
    onSettingsChanged?.(optimistic);
    try {
      const updated = await api<AppSettings>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      setSettings(updated);
      onSettingsChanged?.(updated);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const updated = await api<AppSettings>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSettings(updated);
      onSettingsChanged?.(updated);
      showToast('تنظیمات سیستم با موفقیت ذخیره شد.');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadDb = async () => {
    setDownloading('db');
    try {
      const res = await downloadAuthenticatedFile('/api/backup', 'hesabkala-backup.db');
      showToast(`پشتیبان SQLite دریافت شد${res.sha256 ? ` (SHA-256: ${res.sha256.slice(0, 10)}...)` : ''}`);
      loadLogs();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadManifest = async () => {
    setDownloading('json');
    try {
      const res = await downloadAuthenticatedFile('/api/backup/manifest', 'hesabkala-accounting.json');
      showToast(`آرشیو استاندارد حسابداری (JSON) دریافت شد${res.sha256 ? ` (SHA-256: ${res.sha256.slice(0, 10)}...)` : ''}`);
      loadLogs();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setDownloading(null);
    }
  };

  const handleRunAutoBackupNow = async () => {
    setRunningAuto(true);
    try {
      const fmt = settings?.auto_backup_format || 'json';
      await api('/api/backup/run-now', {
        method: 'POST',
        body: JSON.stringify({ format: fmt }),
      });
      showToast('نسخهٔ پشتیبان دوره‌ای جدید روی سرور ایجاد شد.');
      loadLogs();
      loadScheduled();
      const updated = await api<AppSettings>('/api/settings');
      setSettings(updated);
    } catch (err: any) {
      showToast(err?.message ?? 'خطا در تهیه پشتیبان دوره‌ای', 'error');
    } finally {
      setRunningAuto(false);
    }
  };

  const handleDownloadScheduled = async (filename: string) => {
    try {
      await downloadAuthenticatedFile(`/api/backup/scheduled/${encodeURIComponent(filename)}`, filename);
    } catch (err: any) {
      showToast(err?.message ?? 'خطا در دانلود فایل', 'error');
    }
  };

  const handleDeleteScheduled = async (filename: string) => {
    try {
      await api(`/api/backup/scheduled/${encodeURIComponent(filename)}`, { method: 'DELETE' });
      showToast('فایل پشتیبان حذف شد.');
      loadScheduled();
    } catch (err: any) {
      showToast(err?.message ?? 'خطا در حذف فایل', 'error');
    }
  };

  const handleRestore = async (file: File | undefined) => {
    if (!file) return;
    setRestoring(true);
    try {
      const fd = new FormData();
      fd.append('backup', file);
      const resp = await api<{ ok: boolean; reloginRequired?: boolean }>('/api/restore', { method: 'POST', body: fd });
      showToast('نسخهٔ پشتیبان با صحت‌سنجی کامل بازیابی شد.');
      loadLogs();
      if (resp.reloginRequired && onForceLogout) {
        window.setTimeout(() => onForceLogout(), 1000);
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setRestoring(false);
    }
  };

  if (!settings) {
    return <div className="text-sm text-slate-500 p-8 text-center">در حال بارگذاری تنظیمات...</div>;
  }

  return (
    <div className="space-y-4 max-w-6xl">
      {/* Quick ERP configuration shortcuts */}
      {onNavigate && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('categories')}
            className="flex items-center gap-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-right hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Layers className="w-4 h-4 brand-text shrink-0" />
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">مدیریت دسته‌بندی‌ها</div>
              <div className="text-[11px] text-slate-500">ایجاد دسته و انتساب کالاها</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('units')}
            className="flex items-center gap-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-right hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Ruler className="w-4 h-4 brand-text shrink-0" />
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">مدیریت واحدهای اندازه‌گیری</div>
              <div className="text-[11px] text-slate-500">تعریف واحدهای جدید و ضریب تبدیل</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('fiscal_years')}
            className="flex items-center gap-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-right hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <CalendarRange className="w-4 h-4 brand-text shrink-0" />
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">سال مالی و بستن حساب‌ها</div>
              <div className="text-[11px] text-slate-500">تعریف، فعال‌سازی و بستن سال مالی</div>
            </div>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Store, Printer, Auto-Backup & Appearance Settings */}
        <form
          onSubmit={save}
          className="lg:col-span-7 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              تنظیمات کسب‌وکار، چاپگر و پشتیبان‌گیری دوره‌ای
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">نرم‌افزار: حساب کالا</span>
          </div>

          {/* Appearance: Theme Color & Dark/Light Mode */}
          <div className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                <Palette className="w-4 h-4 brand-text" />
                <span>رنگ سازمانی و ظاهر برنامه</span>
              </div>
              <div className="inline-flex rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => applyAndSaveTheme({ color_mode: 'light' })}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                    settings.color_mode === 'light' ? 'brand-btn' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  روشن
                </button>
                <button
                  type="button"
                  onClick={() => applyAndSaveTheme({ color_mode: 'dark' })}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                    settings.color_mode === 'dark' ? 'brand-btn' : 'text-slate-600'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  تاریک
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {THEME_PRESETS.map((tp) => {
                const active = settings.theme_color === tp.id;
                return (
                  <button
                    key={tp.id}
                    type="button"
                    onClick={() => applyAndSaveTheme({ theme_color: tp.id })}
                    className={`flex flex-col items-center gap-1 rounded border p-2 text-[11px] font-medium cursor-pointer transition-colors ${
                      active
                        ? 'border-slate-900 dark:border-white bg-white dark:bg-slate-900 font-bold'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="w-5 h-5 rounded" style={{ backgroundColor: tp.hex }} />
                    <span className="text-slate-700 dark:text-slate-200">{tp.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                نام فروشگاه / کسب‌وکار شما (در سربرگ، فاکتورها و فیش چاپ‌شده نمایش داده می‌شود)
              </label>
              <input
                value={settings.store_name}
                onChange={(e) => setSettings({ ...settings, store_name: e.target.value })}
                placeholder="مثلاً: سوپرمارکت و پخش مرکزی"
                className="w-full h-9 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">تلفن فروشگاه</label>
                <input
                  value={settings.store_phone}
                  onChange={(e) => setSettings({ ...settings, store_phone: e.target.value })}
                  className="w-full h-9 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">روش پیش‌فرض انتخاب بچ</label>
                <select
                  value={settings.default_batch_strategy}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      default_batch_strategy: e.target.value as AppSettings['default_batch_strategy'],
                    })
                  }
                  className="w-full h-9 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-slate-900 dark:text-white"
                >
                  <option value="fefo">FEFO (اول نزدیک‌ترین انقضا)</option>
                  <option value="fifo">FIFO (اول قدیمی‌ترین ورود)</option>
                  <option value="lifo">LIFO (اول جدیدترین ورود)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">آدرس فروشگاه</label>
              <input
                value={settings.store_address}
                onChange={(e) => setSettings({ ...settings, store_address: e.target.value })}
                className="w-full h-9 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">آستانه هشدار انقضا (روز)</label>
                <NumberInput
                  value={settings.expiry_warning_days}
                  min={1}
                  onChange={(v) => setSettings({ ...settings, expiry_warning_days: v })}
                  className="w-full h-9 rounded border px-3"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">آستانه سود خوب (٪)</label>
                <NumberInput
                  value={settings.good_margin_threshold}
                  onChange={(v) => setSettings({ ...settings, good_margin_threshold: v })}
                  className="w-full h-9 rounded border px-3"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">آستانه سود ضعیف (٪)</label>
                <NumberInput
                  value={settings.weak_margin_threshold}
                  onChange={(v) => setSettings({ ...settings, weak_margin_threshold: v })}
                  className="w-full h-9 rounded border px-3"
                />
              </div>
            </div>

            {/* Default Printer Settings */}
            <div className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                <Printer className="w-4 h-4 brand-text" />
                <span>تنظیمات چاپ و پرینتر پیش‌فرض</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">نام پرینتر یادداشت/پیش‌فرض</label>
                  <input
                    value={settings.default_printer_name ?? ''}
                    onChange={(e) => setSettings({ ...settings, default_printer_name: e.target.value })}
                    placeholder="مثلاً: Epson TM-T20 / HP LaserJet"
                    className="w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">کاغذ پیش‌فرض چاپ فاکتور</label>
                  <select
                    value={settings.default_print_paper ?? 'thermal80'}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        default_print_paper: e.target.value as AppSettings['default_print_paper'],
                      })
                    }
                    className="w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 text-xs"
                  >
                    <option value="thermal80">فیش‌پرینتر ۸۰ میلی‌متر</option>
                    <option value="thermal58">فیش‌پرینتر ۵۸ میلی‌متر</option>
                    <option value="a5">کاغذ A5</option>
                    <option value="a4">کاغذ A4</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Automatic Scheduled Backup Settings */}
            <div className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                  <Clock className="w-4 h-4 brand-text" />
                  <span>پشتیبان‌گیری دوره‌ای خودکار (زمان‌بندی‌شده)</span>
                </div>
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={Boolean(settings.auto_backup_enabled)}
                    onChange={(e) => setSettings({ ...settings, auto_backup_enabled: e.target.checked })}
                  />
                  فعال‌سازی
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">دوره تکرار</label>
                  <select
                    value={settings.auto_backup_interval_hours ?? 24}
                    onChange={(e) => setSettings({ ...settings, auto_backup_interval_hours: Number(e.target.value) })}
                    className="w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 text-xs"
                  >
                    <option value={6}>هر ۶ ساعت</option>
                    <option value={12}>هر ۱۲ ساعت</option>
                    <option value={24}>روزانه (۲۴ ساعت)</option>
                    <option value={48}>هر ۲ روز</option>
                    <option value={168}>هفتگی</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">فرمت فایل</label>
                  <select
                    value={settings.auto_backup_format ?? 'json'}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        auto_backup_format: e.target.value === 'db' ? 'db' : 'json',
                      })
                    }
                    className="w-full h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 text-xs"
                  >
                    <option value="json">آرشیو JSON حسابداری</option>
                    <option value="db">پایگاه‌داده SQLite (.db)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">تعداد نگهداری</label>
                  <NumberInput
                    value={settings.auto_backup_keep_count ?? 14}
                    min={1}
                    onChange={(v) => setSettings({ ...settings, auto_backup_keep_count: Math.min(100, Math.max(1, v)) })}
                    className="w-full h-8 rounded border px-2 text-xs"
                  />
                </div>
              </div>
              {settings.last_auto_backup_at && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  آخرین اجرای خودکار: <strong>{formatJalaliDateTime(settings.last_auto_backup_at)}</strong>
                </div>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.allow_negative_stock}
                onChange={(e) => setSettings({ ...settings, allow_negative_stock: e.target.checked })}
                className="rounded border-slate-300"
              />
              اجازه فروش بدون موجودی کافی (موجودی منفی)
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="brand-btn inline-flex items-center gap-2 px-5 py-2 rounded text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'در حال ذخیره...' : 'ذخیره همه تنظیمات'}
          </button>
        </form>

        {/* Manual & Scheduled Backup Panel */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 brand-text" />
                <span>پشتیبان‌گیری دستی و بازیابی</span>
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                هر دو فرمت <strong>بسته آرشیو حسابداری JSON</strong> (دارای کد صحت‌سنجی SHA-256) و{' '}
                <strong>اسنپ‌شات کامل پایگاه‌داده SQLite (.db)</strong> پشتیبانی می‌شوند.
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                disabled={Boolean(downloading)}
                onClick={handleDownloadManifest}
                className="brand-btn w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <FileJson className="w-4 h-4" />
                {downloading === 'json' ? 'در حال تهیه آرشیو...' : 'دانلود آرشیو استاندارد حسابداری (.json)'}
              </button>

              <button
                type="button"
                disabled={Boolean(downloading)}
                onClick={handleDownloadDb}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-60"
              >
                <Database className="w-4 h-4" />
                {downloading === 'db' ? 'در حال تهیه اسنپ‌شات...' : 'دانلود پشتیبان کامل دیتابیس (.db)'}
              </button>

              <button
                type="button"
                disabled={runningAuto}
                onClick={handleRunAutoBackupNow}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold brand-text hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
              >
                <Play className="w-3.5 h-3.5" />
                {runningAuto ? 'در حال ذخیره...' : 'اجرای فوری پشتیبان‌گیری دوره‌ای (روی سرور)'}
              </button>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100">بازیابی امن با صحت‌سنجی SHA-256</h4>
              <label className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded border border-dashed border-slate-400 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/50 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <Upload className="w-4 h-4" />
                {restoring ? 'در حال بررسی و بازیابی...' : 'انتخاب فایل پشتیبان (.json یا .db)'}
                <input
                  type="file"
                  accept=".db,.sqlite,.sqlite3,.json"
                  className="hidden"
                  disabled={restoring}
                  onChange={(e) => handleRestore(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>

          {/* Saved Scheduled Snapshots */}
          <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 brand-text" />
                بکاپ‌های دوره‌ای ذخیره‌شده ({formatNumberFa(scheduledFiles.length)})
              </span>
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {scheduledFiles.length === 0 ? (
                <div className="p-4 text-center text-slate-400">
                  هنوز فایل بکاپ دوره‌ای ذخیره نشده است. می‌توانید روی «اجرای فوری» کلیک کنید.
                </div>
              ) : (
                scheduledFiles.map((f) => (
                  <div key={f.filename} className="px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] truncate text-slate-800 dark:text-slate-100" dir="ltr">
                        {f.filename}
                      </div>
                      <div className="text-[10px] text-slate-500 tabular-nums">
                        {formatJalaliDateTime(f.created_at)} · {formatNumberFa(Math.max(1, Math.round(f.size_bytes / 1024)))} KB
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="دانلود"
                        onClick={() => handleDownloadScheduled(f.filename)}
                        className="p-1.5 rounded border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="حذف"
                        onClick={() => handleDeleteScheduled(f.filename)}
                        className="p-1.5 rounded border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Backup Audit Log */}
      <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 flex items-center gap-2">
          <Download className="w-4 h-4 brand-text" />
          <h3 className="text-xs font-bold text-slate-900 dark:text-white">تاریخچه پشتیبان‌گیری و بازیابی (لاگ استاندارد)</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse tabular-nums">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b border-slate-300 dark:border-slate-700">
              <tr>
                <th className="py-2 px-3 font-semibold border-l border-slate-200 dark:border-slate-700">نام فایل</th>
                <th className="py-2 px-3 font-semibold border-l border-slate-200 dark:border-slate-700">فرمت</th>
                <th className="py-2 px-3 font-semibold border-l border-slate-200 dark:border-slate-700">حجم</th>
                <th className="py-2 px-3 font-semibold border-l border-slate-200 dark:border-slate-700">کد صحت‌سنجی SHA-256</th>
                <th className="py-2 px-3 font-semibold border-l border-slate-200 dark:border-slate-700">توضیحات</th>
                <th className="py-2 px-3 font-semibold">تاریخ و ساعت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    هنوز نسخهٔ پشتیبانی ثبت نشده است.
                  </td>
                </tr>
              ) : (
                logs.map((lg) => (
                  <tr key={lg.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-3 font-mono border-l border-slate-200 dark:border-slate-800" dir="ltr">{lg.filename}</td>
                    <td className="py-2 px-3 border-l border-slate-200 dark:border-slate-800">{lg.format === 'manifest-json' ? 'آرشیو JSON' : 'SQLite DB'}</td>
                    <td className="py-2 px-3 border-l border-slate-200 dark:border-slate-800">{formatNumberFa(Math.max(1, Math.round(lg.size_bytes / 1024)))} KB</td>
                    <td className="py-2 px-3 font-mono text-slate-500 border-l border-slate-200 dark:border-slate-800" dir="ltr">{lg.checksum_sha256.slice(0, 16)}…</td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-300 border-l border-slate-200 dark:border-slate-800">{lg.note || '—'}</td>
                    <td className="py-2 px-3 text-slate-500">{formatJalaliDateTime(lg.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
