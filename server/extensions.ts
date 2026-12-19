import type Database from 'better-sqlite3';
import * as jalaali from 'jalaali-js';
import type {
  AccountTransfer,
  CashAccount,
  CategoryRecord,
  ExpenseRecord,
  FiscalYear,
  StocktakeItem,
  StocktakeSession,
  UnitDefinition,
} from '../src/types';
import { AppError } from './db';

function nowIso(): string {
  return new Date().toISOString();
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function jalaliYearBoundsIso(jy: number): { start: string; end: string } {
  const s = jalaali.toGregorian(jy, 1, 1);
  const lastDay = jalaali.jalaaliMonthLength(jy, 12);
  const e = jalaali.toGregorian(jy, 12, lastDay);
  const fmt = (g: { gy: number; gm: number; gd: number }) =>
    `${g.gy}-${String(g.gm).padStart(2, '0')}-${String(g.gd).padStart(2, '0')}`;
  return { start: fmt(s), end: fmt(e) };
}

export function initExtensionsSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#0F766E',
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS units (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      symbol TEXT NOT NULL DEFAULT '',
      default_multiplier INTEGER NOT NULL DEFAULT 1,
      is_base INTEGER NOT NULL DEFAULT 0,
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fiscal_years (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL UNIQUE,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0,
      is_closed INTEGER NOT NULL DEFAULT 0,
      opening_cash INTEGER NOT NULL DEFAULT 0,
      opening_inventory_value INTEGER NOT NULL DEFAULT 0,
      closed_summary_json TEXT NOT NULL DEFAULT '{}',
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cash_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL DEFAULT 'cash',
      bank_name TEXT NOT NULL DEFAULT '',
      account_number TEXT NOT NULL DEFAULT '',
      opening_balance INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS account_transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_account_id INTEGER NOT NULL REFERENCES cash_accounts(id),
      to_account_id INTEGER NOT NULL REFERENCES cash_accounts(id),
      amount INTEGER NOT NULL,
      transfer_date TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL DEFAULT 'expense',
      category TEXT NOT NULL DEFAULT 'عمومی',
      title TEXT NOT NULL,
      amount INTEGER NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'cash',
      account_id INTEGER REFERENCES cash_accounts(id),
      expense_date TEXT NOT NULL,
      fiscal_year_id INTEGER REFERENCES fiscal_years(id),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stocktakes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      category_filter TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'draft',
      stocktake_date TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      total_discrepancy_value INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      applied_at TEXT
    );

    CREATE TABLE IF NOT EXISTS stocktake_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stocktake_id INTEGER NOT NULL REFERENCES stocktakes(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      batch_id INTEGER NOT NULL REFERENCES batches(id),
      system_qty INTEGER NOT NULL,
      counted_qty INTEGER NOT NULL,
      buy_price INTEGER NOT NULL,
      diff_qty INTEGER NOT NULL,
      diff_value INTEGER NOT NULL
    );
  `);

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);
    CREATE INDEX IF NOT EXISTS idx_expenses_type ON expenses(type);
    CREATE INDEX IF NOT EXISTS idx_stocktake_items_sid ON stocktake_items(stocktake_id);
  `);

  seedExtensionsDefaults(db);
}

const DEFAULT_COLORS = [
  '#0F766E',
  '#0369A1',
  '#B45309',
  '#BE123C',
  '#6D28D9',
  '#047857',
  '#4338CA',
  '#334155',
];

