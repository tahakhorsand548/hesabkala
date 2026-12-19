import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Shield, Trash2, UserCheck, UserX, Layers } from 'lucide-react';
import { api } from '../lib/api';
import { formatJalali } from '../lib/jalali';
import {
  ALL_PERMISSIONS,
  PERMISSION_LABELS,
  type AuthUser,
  type PermissionKey,
} from '../types';
import { Modal, useToast } from '../components/UiPrimitives';

export function UsersPage({ currentUser }: { currentUser: AuthUser }) {
  const { showToast } = useToast();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AuthUser | null>(null);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [perms, setPerms] = useState<PermissionKey[]>(['pos']);
  const [allowedCats, setAllowedCats] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [uList, cats] = await Promise.all([
        api<AuthUser[]>('/api/users'),
        api<string[]>('/api/categories'),
      ]);
      setUsers(uList);
      setCategories(cats);
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در دریافت لیست کاربران', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setUsername('');
    setFullName('');
    setPassword('');
    setIsAdmin(false);
    setIsActive(true);
    setPerms(['pos']);
    setAllowedCats([]);
    setModalOpen(true);
  };

  const openEdit = (u: AuthUser) => {
    setEditing(u);
    setUsername(u.username);
    setFullName(u.full_name);
    setPassword('');
    setIsAdmin(u.is_admin);
    setIsActive(u.is_active);
    setPerms([...u.permissions]);
    setAllowedCats([...u.allowed_categories]);
    setModalOpen(true);
  };

  const togglePerm = (p: PermissionKey) => {
    setPerms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const toggleCat = (c: string) => {
    setAllowedCats((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (editing) {
        await api(`/api/users/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            full_name: fullName,
            password: password.trim() || undefined,
            is_admin: isAdmin,
            is_active: isActive,
            permissions: isAdmin ? ALL_PERMISSIONS : perms,
            allowed_categories: allowedCats,
          }),
        });
        showToast('اطلاعات و دسترسی کاربر به‌روزرسانی شد.');
      } else {
        if (!username.trim() || username.trim().length < 3) {
          showToast('نام کاربری حداقل باید ۳ کاراکتر باشد.', 'error');
          setSaving(false);
          return;
        }
        if (password.length < 4) {
          showToast('رمز عبور حداقل باید ۴ کاراکتر باشد.', 'error');
          setSaving(false);
          return;
        }
        await api('/api/users', {
          method: 'POST',
          body: JSON.stringify({
            username: username.trim(),
            full_name: fullName.trim() || username.trim(),
            password,
            is_admin: isAdmin,
            is_active: isActive,
            permissions: isAdmin ? ALL_PERMISSIONS : perms,
            allowed_categories: allowedCats,
          }),
        });
        showToast('کاربر جدید با موفقیت ایجاد شد.');
      }
      setModalOpen(false);
      await load();
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در ذخیره کاربر', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u: AuthUser) => {
    try {
      await api(`/api/users/${u.id}`, { method: 'DELETE' });
      showToast(`کاربر «${u.username}» حذف شد.`);
      await load();
    } catch (e: any) {
      showToast(e?.message ?? 'خطا در حذف کاربر', 'error');
    }
  };

  const applyRolePreset = (preset: 'cashier' | 'warehouse' | 'accountant' | 'all') => {
    if (preset === 'all') {
      setIsAdmin(true);
      setPerms([...ALL_PERMISSIONS]);
      setAllowedCats([]);
    } else if (preset === 'cashier') {
      setIsAdmin(false);
      setPerms(['pos', 'customers', 'sales']);
    } else if (preset === 'warehouse') {
      setIsAdmin(false);
      setPerms(['inventory', 'expiry', 'purchases', 'suppliers', 'waste', 'barcodes']);
    } else if (preset === 'accountant') {
      setIsAdmin(false);
      setPerms(['dashboard', 'accounting', 'sales', 'purchases', 'cheques', 'customers', 'suppliers', 'waste']);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">مدیریت کاربران و سطح دسترسی</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            تعیین دقیق بخش‌های مجاز هر کاربر و محدود کردن دسته‌بندی‌های قابل فروش در صندوق
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="brand-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>کاربر جدید</span>
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-semibold">کاربر</th>
                <th className="py-3 px-4 font-semibold">نقش / وضعیت</th>
                <th className="py-3 px-4 font-semibold">بخش‌های مجاز</th>
                <th className="py-3 px-4 font-semibold">دسته‌بندی صندوق</th>
                <th className="py-3 px-4 font-semibold">تاریخ ایجاد</th>
                <th className="py-3 px-4 font-semibold text-left">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    در حال بارگذاری...
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{u.full_name}</div>
                      <div className="text-xs text-slate-500 font-mono" dir="ltr">
                        @{u.username}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {u.is_admin ? (
                          <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium brand-soft-bg">
                            <Shield className="w-3 h-3" /> مدیر کل
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            کاربر عادی
                          </span>
                        )}
                        {u.is_active ? (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                            <UserCheck className="w-3.5 h-3.5" /> فعال
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
                            <UserX className="w-3.5 h-3.5" /> غیرفعال
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 max-w-xs">
                      {u.is_admin
                        ? 'دسترسی کامل به همه بخش‌ها'
                        : u.permissions.length === 0
                        ? 'بدون دسترسی'
                        : u.permissions.map((p) => PERMISSION_LABELS[p] ?? p).join('، ')}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {u.is_admin || u.allowed_categories.length === 0
                        ? 'همه دسته‌بندی‌ها'
                        : u.allowed_categories.join('، ')}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">
                      {formatJalali(u.created_at.slice(0, 10), 'numeric')}
                    </td>
                    <td className="py-3 px-4 text-left whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" /> ویرایش
                      </button>
                      {u.username !== 'admin' && u.id !== currentUser.id && (
                        <button
                          type="button"
                          onClick={() => handleDelete(u)}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer mr-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> حذف
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `ویرایش کاربر: ${editing.username}` : 'ایجاد کاربر جدید'}
        subtitle="می‌توانید مجوز هر صفحه و دسته‌بندی‌های قابل نمایش در صندوق را به صورت جداگانه مشخص کنید."
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="brand-btn rounded-lg px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'در حال ذخیره...' : 'ذخیره اطلاعات'}
            </button>
          </>
        }
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">نام کاربری</label>
              <input
                type="text"
                disabled={Boolean(editing)}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="مثلاً cashier1"
                dir="ltr"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-right disabled:opacity-60 focus:outline-none brand-ring"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">نام و نام خانوادگی</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثلاً علی رضایی"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm focus:outline-none brand-ring"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {editing ? 'رمز عبور جدید (اختیاری)' : 'رمز عبور'}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={editing ? 'برای بدون تغییر خالی بگذارید' : 'حداقل ۴ کاراکتر'}
                dir="ltr"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-right focus:outline-none brand-ring"
              />
            </div>
            <div className="flex items-center gap-4 pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAdmin}
                  disabled={editing?.username === 'admin'}
                  onChange={(e) => setIsAdmin(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>مدیر کل (دسترسی کامل)</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  disabled={editing?.username === 'admin'}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>حساب فعال</span>
              </label>
            </div>
          </div>

          {!isAdmin && (
            <>
              <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">الگوهای آماده نقش:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { k: 'cashier', label: 'صندوق‌دار' },
                      { k: 'warehouse', label: 'انباردار' },
                      { k: 'accountant', label: 'حسابدار' },
                      { k: 'all', label: 'مدیر کامل' },
                    ].map((pr) => (
                      <button
                        key={pr.k}
                        type="button"
                        onClick={() => applyRolePreset(pr.k as any)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        {pr.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">دسترسی به بخش‌های برنامه</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ALL_PERMISSIONS.map((p) => {
                    const checked = perms.includes(p);
                    return (
                      <label
                        key={p}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'brand-soft-bg border-slate-300 dark:border-slate-600 font-semibold'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePerm(p)}
                          className="rounded border-slate-300"
                        />
                        <span>{PERMISSION_LABELS[p]}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  <Layers className="w-3.5 h-3.5 brand-text" />
                  <span>دسته‌بندی‌های مجاز در صندوق فروش</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2.5">
                  اگر هیچ دسته‌ای انتخاب نشود، کاربر به همه دسته‌بندی‌های صندوق دسترسی خواهد داشت.
                </p>
                {categories.length === 0 ? (
                  <p className="text-xs text-slate-400">هنوز دسته‌بندی در کالاها ثبت نشده است.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {categories.map((cat) => {
                      const active = allowedCats.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleCat(cat)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                            active
                              ? 'brand-btn border-transparent'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
