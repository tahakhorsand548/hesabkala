import React, { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  JALALI_MONTHS,
  JALALI_WEEKDAYS_SHORT,
  formatJalali,
  isoToJalali,
  jalaliMonthLength,
  jalaliToIso,
  jalaliWeekdayIndex,
  parseJalaliInputToIso,
  todayIso,
  toPersianDigits,
} from '../lib/jalali';

export function JalaliDatePicker({
  value,
  onChange,
  placeholder = 'انتخاب تاریخ شمسی',
  allowClear = false,
  id,
  ariaLabel,
  className = '',
}: {
  value: string | null | undefined;
  onChange: (iso: string | null) => void;
  placeholder?: string;
  allowClear?: boolean;
  id?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(value ? formatJalali(value, 'numeric') : '');
  const ref = useRef<HTMLDivElement>(null);

  const initialJ = isoToJalali(value || todayIso())!;
  const [viewYear, setViewYear] = useState(initialJ.jy);
  const [viewMonth, setViewMonth] = useState(initialJ.jm);

  useEffect(() => {
    setText(value ? formatJalali(value, 'numeric') : '');
    if (value) {
      const j = isoToJalali(value);
      if (j) {
        setViewYear(j.jy);
        setViewMonth(j.jm);
      }
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const monthLen = jalaliMonthLength(viewYear, viewMonth);
  const startWd = jalaliWeekdayIndex(viewYear, viewMonth, 1);
  const selectedJ = isoToJalali(value);
  const todayJ = isoToJalali(todayIso())!;

  const prevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const cells: Array<number | null> = [];
  for (let i = 0; i < startWd; i++) cells.push(null);
  for (let d = 1; d <= monthLen; d++) cells.push(d);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          aria-label={ariaLabel ?? placeholder}
          value={text}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setText(e.target.value);
            const parsed = parseJalaliInputToIso(e.target.value);
            if (parsed) onChange(parsed);
          }}
          className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 pl-9 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 tabular-nums focus:outline-none brand-ring"
        />
        <div className="absolute left-2 flex items-center gap-1">
          {allowClear && value && (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setText('');
              }}
              aria-label="پاک کردن تاریخ"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-label="باز کردن تقویم شمسی"
            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5"
          >
            <Calendar className="w-4 h-4" />
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1.5 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-xl">
          <div className="flex items-center justify-between mb-2.5">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="ماه قبل"
              className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {JALALI_MONTHS[viewMonth - 1]} {toPersianDigits(viewYear)}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="ماه بعد"
              className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
            {JALALI_WEEKDAYS_SHORT.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {cells.map((day, idx) => {
              if (!day) return <div key={`e-${idx}`} />;
              const isSelected =
                selectedJ && selectedJ.jy === viewYear && selectedJ.jm === viewMonth && selectedJ.jd === day;
              const isToday = todayJ.jy === viewYear && todayJ.jm === viewMonth && todayJ.jd === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => {
                    onChange(jalaliToIso(viewYear, viewMonth, day));
                    setOpen(false);
                  }}
                  className={`h-8 rounded-md text-xs tabular-nums transition-colors ${
                    isSelected
                      ? 'brand-btn font-semibold'
                      : isToday
                      ? 'brand-soft-bg font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {toPersianDigits(day)}
                </button>
              );
            })}
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                onChange(todayIso());
                setOpen(false);
              }}
              className="text-xs font-medium brand-text hover:underline"
            >
              امروز ({formatJalali(todayIso(), 'numeric')})
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            >
              بستن
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
