import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Calculator,
  ShoppingCart,
  Package,
  CalendarClock,
  Truck,
  Building2,
  ReceiptText,
  Users,
  WalletCards,
  Barcode,
  FileText,
  Trash2,
  ShieldCheck,
  Settings,
  Menu,
  X,
  Sun,
  Moon,
  LogOut,
  Pin,
  PinOff,
  Layers,
  Ruler,
  ClipboardCheck,
  Banknote,
  Landmark,
  CalendarRange,
  Database,
  Store,
} from 'lucide-react';
import { ToastProvider } from './components/UiPrimitives';
import { api, setAuthToken, setUnauthorizedHandler } from './lib/api';
import { formatJalali, todayIso } from './lib/jalali';
import type { AppSettings, AuthUser, FiscalYear, PermissionKey, ThemePresetId } from './types';

import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { AccountingPage } from './pages/AccountingPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { AccountsPage } from './pages/AccountsPage';
import { FiscalYearsPage } from './pages/FiscalYearsPage';
import { PosPage } from './pages/PosPage';
import { InventoryPage } from './pages/InventoryPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { UnitsPage } from './pages/UnitsPage';
import { StocktakesPage } from './pages/StocktakesPage';
import { ExpiryAlertsPage } from './pages/ExpiryAlertsPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { SalesHistoryPage } from './pages/SalesHistoryPage';
import { CustomersPage } from './pages/CustomersPage';
import { ChequesPage } from './pages/ChequesPage';
import { BarcodesPage } from './pages/BarcodesPage';
import { InvoiceTemplatesPage } from './pages/InvoiceTemplatesPage';
import { WasteAndMovementsPage } from './pages/WasteAndMovementsPage';
import { UsersPage } from './pages/UsersPage';
import { SettingsPage } from './pages/SettingsPage';

interface NavItem {
  id: PermissionKey;
  label: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  hotkey?: string;
}

interface NavGroup {
  group: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    group: 'مدیریت و مالی',
    items: [
      { id: 'dashboard', label: 'داشبورد', title: 'داشبورد مدیریتی و وضعیت لحظه‌ای', icon: LayoutDashboard },
      { id: 'accounting', label: 'حسابداری و سود', title: 'حسابداری، سود و زیان و گزارش‌های مالی', icon: Calculator, hotkey: 'F5' },
      { id: 'expenses', label: 'هزینه‌ها و درآمدها', title: 'دفتر ثبت هزینه‌های جاری و سایر درآمدها', icon: Banknote },
      { id: 'accounts', label: 'صندوق و بانک‌ها', title: 'حساب‌های نقدی، کارت‌خوان، بانک و انتقال بین حساب‌ها', icon: Landmark },
      { id: 'fiscal_years', label: 'سال مالی', title: 'مدیریت سال‌های مالی و بستن حساب‌ها', icon: CalendarRange },
    ],
  },
  {
    group: 'فروش و مشتریان',
    items: [
      { id: 'pos', label: 'صندوق فروش', title: 'صندوق فروش سریع', icon: ShoppingCart, hotkey: 'F2' },
      { id: 'sales', label: 'فاکتورهای فروش', title: 'مدیریت و جست‌وجوی فاکتورهای فروش', icon: ReceiptText },
      { id: 'customers', label: 'مشتریان', title: 'مشتریان و سقف اعتبار چکی', icon: Users },
      { id: 'cheques', label: 'چک‌ها', title: 'چک‌های دریافتی و پرداختی', icon: WalletCards, hotkey: 'F6' },
    ],
  },
  {
    group: 'انبار و خرید',
    items: [
      { id: 'inventory', label: 'موجودی و کالاها', title: 'موجودی انبار و سری‌ها (بچ‌ها)', icon: Package, hotkey: 'F3' },
      { id: 'categories', label: 'دسته‌بندی‌ها', title: 'ساخت دسته‌بندی و انتساب کالاها', icon: Layers, hotkey: 'F8' },
      { id: 'units', label: 'واحدهای اندازه‌گیری', title: 'مدیریت واحدهای اندازه‌گیری و ضرایب تبدیل', icon: Ruler },
      { id: 'stocktakes', label: 'انبارگردانی', title: 'جلسات انبارگردانی، ثبت شمارش و تعدیل موجودی', icon: ClipboardCheck, hotkey: 'F7' },
      { id: 'expiry', label: 'هشدار انقضا', title: 'هشدار انقضا و پایش تاریخ مصرف بچ‌ها', icon: CalendarClock },
      { id: 'purchases', label: 'خرید / ورود کالا', title: 'فاکتورهای خرید و ورود کالا به انبار', icon: Truck, hotkey: 'F4' },
      { id: 'suppliers', label: 'تأمین‌کنندگان', title: 'تأمین‌کنندگان و سقف اعتبار خرید', icon: Building2 },
      { id: 'waste', label: 'ضایعات و کاردکس', title: 'ضایعات و کاردکس گردش کالا', icon: Trash2 },
    ],
  },
  {
    group: 'چاپ و طراحی',
    items: [
      { id: 'barcodes', label: 'چاپ بارکد', title: 'طراحی، چاپ و خروجی BarTender بارکد', icon: Barcode },
      { id: 'invoice_templates', label: 'قالب فاکتور', title: 'طراح قالب فاکتور (۸۰mm / ۵۸mm / A5)', icon: FileText },
    ],
  },
  {
    group: 'سیستم',
    items: [
      { id: 'users', label: 'کاربران و دسترسی', title: 'مدیریت کاربران، دسترسی بخش‌ها و دسته‌بندی صندوق', icon: ShieldCheck },
      { id: 'settings', label: 'تنظیمات و پشتیبان', title: 'تنظیمات کسب‌وکار، چاپگر و پشتیبان‌گیری دوره‌ای', icon: Settings },
    ],
  },
];

