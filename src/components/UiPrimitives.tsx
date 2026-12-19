import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { X, CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import { formatNumberFa, parseNumericInput, toEnglishDigits } from '../lib/jalali';

interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastItem['type']) => void;
}

const ToastContext = createContext<ToastContextValue>({ showToast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, type: ToastItem['type'] = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="no-print fixed bottom-4 left-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-3 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lg bg-white dark:bg-slate-800 transition-all ${
              t.type === 'error'
                ? 'border-rose-200 dark:border-rose-800/70 text-rose-900 dark:text-rose-200'
                : t.type === 'info'
                ? 'border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                : 'border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200'
            }`}
          >
            {t.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            ) : t.type === 'info' ? (
              <Info className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            )}
            <span className="flex-1 leading-relaxed">{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              aria-label="بستن اعلان"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-xl',
  children,
  footer,
  zIndexClass = 'z-40',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  zIndexClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className={`no-print fixed inset-0 ${zIndexClass} flex items-center justify-center bg-slate-900/50 dark:bg-black/65 p-4 backdrop-blur-[2px]`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-5 py-4 shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1 text-slate-800 dark:text-slate-200">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 dark:border-slate-800 px-5 py-3.5 bg-slate-50/70 dark:bg-slate-900/90 rounded-b-2xl shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Formats integer digits live with 3-digit comma separators while typing (ideal for cheque amounts & Toman prices).
 */
export function NumberInput({
  value,
  onChange,
  placeholder,
  className = '',
  id,
  name,
  min = 0,
  disabled,
  autoFocus,
  ariaLabel,
  onKeyDown,
}: {
  value: number;
  onChange: (val: number) => void;
  placeholder?: string;
  className?: string;
  id?: string;
  name?: string;
  min?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  ariaLabel?: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}) {
  const displayVal = value === 0 ? (placeholder ? '' : '۰') : formatNumberFa(value);
  const [focused, setFocused] = useState(false);
  const [rawText, setRawText] = useState(value === 0 ? '' : formatNumberFa(value));

  useEffect(() => {
    if (!focused) {
      setRawText(value === 0 ? '' : formatNumberFa(value));
    }
  }, [value, focused]);

  return (
    <input
      id={id}
      name={name}
      type="text"
      inputMode="numeric"
      disabled={disabled}
      autoFocus={autoFocus}
      aria-label={ariaLabel}
      placeholder={placeholder ?? '۰'}
      value={focused ? rawText : displayVal}
      onFocus={() => {
        setFocused(true);
        setRawText(value === 0 ? '' : formatNumberFa(value));
      }}
      onBlur={() => {
        setFocused(false);
        const parsed = Math.max(min, parseNumericInput(rawText));
        onChange(parsed);
        setRawText(parsed === 0 ? '' : formatNumberFa(parsed));
      }}
      onChange={(e) => {
        const digitsOnly = toEnglishDigits(e.target.value).replace(/[^\d]/g, '');
        if (!digitsOnly) {
          setRawText('');
          onChange(min);
          return;
        }
        const numeric = Math.max(min, parseInt(digitsOnly, 10));
        setRawText(formatNumberFa(numeric));
        onChange(numeric);
      }}
      onKeyDown={onKeyDown}
      dir="ltr"
      className={`tabular-nums text-right bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border-slate-300 dark:border-slate-600 placeholder:text-slate-400 dark:placeholder:text-slate-500 ${className}`}
    />
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">{title}</h3>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-sm leading-relaxed">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function printWithPageCss(cssText: string) {
  const styleId = 'superpakhsh-dynamic-print-style';
  let el = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = styleId;
    document.head.appendChild(el);
  }
  el.textContent = cssText;
  window.setTimeout(() => {
    window.print();
  }, 60);
}
