import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { addDaysIso, daysBetweenIso, formatJalali, getJalaliRangePreset, todayIso } from '../src/lib/jalali';
import { createExtensionsApi, initExtensionsSchema, type ExtensionsApi } from './extensions';
import {
  calculateAvailableCredit,
  calculateInvoiceSummary,
  checkChequeCreditAllowance,
  classifyMargin,
} from '../src/lib/accounting';
import {
  ALL_PERMISSIONS,
  type AppSettings,
  type AuthUser,
  type BackupLog,
  type Batch,
  type Cheque,
  type ChequeStatus,
  type ChequeType,
  type Customer,
  type DashboardData,
  type InvoiceTemplate,
  type InvoiceTemplateConfig,
  type LabelTemplate,
  type LabelTemplateConfig,
  type PaymentInput,
  type PermissionKey,
  type ProductUnit,
  type ProductWithBatches,
  type PurchaseInvoice,
  type SalesInvoice,
  type StockMovement,
  type Supplier,
  type WasteRecord,
} from '../src/types';

export interface StoreDb {
  raw: Database.Database;
  dbPath: string;
  ext: ExtensionsApi;
  close(): void;
  // Auth & Users
  authenticateUser(username: string, password: string): { token: string; user: AuthUser } | null;
  getUserByToken(token: string): AuthUser | null;
  logoutToken(token: string): void;
  listUsers(): AuthUser[];
  createUser(input: {
    username: string;
    password: string;
    full_name?: string;
    is_admin?: boolean;
    is_active?: boolean;
    permissions?: PermissionKey[];
    allowed_categories?: string[];
  }): AuthUser;
  updateUser(
    id: number,
    input: {
      full_name?: string;
      password?: string;
      is_admin?: boolean;
      is_active?: boolean;
      permissions?: PermissionKey[];
      allowed_categories?: string[];
    },
  ): AuthUser;
  deleteUser(id: number): void;
  // Settings
  getSettings(): AppSettings;
  updateSettings(patch: Partial<AppSettings>): AppSettings;
  // Categories
  listCategories(): string[];
  // Products & Batches
  listProducts(opts?: { includeInactive?: boolean; search?: string; allowedCategories?: string[] }): ProductWithBatches[];
  getProduct(id: number): ProductWithBatches | null;
  createProduct(input: {
    name: string;
    category?: string;
    sku?: string;
    min_stock?: number;
    is_active?: boolean;
    note?: string;
    pack_multiplier?: number | null;
    carton_multiplier?: number | null;
  }): ProductWithBatches;
  updateProduct(
    id: number,
    input: {
      name?: string;
      category?: string;
      sku?: string;
      min_stock?: number;
      is_active?: boolean;
      note?: string;
      pack_multiplier?: number | null;
      carton_multiplier?: number | null;
    },
  ): ProductWithBatches;
  softDeleteProduct(id: number): void;
  findBatchByBarcode(barcode: string): Batch | null;
  listAllBatches(opts?: { productId?: number; onlyInStock?: boolean }): Batch[];
  updateBatch(
    id: number,
    input: {
      buy_price?: number;
      sell_price?: number;
      expiry_date?: string | null;
      remaining_qty?: number;
      note?: string;
      reason?: string;
    },
  ): Batch;
  adjustBatchStock(id: number, newQty: number, reason: string): Batch;
  // Suppliers
  listSuppliers(search?: string): Supplier[];
  getSupplier(id: number): Supplier | null;
  createSupplier(input: {
    name: string;
    contact_name?: string;
    phone?: string;
    address?: string;
    credit_limit?: number;
    note?: string;
  }): Supplier;
  updateSupplier(
    id: number,
    input: {
      name?: string;
      contact_name?: string;
      phone?: string;
      address?: string;
      credit_limit?: number;
      note?: string;
    },
  ): Supplier;
  // Purchases
  listPurchases(opts?: { search?: string; from?: string; to?: string; supplierId?: number }): PurchaseInvoice[];
  getPurchase(id: number): PurchaseInvoice | null;
  createPurchase(input: {
    supplier_id?: number | null;
    supplier_name?: string;
    supplier_invoice_no?: string;
    purchase_date?: string;
    note?: string;
    items: Array<{
      product_id: number;
      qty: number;
      buy_price: number;
      sell_price: number;
      expiry_date?: string | null;
      apply_price_to_all?: boolean;
      note?: string;
    }>;
  }): PurchaseInvoice;
  returnPurchaseItem(input: { purchase_item_id: number; qty: number; reason: string }): void;
  // Customers
  listCustomers(search?: string): Customer[];
  getCustomerProfile(id: number): {
    customer: Customer;
    invoices: SalesInvoice[];
    cheques: Cheque[];
    product_breakdown: Array<{
      product_id: number;
      product_name: string;
      qty: number;
      total_amount: number;
    }>;
  } | null;
  findCustomerByPhone(phone: string): Customer | null;
  createCustomer(input: {
    name?: string;
    shop_name?: string;
    phone: string;
    address?: string;
    credit_limit?: number;
    note?: string;
  }): Customer;
  updateCustomer(
    id: number,
    input: {
      name?: string;
      shop_name?: string;
      phone?: string;
      address?: string;
      credit_limit?: number;
      note?: string;
    },
  ): Customer;
  // Sales
  listSales(opts?: { from?: string; to?: string; customerId?: number; status?: string; search?: string }): SalesInvoice[];
  getSale(id: number): SalesInvoice | null;
  createSale(input: {
    customer_id?: number | null;
    customer_phone?: string;
    customer_name?: string;
    sale_date?: string;
    invoice_discount?: number;
    note?: string;
    allow_negative_override?: boolean;
    items: Array<{
      product_id: number;
      batch_id: number;
      qty: number;
      unit_price: number;
      discount_amount?: number;
    }>;
    payments: PaymentInput[];
  }): SalesInvoice;
  voidSale(id: number, reason: string): SalesInvoice;
  returnSaleItem(input: { sale_item_id: number; qty: number; reason: string }): SalesInvoice;
  // Cheques
  listCheques(opts?: {
    type?: ChequeType;
    status?: ChequeStatus;
    customerId?: number;
    supplierId?: number;
    from?: string;
    to?: string;
    search?: string;
  }): Cheque[];
  createCheque(input: {
    type: ChequeType;
    customer_id?: number | null;
    supplier_id?: number | null;
    party_name?: string;
    sales_invoice_id?: number | null;
    purchase_invoice_id?: number | null;
    reference_invoice_no?: string;
    amount: number;
    cheque_number: string;
    bank_name: string;
    issue_date?: string;
    due_date: string;
    note?: string;
  }): Cheque;
  updateChequeStatus(id: number, status: ChequeStatus, note?: string): Cheque;
  // Waste & Stock Movements
  listWaste(opts?: { from?: string; to?: string }): WasteRecord[];
  createWaste(input: { batch_id: number; qty: number; reason: string; waste_date?: string }): WasteRecord;
  listStockMovements(opts?: { batchId?: number; productId?: number; limit?: number }): StockMovement[];
  // Templates
  listInvoiceTemplates(): InvoiceTemplate[];
  saveInvoiceTemplate(input: { id?: number; name: string; is_default?: boolean; config: InvoiceTemplateConfig }): InvoiceTemplate;
  deleteInvoiceTemplate(id: number): void;
  listLabelTemplates(): LabelTemplate[];
  saveLabelTemplate(input: { id?: number; name: string; is_default?: boolean; config: LabelTemplateConfig }): LabelTemplate;
  deleteLabelTemplate(id: number): void;
  // Backups
  listBackupLogs(): BackupLog[];
  recordBackupLog(input: {
    filename: string;
    format: 'sqlite' | 'manifest-json';
    size_bytes: number;
    checksum_sha256: string;
    note?: string;
  }): BackupLog;
  getTableRowCounts(): Record<string, number>;
  // Dashboard & Reports
  getDashboard(from?: string, to?: string): DashboardData;
  getCustomerProductReport(customerId: number, from?: string, to?: string): Array<{
    product_id: number;
    product_name: string;
    qty: number;
    total_amount: number;
    profit: number;
  }>;
  seedIfEmpty(): void;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

function makeBatchBarcode(productId: number, batchNumber: number): string {
  const p = String(productId).padStart(4, '0');
  const b = String(batchNumber).padStart(3, '0');
  const check = ((productId * 37 + batchNumber * 13) % 97).toString().padStart(2, '0');
  return `SP${p}${b}${check}`;
}

export class AppError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = 'BAD_REQUEST') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function hasColumn(db: Database.Database, table: string, col: string): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return rows.some((r) => r.name === col);
}

