import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatJalali,
  formatNumberFa,
  formatToman,
  getJalaliRangePreset,
  isoToJalali,
  jalaliToIso,
  parseJalaliInputToIso,
  parseNumericInput,
  toEnglishDigits,
  toPersianDigits,
  formatCustomerDisplay,
} from './jalali';

test('Persian digit conversion round-trip', () => {
  assert.equal(toPersianDigits('1234567890'), '۱۲۳۴۵۶۷۸۹۰');
  assert.equal(toEnglishDigits('۱۲۳۴۵۶۷۸۹۰'), '1234567890');
  assert.equal(toEnglishDigits('١٢٣'), '123');
});

test('Toman formatting uses Persian digits and 3-digit separators', () => {
  assert.equal(formatNumberFa(1250000), '۱٬۲۵۰٬۰۰۰');
  assert.equal(formatToman(85000), '۸۵٬۰۰۰ تومان');
  assert.equal(parseNumericInput('۱٬۲۵۰٬۰۰۰'), 1250000);
});

test('Jalali to Gregorian conversion matches Nowruz 1405', () => {
  const iso = jalaliToIso(1405, 1, 1);
  assert.equal(iso, '2026-03-21');
  const back = isoToJalali('2026-03-21');
  assert.deepEqual(back, { jy: 1405, jm: 1, jd: 1 });
  assert.equal(formatJalali('2026-03-21', 'numeric'), '۱۴۰۵/۰۱/۰۱');
  assert.equal(formatJalali('2026-03-21', 'long'), '۱ فروردین ۱۴۰۵');
  assert.equal(parseJalaliInputToIso('۱۴۰۵/۰۱/۰۱'), '2026-03-21');
});

test('Jalali month range preset returns exact start and end dates', () => {
  const range = getJalaliRangePreset('this_month', '2026-03-25');
  assert.equal(range.from, '2026-03-21');
  assert.equal(range.to, '2026-04-20'); // Farvardin has 31 days
});

test('Customer display falls back to phone when name is empty', () => {
  assert.equal(formatCustomerDisplay({ name: 'علی', phone: '09120001122' }), 'علی');
  assert.equal(formatCustomerDisplay({ name: '', phone: '09120001122' }), '۰۹۱۲۰۰۰۱۱۲۲');
  assert.equal(formatCustomerDisplay({ name: '', phone: '' }), 'فروش بی‌نام');
});
