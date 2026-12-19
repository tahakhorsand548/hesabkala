import React, { useState } from 'react';
import { Lock, Moon, Sun, User, ShieldCheck, Calculator } from 'lucide-react';
import { api } from '../lib/api';
import type { AuthUser, ThemePresetId } from '../types';

export function LoginPage({
  storeName,
  colorMode,
  onToggleColorMode,
  themeColor,
  onLoginSuccess,
}: {
  storeName: string;
  colorMode: 'light' | 'dark';
  onToggleColorMode: () => void;
  themeColor: ThemePresetId;
  onLoginSuccess: (token: string, user: AuthUser) => void;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      onLoginSuccess(res.token, res.user);
    } catch (err: any) {
      setError(err?.message ?? 'خطا در ورود به سیستم');
    } finally {
      setLoading(false);
    }
  };

  const hasCustomStoreName = storeName && storeName.trim() !== '' && storeName !== 'حساب کالا' && storeName !== 'فروشگاه من' && storeName !== 'سوپرپخش';

  return (
    <div
      data-theme={themeColor}
      dir="rtl"
      className="min-h-screen flex flex-col bg-[#E8ECF1] dark:bg-[#0C1118] text-slate-900 dark:text-slate-100"
    >
      {/* Minimal Desktop Window Top Bar */}
      <div className="h-9 bg-white dark:bg-slate-900 border-b border-slate-300 dark:border-slate-700 px-3 flex items-center justify-between text-xs shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-5 h-5 rounded brand-btn flex items-center justify-center">
            <Calculator className="w-3.5 h-3.5" />
          </div>
          <span className="font-bold text-slate-800 dark:text-slate-100">حساب کالا</span>
          <span className="text-slate-400">|</span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">نرم‌افزار حسابداری، انبارداری و صندوق فروش — نسخه ۳.۰</span>
        </div>
        <button
          type="button"
          onClick={onToggleColorMode}
          aria-label={colorMode === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
          className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
        >
          {colorMode === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />}
          <span>{colorMode === 'dark' ? 'روشن' : 'تیره'}</span>
        </button>
      </div>

      {/* Centered Desktop Login Dialog */}
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-[400px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-md shadow-md overflow-hidden">
          {/* Dialog Header Strip */}
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">ورود کاربر به سامانه</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">LOCAL · SQLite</span>
          </div>
          <div className="h-1 w-full" style={{ backgroundColor: 'var(--brand-primary)' }} />

          <div className="p-6">
            <div className="flex items-center gap-3 mb-5 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="w-11 h-11 rounded brand-btn flex items-center justify-center shrink-0">
                <Calculator className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold text-slate-900 dark:text-white leading-tight">حساب کالا</h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  نرم‌افزار جامع حسابداری، انبارداری و صندوق فروش
                </p>
                {hasCustomStoreName && (
                  <p className="text-[11px] brand-text font-semibold mt-1 truncate">
                    کسب‌وکار فعال: {storeName}
                  </p>
                )}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="login-username" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  نام کاربری
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    autoFocus
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="نام کاربری را وارد کنید"
                    dir="ltr"
                    className="w-full h-9 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 pr-8 pl-3 text-sm text-right text-slate-900 dark:text-white focus:outline-none brand-ring"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  رمز عبور
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="رمز عبور را وارد کنید"
                    dir="ltr"
                    className="w-full h-9 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 pr-8 pl-3 text-sm text-right text-slate-900 dark:text-white focus:outline-none brand-ring"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-9 brand-btn rounded text-xs font-bold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'در حال ورود...' : 'ورود به حساب کالا'}
              </button>
            </form>

            <div className="mt-5 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 brand-text shrink-0" />
              <span>حساب پیش‌فرض مدیر: نام کاربری و رمز عبور «admin»</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Status Strip */}
      <div className="h-7 bg-slate-100 dark:bg-slate-900 border-t border-slate-300 dark:border-slate-700 px-3 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
        <span>حساب کالا — نسخه ۳.۰ (آفلاین و قابل استقرار محلی)</span>
        <span className="font-mono">READY</span>
      </div>
    </div>
  );
}