function seedExtensionsDefaults(db: Database.Database) {
  const now = nowIso();

  // 1. Sync existing product categories into categories table
  const prodCats = db
    .prepare("SELECT DISTINCT category FROM products WHERE category IS NOT NULL AND TRIM(category) != '' ORDER BY category")
    .all() as Array<{ category: string }>;
  const insertCat = db.prepare(
    'INSERT OR IGNORE INTO categories (name, code, color, description, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)',
  );
  const existingCatsCount = (db.prepare('SELECT COUNT(*) AS c FROM categories').get() as { c: number }).c;
  if (existingCatsCount === 0 && prodCats.length === 0) {
    ['خواربار', 'لبنیات', 'نوشیدنی', 'روغن و چاشنی', 'تنقلات', 'شوینده', 'برنج و حبوبات'].forEach((name, idx) => {
      insertCat.run(name, `CAT-${String(idx + 1).padStart(2, '0')}`, DEFAULT_COLORS[idx % DEFAULT_COLORS.length], '', now);
    });
  } else {
    prodCats.forEach((row, idx) => {
      insertCat.run(
        row.category.trim(),
        `CAT-${String(idx + 1).padStart(2, '0')}`,
        DEFAULT_COLORS[idx % DEFAULT_COLORS.length],
        '',
        now,
      );
    });
  }

  // 2. Seed default measurement units
  const unitsCount = (db.prepare('SELECT COUNT(*) AS c FROM units').get() as { c: number }).c;
  if (unitsCount === 0) {
    const insertUnit = db.prepare(
      'INSERT OR IGNORE INTO units (name, symbol, default_multiplier, is_base, description, is_active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
    );
    const defaults: Array<[string, string, number, number, string]> = [
      ['عدد', 'عدد', 1, 1, 'واحد پایه شمارش موجودی'],
      ['شل', 'شل', 6, 0, 'بسته‌بندی چندتایی (مثلاً ۶ تایی)'],
      ['کارتن', 'کارتن', 12, 0, 'بسته‌بندی عمده کارتنی'],
      ['بسته', 'بسته', 1, 0, 'واحد بسته‌ای'],
      ['کیلوگرم', 'ک‌گ', 1, 0, 'واحد وزنی کیلوگرم'],
      ['گرم', 'گ', 1, 0, 'واحد وزنی گرم'],
      ['لیتر', 'ل', 1, 0, 'واحد حجمی لیتر'],
      ['جین', 'جین', 12, 0, 'هر جین معادل ۱۲ عدد'],
      ['بطری', 'بطری', 1, 0, 'بسته‌بندی بطری'],
      ['قوطی', 'قوطی', 1, 0, 'بسته‌بندی قوطی'],
    ];
    for (const u of defaults) {
      insertUnit.run(u[0], u[1], u[2], u[3], u[4], now);
    }
  }

  // 3. Seed current Jalali fiscal year if empty
  const fyCount = (db.prepare('SELECT COUNT(*) AS c FROM fiscal_years').get() as { c: number }).c;
  if (fyCount === 0) {
    const nowG = new Date();
    const jNow = jalaali.toJalaali(nowG.getUTCFullYear(), nowG.getUTCMonth() + 1, nowG.getUTCDate());
    const bounds = jalaliYearBoundsIso(jNow.jy);
    db.prepare(
      `INSERT INTO fiscal_years (title, start_date, end_date, is_active, is_closed, opening_cash, opening_inventory_value, note, created_at)
       VALUES (?, ?, ?, 1, 0, 0, 0, ?, ?)`,
    ).run(`سال مالی ${jNow.jy}`, bounds.start, bounds.end, 'سال مالی پیش‌فرض سیستم', now);
  }

  // 4. Seed default cash & POS accounts if empty
  const accCount = (db.prepare('SELECT COUNT(*) AS c FROM cash_accounts').get() as { c: number }).c;
  if (accCount === 0) {
    const insAcc = db.prepare(
      `INSERT INTO cash_accounts (name, type, bank_name, account_number, opening_balance, is_active, note, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
    );
    insAcc.run('صندوق نقدی فروشگاه', 'cash', '', '', 0, 'صندوق اصلی دریافت و پرداخت نقدی', now);
    insAcc.run('دستگاه کارت‌خوان (حساب بانکی اصلی)', 'pos', 'بانک ملی', '', 0, 'واریزی‌های کارت‌خوان صندوق', now);
  }
}

export function createExtensionsApi(db: Database.Database) {
  // === CATEGORIES ===
  function listCategoriesDetailed(includeInactive = true): CategoryRecord[] {
    // Also auto-ensure any product category string exists in table
    const missing = db
      .prepare(
        `SELECT DISTINCT p.category FROM products p
         WHERE p.deleted_at IS NULL AND TRIM(p.category) != ''
           AND NOT EXISTS (SELECT 1 FROM categories c WHERE c.name = p.category)`,
      )
      .all() as Array<{ category: string }>;
    if (missing.length > 0) {
      const ins = db.prepare(
        'INSERT OR IGNORE INTO categories (name, code, color, description, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)',
      );
      missing.forEach((m) => ins.run(m.category, '', '#0F766E', '', nowIso()));
    }

    const where = includeInactive ? '' : 'WHERE c.is_active = 1';
    return db
      .prepare(
        `SELECT c.*,
                COALESCE((SELECT COUNT(*) FROM products p WHERE p.category = c.name AND p.deleted_at IS NULL), 0) AS product_count,
                COALESCE((SELECT SUM(b.remaining_qty) FROM products p JOIN batches b ON b.product_id = p.id WHERE p.category = c.name AND p.deleted_at IS NULL), 0) AS total_qty
         FROM categories c
         ${where}
         ORDER BY c.name ASC`,
      )
      .all() as CategoryRecord[];
  }

  function createCategory(input: { name: string; code?: string; color?: string; description?: string }): CategoryRecord {
    const name = input.name.trim();
    if (!name) throw new AppError('نام دسته‌بندی الزامی است.');
    const exists = db.prepare('SELECT id FROM categories WHERE name = ?').get(name);
    if (exists) throw new AppError('دسته‌بندی با این نام قبلاً ثبت شده است.', 409);
    const info = db
      .prepare(
        'INSERT INTO categories (name, code, color, description, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)',
      )
      .run(name, (input.code ?? '').trim(), input.color || '#0F766E', (input.description ?? '').trim(), nowIso());
    return listCategoriesDetailed(true).find((c) => c.id === Number(info.lastInsertRowid))!;
  }

  function updateCategory(
    id: number,
    input: { name?: string; code?: string; color?: string; description?: string; is_active?: boolean },
  ): CategoryRecord {
    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as CategoryRecord | undefined;
    if (!existing) throw new AppError('دسته‌بندی یافت نشد.', 404);
    const nextName = input.name !== undefined ? input.name.trim() : existing.name;
    if (!nextName) throw new AppError('نام دسته‌بندی نمی‌تواند خالی باشد.');
    if (nextName !== existing.name) {
      const dup = db.prepare('SELECT id FROM categories WHERE name = ? AND id != ?').get(nextName, id);
      if (dup) throw new AppError('دسته‌بندی دیگری با این نام وجود دارد.', 409);
    }
    const tx = db.transaction(() => {
      db.prepare(
        'UPDATE categories SET name = ?, code = ?, color = ?, description = ?, is_active = ? WHERE id = ?',
      ).run(
        nextName,
        input.code !== undefined ? input.code.trim() : existing.code,
        input.color ?? existing.color,
        input.description !== undefined ? input.description.trim() : existing.description,
        input.is_active !== undefined ? (input.is_active ? 1 : 0) : existing.is_active,
        id,
      );
      if (nextName !== existing.name) {
        db.prepare('UPDATE products SET category = ? WHERE category = ?').run(nextName, existing.name);
      }
    });
    tx();
    return listCategoriesDetailed(true).find((c) => c.id === id)!;
  }

  function deleteCategory(id: number): void {
    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as CategoryRecord | undefined;
    if (!existing) throw new AppError('دسته‌بندی یافت نشد.', 404);
    const count = (
      db.prepare('SELECT COUNT(*) AS c FROM products WHERE category = ? AND deleted_at IS NULL').get(existing.name) as {
        c: number;
      }
    ).c;
    if (count > 0) {
      throw new AppError(`ابتدا ${count} محصول متصل به این دسته‌بندی را به دسته دیگری منتقل کنید.`, 409);
    }
    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  }

  function assignProductsToCategory(categoryId: number, productIds: number[]): { updated: number } {
    const cat = db.prepare('SELECT * FROM categories WHERE id = ?').get(categoryId) as CategoryRecord | undefined;
    if (!cat) throw new AppError('دسته‌بندی یافت نشد.', 404);
    const stmt = db.prepare('UPDATE products SET category = ? WHERE id = ?');
    const tx = db.transaction(() => {
      let n = 0;
      for (const pid of productIds) {
        const res = stmt.run(cat.name, pid);
        n += res.changes;
      }
      return n;
    });
    return { updated: tx() };
  }

  // === UNITS ===
  function listUnits(includeInactive = true): UnitDefinition[] {
    const where = includeInactive ? '' : 'WHERE is_active = 1';
    return db
      .prepare(`SELECT * FROM units ${where} ORDER BY is_base DESC, name ASC`)
      .all() as UnitDefinition[];
  }

  function createUnit(input: {
    name: string;
    symbol?: string;
    default_multiplier?: number;
    description?: string;
  }): UnitDefinition {
    const name = input.name.trim();
    if (!name) throw new AppError('نام واحد الزامی است.');
    const dup = db.prepare('SELECT id FROM units WHERE name = ?').get(name);
    if (dup) throw new AppError('واحدی با این نام قبلاً ثبت شده است.', 409);
    const mult = Math.max(1, Math.round(input.default_multiplier ?? 1));
    const info = db
      .prepare(
        'INSERT INTO units (name, symbol, default_multiplier, is_base, description, is_active, created_at) VALUES (?, ?, ?, 0, ?, 1, ?)',
      )
      .run(name, (input.symbol ?? name).trim(), mult, (input.description ?? '').trim(), nowIso());
    return db.prepare('SELECT * FROM units WHERE id = ?').get(Number(info.lastInsertRowid)) as UnitDefinition;
  }

  function updateUnit(
    id: number,
    input: { name?: string; symbol?: string; default_multiplier?: number; description?: string; is_active?: boolean },
  ): UnitDefinition {
    const existing = db.prepare('SELECT * FROM units WHERE id = ?').get(id) as UnitDefinition | undefined;
    if (!existing) throw new AppError('واحد یافت نشد.', 404);
    const nextName = input.name !== undefined ? input.name.trim() : existing.name;
    if (!nextName) throw new AppError('نام واحد نمی‌تواند خالی باشد.');
    if (nextName !== existing.name) {
      const dup = db.prepare('SELECT id FROM units WHERE name = ? AND id != ?').get(nextName, id);
      if (dup) throw new AppError('واحد دیگری با این نام وجود دارد.', 409);
    }
    db.prepare(
      'UPDATE units SET name = ?, symbol = ?, default_multiplier = ?, description = ?, is_active = ? WHERE id = ?',
    ).run(
      nextName,
      input.symbol !== undefined ? input.symbol.trim() : existing.symbol,
      Math.max(1, Math.round(input.default_multiplier ?? existing.default_multiplier)),
      input.description !== undefined ? input.description.trim() : existing.description,
      input.is_active !== undefined ? (input.is_active ? 1 : 0) : existing.is_active,
      id,
    );
    return db.prepare('SELECT * FROM units WHERE id = ?').get(id) as UnitDefinition;
  }

  function deleteUnit(id: number): void {
    const existing = db.prepare('SELECT * FROM units WHERE id = ?').get(id) as UnitDefinition | undefined;
    if (!existing) throw new AppError('واحد یافت نشد.', 404);
    if (existing.is_base) throw new AppError('واحد پایه («عدد») قابل حذف نیست.');
    db.prepare('DELETE FROM units WHERE id = ?').run(id);
  }

  // === FISCAL YEARS ===
  function listFiscalYears(): FiscalYear[] {
    return db.prepare('SELECT * FROM fiscal_years ORDER BY start_date DESC, id DESC').all() as FiscalYear[];
  }

  function getActiveFiscalYear(): FiscalYear | null {
    return (
      (db.prepare('SELECT * FROM fiscal_years WHERE is_active = 1 ORDER BY id DESC LIMIT 1').get() as
        | FiscalYear
        | undefined) ?? null
    );
  }

  function createFiscalYear(input: {
    title: string;
    start_date: string;
    end_date: string;
    opening_cash?: number;
    opening_inventory_value?: number;
    set_active?: boolean;
    note?: string;
  }): FiscalYear {
    const title = input.title.trim();
    if (!title) throw new AppError('عنوان سال مالی الزامی است.');
    if (input.end_date < input.start_date) {
      throw new AppError('تاریخ پایان سال مالی نمی‌تواند قبل از تاریخ شروع باشد.');
    }
    const dup = db.prepare('SELECT id FROM fiscal_years WHERE title = ?').get(title);
    if (dup) throw new AppError('سال مالی با این عنوان قبلاً ثبت شده است.', 409);

    const tx = db.transaction(() => {
      if (input.set_active) {
        db.prepare('UPDATE fiscal_years SET is_active = 0').run();
      }
      const info = db
        .prepare(
          `INSERT INTO fiscal_years (title, start_date, end_date, is_active, is_closed, opening_cash, opening_inventory_value, note, created_at)
           VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)`,
        )
        .run(
          title,
          input.start_date,
          input.end_date,
          input.set_active ? 1 : 0,
          Math.max(0, Math.round(input.opening_cash ?? 0)),
          Math.max(0, Math.round(input.opening_inventory_value ?? 0)),
          (input.note ?? '').trim(),
          nowIso(),
        );
      return Number(info.lastInsertRowid);
    });
    const newId = tx();
    return db.prepare('SELECT * FROM fiscal_years WHERE id = ?').get(newId) as FiscalYear;
  }

  function activateFiscalYear(id: number): FiscalYear {
    const fy = db.prepare('SELECT * FROM fiscal_years WHERE id = ?').get(id) as FiscalYear | undefined;
    if (!fy) throw new AppError('سال مالی یافت نشد.', 404);
    const tx = db.transaction(() => {
      db.prepare('UPDATE fiscal_years SET is_active = 0').run();
      db.prepare('UPDATE fiscal_years SET is_active = 1 WHERE id = ?').run(id);
    });
    tx();
    return db.prepare('SELECT * FROM fiscal_years WHERE id = ?').get(id) as FiscalYear;
  }

  function closeFiscalYear(id: number): FiscalYear {
    const fy = db.prepare('SELECT * FROM fiscal_years WHERE id = ?').get(id) as FiscalYear | undefined;
    if (!fy) throw new AppError('سال مالی یافت نشد.', 404);
    const salesRow = db
      .prepare(
        `SELECT COALESCE(SUM(total_amount), 0) AS total_sales, COALESCE(SUM(total_cost), 0) AS total_cost,
                COALESCE(SUM(gross_profit), 0) AS gross_profit, COUNT(*) AS invoice_count
         FROM sales_invoices WHERE status = 'active' AND sale_date BETWEEN ? AND ?`,
      )
      .get(fy.start_date, fy.end_date) as { total_sales: number; total_cost: number; gross_profit: number; invoice_count: number };
    const purchRow = db
      .prepare('SELECT COALESCE(SUM(total_amount), 0) AS total_purchases FROM purchase_invoices WHERE purchase_date BETWEEN ? AND ?')
      .get(fy.start_date, fy.end_date) as { total_purchases: number };
    const wasteRow = db
      .prepare('SELECT COALESCE(SUM(total_loss), 0) AS total_waste FROM waste_records WHERE waste_date BETWEEN ? AND ?')
      .get(fy.start_date, fy.end_date) as { total_waste: number };
    const expRow = db
      .prepare("SELECT COALESCE(SUM(amount), 0) AS total_expenses FROM expenses WHERE type = 'expense' AND expense_date BETWEEN ? AND ?")
      .get(fy.start_date, fy.end_date) as { total_expenses: number };
    const incRow = db
      .prepare("SELECT COALESCE(SUM(amount), 0) AS total_income FROM expenses WHERE type = 'income' AND expense_date BETWEEN ? AND ?")
      .get(fy.start_date, fy.end_date) as { total_income: number };
    const invRow = db
      .prepare('SELECT COALESCE(SUM(remaining_qty * buy_price), 0) AS val FROM batches')
      .get() as { val: number };

    const summary = {
      ...salesRow,
      total_purchases: purchRow.total_purchases,
      total_waste: wasteRow.total_waste,
      total_expenses: expRow.total_expenses,
      total_other_income: incRow.total_income,
      closing_inventory_value: invRow.val,
      net_profit: salesRow.gross_profit - wasteRow.total_waste - expRow.total_expenses + incRow.total_income,
      closed_at: nowIso(),
    };

    db.prepare('UPDATE fiscal_years SET is_closed = 1, closed_summary_json = ? WHERE id = ?').run(
      JSON.stringify(summary),
      id,
    );
    return db.prepare('SELECT * FROM fiscal_years WHERE id = ?').get(id) as FiscalYear;
  }

  function reopenFiscalYear(id: number): FiscalYear {
    const fy = db.prepare('SELECT * FROM fiscal_years WHERE id = ?').get(id) as FiscalYear | undefined;
    if (!fy) throw new AppError('سال مالی یافت نشد.', 404);
    db.prepare('UPDATE fiscal_years SET is_closed = 0 WHERE id = ?').run(id);
    return db.prepare('SELECT * FROM fiscal_years WHERE id = ?').get(id) as FiscalYear;
  }

  // === CASH & BANK ACCOUNTS ===
  function listAccounts(): CashAccount[] {
    const accounts = db
      .prepare('SELECT * FROM cash_accounts ORDER BY type ASC, id ASC')
      .all() as Array<Omit<CashAccount, 'current_balance'>>;

    const salesCash = (
      db
        .prepare(
          `SELECT COALESCE(SUM(p.amount), 0) AS s
           FROM payments p JOIN sales_invoices si ON si.id = p.sales_invoice_id
           WHERE si.status = 'active' AND p.method = 'cash'`,
        )
        .get() as { s: number }
    ).s;
    const salesCard = (
      db
        .prepare(
          `SELECT COALESCE(SUM(p.amount), 0) AS s
           FROM payments p JOIN sales_invoices si ON si.id = p.sales_invoice_id
           WHERE si.status = 'active' AND p.method = 'card'`,
        )
        .get() as { s: number }
    ).s;

    const firstCashId = accounts.find((a) => a.type === 'cash')?.id;
    const firstPosId = accounts.find((a) => a.type === 'pos')?.id ?? accounts.find((a) => a.type === 'bank')?.id;

    return accounts.map((acc) => {
      const expOut = (
        db
          .prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM expenses WHERE account_id = ? AND type = 'expense'")
          .get(acc.id) as { s: number }
      ).s;
      const incIn = (
        db
          .prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM expenses WHERE account_id = ? AND type = 'income'")
          .get(acc.id) as { s: number }
      ).s;
      const trIn = (
        db.prepare('SELECT COALESCE(SUM(amount), 0) AS s FROM account_transfers WHERE to_account_id = ?').get(acc.id) as {
          s: number;
        }
      ).s;
      const trOut = (
        db
          .prepare('SELECT COALESCE(SUM(amount), 0) AS s FROM account_transfers WHERE from_account_id = ?')
          .get(acc.id) as { s: number }
      ).s;

      const salesIn = (acc.id === firstCashId ? salesCash : 0) + (acc.id === firstPosId ? salesCard : 0);
      return {
        ...acc,
        current_balance: acc.opening_balance + salesIn + incIn + trIn - expOut - trOut,
      };
    });
  }

  function createAccount(input: {
    name: string;
    type: 'cash' | 'bank' | 'pos';
    bank_name?: string;
    account_number?: string;
    opening_balance?: number;
    note?: string;
  }): CashAccount {
    const name = input.name.trim();
    if (!name) throw new AppError('نام حساب الزامی است.');
    const dup = db.prepare('SELECT id FROM cash_accounts WHERE name = ?').get(name);
    if (dup) throw new AppError('حسابی با این نام قبلاً ثبت شده است.', 409);
    const info = db
      .prepare(
        `INSERT INTO cash_accounts (name, type, bank_name, account_number, opening_balance, is_active, note, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
      )
      .run(
        name,
        input.type,
        (input.bank_name ?? '').trim(),
        (input.account_number ?? '').trim(),
        Math.round(input.opening_balance ?? 0),
        (input.note ?? '').trim(),
        nowIso(),
      );
    return listAccounts().find((a) => a.id === Number(info.lastInsertRowid))!;
  }

  function updateAccount(
    id: number,
    input: {
      name?: string;
      type?: 'cash' | 'bank' | 'pos';
      bank_name?: string;
      account_number?: string;
      opening_balance?: number;
      note?: string;
      is_active?: boolean;
    },
  ): CashAccount {
    const existing = db.prepare('SELECT * FROM cash_accounts WHERE id = ?').get(id) as CashAccount | undefined;
    if (!existing) throw new AppError('حساب یافت نشد.', 404);
    db.prepare(
      `UPDATE cash_accounts SET name = ?, type = ?, bank_name = ?, account_number = ?, opening_balance = ?, note = ?, is_active = ? WHERE id = ?`,
    ).run(
      input.name?.trim() || existing.name,
      input.type ?? existing.type,
      input.bank_name !== undefined ? input.bank_name.trim() : existing.bank_name,
      input.account_number !== undefined ? input.account_number.trim() : existing.account_number,
      input.opening_balance !== undefined ? Math.round(input.opening_balance) : existing.opening_balance,
      input.note !== undefined ? input.note.trim() : existing.note,
      input.is_active !== undefined ? (input.is_active ? 1 : 0) : existing.is_active,
      id,
    );
    return listAccounts().find((a) => a.id === id)!;
  }

  function listTransfers(): AccountTransfer[] {
    return db
      .prepare(
        `SELECT t.*, f.name AS from_name, a.name AS to_name
         FROM account_transfers t
         JOIN cash_accounts f ON f.id = t.from_account_id
         JOIN cash_accounts a ON a.id = t.to_account_id
         ORDER BY t.transfer_date DESC, t.id DESC
         LIMIT 200`,
      )
      .all() as AccountTransfer[];
  }

  function createTransfer(input: {
    from_account_id: number;
    to_account_id: number;
    amount: number;
    transfer_date?: string;
    note?: string;
  }): AccountTransfer {
    if (input.from_account_id === input.to_account_id) {
      throw new AppError('حساب مبدأ و مقصد نمی‌توانند یکسان باشند.');
    }
    const amt = Math.round(input.amount);
    if (amt <= 0) throw new AppError('مبلغ انتقال باید بیشتر از صفر باشد.');
    const info = db
      .prepare(
        'INSERT INTO account_transfers (from_account_id, to_account_id, amount, transfer_date, note, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(input.from_account_id, input.to_account_id, amt, input.transfer_date || todayIso(), (input.note ?? '').trim(), nowIso());
    return listTransfers().find((t) => t.id === Number(info.lastInsertRowid))!;
  }

  // === EXPENSES & OTHER INCOME ===
  function listExpenses(filters?: { type?: string; from?: string; to?: string; search?: string }): ExpenseRecord[] {
    const clauses: string[] = [];
    const params: any[] = [];
    if (filters?.type && (filters.type === 'expense' || filters.type === 'income')) {
      clauses.push('e.type = ?');
      params.push(filters.type);
    }
    if (filters?.from) {
      clauses.push('e.expense_date >= ?');
      params.push(filters.from);
    }
    if (filters?.to) {
      clauses.push('e.expense_date <= ?');
      params.push(filters.to);
    }
    if (filters?.search?.trim()) {
      const q = `%${filters.search.trim()}%`;
      clauses.push('(e.title LIKE ? OR e.category LIKE ? OR e.note LIKE ?)');
      params.push(q, q, q);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    return db
      .prepare(
        `SELECT e.*, a.name AS account_name
         FROM expenses e
         LEFT JOIN cash_accounts a ON a.id = e.account_id
         ${where}
         ORDER BY e.expense_date DESC, e.id DESC
         LIMIT 500`,
      )
      .all(...params) as ExpenseRecord[];
  }

  function createExpense(input: {
    type: 'expense' | 'income';
    category: string;
    title: string;
    amount: number;
    payment_method?: 'cash' | 'card' | 'bank';
    account_id?: number | null;
    expense_date?: string;
    note?: string;
  }): ExpenseRecord {
    const title = input.title.trim();
    if (!title) throw new AppError('شرح هزینه/درآمد الزامی است.');
    const amount = Math.round(input.amount);
    if (amount <= 0) throw new AppError('مبلغ باید بزرگتر از صفر باشد.');
    const activeFy = getActiveFiscalYear();
    const info = db
      .prepare(
        `INSERT INTO expenses (type, category, title, amount, payment_method, account_id, expense_date, fiscal_year_id, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.type,
        input.category.trim() || 'عمومی',
        title,
        amount,
        input.payment_method ?? 'cash',
        input.account_id ?? null,
        input.expense_date || todayIso(),
        activeFy?.id ?? null,
        (input.note ?? '').trim(),
        nowIso(),
      );
    return listExpenses().find((e) => e.id === Number(info.lastInsertRowid))!;
  }

  function deleteExpense(id: number): void {
    db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
  }

  function getExpensesTotalsByRange(from: string, to: string): { expenses: number; income: number } {
    const exp = (
      db
        .prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM expenses WHERE type = 'expense' AND expense_date BETWEEN ? AND ?")
        .get(from, to) as { s: number }
    ).s;
    const inc = (
      db
        .prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM expenses WHERE type = 'income' AND expense_date BETWEEN ? AND ?")
        .get(from, to) as { s: number }
    ).s;
    return { expenses: exp, income: inc };
  }

  // === STOCKTAKE SESSIONS ===
  function listStocktakes(): StocktakeSession[] {
    return db
      .prepare(
        `SELECT s.*,
                COALESCE((SELECT COUNT(*) FROM stocktake_items si WHERE si.stocktake_id = s.id), 0) AS items_count
         FROM stocktakes s
         ORDER BY s.id DESC`,
      )
      .all() as StocktakeSession[];
  }

  function getStocktake(id: number): StocktakeSession {
    const session = db
      .prepare(
        `SELECT s.*,
                COALESCE((SELECT COUNT(*) FROM stocktake_items si WHERE si.stocktake_id = s.id), 0) AS items_count
         FROM stocktakes s WHERE s.id = ?`,
      )
      .get(id) as StocktakeSession | undefined;
    if (!session) throw new AppError('سند انبارگردانی یافت نشد.', 404);
    const items = db
      .prepare(
        `SELECT si.*, p.name AS product_name, p.category, b.batch_number, b.barcode AS batch_barcode
         FROM stocktake_items si
         JOIN products p ON p.id = si.product_id
         JOIN batches b ON b.id = si.batch_id
         WHERE si.stocktake_id = ?
         ORDER BY p.category, p.name, b.batch_number`,
      )
      .all(id) as StocktakeItem[];
    return { ...session, items };
  }

  function createStocktake(input: {
    title: string;
    category_filter?: string;
    stocktake_date?: string;
    note?: string;
  }): StocktakeSession {
    const title = input.title.trim();
    if (!title) throw new AppError('عنوان سند انبارگردانی الزامی است.');
    const cat = (input.category_filter ?? '').trim();
    const code = `STK-${Math.floor(1000 + Math.random() * 9000)}-${String(Date.now()).slice(-3)}`;

    const tx = db.transaction(() => {
      const info = db
        .prepare(
          `INSERT INTO stocktakes (code, title, category_filter, status, stocktake_date, note, total_discrepancy_value, created_at)
           VALUES (?, ?, ?, 'draft', ?, ?, 0, ?)`,
        )
        .run(code, title, cat, input.stocktake_date || todayIso(), (input.note ?? '').trim(), nowIso());
      const sid = Number(info.lastInsertRowid);

      const where = cat ? 'AND p.category = ?' : '';
      const params = cat ? [cat] : [];
      const batches = db
        .prepare(
          `SELECT b.id AS batch_id, b.product_id, b.remaining_qty, b.buy_price
           FROM batches b
           JOIN products p ON p.id = b.product_id
           WHERE p.deleted_at IS NULL ${where}
           ORDER BY p.category, p.name, b.batch_number`,
        )
        .all(...params) as Array<{ batch_id: number; product_id: number; remaining_qty: number; buy_price: number }>;

      const insItem = db.prepare(
        `INSERT INTO stocktake_items (stocktake_id, product_id, batch_id, system_qty, counted_qty, buy_price, diff_qty, diff_value)
         VALUES (?, ?, ?, ?, ?, ?, 0, 0)`,
      );
      for (const b of batches) {
        insItem.run(sid, b.product_id, b.batch_id, b.remaining_qty, b.remaining_qty, b.buy_price);
      }
      return sid;
    });
    return getStocktake(tx());
  }

  function updateStocktakeCounts(id: number, counts: Array<{ item_id: number; counted_qty: number }>): StocktakeSession {
    const session = db.prepare('SELECT * FROM stocktakes WHERE id = ?').get(id) as StocktakeSession | undefined;
    if (!session) throw new AppError('سند انبارگردانی یافت نشد.', 404);
    if (session.status === 'applied') {
      throw new AppError('این سند انبارگردانی قبلاً اعمال شده و قابل ویرایش نیست.');
    }
    const tx = db.transaction(() => {
      const upd = db.prepare(
        'UPDATE stocktake_items SET counted_qty = ?, diff_qty = ? - system_qty, diff_value = (? - system_qty) * buy_price WHERE id = ? AND stocktake_id = ?',
      );
      for (const c of counts) {
        const qty = Math.max(0, Math.round(c.counted_qty));
        upd.run(qty, qty, qty, c.item_id, id);
      }
      const total = (
        db.prepare('SELECT COALESCE(SUM(diff_value), 0) AS s FROM stocktake_items WHERE stocktake_id = ?').get(id) as {
          s: number;
        }
      ).s;
      db.prepare('UPDATE stocktakes SET total_discrepancy_value = ? WHERE id = ?').run(total, id);
    });
    tx();
    return getStocktake(id);
  }

  function applyStocktake(id: number): StocktakeSession {
    const session = getStocktake(id);
    if (session.status === 'applied') {
      throw new AppError('این سند قبلاً اعمال شده است.');
    }
    const tx = db.transaction(() => {
      const now = nowIso();
      let totalDiffVal = 0;
      for (const item of session.items ?? []) {
        const batch = db.prepare('SELECT remaining_qty, buy_price FROM batches WHERE id = ?').get(item.batch_id) as
          | { remaining_qty: number; buy_price: number }
          | undefined;
        if (!batch) continue;
        const delta = item.counted_qty - batch.remaining_qty;
        if (delta !== 0) {
          db.prepare('UPDATE batches SET remaining_qty = ? WHERE id = ?').run(item.counted_qty, item.batch_id);
          db.prepare(
            `INSERT INTO stock_movements (product_id, batch_id, type, qty_change, qty_after, ref_type, ref_id, reason, created_at)
             VALUES (?, ?, 'adjustment', ?, ?, 'stocktake', ?, ?, ?)`,
          ).run(
            item.product_id,
            item.batch_id,
            delta,
            item.counted_qty,
            id,
            `انبارگردانی ${session.code} — ${session.title}`,
            now,
          );
          totalDiffVal += delta * batch.buy_price;
        }
      }
      db.prepare(
        "UPDATE stocktakes SET status = 'applied', applied_at = ?, total_discrepancy_value = ? WHERE id = ?",
      ).run(now, totalDiffVal, id);
    });
    tx();
    return getStocktake(id);
  }

  return {
    listCategoriesDetailed,
    createCategory,
    updateCategory,
    deleteCategory,
    assignProductsToCategory,
    listUnits,
    createUnit,
    updateUnit,
    deleteUnit,
    listFiscalYears,
    getActiveFiscalYear,
    createFiscalYear,
    activateFiscalYear,
    closeFiscalYear,
    reopenFiscalYear,
    listAccounts,
    createAccount,
    updateAccount,
    listTransfers,
    createTransfer,
    listExpenses,
    createExpense,
    deleteExpense,
    getExpensesTotalsByRange,
    listStocktakes,
    getStocktake,
    createStocktake,
    updateStocktakeCounts,
    applyStocktake,
  };
}

export type ExtensionsApi = ReturnType<typeof createExtensionsApi>;