export function createDatabase(dbPath: string, options?: { skipSeed?: boolean }): StoreDb {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(path.resolve(dbPath));
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // Create Schema
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL DEFAULT '',
      is_admin INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      permissions_json TEXT NOT NULL DEFAULT '[]',
      allowed_categories_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact_name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      credit_limit INTEGER NOT NULL DEFAULT 0 CHECK(credit_limit >= 0),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'عمومی',
      sku TEXT NOT NULL DEFAULT '',
      min_stock INTEGER NOT NULL DEFAULT 10,
      is_active INTEGER NOT NULL DEFAULT 1,
      note TEXT NOT NULL DEFAULT '',
      deleted_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_units (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      unit_type TEXT NOT NULL CHECK(unit_type IN ('count', 'pack', 'carton')),
      label TEXT NOT NULL,
      multiplier INTEGER NOT NULL CHECK(multiplier > 0),
      UNIQUE(product_id, unit_type)
    );

    CREATE TABLE IF NOT EXISTS purchase_invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT NOT NULL UNIQUE,
      supplier_id INTEGER REFERENCES suppliers(id),
      supplier_name TEXT NOT NULL DEFAULT '',
      supplier_invoice_no TEXT NOT NULL DEFAULT '',
      purchase_date TEXT NOT NULL,
      total_amount INTEGER NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id),
      batch_number INTEGER NOT NULL,
      purchase_invoice_id INTEGER REFERENCES purchase_invoices(id),
      buy_price INTEGER NOT NULL CHECK(buy_price >= 0),
      sell_price INTEGER NOT NULL CHECK(sell_price >= 0),
      expiry_date TEXT,
      initial_qty INTEGER NOT NULL CHECK(initial_qty >= 0),
      remaining_qty INTEGER NOT NULL,
      entry_date TEXT NOT NULL,
      barcode TEXT NOT NULL UNIQUE,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE(product_id, batch_number)
    );

    CREATE TABLE IF NOT EXISTS purchase_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_invoice_id INTEGER NOT NULL REFERENCES purchase_invoices(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      batch_id INTEGER NOT NULL REFERENCES batches(id),
      qty INTEGER NOT NULL,
      buy_price INTEGER NOT NULL,
      sell_price INTEGER NOT NULL,
      expiry_date TEXT,
      returned_qty INTEGER NOT NULL DEFAULT 0,
      line_total INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL DEFAULT '',
      shop_name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL UNIQUE,
      address TEXT NOT NULL DEFAULT '',
      credit_limit INTEGER NOT NULL DEFAULT 0 CHECK(credit_limit >= 0),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sales_invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT NOT NULL UNIQUE,
      customer_id INTEGER REFERENCES customers(id),
      sale_date TEXT NOT NULL,
      subtotal INTEGER NOT NULL,
      item_discount_total INTEGER NOT NULL DEFAULT 0,
      invoice_discount INTEGER NOT NULL DEFAULT 0,
      total_amount INTEGER NOT NULL,
      total_cost INTEGER NOT NULL,
      gross_profit INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'voided')),
      void_reason TEXT,
      deleted_at TEXT,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sale_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sales_invoice_id INTEGER NOT NULL REFERENCES sales_invoices(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      batch_id INTEGER NOT NULL REFERENCES batches(id),
      qty INTEGER NOT NULL CHECK(qty > 0),
      returned_qty INTEGER NOT NULL DEFAULT 0,
      unit_price INTEGER NOT NULL CHECK(unit_price >= 0),
      default_sell_price INTEGER NOT NULL,
      buy_price_snapshot INTEGER NOT NULL,
      discount_amount INTEGER NOT NULL DEFAULT 0,
      line_total INTEGER NOT NULL,
      line_profit INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cheques (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('received', 'paid')),
      customer_id INTEGER REFERENCES customers(id),
      supplier_id INTEGER REFERENCES suppliers(id),
      party_name TEXT NOT NULL DEFAULT '',
      sales_invoice_id INTEGER REFERENCES sales_invoices(id),
      purchase_invoice_id INTEGER REFERENCES purchase_invoices(id),
      reference_invoice_no TEXT NOT NULL DEFAULT '',
      amount INTEGER NOT NULL CHECK(amount > 0),
      cheque_number TEXT NOT NULL,
      bank_name TEXT NOT NULL,
      issue_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'cleared', 'bounced')),
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sales_invoice_id INTEGER NOT NULL REFERENCES sales_invoices(id) ON DELETE CASCADE,
      method TEXT NOT NULL CHECK(method IN ('cash', 'card', 'cheque')),
      amount INTEGER NOT NULL CHECK(amount >= 0),
      cheque_id INTEGER REFERENCES cheques(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id),
      batch_id INTEGER NOT NULL REFERENCES batches(id),
      type TEXT NOT NULL CHECK(type IN ('purchase', 'sale', 'sale_return', 'sale_void', 'purchase_return', 'adjustment', 'waste')),
      qty_change INTEGER NOT NULL,
      qty_after INTEGER NOT NULL,
      ref_type TEXT,
      ref_id INTEGER,
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS waste_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id),
      batch_id INTEGER NOT NULL REFERENCES batches(id),
      qty INTEGER NOT NULL CHECK(qty > 0),
      unit_cost INTEGER NOT NULL,
      total_loss INTEGER NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      waste_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS invoice_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      config_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS label_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      config_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS backup_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      format TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      checksum_sha256 TEXT NOT NULL,
      row_summary_json TEXT NOT NULL DEFAULT '{}',
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  // Safe migrations for existing pre-upgrade DBs
  if (!hasColumn(db, 'purchase_invoices', 'supplier_id')) {
    db.exec('ALTER TABLE purchase_invoices ADD COLUMN supplier_id INTEGER REFERENCES suppliers(id)');
  }
  if (!hasColumn(db, 'cheques', 'supplier_id')) {
    db.exec('ALTER TABLE cheques ADD COLUMN supplier_id INTEGER REFERENCES suppliers(id)');
  }
  if (!hasColumn(db, 'cheques', 'purchase_invoice_id')) {
    db.exec('ALTER TABLE cheques ADD COLUMN purchase_invoice_id INTEGER REFERENCES purchase_invoices(id)');
  }
  if (!hasColumn(db, 'cheques', 'reference_invoice_no')) {
    db.exec("ALTER TABLE cheques ADD COLUMN reference_invoice_no TEXT NOT NULL DEFAULT ''");
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_batches_barcode ON batches(barcode);
    CREATE INDEX IF NOT EXISTS idx_batches_product ON batches(product_id);
    CREATE INDEX IF NOT EXISTS idx_batches_expiry ON batches(expiry_date);
    CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
    CREATE INDEX IF NOT EXISTS idx_sales_date ON sales_invoices(sale_date);
    CREATE INDEX IF NOT EXISTS idx_sales_created ON sales_invoices(created_at);
    CREATE INDEX IF NOT EXISTS idx_sales_customer ON sales_invoices(customer_id);
    CREATE INDEX IF NOT EXISTS idx_purchases_date ON purchase_invoices(purchase_date);
    CREATE INDEX IF NOT EXISTS idx_cheques_status_due ON cheques(status, due_date);
    CREATE INDEX IF NOT EXISTS idx_cheques_customer ON cheques(customer_id);
    CREATE INDEX IF NOT EXISTS idx_cheques_supplier ON cheques(supplier_id);
    CREATE INDEX IF NOT EXISTS idx_movements_batch ON stock_movements(batch_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_waste_date ON waste_records(waste_date);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  `);

  initExtensionsSchema(db);
  const ext = createExtensionsApi(db);

  const nowIso = () => new Date().toISOString();

  function mapUser(r: any): AuthUser {
    return {
      id: r.id,
      username: r.username,
      full_name: r.full_name,
      is_admin: r.is_admin === 1,
      is_active: r.is_active === 1,
      permissions: r.is_admin === 1 ? [...ALL_PERMISSIONS] : (JSON.parse(r.permissions_json || '[]') as PermissionKey[]),
      allowed_categories: JSON.parse(r.allowed_categories_json || '[]') as string[],
      created_at: r.created_at,
    };
  }

  function ensureAdminUser() {
    const exists = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
    if (!exists) {
      db.prepare(
        `INSERT INTO users (username, password_hash, full_name, is_admin, is_active, permissions_json, allowed_categories_json, created_at)
         VALUES (?, ?, ?, 1, 1, ?, '[]', ?)`,
      ).run('admin', hashPassword('admin'), 'مدیر سیستم', JSON.stringify(ALL_PERMISSIONS), nowIso());
    }
  }

  function authenticateUser(username: string, password: string): { token: string; user: AuthUser } | null {
    const clean = username.trim().toLowerCase();
    const row = db.prepare('SELECT * FROM users WHERE LOWER(username) = ?').get(clean) as any;
    if (!row || row.is_active !== 1) return null;
    if (!verifyPassword(password, row.password_hash)) return null;
    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString();
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(nowIso());
    db.prepare('INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
      token,
      row.id,
      expires,
      nowIso(),
    );
    return { token, user: mapUser(row) };
  }

  function getUserByToken(token: string): AuthUser | null {
    if (!token) return null;
    const row = db
      .prepare(
        `SELECT u.*, s.expires_at FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token = ?`,
      )
      .get(token) as any;
    if (!row || row.is_active !== 1) return null;
    if (row.expires_at < nowIso()) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      return null;
    }
    return mapUser(row);
  }

  function logoutToken(token: string): void {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }

  function listUsers(): AuthUser[] {
    const rows = db.prepare('SELECT * FROM users ORDER BY is_admin DESC, id ASC').all() as any[];
    return rows.map(mapUser);
  }

  function createUser(input: {
    username: string;
    password: string;
    full_name?: string;
    is_admin?: boolean;
    is_active?: boolean;
    permissions?: PermissionKey[];
    allowed_categories?: string[];
  }): AuthUser {
    const username = input.username.trim();
    if (!username || username.length < 3) throw new AppError('نام کاربری حداقل باید ۳ کاراکتر باشد.');
    if (!input.password || input.password.length < 4) throw new AppError('رمز عبور حداقل باید ۴ کاراکتر باشد.');
    const exists = db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)').get(username);
    if (exists) throw new AppError('این نام کاربری قبلاً ثبت شده است.', 409);

    const perms = input.is_admin ? ALL_PERMISSIONS : (input.permissions ?? ['pos']);
    const info = db
      .prepare(
        `INSERT INTO users (username, password_hash, full_name, is_admin, is_active, permissions_json, allowed_categories_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        username,
        hashPassword(input.password),
        (input.full_name ?? '').trim() || username,
        input.is_admin ? 1 : 0,
        input.is_active === false ? 0 : 1,
        JSON.stringify(perms),
        JSON.stringify(input.allowed_categories ?? []),
        nowIso(),
      );
    return mapUser(db.prepare('SELECT * FROM users WHERE id = ?').get(Number(info.lastInsertRowid)));
  }

  function updateUser(
    id: number,
    input: {
      full_name?: string;
      password?: string;
      is_admin?: boolean;
      is_active?: boolean;
      permissions?: PermissionKey[];
      allowed_categories?: string[];
    },
  ): AuthUser {
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
    if (!existing) throw new AppError('کاربر یافت نشد.', 404);
    const nextAdmin = input.is_admin !== undefined ? (input.is_admin ? 1 : 0) : existing.is_admin;
    const nextActive = existing.username === 'admin' ? 1 : input.is_active !== undefined ? (input.is_active ? 1 : 0) : existing.is_active;
    const nextHash = input.password && input.password.trim().length > 0 ? hashPassword(input.password.trim()) : existing.password_hash;
    const nextPerms =
      nextAdmin === 1
        ? JSON.stringify(ALL_PERMISSIONS)
        : input.permissions !== undefined
        ? JSON.stringify(input.permissions)
        : existing.permissions_json;
    const nextCats =
      input.allowed_categories !== undefined ? JSON.stringify(input.allowed_categories) : existing.allowed_categories_json;

    db.prepare(
      `UPDATE users
       SET full_name = ?, password_hash = ?, is_admin = ?, is_active = ?, permissions_json = ?, allowed_categories_json = ?
       WHERE id = ?`,
    ).run(
      input.full_name !== undefined ? input.full_name.trim() || existing.username : existing.full_name,
      nextHash,
      nextAdmin,
      nextActive,
      nextPerms,
      nextCats,
      id,
    );
    return mapUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
  }

  function deleteUser(id: number): void {
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
    if (!existing) throw new AppError('کاربر یافت نشد.', 404);
    if (existing.username === 'admin') throw new AppError('کاربر مدیر اصلی قابل حذف نیست.');
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
  }

  function getSettings(): AppSettings {
    const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
    const map = new Map(rows.map((r) => [r.key, r.value]));
    return {
      store_name: map.get('store_name') ?? 'فروشگاه من',
      store_phone: map.get('store_phone') ?? '',
      store_address: map.get('store_address') ?? '',
      default_batch_strategy: (map.get('default_batch_strategy') as 'fefo' | 'fifo' | 'lifo') ?? 'fefo',
      allow_negative_stock: map.get('allow_negative_stock') === 'true',
      expiry_warning_days: Number(map.get('expiry_warning_days') ?? 30),
      good_margin_threshold: Number(map.get('good_margin_threshold') ?? 20),
      weak_margin_threshold: Number(map.get('weak_margin_threshold') ?? 10),
      theme_color: (map.get('theme_color') as AppSettings['theme_color']) ?? 'emerald',
      color_mode: (map.get('color_mode') as AppSettings['color_mode']) ?? 'light',
      auto_backup_enabled: map.get('auto_backup_enabled') === 'true',
      auto_backup_interval_hours: Number(map.get('auto_backup_interval_hours') ?? 24),
      auto_backup_format: (map.get('auto_backup_format') as 'json' | 'db') ?? 'json',
      auto_backup_keep_count: Number(map.get('auto_backup_keep_count') ?? 14),
      last_auto_backup_at: map.get('last_auto_backup_at') ?? '',
      default_printer_name: map.get('default_printer_name') ?? '',
      default_print_paper: (map.get('default_print_paper') as 'thermal80' | 'thermal58' | 'a5' | 'a4') ?? 'thermal80',
    };
  }

  function updateSettings(patch: Partial<AppSettings>): AppSettings {
    const upsert = db.prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    );
    const tx = db.transaction(() => {
      for (const [k, v] of Object.entries(patch)) {
        if (v !== undefined) {
          upsert.run(k, String(v));
        }
      }
    });
    tx();
    return getSettings();
  }

  function syncDefaultTemplatesIfMissing() {
    const settings = getSettings();
    const existingInv = db.prepare('SELECT name FROM invoice_templates').all() as Array<{ name: string }>;
    const invNames = new Set(existingInv.map((x) => x.name));

    const baseFields = {
      invoiceNumber: true,
      jalaliDate: true,
      customerInfo: true,
      paymentBreakdown: true,
      rowIndex: true,
      productName: true,
      batchCode: false,
      qty: true,
      unitPrice: true,
      discount: true,
      lineTotal: true,
      subtotalSummary: true,
      notes: true,
      signatureLine: false,
      invoiceBarcode: false,
    };

    const invIns = db.prepare(
      'INSERT INTO invoice_templates (name, is_default, config_json, created_at) VALUES (?, ?, ?, ?)',
    );
    const hasAnyInv = existingInv.length > 0;
    const invDefaults: Array<{ name: string; isDef: number; config: InvoiceTemplateConfig }> = [
      {
        name: 'رول حرارتی ۸ سانتی‌متری (۸۰mm)',
        isDef: hasAnyInv ? 0 : 1,
        config: {
          showLogo: false,
          storeName: settings.store_name,
          storeSlogan: 'توزیع عمده و خرده‌فروشی مواد غذایی',
          storePhone: settings.store_phone,
          storeAddress: settings.store_address,
          footerText: 'از خرید شما سپاسگزاریم. کالای فروخته‌شده تا ۴۸ ساعت قابل تعویض است.',
          footerNote2: '',
          fontSizePx: 11,
          paperType: 'thermal80',
          paperWidthMm: 80,
          paperHeightMm: null,
          paddingMm: 3,
          headerStyle: 'centered',
          borderStyle: 'dashed',
          accentColor: '#0F766E',
          fields: { ...baseFields, invoiceBarcode: true },
        },
      },
      {
        name: 'رول حرارتی ۵۸mm فشرده',
        isDef: 0,
        config: {
          showLogo: false,
          storeName: settings.store_name,
          storePhone: settings.store_phone,
          storeAddress: '',
          footerText: 'با تشکر از خرید شما',
          fontSizePx: 10,
          paperType: 'thermal58',
          paperWidthMm: 58,
          paperHeightMm: null,
          paddingMm: 2,
          headerStyle: 'centered',
          borderStyle: 'dashed',
          accentColor: '#111827',
          fields: { ...baseFields, rowIndex: false, discount: false, notes: false },
        },
      },
      {
        name: 'فاکتور رسمی A5',
        isDef: 0,
        config: {
          showLogo: false,
          storeName: settings.store_name,
          storeSlogan: 'پخش مواد غذایی و سوپری',
          storePhone: settings.store_phone,
          storeAddress: settings.store_address,
          footerText: 'کالای تحویل‌شده مطابق فاکتور فوق صحیح و سالم تحویل گردید.',
          fontSizePx: 12,
          paperType: 'a5',
          paperWidthMm: 148,
          paperHeightMm: 210,
          paddingMm: 8,
          headerStyle: 'split',
          borderStyle: 'solid',
          accentColor: '#0F766E',
          fields: { ...baseFields, batchCode: true, signatureLine: true, invoiceBarcode: true },
        },
      },
      {
        name: 'فاکتور عمده‌فروشی A4',
        isDef: 0,
        config: {
          showLogo: false,
          storeName: settings.store_name,
          storeSlogan: 'مرکز پخش عمده مواد غذایی و بهداشتی',
          storePhone: settings.store_phone,
          storeAddress: settings.store_address,
          footerText: 'اقلام فوق پس از تطبیق با بارنامه تحویل خریدار گردید.',
          footerNote2: 'اعتبار این فاکتور با مهر و امضا فروشگاه معتبر است.',
          fontSizePx: 13,
          paperType: 'a4',
          paperWidthMm: 210,
          paperHeightMm: 297,
          paddingMm: 12,
          headerStyle: 'boxed',
          borderStyle: 'solid',
          accentColor: '#0F766E',
          fields: { ...baseFields, batchCode: true, signatureLine: true, invoiceBarcode: true },
        },
      },
      {
        name: 'پیش‌فاکتور ساده A5',
        isDef: 0,
        config: {
          showLogo: false,
          storeName: settings.store_name,
          storePhone: settings.store_phone,
          storeAddress: settings.store_address,
          footerText: 'این برگ پیش‌فاکتور است و قیمت‌ها تا ۲۴ ساعت اعتبار دارند.',
          fontSizePx: 12,
          paperType: 'a5',
          paperWidthMm: 148,
          paperHeightMm: 210,
          paddingMm: 8,
          headerStyle: 'centered',
          borderStyle: 'none',
          accentColor: '#334155',
          fields: { ...baseFields, paymentBreakdown: false, signatureLine: true },
        },
      },
    ];
    for (const d of invDefaults) {
      if (!invNames.has(d.name)) {
        invIns.run(d.name, d.isDef, JSON.stringify(d.config), nowIso());
      }
    }

    const existingLbl = db.prepare('SELECT name FROM label_templates').all() as Array<{ name: string }>;
    const lblNames = new Set(existingLbl.map((x) => x.name));
    const lblIns = db.prepare(
      'INSERT INTO label_templates (name, is_default, config_json, created_at) VALUES (?, ?, ?, ?)',
    );
    const hasAnyLbl = existingLbl.length > 0;

    const baseLbl: LabelTemplateConfig = {
      shape: 'rect',
      labelWidthMm: 50,
      labelHeightMm: 30,
      columns: 1,
      gapXMm: 0,
      gapYMm: 0,
      marginTopMm: 1.5,
      marginRightMm: 2,
      marginBottomMm: 1.5,
      marginLeftMm: 2,
      pageWidthMm: 50,
      pageHeightMm: 30,
      fontSizePx: 8,
      barcodeHeightPx: 30,
      barWidth: 1.25,
      borderRadiusMm: 0,
      showBorder: true,
      boldPrice: true,
      showProductName: true,
      showBarcode: true,
      showBarcodeText: true,
      showSellPrice: true,
      showExpiryDate: true,
      showBatchNumber: false,
      storePrefix: '',
    };

    const lblDefaults: Array<{ name: string; isDef: number; config: LabelTemplateConfig }> = [
      { name: 'برچسب حرارتی ۵۰×۳۰ میلی‌متر', isDef: hasAnyLbl ? 0 : 1, config: { ...baseLbl } },
      {
        name: 'برچسب حرارتی ۴۰×۲۵ میلی‌متر',
        isDef: 0,
        config: { ...baseLbl, labelWidthMm: 40, labelHeightMm: 25, pageWidthMm: 40, pageHeightMm: 25, fontSizePx: 7, barcodeHeightPx: 24, barWidth: 1.0 },
      },
      {
        name: 'برچسب درشت انباری ۶۰×۴۰ میلی‌متر',
        isDef: 0,
        config: { ...baseLbl, labelWidthMm: 60, labelHeightMm: 40, pageWidthMm: 60, pageHeightMm: 40, fontSizePx: 10, barcodeHeightPx: 42, barWidth: 1.5, showBatchNumber: true },
      },
      {
        name: 'لیبل گرد گوشه (Rounded) ۵۰×۳۰',
        isDef: 0,
        config: { ...baseLbl, shape: 'rounded', borderRadiusMm: 4, showBatchNumber: true },
      },
      {
        name: 'برچسب کپسولی / Pill ۵۵×۲۴',
        isDef: 0,
        config: { ...baseLbl, shape: 'pill', labelWidthMm: 55, labelHeightMm: 24, pageWidthMm: 55, pageHeightMm: 24, borderRadiusMm: 12, barcodeHeightPx: 22 },
      },
      {
        name: 'برچسب دایره‌ای ۴۵mm',
        isDef: 0,
        config: { ...baseLbl, shape: 'circle', labelWidthMm: 45, labelHeightMm: 45, pageWidthMm: 45, pageHeightMm: 45, borderRadiusMm: 25, barcodeHeightPx: 22, barWidth: 1.0, showExpiryDate: false },
      },
      {
        name: 'لیبل قفسه (Shelf Tag) ۷۰×۳۵',
        isDef: 0,
        config: { ...baseLbl, shape: 'shelf', labelWidthMm: 70, labelHeightMm: 35, pageWidthMm: 70, pageHeightMm: 35, fontSizePx: 11, barcodeHeightPx: 28, barWidth: 1.35, boldPrice: true, showBatchNumber: true },
      },
      {
        name: 'رول دو ردیفه (۲ ستون) ۵۰×۳۰',
        isDef: 0,
        config: { ...baseLbl, columns: 2, gapXMm: 3, pageWidthMm: 106, pageHeightMm: 32, marginLeftMm: 1.5, marginRightMm: 1.5 },
      },
      {
        name: 'برگه A4 (۳ ستون)',
        isDef: 0,
        config: {
          ...baseLbl,
          labelWidthMm: 62,
          labelHeightMm: 34,
          columns: 3,
          gapXMm: 4,
          gapYMm: 4,
          marginTopMm: 10,
          marginRightMm: 8,
          marginBottomMm: 10,
          marginLeftMm: 8,
          pageWidthMm: 210,
          pageHeightMm: 297,
          fontSizePx: 9,
          barcodeHeightPx: 32,
          showBatchNumber: true,
          storePrefix: settings.store_name,
        },
      },
      {
        name: 'برگه A4 (۴ ستون فشرده)',
        isDef: 0,
        config: {
          ...baseLbl,
          labelWidthMm: 46,
          labelHeightMm: 26,
          columns: 4,
          gapXMm: 3,
          gapYMm: 3,
          marginTopMm: 8,
          marginRightMm: 8,
          marginBottomMm: 8,
          marginLeftMm: 8,
          pageWidthMm: 210,
          pageHeightMm: 297,
          fontSizePx: 7,
          barcodeHeightPx: 22,
          barWidth: 0.95,
        },
      },
    ];
    for (const d of lblDefaults) {
      if (!lblNames.has(d.name)) {
        lblIns.run(d.name, d.isDef, JSON.stringify(d.config), nowIso());
      }
    }
  }

  function listCategories(): string[] {
    const rows = db
      .prepare('SELECT DISTINCT category FROM products WHERE deleted_at IS NULL ORDER BY category ASC')
      .all() as Array<{ category: string }>;
    return rows.map((r) => r.category).filter(Boolean);
  }

  function hydrateProducts(rows: any[]): ProductWithBatches[] {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const placeholders = ids.map(() => '?').join(',');
    const unitRows = db
      .prepare(`SELECT * FROM product_units WHERE product_id IN (${placeholders})`)
      .all(...ids) as ProductUnit[];
    const batchRows = db
      .prepare(
        `SELECT b.*, p.name as product_name, p.sku as product_sku, p.category, p.min_stock
         FROM batches b JOIN products p ON p.id = b.product_id
         WHERE b.product_id IN (${placeholders})
         ORDER BY CASE WHEN b.expiry_date IS NULL THEN 1 ELSE 0 END, b.expiry_date ASC, b.batch_number ASC`,
      )
      .all(...ids) as Batch[];

    const unitsByProd = new Map<number, ProductUnit[]>();
    for (const u of unitRows) {
      if (!u.product_id) continue;
      const list = unitsByProd.get(u.product_id) ?? [];
      list.push(u);
      unitsByProd.set(u.product_id, list);
    }

    const batchesByProd = new Map<number, Batch[]>();
    for (const b of batchRows) {
      const list = batchesByProd.get(b.product_id) ?? [];
      list.push(b);
      batchesByProd.set(b.product_id, list);
    }

    return rows.map((r) => {
      const units = unitsByProd.get(r.id) ?? [];
      const batches = batchesByProd.get(r.id) ?? [];
      const activeBatches = batches.filter((b) => b.remaining_qty > 0);
      const totalQty = batches.reduce((s, b) => s + b.remaining_qty, 0);
      const inventoryValue = batches.reduce((s, b) => s + Math.max(0, b.remaining_qty) * b.buy_price, 0);
      const prices = activeBatches.map((b) => b.sell_price);
      const distinctPrices = new Set(prices);
      const expiries = activeBatches.map((b) => b.expiry_date).filter(Boolean) as string[];
      expiries.sort();
      return {
        ...r,
        units,
        batches,
        total_qty: totalQty,
        pack_multiplier: units.find((u) => u.unit_type === 'pack')?.multiplier ?? null,
        carton_multiplier: units.find((u) => u.unit_type === 'carton')?.multiplier ?? null,
        inventory_value: inventoryValue,
        min_sell_price: prices.length > 0 ? Math.min(...prices) : batches[batches.length - 1]?.sell_price ?? null,
        max_sell_price: prices.length > 0 ? Math.max(...prices) : batches[batches.length - 1]?.sell_price ?? null,
        has_multiple_prices: distinctPrices.size > 1,
        nearest_expiry: expiries[0] ?? null,
      };
    });
  }

  function listProducts(opts?: {
    includeInactive?: boolean;
    search?: string;
    allowedCategories?: string[];
  }): ProductWithBatches[] {
    let sql = 'SELECT * FROM products WHERE deleted_at IS NULL';
    const params: any[] = [];
    if (!opts?.includeInactive) {
      sql += ' AND is_active = 1';
    }
    if (opts?.allowedCategories && opts.allowedCategories.length > 0) {
      const ph = opts.allowedCategories.map(() => '?').join(',');
      sql += ` AND category IN (${ph})`;
      params.push(...opts.allowedCategories);
    }
    if (opts?.search && opts.search.trim()) {
      const q = `%${opts.search.trim()}%`;
      sql += ' AND (name LIKE ? OR sku LIKE ? OR category LIKE ? OR id IN (SELECT product_id FROM batches WHERE barcode LIKE ?))';
      params.push(q, q, q, q);
    }
    sql += ' ORDER BY name ASC';
    const rows = db.prepare(sql).all(...params);
    return hydrateProducts(rows);
  }

  function getProduct(id: number): ProductWithBatches | null {
    const row = db.prepare('SELECT * FROM products WHERE id = ? AND deleted_at IS NULL').get(id);
    if (!row) return null;
    return hydrateProducts([row])[0];
  }

  function saveProductUnits(productId: number, packMult?: number | null, cartonMult?: number | null) {
    db.prepare('DELETE FROM product_units WHERE product_id = ?').run(productId);
    const ins = db.prepare(
      'INSERT INTO product_units (product_id, unit_type, label, multiplier) VALUES (?, ?, ?, ?)',
    );
    ins.run(productId, 'count', 'عدد', 1);
    if (packMult && packMult > 1) {
      ins.run(productId, 'pack', 'شل', Math.round(packMult));
    }
    if (cartonMult && cartonMult > 1) {
      ins.run(productId, 'carton', 'کارتن', Math.round(cartonMult));
    }
  }

  function createProduct(input: {
    name: string;
    category?: string;
    sku?: string;
    min_stock?: number;
    is_active?: boolean;
    note?: string;
    pack_multiplier?: number | null;
    carton_multiplier?: number | null;
  }): ProductWithBatches {
    const name = input.name.trim();
    if (!name) throw new AppError('نام محصول الزامی است.');
    const pid = db.transaction(() => {
      const info = db
        .prepare(
          'INSERT INTO products (name, category, sku, min_stock, is_active, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .run(
          name,
          (input.category ?? 'عمومی').trim() || 'عمومی',
          (input.sku ?? '').trim(),
          Math.max(0, Math.round(input.min_stock ?? 10)),
          input.is_active === false ? 0 : 1,
          (input.note ?? '').trim(),
          nowIso(),
        );
      const id = Number(info.lastInsertRowid);
      if (!input.sku || !input.sku.trim()) {
        db.prepare('UPDATE products SET sku = ? WHERE id = ?').run(`P-${String(id).padStart(4, '0')}`, id);
      }
      saveProductUnits(id, input.pack_multiplier, input.carton_multiplier);
      return id;
    })();
    return getProduct(pid)!;
  }

  function updateProduct(
    id: number,
    input: {
      name?: string;
      category?: string;
      sku?: string;
      min_stock?: number;
      is_active?: boolean;
      note?: string;
      pack_multiplier?: number | null;
      carton_multiplier?: number | null;
    },
  ): ProductWithBatches {
    const existing = getProduct(id);
    if (!existing) throw new AppError('محصول یافت نشد.', 404);
    db.transaction(() => {
      db.prepare(
        `UPDATE products
         SET name = ?, category = ?, sku = ?, min_stock = ?, is_active = ?, note = ?
         WHERE id = ?`,
      ).run(
        input.name !== undefined ? input.name.trim() || existing.name : existing.name,
        input.category !== undefined ? input.category.trim() || 'عمومی' : existing.category,
        input.sku !== undefined ? input.sku.trim() : existing.sku,
        input.min_stock !== undefined ? Math.max(0, Math.round(input.min_stock)) : existing.min_stock,
        input.is_active !== undefined ? (input.is_active ? 1 : 0) : existing.is_active,
        input.note !== undefined ? input.note.trim() : existing.note,
        id,
      );
      if (input.pack_multiplier !== undefined || input.carton_multiplier !== undefined) {
        saveProductUnits(
          id,
          input.pack_multiplier !== undefined ? input.pack_multiplier : existing.pack_multiplier,
          input.carton_multiplier !== undefined ? input.carton_multiplier : existing.carton_multiplier,
        );
      }
    })();
    return getProduct(id)!;
  }

  function softDeleteProduct(id: number): void {
    const existing = db.prepare('SELECT id FROM products WHERE id = ? AND deleted_at IS NULL').get(id);
    if (!existing) throw new AppError('محصول یافت نشد.', 404);
    db.prepare('UPDATE products SET deleted_at = ?, is_active = 0 WHERE id = ?').run(nowIso(), id);
  }

  function findBatchByBarcode(barcode: string): Batch | null {
    const clean = barcode.trim();
    if (!clean) return null;
    const row = db
      .prepare(
        `SELECT b.*, p.name as product_name, p.sku as product_sku, p.category, p.min_stock
         FROM batches b JOIN products p ON p.id = b.product_id
         WHERE LOWER(b.barcode) = LOWER(?) AND p.deleted_at IS NULL`,
      )
      .get(clean) as Batch | undefined;
    return row ?? null;
  }

  function listAllBatches(opts?: { productId?: number; onlyInStock?: boolean }): Batch[] {
    let sql = `
      SELECT b.*, p.name as product_name, p.sku as product_sku, p.category, p.min_stock
      FROM batches b JOIN products p ON p.id = b.product_id
      WHERE p.deleted_at IS NULL
    `;
    const params: any[] = [];
    if (opts?.productId) {
      sql += ' AND b.product_id = ?';
      params.push(opts.productId);
    }
    if (opts?.onlyInStock) {
      sql += ' AND b.remaining_qty > 0';
    }
    sql += ' ORDER BY p.name ASC, b.batch_number DESC';
    return db.prepare(sql).all(...params) as Batch[];
  }

  function updateBatch(
    id: number,
    input: {
      buy_price?: number;
      sell_price?: number;
      expiry_date?: string | null;
      remaining_qty?: number;
      note?: string;
      reason?: string;
    },
  ): Batch {
    const existing = db.prepare('SELECT * FROM batches WHERE id = ?').get(id) as Batch | undefined;
    if (!existing) throw new AppError('سری (بچ) یافت نشد.', 404);
    db.transaction(() => {
      const nextBuy = input.buy_price !== undefined ? Math.max(0, Math.round(input.buy_price)) : existing.buy_price;
      const nextSell = input.sell_price !== undefined ? Math.max(0, Math.round(input.sell_price)) : existing.sell_price;
      const nextExpiry = input.expiry_date !== undefined ? input.expiry_date || null : existing.expiry_date;
      const nextQty = input.remaining_qty !== undefined ? Math.round(input.remaining_qty) : existing.remaining_qty;
      const nextNote = input.note !== undefined ? input.note.trim() : existing.note;

      db.prepare(
        'UPDATE batches SET buy_price = ?, sell_price = ?, expiry_date = ?, remaining_qty = ?, note = ? WHERE id = ?',
      ).run(nextBuy, nextSell, nextExpiry, nextQty, nextNote, id);

      if (nextQty !== existing.remaining_qty) {
        db.prepare(
          `INSERT INTO stock_movements (product_id, batch_id, type, qty_change, qty_after, ref_type, ref_id, reason, created_at)
           VALUES (?, ?, 'adjustment', ?, ?, 'batch_edit', ?, ?, ?)`,
        ).run(
          existing.product_id,
          id,
          nextQty - existing.remaining_qty,
          nextQty,
          id,
          (input.reason ?? 'ویرایش دستی بچ').trim() || 'ویرایش دستی بچ',
          nowIso(),
        );
      }
    })();
    return db
      .prepare(
        `SELECT b.*, p.name as product_name, p.sku as product_sku, p.category
         FROM batches b JOIN products p ON p.id = b.product_id WHERE b.id = ?`,
      )
      .get(id) as Batch;
  }

  function adjustBatchStock(id: number, newQty: number, reason: string): Batch {
    if (!reason.trim()) throw new AppError('ثبت دلیل برای تعدیل موجودی الزامی است.');
    return updateBatch(id, { remaining_qty: Math.max(0, Math.round(newQty)), reason });
  }

  // Suppliers
  function hydrateSupplier(s: any): Supplier {
    const pendingRow = db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) as total
         FROM cheques WHERE type = 'paid' AND supplier_id = ? AND status = 'pending'`,
      )
      .get(s.id) as { total: number };
    const purRow = db
      .prepare(
        `SELECT COALESCE(SUM(total_amount), 0) as total, COUNT(*) as cnt
         FROM purchase_invoices WHERE supplier_id = ?`,
      )
      .get(s.id) as { total: number; cnt: number };
    return {
      ...s,
      pending_cheques_total: pendingRow.total,
      available_credit: calculateAvailableCredit(s.credit_limit, pendingRow.total),
      total_purchases: purRow.total,
      invoice_count: purRow.cnt,
    };
  }

  function listSuppliers(search?: string): Supplier[] {
    let sql = 'SELECT * FROM suppliers';
    const params: any[] = [];
    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      sql += ' WHERE name LIKE ? OR contact_name LIKE ? OR phone LIKE ?';
      params.push(q, q, q);
    }
    sql += ' ORDER BY name ASC';
    return (db.prepare(sql).all(...params) as any[]).map(hydrateSupplier);
  }

  function getSupplier(id: number): Supplier | null {
    const row = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id);
    if (!row) return null;
    return hydrateSupplier(row);
  }

  function createSupplier(input: {
    name: string;
    contact_name?: string;
    phone?: string;
    address?: string;
    credit_limit?: number;
    note?: string;
  }): Supplier {
    const name = input.name.trim();
    if (!name) throw new AppError('نام تأمین‌کننده الزامی است.');
    const info = db
      .prepare(
        'INSERT INTO suppliers (name, contact_name, phone, address, credit_limit, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        name,
        (input.contact_name ?? '').trim(),
        (input.phone ?? '').trim(),
        (input.address ?? '').trim(),
        Math.max(0, Math.round(input.credit_limit ?? 0)),
        (input.note ?? '').trim(),
        nowIso(),
      );
    return getSupplier(Number(info.lastInsertRowid))!;
  }

  function updateSupplier(
    id: number,
    input: {
      name?: string;
      contact_name?: string;
      phone?: string;
      address?: string;
      credit_limit?: number;
      note?: string;
    },
  ): Supplier {
    const existing = getSupplier(id);
    if (!existing) throw new AppError('تأمین‌کننده یافت نشد.', 404);
    db.prepare(
      'UPDATE suppliers SET name = ?, contact_name = ?, phone = ?, address = ?, credit_limit = ?, note = ? WHERE id = ?',
    ).run(
      input.name !== undefined ? input.name.trim() || existing.name : existing.name,
      input.contact_name !== undefined ? input.contact_name.trim() : existing.contact_name,
      input.phone !== undefined ? input.phone.trim() : existing.phone,
      input.address !== undefined ? input.address.trim() : existing.address,
      input.credit_limit !== undefined ? Math.max(0, Math.round(input.credit_limit)) : existing.credit_limit,
      input.note !== undefined ? input.note.trim() : existing.note,
      id,
    );
    return getSupplier(id)!;
  }

  function generateUniqueInvoiceNumber(table: 'sales_invoices' | 'purchase_invoices', prefix: string): string {
    for (let i = 0; i < 15; i++) {
      const partA = crypto.randomInt(1000, 9999);
      const partB = crypto.randomBytes(2).toString('hex').toUpperCase();
      const candidate = `${prefix}-${partA}-${partB}`;
      const hit = db.prepare(`SELECT 1 FROM ${table} WHERE invoice_number = ?`).get(candidate);
      if (!hit) return candidate;
    }
    return `${prefix}-${Date.now().toString(36).toUpperCase()}`;
  }

  function createPurchase(input: {
    supplier_id?: number | null;
    supplier_name?: string;
    supplier_invoice_no?: string;
    purchase_date?: string;
    note?: string;
    items: Array<{
      product_id: number;
      qty: number;
      buy_price: number;
      sell_price: number;
      expiry_date?: string | null;
      apply_price_to_all?: boolean;
      note?: string;
    }>;
  }): PurchaseInvoice {
    if (!input.items || input.items.length === 0) {
      throw new AppError('حداقل یک قلم کالا باید در فاکتور خرید ثبت شود.');
    }
    const purchaseDate = input.purchase_date || todayIso();

    const id = db.transaction(() => {
      let supplierId: number | null = input.supplier_id ?? null;
      let supplierName = (input.supplier_name ?? '').trim();
      if (supplierId) {
        const s = db.prepare('SELECT id, name FROM suppliers WHERE id = ?').get(supplierId) as { id: number; name: string } | undefined;
        if (s) supplierName = s.name;
      } else if (supplierName) {
        const found = db.prepare('SELECT id FROM suppliers WHERE name = ?').get(supplierName) as { id: number } | undefined;
        if (found) supplierId = found.id;
        else {
          const created = db
            .prepare('INSERT INTO suppliers (name, credit_limit, created_at) VALUES (?, 0, ?)')
            .run(supplierName, nowIso());
          supplierId = Number(created.lastInsertRowid);
        }
      }

      const invNo = generateUniqueInvoiceNumber('purchase_invoices', 'PO');
      let totalAmount = 0;
      const pInfo = db
        .prepare(
          `INSERT INTO purchase_invoices (invoice_number, supplier_id, supplier_name, supplier_invoice_no, purchase_date, total_amount, note, created_at)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
        )
        .run(
          invNo,
          supplierId,
          supplierName,
          (input.supplier_invoice_no ?? '').trim(),
          purchaseDate,
          (input.note ?? '').trim(),
          nowIso(),
        );
      const purchaseId = Number(pInfo.lastInsertRowid);

      for (const item of input.items) {
        const prod = db
          .prepare('SELECT id, name FROM products WHERE id = ? AND deleted_at IS NULL')
          .get(item.product_id) as { id: number; name: string } | undefined;
        if (!prod) throw new AppError(`محصول با شناسه ${item.product_id} یافت نشد.`);

        const qty = Math.round(item.qty);
        if (qty <= 0) throw new AppError(`تعداد خرید برای «${prod.name}» باید بزرگ‌تر از صفر باشد.`);
        const buyPrice = Math.max(0, Math.round(item.buy_price));
        const sellPrice = Math.max(0, Math.round(item.sell_price));

        const maxRow = db
          .prepare('SELECT COALESCE(MAX(batch_number), 0) as m FROM batches WHERE product_id = ?')
          .get(item.product_id) as { m: number };
        const nextBatchNumber = maxRow.m + 1;
        const barcode = makeBatchBarcode(item.product_id, nextBatchNumber);

        const bInfo = db
          .prepare(
            `INSERT INTO batches (product_id, batch_number, purchase_invoice_id, buy_price, sell_price, expiry_date, initial_qty, remaining_qty, entry_date, barcode, note, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            item.product_id,
            nextBatchNumber,
            purchaseId,
            buyPrice,
            sellPrice,
            item.expiry_date || null,
            qty,
            qty,
            purchaseDate,
            barcode,
            (item.note ?? '').trim(),
            nowIso(),
          );
        const batchId = Number(bInfo.lastInsertRowid);

        if (item.apply_price_to_all) {
          db.prepare(
            'UPDATE batches SET sell_price = ? WHERE product_id = ? AND remaining_qty > 0 AND id != ?',
          ).run(sellPrice, item.product_id, batchId);
        }

        const lineTotal = qty * buyPrice;
        totalAmount += lineTotal;

        db.prepare(
          `INSERT INTO purchase_items (purchase_invoice_id, product_id, batch_id, qty, buy_price, sell_price, expiry_date, returned_qty, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        ).run(purchaseId, item.product_id, batchId, qty, buyPrice, sellPrice, item.expiry_date || null, lineTotal);

        db.prepare(
          `INSERT INTO stock_movements (product_id, batch_id, type, qty_change, qty_after, ref_type, ref_id, reason, created_at)
           VALUES (?, ?, 'purchase', ?, ?, 'purchase_invoice', ?, ?, ?)`,
        ).run(
          item.product_id,
          batchId,
          qty,
          qty,
          purchaseId,
          `خرید کالا (${invNo}${supplierName ? ` - ${supplierName}` : ''})`,
          nowIso(),
        );
      }

      db.prepare('UPDATE purchase_invoices SET total_amount = ? WHERE id = ?').run(totalAmount, purchaseId);
      return purchaseId;
    })();

    return getPurchase(id)!;
  }

  function listPurchases(opts?: { search?: string; from?: string; to?: string; supplierId?: number }): PurchaseInvoice[] {
    let sql = `
      SELECT pi.*,
             (SELECT COUNT(*) FROM purchase_items WHERE purchase_invoice_id = pi.id) as item_count,
             (SELECT GROUP_CONCAT(p.name, '، ') FROM purchase_items pit JOIN products p ON p.id = pit.product_id WHERE pit.purchase_invoice_id = pi.id) as product_names
      FROM purchase_invoices pi
      WHERE 1 = 1
    `;
    const params: any[] = [];
    if (opts?.from) {
      sql += ' AND pi.purchase_date >= ?';
      params.push(opts.from);
    }
    if (opts?.to) {
      sql += ' AND pi.purchase_date <= ?';
      params.push(opts.to);
    }
    if (opts?.supplierId) {
      sql += ' AND pi.supplier_id = ?';
      params.push(opts.supplierId);
    }
    if (opts?.search && opts.search.trim()) {
      const q = `%${opts.search.trim()}%`;
      sql += ` AND (
        pi.invoice_number LIKE ? OR
        pi.supplier_name LIKE ? OR
        pi.supplier_invoice_no LIKE ? OR
        pi.purchase_date LIKE ? OR
        pi.id IN (SELECT pit.purchase_invoice_id FROM purchase_items pit JOIN products p ON p.id = pit.product_id WHERE p.name LIKE ?)
      )`;
      params.push(q, q, q, q, q);
    }
    sql += ' ORDER BY pi.purchase_date DESC, pi.id DESC';
    return db.prepare(sql).all(...params) as PurchaseInvoice[];
  }

  function getPurchase(id: number): PurchaseInvoice | null {
    const header = db.prepare('SELECT * FROM purchase_invoices WHERE id = ?').get(id) as PurchaseInvoice | undefined;
    if (!header) return null;
    const items = db
      .prepare(
        `SELECT pit.*, p.name as product_name, b.batch_number, b.barcode as batch_barcode, b.remaining_qty
         FROM purchase_items pit
         JOIN products p ON p.id = pit.product_id
         JOIN batches b ON b.id = pit.batch_id
         WHERE pit.purchase_invoice_id = ?`,
      )
      .all(id) as PurchaseInvoice['items'];
    return { ...header, items };
  }

  function returnPurchaseItem(input: { purchase_item_id: number; qty: number; reason: string }): void {
    const qty = Math.round(input.qty);
    if (qty <= 0) throw new AppError('تعداد مرجوعی باید بزرگ‌تر از صفر باشد.');
    if (!input.reason.trim()) throw new AppError('دلیل مرجوعی خرید الزامی است.');

    db.transaction(() => {
      const pi = db.prepare('SELECT * FROM purchase_items WHERE id = ?').get(input.purchase_item_id) as any;
      if (!pi) throw new AppError('ردیف خرید یافت نشد.', 404);
      const maxReturn = pi.qty - pi.returned_qty;
      if (qty > maxReturn) throw new AppError(`حداکثر تعداد قابل مرجوعی ${maxReturn} عدد است.`);
      const batch = db.prepare('SELECT * FROM batches WHERE id = ?').get(pi.batch_id) as Batch;
      if (qty > batch.remaining_qty) {
        throw new AppError(`موجودی باقی‌مانده این بچ (${batch.remaining_qty} عدد) برای مرجوعی کافی نیست.`);
      }
      const nextRemaining = batch.remaining_qty - qty;
      db.prepare('UPDATE batches SET remaining_qty = ? WHERE id = ?').run(nextRemaining, batch.id);
      db.prepare('UPDATE purchase_items SET returned_qty = returned_qty + ? WHERE id = ?').run(qty, pi.id);
      db.prepare(
        `INSERT INTO stock_movements (product_id, batch_id, type, qty_change, qty_after, ref_type, ref_id, reason, created_at)
         VALUES (?, ?, 'purchase_return', ?, ?, 'purchase_item', ?, ?, ?)`,
      ).run(pi.product_id, batch.id, -qty, nextRemaining, pi.id, input.reason.trim(), nowIso());
    })();
  }

  function hydrateCustomerStats(c: any): Customer {
    const pendingRow = db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) as total
         FROM cheques WHERE type = 'received' AND customer_id = ? AND status = 'pending'`,
      )
      .get(c.id) as { total: number };
    const bouncedRow = db
      .prepare(
        `SELECT COUNT(*) as cnt
         FROM cheques WHERE type = 'received' AND customer_id = ? AND status = 'bounced'`,
      )
      .get(c.id) as { cnt: number };
    const salesRow = db
      .prepare(
        `SELECT COALESCE(SUM(total_amount), 0) as total, COUNT(*) as cnt
         FROM sales_invoices WHERE customer_id = ? AND status = 'active' AND deleted_at IS NULL`,
      )
      .get(c.id) as { total: number; cnt: number };
    return {
      ...c,
      pending_cheques_total: pendingRow.total,
      bounced_cheques_count: bouncedRow.cnt,
      available_credit: calculateAvailableCredit(c.credit_limit, pendingRow.total),
      total_purchases: salesRow.total,
      invoice_count: salesRow.cnt,
    };
  }

  function listCustomers(search?: string): Customer[] {
    let sql = 'SELECT * FROM customers';
    const params: any[] = [];
    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      sql += ' WHERE name LIKE ? OR shop_name LIKE ? OR phone LIKE ?';
      params.push(q, q, q);
    }
    sql += ' ORDER BY id DESC';
    return (db.prepare(sql).all(...params) as any[]).map(hydrateCustomerStats);
  }

  function findCustomerByPhone(phone: string): Customer | null {
    const clean = phone.trim();
    if (!clean) return null;
    const row = db.prepare('SELECT * FROM customers WHERE phone = ?').get(clean);
    if (!row) return null;
    return hydrateCustomerStats(row);
  }

  function createCustomer(input: {
    name?: string;
    shop_name?: string;
    phone: string;
    address?: string;
    credit_limit?: number;
    note?: string;
  }): Customer {
    const phone = input.phone.trim();
    if (!phone) throw new AppError('شمارهٔ تماس مشتری الزامی است.');
    const exists = db.prepare('SELECT id FROM customers WHERE phone = ?').get(phone);
    if (exists) throw new AppError('مشتری با این شمارهٔ تماس قبلاً ثبت شده است.', 409);

    const info = db
      .prepare(
        `INSERT INTO customers (name, shop_name, phone, address, credit_limit, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        (input.name ?? '').trim(),
        (input.shop_name ?? '').trim(),
        phone,
        (input.address ?? '').trim(),
        Math.max(0, Math.round(input.credit_limit ?? 0)),
        (input.note ?? '').trim(),
        nowIso(),
      );
    return hydrateCustomerStats(db.prepare('SELECT * FROM customers WHERE id = ?').get(Number(info.lastInsertRowid)));
  }

  function updateCustomer(
    id: number,
    input: {
      name?: string;
      shop_name?: string;
      phone?: string;
      address?: string;
      credit_limit?: number;
      note?: string;
    },
  ): Customer {
    const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(id) as Customer | undefined;
    if (!existing) throw new AppError('مشتری یافت نشد.', 404);
    const nextPhone = input.phone !== undefined ? input.phone.trim() || existing.phone : existing.phone;
    if (nextPhone !== existing.phone) {
      const clash = db.prepare('SELECT id FROM customers WHERE phone = ? AND id != ?').get(nextPhone, id);
      if (clash) throw new AppError('شمارهٔ تماس جدید متعلق به مشتری دیگری است.', 409);
    }
    db.prepare(
      'UPDATE customers SET name = ?, shop_name = ?, phone = ?, address = ?, credit_limit = ?, note = ? WHERE id = ?',
    ).run(
      input.name !== undefined ? input.name.trim() : existing.name,
      input.shop_name !== undefined ? input.shop_name.trim() : existing.shop_name,
      nextPhone,
      input.address !== undefined ? input.address.trim() : existing.address,
      input.credit_limit !== undefined ? Math.max(0, Math.round(input.credit_limit)) : existing.credit_limit,
      input.note !== undefined ? input.note.trim() : existing.note,
      id,
    );
    return hydrateCustomerStats(db.prepare('SELECT * FROM customers WHERE id = ?').get(id));
  }

  function getCustomerProfile(id: number) {
    const row = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    if (!row) return null;
    const customer = hydrateCustomerStats(row);
    const invoices = listSales({ customerId: id });
    const cheques = listCheques({ customerId: id, type: 'received' });
    const product_breakdown = db
      .prepare(
        `SELECT si.product_id, p.name as product_name,
                SUM(si.qty - si.returned_qty) as qty,
                SUM(si.line_total - ROUND(si.returned_qty * (CAST(si.line_total AS REAL) / NULLIF(si.qty, 0)))) as total_amount
         FROM sale_items si
         JOIN sales_invoices inv ON inv.id = si.sales_invoice_id
         JOIN products p ON p.id = si.product_id
         WHERE inv.customer_id = ? AND inv.status = 'active' AND inv.deleted_at IS NULL
         GROUP BY si.product_id, p.name
         HAVING qty > 0
         ORDER BY total_amount DESC`,
      )
      .all(id) as Array<{ product_id: number; product_name: string; qty: number; total_amount: number }>;
    return { customer, invoices, cheques, product_breakdown };
  }

  function listSales(opts?: { from?: string; to?: string; customerId?: number; status?: string; search?: string }): SalesInvoice[] {
    let sql = `
      SELECT s.*, c.name as _c_name, c.phone as _c_phone, c.shop_name as _c_shop,
             (SELECT GROUP_CONCAT(p.name, '، ') FROM sale_items si JOIN products p ON p.id = si.product_id WHERE si.sales_invoice_id = s.id) as product_names
      FROM sales_invoices s
      LEFT JOIN customers c ON c.id = s.customer_id
      WHERE s.deleted_at IS NULL
    `;
    const params: any[] = [];
    if (opts?.from) {
      sql += ' AND s.sale_date >= ?';
      params.push(opts.from);
    }
    if (opts?.to) {
      sql += ' AND s.sale_date <= ?';
      params.push(opts.to);
    }
    if (opts?.customerId) {
      sql += ' AND s.customer_id = ?';
      params.push(opts.customerId);
    }
    if (opts?.status && (opts.status === 'active' || opts.status === 'voided')) {
      sql += ' AND s.status = ?';
      params.push(opts.status);
    }
    if (opts?.search && opts.search.trim()) {
      const q = `%${opts.search.trim()}%`;
      sql += ` AND (
        s.invoice_number LIKE ? OR
        s.sale_date LIKE ? OR
        COALESCE(c.name, '') LIKE ? OR
        COALESCE(c.phone, '') LIKE ? OR
        COALESCE(c.shop_name, '') LIKE ? OR
        s.id IN (SELECT si.sales_invoice_id FROM sale_items si JOIN products p ON p.id = si.product_id WHERE p.name LIKE ?)
      )`;
      params.push(q, q, q, q, q, q);
    }
    sql += ' ORDER BY s.sale_date DESC, s.id DESC';
    const rows = db.prepare(sql).all(...params) as any[];
    return rows.map((r) => ({
      ...r,
      customer_display_name: r.customer_id ? (r._c_name?.trim() || r._c_phone || 'بی‌نام') : `فروش بی‌نام (${r.invoice_number})`,
      customer_phone: r._c_phone ?? null,
      customer_shop_name: r._c_shop ?? null,
      payments: db.prepare('SELECT * FROM payments WHERE sales_invoice_id = ?').all(r.id) as any[],
    }));
  }

  function getSale(id: number): SalesInvoice | null {
    const r = db
      .prepare(
        `SELECT s.*, c.name as _c_name, c.phone as _c_phone, c.shop_name as _c_shop
         FROM sales_invoices s
         LEFT JOIN customers c ON c.id = s.customer_id
         WHERE s.id = ? AND s.deleted_at IS NULL`,
      )
      .get(id) as any;
    if (!r) return null;
    const items = db
      .prepare(
        `SELECT si.*, p.name as product_name, b.batch_number, b.barcode as batch_barcode, b.expiry_date
         FROM sale_items si
         JOIN products p ON p.id = si.product_id
         JOIN batches b ON b.id = si.batch_id
         WHERE si.sales_invoice_id = ?
         ORDER BY si.id ASC`,
      )
      .all(id) as SalesInvoice['items'];
    const payments = db.prepare('SELECT * FROM payments WHERE sales_invoice_id = ?').all(id) as SalesInvoice['payments'];
    return {
      ...r,
      customer_display_name: r.customer_id ? (r._c_name?.trim() || r._c_phone || 'بی‌نام') : `فروش بی‌نام (${r.invoice_number})`,
      customer_phone: r._c_phone ?? null,
      customer_shop_name: r._c_shop ?? null,
      items,
      payments,
    };
  }

  function createSale(input: {
    customer_id?: number | null;
    customer_phone?: string;
    customer_name?: string;
    sale_date?: string;
    invoice_discount?: number;
    note?: string;
    allow_negative_override?: boolean;
    items: Array<{
      product_id: number;
      batch_id: number;
      qty: number;
      unit_price: number;
      discount_amount?: number;
    }>;
    payments: PaymentInput[];
  }): SalesInvoice {
    if (!input.items || input.items.length === 0) {
      throw new AppError('فاکتور فروش خالی است.');
    }
    const settings = getSettings();
    const saleDate = input.sale_date || todayIso();

    const id = db.transaction(() => {
      let customerId: number | null = input.customer_id ?? null;
      if (!customerId && input.customer_phone && input.customer_phone.trim()) {
        const phone = input.customer_phone.trim();
        const found = db.prepare('SELECT id FROM customers WHERE phone = ?').get(phone) as { id: number } | undefined;
        if (found) {
          customerId = found.id;
        } else {
          const created = db
            .prepare('INSERT INTO customers (name, shop_name, phone, address, credit_limit, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
            .run((input.customer_name ?? '').trim(), '', phone, '', 0, 'ایجاد خودکار هنگام فروش', nowIso());
          customerId = Number(created.lastInsertRowid);
        }
      }

      const resolvedItems: Array<{
        product_id: number;
        batch: Batch;
        qty: number;
        unitPrice: number;
        discountAmount: number;
      }> = [];

      const qtyPerBatch = new Map<number, number>();
      for (const item of input.items) {
        const qty = Math.round(item.qty);
        if (qty <= 0) throw new AppError('تعداد هر ردیف باید بزرگ‌تر از صفر باشد.');
        const batch = db
          .prepare('SELECT b.*, p.name as product_name FROM batches b JOIN products p ON p.id = b.product_id WHERE b.id = ?')
          .get(item.batch_id) as Batch | undefined;
        if (!batch) throw new AppError('سری (بچ) انتخاب‌شده یافت نشد.');
        const used = (qtyPerBatch.get(batch.id) ?? 0) + qty;
        qtyPerBatch.set(batch.id, used);
        if (used > batch.remaining_qty && !settings.allow_negative_stock && !input.allow_negative_override) {
          throw new AppError(
            `موجودی سری ${batch.batch_number} از «${batch.product_name}» کافی نیست (موجود: ${batch.remaining_qty}، درخواستی: ${used}).`,
            400,
            'INSUFFICIENT_STOCK',
          );
        }
        resolvedItems.push({
          product_id: batch.product_id,
          batch,
          qty,
          unitPrice: Math.max(0, Math.round(item.unit_price)),
          discountAmount: Math.max(0, Math.round(item.discount_amount ?? 0)),
        });
      }

      const summary = calculateInvoiceSummary(
        resolvedItems.map((i) => ({
          qty: i.qty,
          unitPrice: i.unitPrice,
          buyPrice: i.batch.buy_price,
          discountAmount: i.discountAmount,
        })),
        input.invoice_discount ?? 0,
      );

      const payments = (input.payments ?? []).filter((p) => p.amount > 0);
      const paidSum = payments.reduce((s, p) => s + Math.round(p.amount), 0);
      if (paidSum !== summary.totalAmount) {
        throw new AppError(
          `جمع پرداخت‌ها (${paidSum.toLocaleString('en-US')}) باید دقیقاً برابر مبلغ کل فاکتور (${summary.totalAmount.toLocaleString('en-US')}) باشد. فروش نسیه مجاز نیست.`,
          400,
          'PAYMENT_MISMATCH',
        );
      }

      const chequePayments = payments.filter((p) => p.method === 'cheque');
      if (chequePayments.length > 0) {
        if (!customerId) {
          throw new AppError('برای پرداخت با چک، انتخاب یا ثبت شمارهٔ تماس مشتری الزامی است.', 400, 'CUSTOMER_REQUIRED');
        }
        const customer = hydrateCustomerStats(db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId));
        const totalChequeReq = chequePayments.reduce((s, p) => s + Math.round(p.amount), 0);
        const check = checkChequeCreditAllowance(
          customer.credit_limit,
          customer.pending_cheques_total ?? 0,
          totalChequeReq,
        );
        if (!check.allowed) {
          throw new AppError(
            `سقف اعتبار چکی مشتری کافی نیست. سقف کل: ${customer.credit_limit.toLocaleString('en-US')} تومان · چک در جریان: ${(customer.pending_cheques_total ?? 0).toLocaleString('en-US')} تومان · قابل استفاده: ${check.available.toLocaleString('en-US')} تومان · مبلغ چک درخواستی: ${totalChequeReq.toLocaleString('en-US')} تومان.`,
            400,
            'CREDIT_LIMIT_EXCEEDED',
          );
        }
        for (const cp of chequePayments) {
          if (!cp.cheque?.cheque_number?.trim() || !cp.cheque?.bank_name?.trim() || !cp.cheque?.due_date?.trim()) {
            throw new AppError('شمارهٔ چک، نام بانک و تاریخ سررسید برای پرداخت چکی الزامی است.');
          }
        }
      }

      // Unique non-repeating random invoice number
      const invNo = generateUniqueInvoiceNumber('sales_invoices', 'INV');
      const sInfo = db
        .prepare(
          `INSERT INTO sales_invoices (invoice_number, customer_id, sale_date, subtotal, item_discount_total, invoice_discount, total_amount, total_cost, gross_profit, status, note, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        )
        .run(
          invNo,
          customerId,
          saleDate,
          summary.subtotal,
          summary.itemDiscountTotal,
          summary.invoiceDiscount,
          summary.totalAmount,
          summary.totalCost,
          summary.grossProfit,
          (input.note ?? '').trim(),
          nowIso(),
        );
      const salesInvoiceId = Number(sInfo.lastInsertRowid);

      for (const item of resolvedItems) {
        const gross = item.qty * item.unitPrice;
        const disc = Math.min(gross, item.discountAmount);
        const lineTotal = gross - disc;
        const lineProfit = lineTotal - item.qty * item.batch.buy_price;

        db.prepare(
          `INSERT INTO sale_items (sales_invoice_id, product_id, batch_id, qty, returned_qty, unit_price, default_sell_price, buy_price_snapshot, discount_amount, line_total, line_profit)
           VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`,
        ).run(
          salesInvoiceId,
          item.product_id,
          item.batch.id,
          item.qty,
          item.unitPrice,
          item.batch.sell_price,
          item.batch.buy_price,
          disc,
          lineTotal,
          lineProfit,
        );

        const freshBatch = db.prepare('SELECT remaining_qty FROM batches WHERE id = ?').get(item.batch.id) as {
          remaining_qty: number;
        };
        const nextRemaining = freshBatch.remaining_qty - item.qty;
        db.prepare('UPDATE batches SET remaining_qty = ? WHERE id = ?').run(nextRemaining, item.batch.id);

        db.prepare(
          `INSERT INTO stock_movements (product_id, batch_id, type, qty_change, qty_after, ref_type, ref_id, reason, created_at)
           VALUES (?, ?, 'sale', ?, ?, 'sales_invoice', ?, ?, ?)`,
        ).run(item.product_id, item.batch.id, -item.qty, nextRemaining, salesInvoiceId, `فروش فاکتور ${invNo}`, nowIso());
      }

      for (const p of payments) {
        const amt = Math.round(p.amount);
        let chequeId: number | null = null;
        if (p.method === 'cheque' && p.cheque) {
          const cRow = db.prepare('SELECT name, phone FROM customers WHERE id = ?').get(customerId) as {
            name: string;
            phone: string;
          };
          const chInfo = db
            .prepare(
              `INSERT INTO cheques (type, customer_id, supplier_id, party_name, sales_invoice_id, purchase_invoice_id, reference_invoice_no, amount, cheque_number, bank_name, issue_date, due_date, status, note, created_at)
               VALUES ('received', ?, NULL, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
            )
            .run(
              customerId,
              cRow.name.trim() || cRow.phone,
              salesInvoiceId,
              invNo,
              amt,
              p.cheque.cheque_number.trim(),
              p.cheque.bank_name.trim(),
              p.cheque.issue_date || saleDate,
              p.cheque.due_date,
              (p.cheque.note ?? '').trim(),
              nowIso(),
            );
          chequeId = Number(chInfo.lastInsertRowid);
        }
        db.prepare(
          'INSERT INTO payments (sales_invoice_id, method, amount, cheque_id, created_at) VALUES (?, ?, ?, ?, ?)',
        ).run(salesInvoiceId, p.method, amt, chequeId, nowIso());
      }

      return salesInvoiceId;
    })();

    return getSale(id)!;
  }

  function voidSale(id: number, reason: string): SalesInvoice {
    if (!reason.trim()) throw new AppError('ثبت دلیل ابطال فاکتور الزامی است.');
    db.transaction(() => {
      const inv = db.prepare('SELECT * FROM sales_invoices WHERE id = ? AND deleted_at IS NULL').get(id) as any;
      if (!inv) throw new AppError('فاکتور یافت نشد.', 404);
      if (inv.status === 'voided') throw new AppError('این فاکتور قبلاً باطل شده است.');

      const items = db.prepare('SELECT * FROM sale_items WHERE sales_invoice_id = ?').all(id) as any[];
      for (const item of items) {
        const toReturn = item.qty - item.returned_qty;
        if (toReturn > 0) {
          const b = db.prepare('SELECT remaining_qty FROM batches WHERE id = ?').get(item.batch_id) as {
            remaining_qty: number;
          };
          const nextQty = b.remaining_qty + toReturn;
          db.prepare('UPDATE batches SET remaining_qty = ? WHERE id = ?').run(nextQty, item.batch_id);
          db.prepare(
            `INSERT INTO stock_movements (product_id, batch_id, type, qty_change, qty_after, ref_type, ref_id, reason, created_at)
             VALUES (?, ?, 'sale_void', ?, ?, 'sales_invoice', ?, ?, ?)`,
          ).run(
            item.product_id,
            item.batch_id,
            toReturn,
            nextQty,
            id,
            `ابطال فاکتور ${inv.invoice_number}: ${reason.trim()}`,
            nowIso(),
          );
        }
      }
      db.prepare('UPDATE sales_invoices SET status = ?, void_reason = ? WHERE id = ?').run('voided', reason.trim(), id);
    })();
    return getSale(id)!;
  }

  function returnSaleItem(input: { sale_item_id: number; qty: number; reason: string }): SalesInvoice {
    const qty = Math.round(input.qty);
    if (qty <= 0) throw new AppError('تعداد مرجوعی باید بزرگ‌تر از صفر باشد.');
    if (!input.reason.trim()) throw new AppError('دلیل مرجوعی فروش الزامی است.');

    const invoiceId = db.transaction(() => {
      const si = db.prepare('SELECT * FROM sale_items WHERE id = ?').get(input.sale_item_id) as any;
      if (!si) throw new AppError('ردیف فاکتور یافت نشد.', 404);
      const inv = db.prepare('SELECT * FROM sales_invoices WHERE id = ?').get(si.sales_invoice_id) as any;
      if (inv.status === 'voided') throw new AppError('فاکتور باطل‌شده قابل مرجوعی نیست.');
      const maxRet = si.qty - si.returned_qty;
      if (qty > maxRet) throw new AppError(`حداکثر تعداد قابل مرجوعی ${maxRet} عدد است.`);

      const b = db.prepare('SELECT remaining_qty FROM batches WHERE id = ?').get(si.batch_id) as {
        remaining_qty: number;
      };
      const nextRemaining = b.remaining_qty + qty;
      db.prepare('UPDATE batches SET remaining_qty = ? WHERE id = ?').run(nextRemaining, si.batch_id);
      db.prepare('UPDATE sale_items SET returned_qty = returned_qty + ? WHERE id = ?').run(qty, si.id);

      const allItems = db.prepare('SELECT * FROM sale_items WHERE sales_invoice_id = ?').all(inv.id) as any[];
      let newSubtotal = 0;
      let newItemDisc = 0;
      let newCost = 0;
      for (const it of allItems) {
        const netQty = it.qty - it.returned_qty;
        const unitDisc = it.qty > 0 ? it.discount_amount / it.qty : 0;
        newSubtotal += netQty * it.unit_price;
        newItemDisc += Math.round(netQty * unitDisc);
        newCost += netQty * it.buy_price_snapshot;
      }
      const afterItem = Math.max(0, newSubtotal - newItemDisc);
      const safeInvDisc = Math.min(afterItem, inv.invoice_discount);
      const newTotal = afterItem - safeInvDisc;
      const newProfit = newTotal - newCost;
      db.prepare(
        'UPDATE sales_invoices SET subtotal = ?, item_discount_total = ?, total_amount = ?, total_cost = ?, gross_profit = ? WHERE id = ?',
      ).run(newSubtotal, newItemDisc, newTotal, newCost, newProfit, inv.id);

      db.prepare(
        `INSERT INTO stock_movements (product_id, batch_id, type, qty_change, qty_after, ref_type, ref_id, reason, created_at)
         VALUES (?, ?, 'sale_return', ?, ?, 'sales_invoice', ?, ?, ?)`,
      ).run(
        si.product_id,
        si.batch_id,
        qty,
        nextRemaining,
        inv.id,
        `مرجوعی فروش (${inv.invoice_number}): ${input.reason.trim()}`,
        nowIso(),
      );
      return inv.id as number;
    })();
    return getSale(invoiceId)!;
  }

  function listCheques(opts?: {
    type?: ChequeType;
    status?: ChequeStatus;
    customerId?: number;
    supplierId?: number;
    from?: string;
    to?: string;
    search?: string;
  }): Cheque[] {
    let sql = `
      SELECT ch.*, c.name as customer_name, c.phone as customer_phone, c.shop_name as customer_shop_name,
             sup.name as supplier_name,
             s.invoice_number, p.invoice_number as purchase_invoice_number
      FROM cheques ch
      LEFT JOIN customers c ON c.id = ch.customer_id
      LEFT JOIN suppliers sup ON sup.id = ch.supplier_id
      LEFT JOIN sales_invoices s ON s.id = ch.sales_invoice_id
      LEFT JOIN purchase_invoices p ON p.id = ch.purchase_invoice_id
      WHERE 1 = 1
    `;
    const params: any[] = [];
    if (opts?.type) {
      sql += ' AND ch.type = ?';
      params.push(opts.type);
    }
    if (opts?.status) {
      sql += ' AND ch.status = ?';
      params.push(opts.status);
    }
    if (opts?.customerId) {
      sql += ' AND ch.customer_id = ?';
      params.push(opts.customerId);
    }
    if (opts?.supplierId) {
      sql += ' AND ch.supplier_id = ?';
      params.push(opts.supplierId);
    }
    if (opts?.from) {
      sql += ' AND ch.due_date >= ?';
      params.push(opts.from);
    }
    if (opts?.to) {
      sql += ' AND ch.due_date <= ?';
      params.push(opts.to);
    }
    if (opts?.search && opts.search.trim()) {
      const q = `%${opts.search.trim()}%`;
      sql += ` AND (
        ch.cheque_number LIKE ? OR
        ch.bank_name LIKE ? OR
        ch.party_name LIKE ? OR
        ch.reference_invoice_no LIKE ? OR
        ch.note LIKE ? OR
        COALESCE(c.name, '') LIKE ? OR
        COALESCE(c.phone, '') LIKE ? OR
        COALESCE(sup.name, '') LIKE ? OR
        COALESCE(s.invoice_number, '') LIKE ? OR
        COALESCE(p.invoice_number, '') LIKE ?
      )`;
      params.push(q, q, q, q, q, q, q, q, q, q);
    }
    sql += ' ORDER BY ch.due_date ASC, ch.id DESC';
    return db.prepare(sql).all(...params) as Cheque[];
  }

  function createCheque(input: {
    type: ChequeType;
    customer_id?: number | null;
    supplier_id?: number | null;
    party_name?: string;
    sales_invoice_id?: number | null;
    purchase_invoice_id?: number | null;
    reference_invoice_no?: string;
    amount: number;
    cheque_number: string;
    bank_name: string;
    issue_date?: string;
    due_date: string;
    note?: string;
  }): Cheque {
    const amount = Math.round(input.amount);
    if (amount <= 0) throw new AppError('مبلغ چک باید بزرگ‌تر از صفر باشد.');
    if (!input.cheque_number.trim() || !input.bank_name.trim() || !input.due_date.trim()) {
      throw new AppError('شمارهٔ چک، نام بانک و تاریخ سررسید الزامی است.');
    }

    const id = db.transaction(() => {
      if (input.type === 'received' && input.customer_id) {
        const cust = hydrateCustomerStats(db.prepare('SELECT * FROM customers WHERE id = ?').get(input.customer_id));
        const check = checkChequeCreditAllowance(cust.credit_limit, cust.pending_cheques_total ?? 0, amount);
        if (!check.allowed) {
          throw new AppError(
            `سقف اعتبار چکی مشتری کافی نیست (قابل استفاده: ${check.available.toLocaleString('en-US')} تومان).`,
            400,
            'CREDIT_LIMIT_EXCEEDED',
          );
        }
      }
      let party = (input.party_name ?? '').trim();
      if (!party && input.customer_id) {
        const c = db.prepare('SELECT name, phone FROM customers WHERE id = ?').get(input.customer_id) as {
          name: string;
          phone: string;
        } | undefined;
        party = c ? c.name.trim() || c.phone : '';
      }
      if (!party && input.supplier_id) {
        const s = db.prepare('SELECT name FROM suppliers WHERE id = ?').get(input.supplier_id) as { name: string } | undefined;
        party = s?.name ?? '';
      }

      let refInvNo = (input.reference_invoice_no ?? '').trim();
      if (!refInvNo && input.sales_invoice_id) {
        const si = db.prepare('SELECT invoice_number FROM sales_invoices WHERE id = ?').get(input.sales_invoice_id) as { invoice_number: string } | undefined;
        if (si) refInvNo = si.invoice_number;
      }
      if (!refInvNo && input.purchase_invoice_id) {
        const pi = db.prepare('SELECT invoice_number FROM purchase_invoices WHERE id = ?').get(input.purchase_invoice_id) as { invoice_number: string } | undefined;
        if (pi) refInvNo = pi.invoice_number;
      }

      const info = db
        .prepare(
          `INSERT INTO cheques (type, customer_id, supplier_id, party_name, sales_invoice_id, purchase_invoice_id, reference_invoice_no, amount, cheque_number, bank_name, issue_date, due_date, status, note, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
        )
        .run(
          input.type,
          input.customer_id ?? null,
          input.supplier_id ?? null,
          party,
          input.sales_invoice_id ?? null,
          input.purchase_invoice_id ?? null,
          refInvNo,
          amount,
          input.cheque_number.trim(),
          input.bank_name.trim(),
          input.issue_date || todayIso(),
          input.due_date,
          (input.note ?? '').trim(),
          nowIso(),
        );
      return Number(info.lastInsertRowid);
    })();
    return db
      .prepare(
        `SELECT ch.*, c.name as customer_name, c.phone as customer_phone, c.shop_name as customer_shop_name,
                sup.name as supplier_name, s.invoice_number, p.invoice_number as purchase_invoice_number
         FROM cheques ch
         LEFT JOIN customers c ON c.id = ch.customer_id
         LEFT JOIN suppliers sup ON sup.id = ch.supplier_id
         LEFT JOIN sales_invoices s ON s.id = ch.sales_invoice_id
         LEFT JOIN purchase_invoices p ON p.id = ch.purchase_invoice_id
         WHERE ch.id = ?`,
      )
      .get(id) as Cheque;
  }

  function updateChequeStatus(id: number, status: ChequeStatus, note?: string): Cheque {
    const existing = db.prepare('SELECT * FROM cheques WHERE id = ?').get(id) as Cheque | undefined;
    if (!existing) throw new AppError('چک یافت نشد.', 404);
    db.prepare('UPDATE cheques SET status = ?, note = ? WHERE id = ?').run(
      status,
      note !== undefined ? note : existing.note,
      id,
    );
    return db
      .prepare(
        `SELECT ch.*, c.name as customer_name, c.phone as customer_phone, c.shop_name as customer_shop_name,
                sup.name as supplier_name, s.invoice_number, p.invoice_number as purchase_invoice_number
         FROM cheques ch
         LEFT JOIN customers c ON c.id = ch.customer_id
         LEFT JOIN suppliers sup ON sup.id = ch.supplier_id
         LEFT JOIN sales_invoices s ON s.id = ch.sales_invoice_id
         LEFT JOIN purchase_invoices p ON p.id = ch.purchase_invoice_id
         WHERE ch.id = ?`,
      )
      .get(id) as Cheque;
  }

  function listWaste(opts?: { from?: string; to?: string }): WasteRecord[] {
    let sql = `
      SELECT w.*, p.name as product_name, b.batch_number, b.barcode as batch_barcode
      FROM waste_records w
      JOIN products p ON p.id = w.product_id
      JOIN batches b ON b.id = w.batch_id
      WHERE 1 = 1
    `;
    const params: any[] = [];
    if (opts?.from) {
      sql += ' AND w.waste_date >= ?';
      params.push(opts.from);
    }
    if (opts?.to) {
      sql += ' AND w.waste_date <= ?';
      params.push(opts.to);
    }
    sql += ' ORDER BY w.waste_date DESC, w.id DESC';
    return db.prepare(sql).all(...params) as WasteRecord[];
  }

  function createWaste(input: { batch_id: number; qty: number; reason: string; waste_date?: string }): WasteRecord {
    const qty = Math.round(input.qty);
    if (qty <= 0) throw new AppError('تعداد ضایعات باید بزرگ‌تر از صفر باشد.');
    if (!input.reason.trim()) throw new AppError('دلیل ثبت ضایعات الزامی است.');

    const id = db.transaction(() => {
      const batch = db.prepare('SELECT * FROM batches WHERE id = ?').get(input.batch_id) as Batch | undefined;
      if (!batch) throw new AppError('سری (بچ) یافت نشد.', 404);
      if (qty > batch.remaining_qty) {
        throw new AppError(`موجودی بچ (${batch.remaining_qty}) از تعداد ضایعات کمتر است.`);
      }
      const nextQty = batch.remaining_qty - qty;
      const totalLoss = qty * batch.buy_price;
      const wDate = input.waste_date || todayIso();
      db.prepare('UPDATE batches SET remaining_qty = ? WHERE id = ?').run(nextQty, batch.id);
      const info = db
        .prepare(
          `INSERT INTO waste_records (product_id, batch_id, qty, unit_cost, total_loss, reason, waste_date, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(batch.product_id, batch.id, qty, batch.buy_price, totalLoss, input.reason.trim(), wDate, nowIso());
      const wasteId = Number(info.lastInsertRowid);
      db.prepare(
        `INSERT INTO stock_movements (product_id, batch_id, type, qty_change, qty_after, ref_type, ref_id, reason, created_at)
         VALUES (?, ?, 'waste', ?, ?, 'waste', ?, ?, ?)`,
      ).run(batch.product_id, batch.id, -qty, nextQty, wasteId, `ضایعات: ${input.reason.trim()}`, nowIso());
      return wasteId;
    })();
    return db
      .prepare(
        `SELECT w.*, p.name as product_name, b.batch_number, b.barcode as batch_barcode
         FROM waste_records w JOIN products p ON p.id = w.product_id JOIN batches b ON b.id = w.batch_id
         WHERE w.id = ?`,
      )
      .get(id) as WasteRecord;
  }

  function listStockMovements(opts?: { batchId?: number; productId?: number; limit?: number }): StockMovement[] {
    let sql = `
      SELECT m.*, p.name as product_name, b.batch_number, b.barcode as batch_barcode
      FROM stock_movements m
      JOIN products p ON p.id = m.product_id
      JOIN batches b ON b.id = m.batch_id
      WHERE 1 = 1
    `;
    const params: any[] = [];
    if (opts?.batchId) {
      sql += ' AND m.batch_id = ?';
      params.push(opts.batchId);
    }
    if (opts?.productId) {
      sql += ' AND m.product_id = ?';
      params.push(opts.productId);
    }
    sql += ' ORDER BY m.id DESC LIMIT ?';
    params.push(Math.min(500, Math.max(10, opts?.limit ?? 150)));
    return db.prepare(sql).all(...params) as StockMovement[];
  }

  function listInvoiceTemplates(): InvoiceTemplate[] {
    const rows = db.prepare('SELECT * FROM invoice_templates ORDER BY is_default DESC, id ASC').all() as any[];
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      is_default: r.is_default,
      config: JSON.parse(r.config_json) as InvoiceTemplateConfig,
      created_at: r.created_at,
    }));
  }

  function saveInvoiceTemplate(input: {
    id?: number;
    name: string;
    is_default?: boolean;
    config: InvoiceTemplateConfig;
  }): InvoiceTemplate {
    const id = db.transaction(() => {
      if (input.is_default) {
        db.prepare('UPDATE invoice_templates SET is_default = 0').run();
      }
      if (input.id) {
        db.prepare('UPDATE invoice_templates SET name = ?, is_default = ?, config_json = ? WHERE id = ?').run(
          input.name.trim(),
          input.is_default ? 1 : 0,
          JSON.stringify(input.config),
          input.id,
        );
        return input.id;
      }
      const info = db
        .prepare('INSERT INTO invoice_templates (name, is_default, config_json, created_at) VALUES (?, ?, ?, ?)')
        .run(input.name.trim(), input.is_default ? 1 : 0, JSON.stringify(input.config), nowIso());
      return Number(info.lastInsertRowid);
    })();
    const row = db.prepare('SELECT * FROM invoice_templates WHERE id = ?').get(id) as any;
    return {
      id: row.id,
      name: row.name,
      is_default: row.is_default,
      config: JSON.parse(row.config_json),
      created_at: row.created_at,
    };
  }

  function deleteInvoiceTemplate(id: number): void {
    const count = (db.prepare('SELECT COUNT(*) as c FROM invoice_templates').get() as { c: number }).c;
    if (count <= 1) throw new AppError('حداقل یک قالب فاکتور باید باقی بماند.');
    db.prepare('DELETE FROM invoice_templates WHERE id = ?').run(id);
  }

  function listLabelTemplates(): LabelTemplate[] {
    const rows = db.prepare('SELECT * FROM label_templates ORDER BY is_default DESC, id ASC').all() as any[];
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      is_default: r.is_default,
      config: JSON.parse(r.config_json) as LabelTemplateConfig,
      created_at: r.created_at,
    }));
  }

  function saveLabelTemplate(input: {
    id?: number;
    name: string;
    is_default?: boolean;
    config: LabelTemplateConfig;
  }): LabelTemplate {
    const id = db.transaction(() => {
      if (input.is_default) {
        db.prepare('UPDATE label_templates SET is_default = 0').run();
      }
      if (input.id) {
        db.prepare('UPDATE label_templates SET name = ?, is_default = ?, config_json = ? WHERE id = ?').run(
          input.name.trim(),
          input.is_default ? 1 : 0,
          JSON.stringify(input.config),
          input.id,
        );
        return input.id;
      }
      const info = db
        .prepare('INSERT INTO label_templates (name, is_default, config_json, created_at) VALUES (?, ?, ?, ?)')
        .run(input.name.trim(), input.is_default ? 1 : 0, JSON.stringify(input.config), nowIso());
      return Number(info.lastInsertRowid);
    })();
    const row = db.prepare('SELECT * FROM label_templates WHERE id = ?').get(id) as any;
    return {
      id: row.id,
      name: row.name,
      is_default: row.is_default,
      config: JSON.parse(row.config_json),
      created_at: row.created_at,
    };
  }

  function deleteLabelTemplate(id: number): void {
    const count = (db.prepare('SELECT COUNT(*) as c FROM label_templates').get() as { c: number }).c;
    if (count <= 1) throw new AppError('حداقل یک قالب برچسب باید باقی بماند.');
    db.prepare('DELETE FROM label_templates WHERE id = ?').run(id);
  }

  function getTableRowCounts(): Record<string, number> {
    const tables = [
      'products',
      'batches',
      'purchase_invoices',
      'sales_invoices',
      'customers',
      'suppliers',
      'cheques',
      'waste_records',
      'stock_movements',
    ];
    const counts: Record<string, number> = {};
    for (const t of tables) {
      counts[t] = (db.prepare(`SELECT COUNT(*) as c FROM ${t}`).get() as { c: number }).c;
    }
    return counts;
  }

  function listBackupLogs(): BackupLog[] {
    return db.prepare('SELECT * FROM backup_logs ORDER BY id DESC LIMIT 30').all() as BackupLog[];
  }

  function recordBackupLog(input: {
    filename: string;
    format: 'sqlite' | 'manifest-json';
    size_bytes: number;
    checksum_sha256: string;
    note?: string;
  }): BackupLog {
    const counts = getTableRowCounts();
    const info = db
      .prepare(
        'INSERT INTO backup_logs (filename, format, size_bytes, checksum_sha256, row_summary_json, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        input.filename,
        input.format,
        input.size_bytes,
        input.checksum_sha256,
        JSON.stringify(counts),
        (input.note ?? '').trim(),
        nowIso(),
      );
    return db.prepare('SELECT * FROM backup_logs WHERE id = ?').get(Number(info.lastInsertRowid)) as BackupLog;
  }

  function getDashboard(from?: string, to?: string): DashboardData {
    const settings = getSettings();
    const defaultRange = getJalaliRangePreset('this_month');
    const rangeFrom = from || defaultRange.from;
    const rangeTo = to || defaultRange.to;
    const today = todayIso();
    const weekLater = addDaysIso(today, 7);

    const salesSummary = db
      .prepare(
        `SELECT COALESCE(SUM(total_amount), 0) as total_sales,
                COALESCE(SUM(gross_profit), 0) as gross_profit,
                COUNT(*) as invoice_count
         FROM sales_invoices
         WHERE status = 'active' AND deleted_at IS NULL AND sale_date >= ? AND sale_date <= ?`,
      )
      .get(rangeFrom, rangeTo) as { total_sales: number; gross_profit: number; invoice_count: number };

    const purchaseSummary = db
      .prepare(
        `SELECT COALESCE(SUM(total_amount), 0) as total_purchases
         FROM purchase_invoices WHERE purchase_date >= ? AND purchase_date <= ?`,
      )
      .get(rangeFrom, rangeTo) as { total_purchases: number };

    const wasteSummary = db
      .prepare(
        `SELECT COALESCE(SUM(total_loss), 0) as total_loss
         FROM waste_records WHERE waste_date >= ? AND waste_date <= ?`,
      )
      .get(rangeFrom, rangeTo) as { total_loss: number };

    const invSummary = db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN b.remaining_qty > 0 THEN b.remaining_qty * b.buy_price ELSE 0 END), 0) as inventory_value,
                COALESCE(SUM(CASE WHEN b.remaining_qty > 0 THEN b.remaining_qty ELSE 0 END), 0) as total_items
         FROM batches b JOIN products p ON p.id = b.product_id WHERE p.deleted_at IS NULL`,
      )
      .get() as { inventory_value: number; total_items: number };

    const rawProductProfits = db
      .prepare(
        `SELECT si.product_id, p.name as product_name, p.sku, p.category,
                SUM(si.qty - si.returned_qty) as qty_sold,
                SUM(ROUND((si.qty - si.returned_qty) * si.unit_price) - ROUND((si.qty - si.returned_qty) * (CAST(si.discount_amount AS REAL) / NULLIF(si.qty, 0)))) as sales_amount,
                SUM((si.qty - si.returned_qty) * si.buy_price_snapshot) as cost_amount,
                SUM(ROUND((si.qty - si.returned_qty) * (CAST(si.discount_amount AS REAL) / NULLIF(si.qty, 0)))) as discount_amount
         FROM sale_items si
         JOIN sales_invoices s ON s.id = si.sales_invoice_id
         JOIN products p ON p.id = si.product_id
         WHERE s.status = 'active' AND s.deleted_at IS NULL AND s.sale_date >= ? AND s.sale_date <= ?
         GROUP BY si.product_id, p.name, p.sku, p.category
         HAVING qty_sold > 0
         ORDER BY (sales_amount - cost_amount) DESC`,
      )
      .all(rangeFrom, rangeTo) as Array<any>;

    const product_profits = rawProductProfits.map((r) => {
      const profit = r.sales_amount - r.cost_amount;
      const marginPercent = r.sales_amount > 0 ? (profit / r.sales_amount) * 100 : 0;
      const avgSell = r.qty_sold > 0 ? Math.round(r.sales_amount / r.qty_sold) : 0;
      const avgBuy = r.qty_sold > 0 ? Math.round(r.cost_amount / r.qty_sold) : 0;
      return {
        product_id: r.product_id,
        product_name: r.product_name,
        sku: r.sku,
        category: r.category,
        qty_sold: r.qty_sold,
        avg_sell_price: avgSell,
        avg_buy_price: avgBuy,
        profit_per_unit: avgSell - avgBuy,
        sales_amount: r.sales_amount,
        cost_amount: r.cost_amount,
        discount_amount: r.discount_amount,
        profit,
        margin_percent: Number(marginPercent.toFixed(1)),
        status: classifyMargin(marginPercent, settings.good_margin_threshold, settings.weak_margin_threshold),
      };
    });

    const batchCompRows = db
      .prepare(
        `SELECT si.product_id, p.name as product_name,
                b.id as batch_id, b.batch_number, b.buy_price, b.sell_price as default_sell_price, b.expiry_date,
                SUM(si.qty - si.returned_qty) as qty_sold,
                SUM(ROUND((si.qty - si.returned_qty) * si.unit_price) - ROUND((si.qty - si.returned_qty) * (CAST(si.discount_amount AS REAL) / NULLIF(si.qty, 0)))) as sales_amount,
                SUM((si.qty - si.returned_qty) * si.buy_price_snapshot) as cost_amount
         FROM sale_items si
         JOIN sales_invoices s ON s.id = si.sales_invoice_id
         JOIN products p ON p.id = si.product_id
         JOIN batches b ON b.id = si.batch_id
         WHERE s.status = 'active' AND s.deleted_at IS NULL AND s.sale_date >= ? AND s.sale_date <= ?
         GROUP BY si.product_id, p.name, b.id, b.batch_number, b.buy_price, b.sell_price, b.expiry_date
         HAVING qty_sold > 0
         ORDER BY p.name ASC, b.batch_number ASC`,
      )
      .all(rangeFrom, rangeTo) as Array<any>;

    const compMap = new Map<number, { product_id: number; product_name: string; batches: any[] }>();
    for (const r of batchCompRows) {
      let entry = compMap.get(r.product_id);
      if (!entry) {
        entry = { product_id: r.product_id, product_name: r.product_name, batches: [] };
        compMap.set(r.product_id, entry);
      }
      entry.batches.push({
        batch_id: r.batch_id,
        batch_number: r.batch_number,
        buy_price: r.buy_price,
        default_sell_price: r.default_sell_price,
        expiry_date: r.expiry_date,
        qty_sold: r.qty_sold,
        sales_amount: r.sales_amount,
        profit: r.sales_amount - r.cost_amount,
        avg_actual_price: r.qty_sold > 0 ? Math.round(r.sales_amount / r.qty_sold) : 0,
      });
    }
    const batch_comparisons = Array.from(compMap.values()).sort((a, b) => b.batches.length - a.batches.length);

    const top_customers = db
      .prepare(
        `SELECT c.id as customer_id,
                CASE WHEN TRIM(COALESCE(c.name, '')) != '' THEN c.name ELSE c.phone END as display_name,
                c.shop_name, c.phone,
                COUNT(s.id) as invoice_count,
                SUM(s.total_amount) as total_spent
         FROM sales_invoices s
         JOIN customers c ON c.id = s.customer_id
         WHERE s.status = 'active' AND s.deleted_at IS NULL AND s.sale_date >= ? AND s.sale_date <= ?
         GROUP BY c.id
         ORDER BY total_spent DESC
         LIMIT 10`,
      )
      .all(rangeFrom, rangeTo) as DashboardData['top_customers'];

    const chequeAgg = (type: ChequeType) => {
      const rows = db
        .prepare('SELECT status, due_date, amount FROM cheques WHERE type = ?')
        .all(type) as Array<{ status: ChequeStatus; due_date: string; amount: number }>;
      const out = { pending: 0, cleared: 0, bounced: 0, due_this_week: 0, overdue: 0 };
      for (const ch of rows) {
        if (ch.status === 'pending') {
          out.pending += ch.amount;
          if (ch.due_date < today) out.overdue += ch.amount;
          else if (ch.due_date <= weekLater) out.due_this_week += ch.amount;
        } else if (ch.status === 'cleared') {
          out.cleared += ch.amount;
        } else if (ch.status === 'bounced') {
          out.bounced += ch.amount;
        }
      }
      return out;
    };

    const dueReceived = listCheques({ type: 'received', status: 'pending' }).slice(0, 12);
    const duePaid = listCheques({ type: 'paid', status: 'pending' }).slice(0, 12);

    const expBatches = db
      .prepare(
        `SELECT b.*, p.name as product_name, p.sku as product_sku, p.category
         FROM batches b JOIN products p ON p.id = b.product_id
         WHERE p.deleted_at IS NULL AND b.remaining_qty > 0 AND b.expiry_date IS NOT NULL
         ORDER BY b.expiry_date ASC`,
      )
      .all() as Batch[];

    const expired: Array<Batch & { days_left: number; value_at_cost: number }> = [];
    const within_30: Array<Batch & { days_left: number; value_at_cost: number }> = [];
    const within_60: Array<Batch & { days_left: number; value_at_cost: number }> = [];
    const within_90: Array<Batch & { days_left: number; value_at_cost: number }> = [];

    for (const b of expBatches) {
      const dLeft = daysBetweenIso(today, b.expiry_date!);
      const enriched = { ...b, days_left: dLeft, value_at_cost: b.remaining_qty * b.buy_price };
      if (dLeft < 0) expired.push(enriched);
      else if (dLeft <= 30) within_30.push(enriched);
      else if (dLeft <= 60) within_60.push(enriched);
      else if (dLeft <= 90) within_90.push(enriched);
    }

    const low_stock_alerts = db
      .prepare(
        `SELECT p.id as product_id, p.name as product_name, p.category, p.min_stock,
                COALESCE(SUM(b.remaining_qty), 0) as total_qty
         FROM products p
         LEFT JOIN batches b ON b.product_id = p.id
         WHERE p.deleted_at IS NULL AND p.is_active = 1
         GROUP BY p.id
         HAVING total_qty <= p.min_stock
         ORDER BY (total_qty - p.min_stock) ASC`,
      )
      .all() as DashboardData['low_stock_alerts'];

    const dailyRaw = db
      .prepare(
        `SELECT sale_date as date,
                SUM(total_amount) as sales,
                SUM(gross_profit) as profit,
                COUNT(*) as invoices
         FROM sales_invoices
         WHERE status = 'active' AND deleted_at IS NULL AND sale_date >= ? AND sale_date <= ?
         GROUP BY sale_date
         ORDER BY sale_date ASC`,
      )
      .all(rangeFrom, rangeTo) as Array<{ date: string; sales: number; profit: number; invoices: number }>;

    const daily_series = dailyRaw.map((d) => ({
      ...d,
      jalali_label: formatJalali(d.date, 'short'),
    }));

    const top_products_chart = product_profits.map((p) => ({
      name: p.product_name,
      qty: p.qty_sold,
      sales: p.sales_amount,
      profit: p.profit,
    }));

    const expTotals = ext.getExpensesTotalsByRange(rangeFrom, rangeTo);
    return {
      range: { from: rangeFrom, to: rangeTo },
      summary: {
        total_sales: salesSummary.total_sales,
        gross_profit: salesSummary.gross_profit,
        total_waste_loss: wasteSummary.total_loss,
        total_expenses: expTotals.expenses,
        total_other_income: expTotals.income,
        net_profit: salesSummary.gross_profit - wasteSummary.total_loss - expTotals.expenses + expTotals.income,
        total_purchases: purchaseSummary.total_purchases,
        invoice_count: salesSummary.invoice_count,
        avg_invoice: salesSummary.invoice_count > 0 ? Math.round(salesSummary.total_sales / salesSummary.invoice_count) : 0,
        inventory_value: invSummary.inventory_value,
        total_items_in_stock: invSummary.total_items,
      },
      product_profits,
      batch_comparisons,
      top_customers,
      cheque_summary: {
        received: chequeAgg('received'),
        paid: chequeAgg('paid'),
      },
      due_cheques: {
        received: dueReceived,
        paid: duePaid,
      },
      expiry_alerts: {
        expired,
        within_30,
        within_60,
        within_90,
        counts: {
          expired: expired.length,
          d30: within_30.length,
          d60: within_60.length,
          d90: within_90.length,
        },
        values: {
          expired: expired.reduce((s, b) => s + b.value_at_cost, 0),
          d30: within_30.reduce((s, b) => s + b.value_at_cost, 0),
          d60: within_60.reduce((s, b) => s + b.value_at_cost, 0),
          d90: within_90.reduce((s, b) => s + b.value_at_cost, 0),
        },
      },
      low_stock_alerts,
      daily_series,
      top_products_chart,
    };
  }

  function getCustomerProductReport(customerId: number, from?: string, to?: string) {
    let sql = `
      SELECT si.product_id, p.name as product_name,
             SUM(si.qty - si.returned_qty) as qty,
             SUM(ROUND((si.qty - si.returned_qty) * si.unit_price) - ROUND((si.qty - si.returned_qty) * (CAST(si.discount_amount AS REAL) / NULLIF(si.qty, 0)))) as total_amount,
             SUM((si.qty - si.returned_qty) * (si.unit_price - si.buy_price_snapshot) - ROUND((si.qty - si.returned_qty) * (CAST(si.discount_amount AS REAL) / NULLIF(si.qty, 0)))) as profit
      FROM sale_items si
      JOIN sales_invoices s ON s.id = si.sales_invoice_id
      JOIN products p ON p.id = si.product_id
      WHERE s.customer_id = ? AND s.status = 'active' AND s.deleted_at IS NULL
    `;
    const params: any[] = [customerId];
    if (from) {
      sql += ' AND s.sale_date >= ?';
      params.push(from);
    }
    if (to) {
      sql += ' AND s.sale_date <= ?';
      params.push(to);
    }
    sql += ' GROUP BY si.product_id, p.name HAVING qty > 0 ORDER BY total_amount DESC';
    return db.prepare(sql).all(...params) as Array<{
      product_id: number;
      product_name: string;
      qty: number;
      total_amount: number;
      profit: number;
    }>;
  }

  function seedIfEmpty(): void {
    ensureAdminUser();
    syncDefaultTemplatesIfMissing();

    // Ensure suppliers exist for existing purchases (migration backfill)
    const supCount = (db.prepare('SELECT COUNT(*) as c FROM suppliers').get() as { c: number }).c;
    const pCount = (db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number }).c;
    if (pCount > 0 && supCount === 0) {
      const s1 = createSupplier({ name: 'شرکت پخش آفتاب', contact_name: 'مهندس حسینی', phone: '021-88776655', credit_limit: 200000000 });
      const s2 = createSupplier({ name: 'توزیع سراسری کاسپین', contact_name: 'آقای شریفی', phone: '021-55443322', credit_limit: 150000000 });
      db.prepare('UPDATE purchase_invoices SET supplier_id = ? WHERE supplier_name = ?').run(s1.id, s1.name);
      db.prepare('UPDATE purchase_invoices SET supplier_id = ? WHERE supplier_name = ?').run(s2.id, s2.name);
      db.prepare("UPDATE cheques SET supplier_id = ? WHERE type = 'paid' AND party_name = ?").run(s1.id, s1.name);
      db.prepare("UPDATE cheques SET supplier_id = ? WHERE type = 'paid' AND party_name = ?").run(s2.id, s2.name);
    }
    if (pCount > 0) return;

    const today = todayIso();
    const monthPreset = getJalaliRangePreset('this_month', today);
    const daysSinceMonthStart = Math.max(0, daysBetweenIso(monthPreset.from, today));
    const safeDay = (daysAgo: number) => {
      const target = addDaysIso(today, -Math.min(daysAgo, daysSinceMonthStart));
      return target < monthPreset.from ? monthPreset.from : target;
    };

    db.transaction(() => {
      updateSettings({
        store_name: 'پخش و سوپرمارکت بهار',
        store_phone: '۰۲۱-۶۶۵۵۴۴۳۳',
        store_address: 'تهران، خیابان ولیعصر، نرسیده به میدان انقلاب، پلاک ۱۲۴',
        default_batch_strategy: 'fefo',
        allow_negative_stock: false,
        expiry_warning_days: 30,
        good_margin_threshold: 20,
        weak_margin_threshold: 10,
        theme_color: 'emerald',
        color_mode: 'light',
      });

      const sup1 = createSupplier({ name: 'شرکت پخش آفتاب', contact_name: 'مهندس حسینی', phone: '021-88776655', credit_limit: 200000000 });
      const sup2 = createSupplier({ name: 'توزیع سراسری کاسپین', contact_name: 'آقای شریفی', phone: '021-55443322', credit_limit: 150000000 });

      const pOil = createProduct({ name: 'روغن آفتابگردان ۱ لیتری', category: 'روغن و چاشنی', sku: 'OIL-1000', min_stock: 24, pack_multiplier: 6, carton_multiplier: 12 });
      const pSugar = createProduct({ name: 'شکر سفید بسته ۱ کیلویی', category: 'خواربار', sku: 'SUG-1000', min_stock: 30, carton_multiplier: 10 });
      const pRice = createProduct({ name: 'برنج طارم هاشمی ۵ کیلویی', category: 'برنج و حبوبات', sku: 'RIC-5000', min_stock: 10, carton_multiplier: 4 });
      const pTea = createProduct({ name: 'چای سیاه ممتاز ۵۰۰ گرمی', category: 'نوشیدنی گرم', sku: 'TEA-500', min_stock: 15, pack_multiplier: 6, carton_multiplier: 12 });
      const pMac = createProduct({ name: 'ماکارونی فرمی ۷۰۰ گرمی', category: 'خواربار', sku: 'MAC-700', min_stock: 20, carton_multiplier: 20 });
      const pMilk = createProduct({ name: 'شیر پرچرب تتراپک ۱ لیتری', category: 'لبنیات', sku: 'MLK-1000', min_stock: 24, pack_multiplier: 6, carton_multiplier: 12 });
      const pTomato = createProduct({ name: 'رب گوجه‌فرنگی ۸۰۰ گرمی', category: 'روغن و چاشنی', sku: 'TOM-800', min_stock: 18, carton_multiplier: 12 });
      const pSoda = createProduct({ name: 'نوشابه خانواده ۱.۵ لیتری', category: 'نوشیدنی سرد', sku: 'SODA-1500', min_stock: 24, pack_multiplier: 6 });
      const pBiscuit = createProduct({ name: 'بیسکویت ساده ۲۰۰ گرمی', category: 'تنقلات', sku: 'BSC-200', min_stock: 30, pack_multiplier: 6, carton_multiplier: 24 });
      const pDish = createProduct({ name: 'مایع ظرفشویی ۱ لیتری', category: 'شوینده', sku: 'DSH-1000', min_stock: 15, carton_multiplier: 12 });

      createPurchase({
        supplier_id: sup1.id,
        supplier_name: sup1.name,
        supplier_invoice_no: 'A-4021',
        purchase_date: addDaysIso(today, -45),
        note: 'بار سری اول انبار',
        items: [
          { product_id: pOil.id, qty: 100, buy_price: 72000, sell_price: 88000, expiry_date: addDaysIso(today, 22) },
          { product_id: pSugar.id, qty: 120, buy_price: 38000, sell_price: 46000, expiry_date: addDaysIso(today, 180) },
          { product_id: pRice.id, qty: 40, buy_price: 460000, sell_price: 540000, expiry_date: addDaysIso(today, 240) },
          { product_id: pTea.id, qty: 60, buy_price: 165000, sell_price: 215000, expiry_date: addDaysIso(today, 300) },
          { product_id: pMac.id, qty: 100, buy_price: 24000, sell_price: 31000, expiry_date: addDaysIso(today, 150) },
          { product_id: pMilk.id, qty: 18, buy_price: 31000, sell_price: 39000, expiry_date: addDaysIso(today, -4) },
          { product_id: pTomato.id, qty: 80, buy_price: 62000, sell_price: 78000, expiry_date: addDaysIso(today, 75) },
          { product_id: pSoda.id, qty: 30, buy_price: 34000, sell_price: 41000, expiry_date: addDaysIso(today, 85) },
          { product_id: pBiscuit.id, qty: 90, buy_price: 18000, sell_price: 24000, expiry_date: addDaysIso(today, 48) },
          { product_id: pDish.id, qty: 70, buy_price: 44000, sell_price: 58000, expiry_date: addDaysIso(today, 320) },
        ],
      });

      createPurchase({
        supplier_id: sup2.id,
        supplier_name: sup2.name,
        supplier_invoice_no: 'C-8812',
        purchase_date: addDaysIso(today, -12),
        note: 'بار جدید با افزایش قیمت کارخانه',
        items: [
          { product_id: pOil.id, qty: 200, buy_price: 82000, sell_price: 102000, expiry_date: addDaysIso(today, 195) },
          { product_id: pMilk.id, qty: 72, buy_price: 34000, sell_price: 42000, expiry_date: addDaysIso(today, 14) },
          { product_id: pRice.id, qty: 30, buy_price: 495000, sell_price: 585000, expiry_date: addDaysIso(today, 290) },
          { product_id: pTea.id, qty: 48, buy_price: 180000, sell_price: 235000, expiry_date: addDaysIso(today, 360) },
        ],
      });

      const cRezaei = createCustomer({ name: 'مرتضی رضایی', shop_name: 'سوپرمارکت رضایی', phone: '09123456789', address: 'خیابان آزادی، کوچه ۱۲', credit_limit: 100000000 });
      const cOmid = createCustomer({ name: 'امید کریمی', shop_name: 'فروشگاه امید', phone: '09121112233', address: 'ستارخان، نبش پاتریس', credit_limit: 150000000 });
      const cAzadi = createCustomer({ name: 'سارا محمدی', shop_name: 'مارکت شبانه آزادی', phone: '09125556677', address: 'میدان انقلاب', credit_limit: 50000000 });
      const cNoName = createCustomer({ name: '', shop_name: '', phone: '09359876543', address: '', credit_limit: 20000000 });
      const cGolestan = createCustomer({ name: 'حسین نوری', shop_name: 'هایپر گلستان', phone: '09127778899', address: 'سعادت‌آباد', credit_limit: 200000000 });

      const oilBatches = listAllBatches({ productId: pOil.id }).sort((a, b) => a.batch_number - b.batch_number);
      const sugarB1 = listAllBatches({ productId: pSugar.id })[0];
      const riceBatches = listAllBatches({ productId: pRice.id }).sort((a, b) => a.batch_number - b.batch_number);
      const teaBatches = listAllBatches({ productId: pTea.id }).sort((a, b) => a.batch_number - b.batch_number);
      const macB1 = listAllBatches({ productId: pMac.id })[0];
      const milkBatches = listAllBatches({ productId: pMilk.id }).sort((a, b) => a.batch_number - b.batch_number);
      const tomatoB1 = listAllBatches({ productId: pTomato.id })[0];
      const sodaB1 = listAllBatches({ productId: pSoda.id })[0];
      const biscB1 = listAllBatches({ productId: pBiscuit.id })[0];
      const dishB1 = listAllBatches({ productId: pDish.id })[0];

      createSale({
        customer_id: cRezaei.id,
        sale_date: safeDay(10),
        items: [
          { product_id: pOil.id, batch_id: oilBatches[0].id, qty: 50, unit_price: 88000 },
          { product_id: pSugar.id, batch_id: sugarB1.id, qty: 25, unit_price: 46000 },
          { product_id: pRice.id, batch_id: riceBatches[0].id, qty: 10, unit_price: 540000 },
        ],
        payments: [{ method: 'card', amount: 50 * 88000 + 25 * 46000 + 10 * 540000 }],
      });
      createSale({
        customer_id: cOmid.id,
        sale_date: safeDay(7),
        items: [
          { product_id: pOil.id, batch_id: oilBatches[0].id, qty: 30, unit_price: 88000 },
          { product_id: pTea.id, batch_id: teaBatches[0].id, qty: 20, unit_price: 215000 },
          { product_id: pTomato.id, batch_id: tomatoB1.id, qty: 30, unit_price: 78000 },
        ],
        payments: [{ method: 'cash', amount: 30 * 88000 + 20 * 215000 + 30 * 78000 }],
      });
      createSale({
        customer_id: cGolestan.id,
        sale_date: safeDay(4),
        items: [
          { product_id: pRice.id, batch_id: riceBatches[1].id, qty: 18, unit_price: 585000 },
          { product_id: pTea.id, batch_id: teaBatches[1].id, qty: 14, unit_price: 235000 },
          { product_id: pDish.id, batch_id: dishB1.id, qty: 24, unit_price: 58000 },
        ],
        payments: [{ method: 'card', amount: 18 * 585000 + 14 * 235000 + 24 * 58000 }],
      });
      createSale({
        customer_id: cAzadi.id,
        sale_date: safeDay(2),
        items: [
          { product_id: pMilk.id, batch_id: milkBatches[1].id, qty: 24, unit_price: 42000 },
          { product_id: pSoda.id, batch_id: sodaB1.id, qty: 20, unit_price: 41000 },
          { product_id: pMac.id, batch_id: macB1.id, qty: 40, unit_price: 31000 },
          { product_id: pBiscuit.id, batch_id: biscB1.id, qty: 35, unit_price: 24000 },
        ],
        payments: [{ method: 'card', amount: 24 * 42000 + 20 * 41000 + 40 * 31000 + 35 * 24000 }],
      });
      createSale({
        customer_id: cNoName.id,
        sale_date: safeDay(1),
        items: [
          { product_id: pSugar.id, batch_id: sugarB1.id, qty: 20, unit_price: 45000 },
          { product_id: pDish.id, batch_id: dishB1.id, qty: 10, unit_price: 56000 },
        ],
        payments: [{ method: 'cash', amount: 20 * 45000 + 10 * 56000 }],
      });
      createSale({
        sale_date: today,
        items: [
          { product_id: pMilk.id, batch_id: milkBatches[1].id, qty: 8, unit_price: 42000 },
          { product_id: pTomato.id, batch_id: tomatoB1.id, qty: 6, unit_price: 78000 },
          { product_id: pBiscuit.id, batch_id: biscB1.id, qty: 12, unit_price: 24000 },
        ],
        payments: [
          { method: 'cash', amount: 500000 },
          { method: 'card', amount: 8 * 42000 + 6 * 78000 + 12 * 24000 - 500000 },
        ],
      });

      createCheque({
        type: 'received',
        customer_id: cRezaei.id,
        amount: 80000000,
        cheque_number: '642819',
        bank_name: 'ملی',
        issue_date: addDaysIso(today, -15),
        due_date: addDaysIso(today, 4),
        reference_invoice_no: 'INV-SAMPLE-1',
        note: 'چک خرید عمده سری قبل',
      });
      createCheque({
        type: 'received',
        customer_id: cOmid.id,
        amount: 45000000,
        cheque_number: '881024',
        bank_name: 'ملت',
        issue_date: addDaysIso(today, -20),
        due_date: addDaysIso(today, 6),
        note: '',
      });
      const chBounced = createCheque({
        type: 'received',
        customer_id: cAzadi.id,
        amount: 12000000,
        cheque_number: '330155',
        bank_name: 'صادرات',
        issue_date: addDaysIso(today, -30),
        due_date: addDaysIso(today, -5),
        note: 'کسری موجودی',
      });
      updateChequeStatus(chBounced.id, 'bounced', 'برگشت خورده به دلیل کسری موجودی');
      const chCleared = createCheque({
        type: 'received',
        customer_id: cGolestan.id,
        amount: 65000000,
        cheque_number: '991402',
        bank_name: 'پاسارگاد',
        issue_date: addDaysIso(today, -35),
        due_date: addDaysIso(today, -2),
        note: 'وصول شد',
      });
      updateChequeStatus(chCleared.id, 'cleared', 'وصول به حساب اصلی');

      createCheque({
        type: 'paid',
        supplier_id: sup1.id,
        party_name: sup1.name,
        reference_invoice_no: 'A-4021',
        amount: 55000000,
        cheque_number: '110488',
        bank_name: 'ملی',
        issue_date: addDaysIso(today, -10),
        due_date: addDaysIso(today, 5),
        note: 'تسویه فاکتور A-4021',
      });
      createCheque({
        type: 'paid',
        supplier_id: sup2.id,
        party_name: sup2.name,
        reference_invoice_no: 'C-8812',
        amount: 40000000,
        cheque_number: '110489',
        bank_name: 'ملت',
        issue_date: addDaysIso(today, -25),
        due_date: addDaysIso(today, -3),
        note: 'نیاز به پیگیری فوری',
      });

      createWaste({ batch_id: milkBatches[0].id, qty: 4, reason: 'تاریخ‌گذشته در قفسه انبار', waste_date: today });
    })();
  }

  if (!options?.skipSeed) {
    seedIfEmpty();
  } else {
    ensureAdminUser();
    syncDefaultTemplatesIfMissing();
  }

  return {
    raw: db,
    dbPath,
    close: () => db.close(),
    authenticateUser,
    getUserByToken,
    logoutToken,
    listUsers,
    createUser,
    updateUser,
    deleteUser,
    getSettings,
    updateSettings,
    listCategories,
    listProducts,
    getProduct,
    createProduct,
    updateProduct,
    softDeleteProduct,
    findBatchByBarcode,
    listAllBatches,
    updateBatch,
    adjustBatchStock,
    listSuppliers,
    getSupplier,
    createSupplier,
    updateSupplier,
    listPurchases,
    getPurchase,
    createPurchase,
    returnPurchaseItem,
    listCustomers,
    getCustomerProfile,
    findCustomerByPhone,
    createCustomer,
    updateCustomer,
    listSales,
    getSale,
    createSale,
    voidSale,
    returnSaleItem,
    listCheques,
    createCheque,
    updateChequeStatus,
    listWaste,
    createWaste,
    listStockMovements,
    listInvoiceTemplates,
    saveInvoiceTemplate,
    deleteInvoiceTemplate,
    listLabelTemplates,
    saveLabelTemplate,
    deleteLabelTemplate,
    listBackupLogs,
    recordBackupLog,
    getTableRowCounts,
    getDashboard,
    getCustomerProductReport,
    seedIfEmpty,
    ext,
  };
}