const RIBBON_SHORTCUTS: Array<{ key: string; tab: PermissionKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'F2', tab: 'pos', label: 'صندوق', icon: ShoppingCart },
  { key: 'F3', tab: 'inventory', label: 'انبار', icon: Package },
  { key: 'F4', tab: 'purchases', label: 'خرید', icon: Truck },
  { key: 'F5', tab: 'accounting', label: 'حسابداری', icon: Calculator },
  { key: 'F6', tab: 'cheques', label: 'چک‌ها', icon: WalletCards },
  { key: 'F7', tab: 'stocktakes', label: 'انبارگردانی', icon: ClipboardCheck },
  { key: 'F8', tab: 'categories', label: 'دسته‌بندی', icon: Layers },
];

const SIDEBAR_PIN_KEY = 'hesabkala_sidebar_pinned';
const COLOR_MODE_KEY = 'hesabkala_color_mode';

function normalizeTabId(tab: string): PermissionKey {
  if (tab === 'invoice-templates') return 'invoice_templates';
  return tab as PermissionKey;
}

export default function App() {
  const [authToken, setAuthTokenState] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [storeName, setStoreName] = useState<string>('فروشگاه من');
  const [activeFiscalYear, setActiveFiscalYear] = useState<FiscalYear | null>(null);
  const [themeColor, setThemeColor] = useState<ThemePresetId>('emerald');
  const [colorMode, setColorMode] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem(COLOR_MODE_KEY);
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [sidebarPinned, setSidebarPinned] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_PIN_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [sidebarHovered, setSidebarHovered] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<PermissionKey>('dashboard');

  const isSidebarExpanded = sidebarPinned || sidebarHovered;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', colorMode === 'dark');
    document.documentElement.setAttribute('data-theme', themeColor);
  }, [colorMode, themeColor]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthToken('');
      setAuthTokenState(null);
      setAuthUser(null);
      setActiveFiscalYear(null);
    });
  }, []);

  useEffect(() => {
    api<{ store_name?: string; theme_color?: ThemePresetId; color_mode?: 'light' | 'dark' }>('/api/public/branding')
      .then((b) => {
        if (b.store_name) setStoreName(b.store_name);
        if (b.theme_color) setThemeColor(b.theme_color);
        if (b.color_mode === 'dark' || b.color_mode === 'light') {
          setColorMode(b.color_mode);
        }
      })
      .catch(() => {});
  }, []);

  const refreshActiveFiscalYear = useCallback(() => {
    api<FiscalYear | null>('/api/fiscal-years/active')
      .then((fy) => setActiveFiscalYear(fy))
      .catch(() => {});
  }, []);

  const canAccess = useCallback(
    (perm: PermissionKey) => {
      if (!authUser) return false;
      return authUser.is_admin || authUser.permissions.includes(perm);
    },
    [authUser],
  );

  const visibleGroups = useMemo(() => {
    return NAV_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter((item) => canAccess(item.id)),
    })).filter((g) => g.items.length > 0);
  }, [canAccess]);

  const flatVisibleItems = useMemo(() => visibleGroups.flatMap((g) => g.items), [visibleGroups]);
  const currentNav = flatVisibleItems.find((n) => n.id === activeTab) ?? flatVisibleItems[0];

  const handleNavigate = useCallback(
    (rawTab: string) => {
      const tab = normalizeTabId(rawTab);
      if (!canAccess(tab)) return;
      setActiveTab(tab);
      setMobileMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [canAccess],
  );

  // Desktop F-key shortcuts (F2–F8)
  useEffect(() => {
    if (!authToken || !authUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const hit = RIBBON_SHORTCUTS.find((s) => s.key === e.key);
      if (!hit) return;
      if (!canAccess(hit.tab)) return;
      e.preventDefault();
      handleNavigate(hit.tab);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authToken, authUser, canAccess, handleNavigate]);

  const handleLoginSuccess = useCallback(
    (token: string, user: AuthUser) => {
      setAuthToken(token);
      setAuthTokenState(token);
      setAuthUser(user);

      const allowed = NAV_GROUPS.flatMap((g) => g.items).find(
        (item) => user.is_admin || user.permissions.includes(item.id),
      );
      if (allowed) {
        setActiveTab(allowed.id);
      }

      refreshActiveFiscalYear();

      api<AppSettings>('/api/settings')
        .then((s) => {
          if (s.store_name) setStoreName(s.store_name);
          if (s.theme_color) setThemeColor(s.theme_color);
          if (s.color_mode === 'dark' || s.color_mode === 'light') {
            setColorMode(s.color_mode);
            try {
              window.localStorage.setItem(COLOR_MODE_KEY, s.color_mode);
            } catch {
              // ignore
            }
          }
        })
        .catch(() => {});
    },
    [refreshActiveFiscalYear],
  );

  const handleLogout = useCallback(async () => {
    try {
      if (authToken) {
        await api('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore
    } finally {
      setAuthToken('');
      setAuthTokenState(null);
      setAuthUser(null);
      setActiveFiscalYear(null);
      setMobileMenuOpen(false);
    }
  }, [authToken]);

  const handleForceLogout = useCallback(() => {
    setAuthToken('');
    setAuthTokenState(null);
    setAuthUser(null);
    setActiveFiscalYear(null);
    setMobileMenuOpen(false);
  }, []);

  const handleSettingsChanged = useCallback((s: AppSettings) => {
    if (s.store_name) setStoreName(s.store_name);
    if (s.theme_color) setThemeColor(s.theme_color);
    if (s.color_mode === 'dark' || s.color_mode === 'light') {
      setColorMode(s.color_mode);
      try {
        window.localStorage.setItem(COLOR_MODE_KEY, s.color_mode);
      } catch {
        // ignore
      }
    }
  }, []);

  const toggleColorMode = useCallback(() => {
    const next: 'light' | 'dark' = colorMode === 'dark' ? 'light' : 'dark';
    setColorMode(next);
    try {
      window.localStorage.setItem(COLOR_MODE_KEY, next);
    } catch {
      // ignore
    }
    if (authUser && canAccess('settings')) {
      api('/api/settings', { method: 'PUT', body: JSON.stringify({ color_mode: next }) }).catch(() => {});
    }
  }, [colorMode, authUser, canAccess]);

  const togglePin = () => {
    setSidebarPinned((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_PIN_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  if (!authToken || !authUser) {
    return (
      <ToastProvider>
        <LoginPage
          storeName={storeName}
          colorMode={colorMode}
          onToggleColorMode={toggleColorMode}
          themeColor={themeColor}
          onLoginSuccess={handleLoginSuccess}
        />
      </ToastProvider>
    );
  }

  return (
    <ToastProvider>
      <div
        className="h-screen flex flex-col bg-[#ECEFF3] dark:bg-[#0D1219] text-slate-900 dark:text-slate-100 overflow-hidden"
        dir="rtl"
      >
        {/* === Desktop Window Title / Menu Bar (h-10) === */}
        <header className="no-print h-10 bg-white dark:bg-slate-900 border-b border-slate-300 dark:border-slate-700 px-3 flex items-center justify-between gap-2 shrink-0 z-40">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="باز کردن منو"
              className="lg:hidden p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 shrink-0">
              <div className="w-6 h-6 rounded brand-btn flex items-center justify-center">
                <Calculator className="w-3.5 h-3.5" />
              </div>
              <span className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">حساب کالا</span>
            </div>
            <span className="hidden sm:inline text-slate-300 dark:text-slate-700">|</span>
            <span className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 truncate max-w-[180px]">
              <Store className="w-3.5 h-3.5 brand-text shrink-0" />
              <span className="truncate">{storeName}</span>
            </span>
            {activeFiscalYear && (
              <>
                <span className="hidden md:inline text-slate-300 dark:text-slate-700">|</span>
                <button
                  type="button"
                  onClick={() => canAccess('fiscal_years') && handleNavigate('fiscal_years')}
                  title="مدیریت سال مالی"
                  className="hidden md:inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                >
                  <CalendarRange className="w-3 h-3 brand-text" />
                  <span>{activeFiscalYear.title}</span>
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleColorMode}
              title={colorMode === 'dark' ? 'حالت روشن' : 'حالت تیره'}
              aria-label={colorMode === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت تیره'}
              className="p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              {colorMode === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <div className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] whitespace-nowrap">
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {authUser.full_name || authUser.username}
              </span>
              {authUser.is_admin && <span className="brand-text font-medium">(مدیر)</span>}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              title="خروج از حساب کاربری"
              aria-label="خروج"
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-rose-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">خروج</span>
            </button>
          </div>
        </header>

        {/* === Desktop F-Key Shortcut Ribbon Bar (h-9) === */}
        <div className="no-print hidden md:flex items-center justify-between h-9 bg-slate-100 dark:bg-slate-800/90 border-b border-slate-300 dark:border-slate-700 px-3 gap-2 shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto">
            {RIBBON_SHORTCUTS.filter((s) => canAccess(s.tab)).map((s) => {
              const Icon = s.icon;
              const isActive = currentNav?.id === s.tab;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => handleNavigate(s.tab)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'brand-btn border-transparent'
                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    className={`font-mono text-[10px] px-1 rounded ${
                      isActive ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {s.key}
                  </span>
                  <Icon className="w-3.5 h-3.5" />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate shrink-0">
            {currentNav?.title ?? 'حساب کالا'}
          </div>
        </div>

        {/* === Middle Desktop Workspace (Sidebar + Scrollable Content Pane) === */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Desktop Collapsible Icon-Rail Sidebar (right side in RTL) */}
          <aside
            onMouseEnter={() => {
              if (!sidebarPinned) setSidebarHovered(true);
            }}
            onMouseLeave={() => setSidebarHovered(false)}
            className={`no-print hidden lg:flex lg:flex-col shrink-0 border-l border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 transition-[width] duration-150 ease-out ${
              isSidebarExpanded ? 'w-56' : 'w-[54px]'
            }`}
          >
            <nav className="flex-1 overflow-y-auto py-2 px-1.5 space-y-2.5" aria-label="منوی اصلی">
              {visibleGroups.map((group) => (
                <div key={group.group} className="space-y-0.5">
                  {isSidebarExpanded ? (
                    <div className="px-2 pt-1 pb-0.5 text-[10px] font-bold text-slate-400 dark:text-slate-500">
                      {group.group}
                    </div>
                  ) : (
                    <div className="mx-1.5 my-1 border-t border-slate-200 dark:border-slate-800" aria-hidden="true" />
                  )}
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = item.id === currentNav?.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        title={!isSidebarExpanded ? item.label : undefined}
                        className={`w-full flex items-center gap-2 rounded px-2 py-1.5 text-xs transition-colors whitespace-nowrap cursor-pointer ${
                          isSidebarExpanded ? 'justify-between' : 'justify-center'
                        } ${
                          isActive
                            ? 'brand-soft-bg font-bold border border-slate-300/60 dark:border-slate-600'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" />
                          {isSidebarExpanded && <span className="truncate">{item.label}</span>}
                        </span>
                        {isSidebarExpanded && item.hotkey && (
                          <span className="font-mono text-[9px] text-slate-400 dark:text-slate-500 shrink-0">
                            {item.hotkey}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>

            <div className="p-1.5 border-t border-slate-200 dark:border-slate-800 shrink-0">
              <button
                type="button"
                onClick={togglePin}
                title={sidebarPinned ? 'جمع کردن منو' : 'باز نگه داشتن منو'}
                aria-label={sidebarPinned ? 'جمع کردن منو' : 'باز نگه داشتن منو'}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                {sidebarPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                {isSidebarExpanded && <span>{sidebarPinned ? 'جمع کردن منو' : 'باز نگه داشتن منو'}</span>}
              </button>
            </div>
          </aside>

          {/* Mobile Drawer */}
          {mobileMenuOpen && (
            <div className="no-print fixed inset-0 z-50 lg:hidden flex">
              <div
                className="fixed inset-0 bg-slate-900/50"
                onClick={() => setMobileMenuOpen(false)}
                aria-hidden="true"
              />
              <aside className="relative w-64 max-w-[82vw] bg-white dark:bg-slate-900 h-full border-l border-slate-300 dark:border-slate-700 flex flex-col shadow-xl">
                <div className="h-10 flex items-center justify-between px-3 border-b border-slate-300 dark:border-slate-700">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded brand-btn flex items-center justify-center shrink-0">
                      <Calculator className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-sm font-bold truncate">حساب کالا</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="بستن منو"
                    className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <nav className="flex-1 overflow-y-auto py-2 px-2 space-y-3">
                  {visibleGroups.map((group) => (
                    <div key={group.group} className="space-y-0.5">
                      <div className="px-2 pb-0.5 text-[10px] font-bold text-slate-400">{group.group}</div>
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const isActive = item.id === currentNav?.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleNavigate(item.id)}
                            className={`w-full flex items-center gap-2 rounded px-2.5 py-1.5 text-xs ${
                              isActive
                                ? 'brand-soft-bg font-bold'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </nav>
              </aside>
            </div>
          )}

          {/* Main Content Workspace */}
          <main className="flex-1 overflow-y-auto p-3 sm:p-4 min-w-0">
            {/* Compact Workspace Page Title Strip on mobile */}
            <div className="md:hidden mb-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 border-b border-slate-300 dark:border-slate-700 pb-1.5">
              {currentNav?.title ?? 'حساب کالا'}
            </div>

            {currentNav?.id === 'dashboard' && <DashboardPage onNavigate={handleNavigate} />}
            {currentNav?.id === 'accounting' && <AccountingPage />}
            {currentNav?.id === 'expenses' && <ExpensesPage />}
            {currentNav?.id === 'accounts' && <AccountsPage />}
            {currentNav?.id === 'fiscal_years' && <FiscalYearsPage onChanged={refreshActiveFiscalYear} />}
            {currentNav?.id === 'pos' && <PosPage />}
            {currentNav?.id === 'inventory' && <InventoryPage onNavigate={handleNavigate} />}
            {currentNav?.id === 'categories' && <CategoriesPage />}
            {currentNav?.id === 'units' && <UnitsPage />}
            {currentNav?.id === 'stocktakes' && <StocktakesPage />}
            {currentNav?.id === 'expiry' && <ExpiryAlertsPage />}
            {currentNav?.id === 'purchases' && <PurchasesPage />}
            {currentNav?.id === 'suppliers' && <SuppliersPage />}
            {currentNav?.id === 'sales' && <SalesHistoryPage />}
            {currentNav?.id === 'customers' && <CustomersPage />}
            {currentNav?.id === 'cheques' && <ChequesPage />}
            {currentNav?.id === 'barcodes' && <BarcodesPage />}
            {currentNav?.id === 'invoice_templates' && <InvoiceTemplatesPage />}
            {currentNav?.id === 'waste' && <WasteAndMovementsPage />}
            {currentNav?.id === 'users' && <UsersPage currentUser={authUser} />}
            {currentNav?.id === 'settings' && (
              <SettingsPage
                onSettingsChanged={handleSettingsChanged}
                onForceLogout={handleForceLogout}
                onNavigate={handleNavigate}
              />
            )}
            {!currentNav && (
              <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                هیچ بخشی برای این حساب کاربری فعال نشده است. با مدیر سیستم تماس بگیرید.
              </div>
            )}
          </main>
        </div>

        {/* === Docked Bottom Desktop Status Bar (h-7) === */}
        <footer className="no-print h-7 bg-slate-100 dark:bg-slate-900 border-t border-slate-300 dark:border-slate-700 px-3 flex items-center justify-between gap-3 text-[11px] text-slate-600 dark:text-slate-400 shrink-0 select-none">
          <div className="flex items-center gap-3 min-w-0 truncate">
            <span className="font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">حساب کالا نسخه ۳.۰</span>
            <span className="hidden sm:inline text-slate-300 dark:text-slate-700">|</span>
            <span className="hidden sm:inline truncate">فروشگاه: {storeName}</span>
            <span className="hidden md:inline text-slate-300 dark:text-slate-700">|</span>
            <span className="hidden md:inline whitespace-nowrap">
              سال مالی فعال: <strong className="text-slate-800 dark:text-slate-200">{activeFiscalYear?.title ?? '—'}</strong>
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden lg:inline-flex items-center gap-1 whitespace-nowrap">
              <Database className="w-3 h-3 brand-text" />
              SQLite محلی
            </span>
            <span className="hidden sm:inline text-slate-300 dark:text-slate-700">|</span>
            <span className="hidden sm:inline whitespace-nowrap">کاربر: {authUser.full_name || authUser.username}</span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="tabular-nums whitespace-nowrap">{formatJalali(todayIso(), 'long')}</span>
          </div>
        </footer>
      </div>
    </ToastProvider>
  );
}
