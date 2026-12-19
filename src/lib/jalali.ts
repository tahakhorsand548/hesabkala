import * as jalaali from 'jalaali-js';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export const JALALI_WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

export function toPersianDigits(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return '';
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

export function toEnglishDigits(input: string): string {
  let out = input;
  for (let i = 0; i < 10; i++) {
    out = out.replaceAll(PERSIAN_DIGITS[i], String(i)).replaceAll(ARABIC_DIGITS[i], String(i));
  }
  return out;
}

export function formatNumberFa(num: number | null | undefined): string {
  if (num === null || num === undefined || Number.isNaN(num)) return '۰';
  const rounded = Math.round(num);
  const sign = rounded < 0 ? '-' : '';
  const absStr = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  return sign + toPersianDigits(absStr);
}

export function formatToman(num: number | null | undefined, withUnit = true): string {
  const formatted = formatNumberFa(num ?? 0);
  return withUnit ? `${formatted} تومان` : formatted;
}

export function formatPercentFa(num: number | null | undefined): string {
  if (num === null || num === undefined || Number.isNaN(num)) return '۰٪';
  const fixed = Number(num).toFixed(1).replace(/\.0$/, '');
  return `${toPersianDigits(fixed)}٪`;
}

export function parseNumericInput(raw: string): number {
  const cleaned = toEnglishDigits(raw).replace(/[^\d-]/g, '');
  if (!cleaned || cleaned === '-') return 0;
  return parseInt(cleaned, 10) || 0;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function parseIsoDate(iso: string | null | undefined): { y: number; m: number; d: number } | null {
  if (!iso) return null;
  const match = String(iso).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

export function isoToJalali(iso: string | null | undefined): { jy: number; jm: number; jd: number } | null {
  const g = parseIsoDate(iso);
  if (!g) return null;
  return jalaali.toJalaali(g.y, g.m, g.d);
}

export function jalaliToIso(jy: number, jm: number, jd: number): string {
  const g = jalaali.toGregorian(jy, jm, jd);
  return `${g.gy}-${pad2(g.gm)}-${pad2(g.gd)}`;
}

export function formatJalali(iso: string | null | undefined, style: 'numeric' | 'long' | 'short' = 'numeric'): string {
  const j = isoToJalali(iso);
  if (!j) return '—';
  if (style === 'long') {
    return `${toPersianDigits(j.jd)} ${JALALI_MONTHS[j.jm - 1]} ${toPersianDigits(j.jy)}`;
  }
  if (style === 'short') {
    return `${toPersianDigits(j.jd)} ${JALALI_MONTHS[j.jm - 1]}`;
  }
  return toPersianDigits(`${j.jy}/${pad2(j.jm)}/${pad2(j.jd)}`);
}

export function formatJalaliDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const datePart = formatJalali(iso, 'numeric');
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return datePart;
  const hh = pad2(d.getHours());
  const mm = pad2(d.getMinutes());
  return `${datePart} · ${toPersianDigits(`${hh}:${mm}`)}`;
}

export function jalaliMonthLength(jy: number, jm: number): number {
  return jalaali.jalaaliMonthLength(jy, jm);
}

export function jalaliWeekdayIndex(jy: number, jm: number, jd: number): number {
  // Returns 0 = Saturday, 1 = Sunday, ..., 6 = Friday
  const g = jalaali.toGregorian(jy, jm, jd);
  const dt = new Date(g.gy, g.gm - 1, g.gd);
  const jsDay = dt.getDay(); // 0=Sun..6=Sat
  return (jsDay + 1) % 7;
}

export function addDaysIso(iso: string, days: number): string {
  const g = parseIsoDate(iso);
  if (!g) return todayIso();
  const dt = new Date(g.y, g.m - 1, g.d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  if (!a || !b) return 0;
  const dtA = Date.UTC(a.y, a.m - 1, a.d);
  const dtB = Date.UTC(b.y, b.m - 1, b.d);
  return Math.round((dtB - dtA) / 86400000);
}

export type DatePreset = 'today' | 'this_week' | 'this_month' | 'prev_month' | 'custom';

export function getJalaliRangePreset(preset: Exclude<DatePreset, 'custom'>, referenceIso = todayIso()): { from: string; to: string } {
  const j = isoToJalali(referenceIso)!;
  if (preset === 'today') {
    return { from: referenceIso, to: referenceIso };
  }
  if (preset === 'this_week') {
    const wd = jalaliWeekdayIndex(j.jy, j.jm, j.jd);
    return {
      from: addDaysIso(referenceIso, -wd),
      to: addDaysIso(referenceIso, 6 - wd),
    };
  }
  if (preset === 'this_month') {
    const len = jalaliMonthLength(j.jy, j.jm);
    return {
      from: jalaliToIso(j.jy, j.jm, 1),
      to: jalaliToIso(j.jy, j.jm, len),
    };
  }
  // prev_month
  let py = j.jy;
  let pm = j.jm - 1;
  if (pm < 1) {
    pm = 12;
    py -= 1;
  }
  const len = jalaliMonthLength(py, pm);
  return {
    from: jalaliToIso(py, pm, 1),
    to: jalaliToIso(py, pm, len),
  };
}

export function parseJalaliInputToIso(raw: string): string | null {
  const cleaned = toEnglishDigits(raw).trim();
  const m = cleaned.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (!m) return null;
  const jy = Number(m[1]);
  const jm = Number(m[2]);
  const jd = Number(m[3]);
  if (!jalaali.isValidJalaaliDate(jy, jm, jd)) return null;
  return jalaliToIso(jy, jm, jd);
}

export function formatCustomerDisplay(c: { name?: string | null; shop_name?: string | null; phone?: string | null }): string {
  const n = (c.name ?? '').trim();
  const p = (c.phone ?? '').trim();
  if (n) return n;
  if (p) return toPersianDigits(p);
  return 'فروش بی‌نام';
}
