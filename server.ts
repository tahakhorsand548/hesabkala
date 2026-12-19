import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import multer from 'multer';
import { z } from 'zod';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';
import { AppError, createDatabase, type StoreDb } from './server/db';
import { registerExtensionRoutes } from './server/routes_extensions';
import type { AuthUser, PermissionKey } from './src/types';

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
      authToken?: string;
    }
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3000);
const DB_PATH = path.resolve(process.env.DB_PATH ?? path.join(process.cwd(), 'data', 'store.db'));

let store: StoreDb = createDatabase(DB_PATH);

const app = express();
app.use(express.json({ limit: '10mb' }));

// Safe memory upload for SQLite or JSON backup restore (max 50MB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

function asyncHandler(fn: (req: express.Request, res: express.Response) => Promise<void> | void) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    Promise.resolve(fn(req, res)).catch(next);
  };
}

function extractBearer(req: express.Request): string {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function hasPerm(user: AuthUser | undefined, perm: PermissionKey): boolean {
  if (!user) return false;
  return user.is_admin || user.permissions.includes(perm);
}

function requireAnyPerm(...perms: PermissionKey[]): express.RequestHandler {
  return (req, res, next) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'ابتدا وارد حساب کاربری شوید.' });
      return;
    }
    if (req.authUser.is_admin || perms.some((p) => hasPerm(req.authUser, p))) {
      next();
      return;
    }
    res.status(403).json({ error: 'شما دسترسی لازم برای این بخش را ندارید.' });
  };
}

// Public endpoints
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/public/branding', (_req, res) => {
  const s = store.getSettings();
  res.json({
    store_name: s.store_name,
    theme_color: s.theme_color,
    color_mode: s.color_mode,
  });
});

app.post('/api/auth/login', asyncHandler((req, res) => {
  const schema = z.object({
    username: z.string().min(1, 'نام کاربری را وارد کنید.').max(100),
    password: z.string().min(1, 'رمز عبور را وارد کنید.').max(200),
  });
  const data = schema.parse(req.body);
  const result = store.authenticateUser(data.username, data.password);
  if (!result) {
    res.status(401).json({ error: 'نام کاربری یا رمز عبور نادرست است یا حساب غیرفعال است.' });
    return;
  }
  res.json(result);
}));

// Require valid Bearer token for all remaining /api/* routes
app.use('/api', (req, res, next) => {
  if (req.path === '/health' || req.path === '/auth/login' || req.path === '/public/branding') {
    next();
    return;
  }
  const token = extractBearer(req);
  const user = token ? store.getUserByToken(token) : null;
  if (!user) {
    res.status(401).json({ error: 'نشست کاربری معتبر نیست. لطفاً دوباره وارد شوید.' });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
});

app.get('/api/auth/me', (req, res) => {
  res.json({ user: req.authUser });
});

app.post('/api/auth/logout', (req, res) => {
  if (req.authToken) store.logoutToken(req.authToken);
  res.json({ ok: true });
});

// Users & Permissions (RBAC)
const permissionKeyEnum = z.enum([
  'dashboard',
  'accounting',
  'pos',
  'inventory',
  'expiry',
  'purchases',
  'suppliers',
  'sales',
  'customers',
  'cheques',
  'waste',
  'barcodes',
  'invoice_templates',
  'users',
  'settings',
]);

app.get('/api/users', requireAnyPerm('users'), (_req, res) => {
  res.json(store.listUsers());
});

app.post('/api/users', requireAnyPerm('users'), asyncHandler((req, res) => {
  const schema = z.object({
    username: z.string().min(3, 'نام کاربری حداقل ۳ کاراکتر است.').max(60),
    password: z.string().min(4, 'رمز عبور حداقل ۴ کاراکتر است.').max(200),
    full_name: z.string().max(120).optional(),
    is_admin: z.boolean().optional(),
    is_active: z.boolean().optional(),
    permissions: z.array(permissionKeyEnum).optional(),
    allowed_categories: z.array(z.string().max(100)).optional(),
  });
  res.status(201).json(store.createUser(schema.parse(req.body)));
}));

app.put('/api/users/:id', requireAnyPerm('users'), asyncHandler((req, res) => {
  const schema = z.object({
    full_name: z.string().max(120).optional(),
    password: z.string().max(200).optional(),
    is_admin: z.boolean().optional(),
    is_active: z.boolean().optional(),
    permissions: z.array(permissionKeyEnum).optional(),
    allowed_categories: z.array(z.string().max(100)).optional(),
  });
  res.json(store.updateUser(Number(req.params.id), schema.parse(req.body)));
}));

app.delete('/api/users/:id', requireAnyPerm('users'), asyncHandler((req, res) => {
  store.deleteUser(Number(req.params.id));
  res.json({ ok: true });
}));

// Settings (all authenticated users can read settings for theme/printing; update requires settings perm)
app.get('/api/settings', (_req, res) => {
  res.json(store.getSettings());
});

app.put('/api/settings', requireAnyPerm('settings'), asyncHandler((req, res) => {
  const schema = z.object({
    store_name: z.string().min(1).max(200).optional(),
    store_phone: z.string().max(100).optional(),
    store_address: z.string().max(400).optional(),
    default_batch_strategy: z.enum(['fefo', 'fifo', 'lifo']).optional(),
    allow_negative_stock: z.boolean().optional(),
    expiry_warning_days: z.number().int().min(1).max(365).optional(),
    good_margin_threshold: z.number().min(0).max(100).optional(),
    weak_margin_threshold: z.number().min(0).max(100).optional(),
    theme_color: z.enum(['emerald', 'ocean', 'ruby', 'amber', 'violet', 'slate']).optional(),
    color_mode: z.enum(['light', 'dark']).optional(),
    auto_backup_enabled: z.boolean().optional(),
    auto_backup_interval_hours: z.number().int().min(1).max(720).optional(),
    auto_backup_format: z.enum(['json', 'db']).optional(),
    auto_backup_keep_count: z.number().int().min(1).max(100).optional(),
    default_printer_name: z.string().max(150).optional(),
    default_print_paper: z.enum(['thermal80', 'thermal58', 'a5', 'a4']).optional(),
  });
  res.json(store.updateSettings(schema.parse(req.body)));
}));

// Register Turn 3 modular routes (categories, units, fiscal years, accounts, expenses, stocktakes)
registerExtensionRoutes(app, () => store, requireAnyPerm, asyncHandler);

// Categories
app.get('/api/categories', (_req, res) => {
  res.json(store.listCategories());
});

// Dashboard & Accounting Reports
app.get('/api/dashboard', requireAnyPerm('dashboard', 'accounting'), (req, res) => {
  const from = typeof req.query.from === 'string' ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' ? req.query.to : undefined;
  res.json(store.getDashboard(from, to));
});

app.get('/api/reports/customer-products', requireAnyPerm('dashboard', 'accounting', 'customers'), (req, res) => {
  const customerId = Number(req.query.customer_id);
  if (!Number.isFinite(customerId) || customerId <= 0) {
    res.status(400).json({ error: 'شناسهٔ مشتری نامعتبر است.' });
    return;
  }
  const from = typeof req.query.from === 'string' ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' ? req.query.to : undefined;
  res.json(store.getCustomerProductReport(customerId, from, to));
});

// Products
app.get('/api/products', (req, res) => {
  const includeInactive = req.query.includeInactive === 'true';
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  const forPos = req.query.forPos === 'true';
  const allowedCategories =
    forPos && req.authUser && !req.authUser.is_admin && req.authUser.allowed_categories.length > 0
      ? req.authUser.allowed_categories
      : undefined;
  res.json(store.listProducts({ includeInactive, search, allowedCategories }));
});

app.get('/api/products/:id', (req, res) => {
  const prod = store.getProduct(Number(req.params.id));
  if (!prod) {
    res.status(404).json({ error: 'محصول یافت نشد.' });
    return;
  }
  res.json(prod);
});

const productSchema = z.object({
  name: z.string().min(1, 'نام محصول الزامی است.').max(200),
  category: z.string().max(100).optional(),
  sku: z.string().max(80).optional(),
  min_stock: z.number().int().min(0).optional(),
  is_active: z.boolean().optional(),
  note: z.string().max(500).optional(),
  pack_multiplier: z.number().int().positive().nullable().optional(),
  carton_multiplier: z.number().int().positive().nullable().optional(),
});

app.post('/api/products', requireAnyPerm('inventory', 'purchases'), asyncHandler((req, res) => {
  res.status(201).json(store.createProduct(productSchema.parse(req.body)));
}));

app.put('/api/products/:id', requireAnyPerm('inventory', 'purchases'), asyncHandler((req, res) => {
  res.json(store.updateProduct(Number(req.params.id), productSchema.partial().parse(req.body)));
}));

app.delete('/api/products/:id', requireAnyPerm('inventory'), asyncHandler((req, res) => {
  store.softDeleteProduct(Number(req.params.id));
  res.json({ ok: true });
}));

// Batches & Barcode lookup
app.get('/api/batches', (req, res) => {
  const productId = req.query.productId ? Number(req.query.productId) : undefined;
  const onlyInStock = req.query.onlyInStock === 'true';
  res.json(store.listAllBatches({ productId, onlyInStock }));
});

app.get('/api/batches/by-barcode/:barcode', (req, res) => {
  const batch = store.findBatchByBarcode(String(req.params.barcode));
  if (!batch) {
    res.status(404).json({ error: 'بارکد واردشده در سیستم یافت نشد.' });
    return;
  }
  if (
    req.query.forPos === 'true' &&
    req.authUser &&
    !req.authUser.is_admin &&
    req.authUser.allowed_categories.length > 0 &&
    batch.category &&
    !req.authUser.allowed_categories.includes(batch.category)
  ) {
    res.status(403).json({ error: 'شما مجوز فروش این دسته‌بندی را ندارید.' });
    return;
  }
  res.json(batch);
});

app.put('/api/batches/:id', requireAnyPerm('inventory', 'expiry'), asyncHandler((req, res) => {
  const schema = z.object({
    buy_price: z.number().int().min(0).optional(),
    sell_price: z.number().int().min(0).optional(),
    expiry_date: z.string().nullable().optional(),
    remaining_qty: z.number().int().min(0).optional(),
    note: z.string().max(500).optional(),
    reason: z.string().max(300).optional(),
  });
  res.json(store.updateBatch(Number(req.params.id), schema.parse(req.body)));
}));

app.post('/api/batches/:id/adjust', requireAnyPerm('inventory', 'expiry'), asyncHandler((req, res) => {
  const schema = z.object({
    new_qty: z.number().int().min(0),
    reason: z.string().min(1, 'ثبت دلیل تعدیل الزامی است.').max(300),
  });
  const data = schema.parse(req.body);
  res.json(store.adjustBatchStock(Number(req.params.id), data.new_qty, data.reason));
}));

// Suppliers
app.get('/api/suppliers', requireAnyPerm('suppliers', 'purchases', 'cheques'), (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  res.json(store.listSuppliers(search));
});

app.get('/api/suppliers/:id', requireAnyPerm('suppliers', 'purchases', 'cheques'), (req, res) => {
  const sup = store.getSupplier(Number(req.params.id));
  if (!sup) {
    res.status(404).json({ error: 'تأمین‌کننده یافت نشد.' });
    return;
  }
  res.json(sup);
});

const supplierSchema = z.object({
  name: z.string().min(1, 'نام تأمین‌کننده الزامی است.').max(150),
  contact_name: z.string().max(150).optional(),
  phone: z.string().max(40).optional(),
  address: z.string().max(400).optional(),
  credit_limit: z.number().int().min(0).optional(),
  note: z.string().max(500).optional(),
});

app.post('/api/suppliers', requireAnyPerm('suppliers', 'purchases'), asyncHandler((req, res) => {
  res.status(201).json(store.createSupplier(supplierSchema.parse(req.body)));
}));

app.put('/api/suppliers/:id', requireAnyPerm('suppliers', 'purchases'), asyncHandler((req, res) => {
  res.json(store.updateSupplier(Number(req.params.id), supplierSchema.partial().parse(req.body)));
}));

// Purchases
app.get('/api/purchases', requireAnyPerm('purchases', 'suppliers', 'cheques', 'accounting'), (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  const from = typeof req.query.from === 'string' ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' ? req.query.to : undefined;
  const supplierId = req.query.supplierId ? Number(req.query.supplierId) : undefined;
  res.json(store.listPurchases({ search, from, to, supplierId }));
});

app.get('/api/purchases/:id', requireAnyPerm('purchases', 'suppliers', 'cheques', 'accounting'), (req, res) => {
  const p = store.getPurchase(Number(req.params.id));
  if (!p) {
    res.status(404).json({ error: 'فاکتور خرید یافت نشد.' });
    return;
  }
  res.json(p);
});

app.post('/api/purchases', requireAnyPerm('purchases'), asyncHandler((req, res) => {
  const schema = z.object({
    supplier_id: z.number().int().positive().nullable().optional(),
    supplier_name: z.string().max(200).optional(),
    supplier_invoice_no: z.string().max(100).optional(),
    purchase_date: z.string().optional(),
    note: z.string().max(500).optional(),
    items: z
      .array(
        z.object({
          product_id: z.number().int().positive(),
          qty: z.number().int().positive(),
          buy_price: z.number().int().min(0),
          sell_price: z.number().int().min(0),
          expiry_date: z.string().nullable().optional(),
          apply_price_to_all: z.boolean().optional(),
          note: z.string().max(300).optional(),
        }),
      )
      .min(1, 'حداقل یک قلم کالا الزامی است.'),
  });
  res.status(201).json(store.createPurchase(schema.parse(req.body)));
}));

app.post('/api/purchases/return-item', requireAnyPerm('purchases'), asyncHandler((req, res) => {
  const schema = z.object({
    purchase_item_id: z.number().int().positive(),
    qty: z.number().int().positive(),
    reason: z.string().min(1).max(300),
  });
  store.returnPurchaseItem(schema.parse(req.body));
  res.json({ ok: true });
}));

// Customers
app.get('/api/customers', requireAnyPerm('customers', 'pos', 'sales', 'cheques', 'accounting'), (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  res.json(store.listCustomers(search));
});

app.get('/api/customers/by-phone/:phone', requireAnyPerm('customers', 'pos', 'cheques'), (req, res) => {
  const cust = store.findCustomerByPhone(String(req.params.phone));
  if (!cust) {
    res.status(404).json({ error: 'مشتری با این شماره یافت نشد.' });
    return;
  }
  res.json(cust);
});

app.get('/api/customers/:id', requireAnyPerm('customers', 'pos', 'sales', 'cheques'), (req, res) => {
  const profile = store.getCustomerProfile(Number(req.params.id));
  if (!profile) {
    res.status(404).json({ error: 'مشتری یافت نشد.' });
    return;
  }
  res.json(profile);
});

const customerSchema = z.object({
  name: z.string().max(150).optional(),
  shop_name: z.string().max(150).optional(),
  phone: z.string().min(3, 'شمارهٔ تماس معتبر وارد کنید.').max(40),
  address: z.string().max(400).optional(),
  credit_limit: z.number().int().min(0).optional(),
  note: z.string().max(500).optional(),
});

app.post('/api/customers', requireAnyPerm('customers', 'pos'), asyncHandler((req, res) => {
  res.status(201).json(store.createCustomer(customerSchema.parse(req.body)));
}));

app.put('/api/customers/:id', requireAnyPerm('customers', 'pos'), asyncHandler((req, res) => {
  res.json(store.updateCustomer(Number(req.params.id), customerSchema.partial().parse(req.body)));
}));

// Sales
app.get('/api/sales', requireAnyPerm('sales', 'customers', 'cheques', 'accounting', 'pos'), (req, res) => {
  const from = typeof req.query.from === 'string' ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' ? req.query.to : undefined;
  const customerId = req.query.customerId ? Number(req.query.customerId) : undefined;
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  res.json(store.listSales({ from, to, customerId, status, search }));
});

app.get('/api/sales/:id', requireAnyPerm('sales', 'customers', 'pos', 'cheques', 'accounting'), (req, res) => {
  const inv = store.getSale(Number(req.params.id));
  if (!inv) {
    res.status(404).json({ error: 'فاکتور فروش یافت نشد.' });
    return;
  }
  res.json(inv);
});

app.post('/api/sales', requireAnyPerm('pos'), asyncHandler((req, res) => {
  const schema = z.object({
    customer_id: z.number().int().positive().nullable().optional(),
    customer_phone: z.string().max(40).optional(),
    customer_name: z.string().max(150).optional(),
    sale_date: z.string().optional(),
    invoice_discount: z.number().int().min(0).optional(),
    note: z.string().max(500).optional(),
    allow_negative_override: z.boolean().optional(),
    items: z
      .array(
        z.object({
          product_id: z.number().int().positive(),
          batch_id: z.number().int().positive(),
          qty: z.number().int().positive(),
          unit_price: z.number().int().min(0),
          discount_amount: z.number().int().min(0).optional(),
        }),
      )
      .min(1),
    payments: z.array(
      z.object({
        method: z.enum(['cash', 'card', 'cheque']),
        amount: z.number().int().min(0),
        cheque: z
          .object({
            cheque_number: z.string().min(1),
            bank_name: z.string().min(1),
            issue_date: z.string(),
            due_date: z.string().min(1),
            note: z.string().optional(),
          })
          .optional(),
      }),
    ),
  });
  const parsed = schema.parse(req.body);
  // Enforce POS category permissions server-side
  if (req.authUser && !req.authUser.is_admin && req.authUser.allowed_categories.length > 0) {
    for (const item of parsed.items) {
      const prod = store.getProduct(item.product_id);
      if (prod && !req.authUser.allowed_categories.includes(prod.category)) {
        throw new AppError(`شما مجوز فروش کالای «${prod.name}» از دسته‌بندی «${prod.category}» را ندارید.`, 403);
      }
    }
  }
  res.status(201).json(store.createSale(parsed));
}));

app.post('/api/sales/:id/void', requireAnyPerm('sales'), asyncHandler((req, res) => {
  const schema = z.object({ reason: z.string().min(1, 'دلیل ابطال الزامی است.').max(300) });
  res.json(store.voidSale(Number(req.params.id), schema.parse(req.body).reason));
}));

app.post('/api/sales/return-item', requireAnyPerm('sales'), asyncHandler((req, res) => {
  const schema = z.object({
    sale_item_id: z.number().int().positive(),
    qty: z.number().int().positive(),
    reason: z.string().min(1).max(300),
  });
  res.json(store.returnSaleItem(schema.parse(req.body)));
}));

// Cheques
app.get('/api/cheques', requireAnyPerm('cheques', 'dashboard', 'customers', 'suppliers', 'accounting'), (req, res) => {
  const type = req.query.type === 'received' || req.query.type === 'paid' ? req.query.type : undefined;
  const status =
    req.query.status === 'pending' || req.query.status === 'cleared' || req.query.status === 'bounced'
      ? req.query.status
      : undefined;
  const customerId = req.query.customerId ? Number(req.query.customerId) : undefined;
  const supplierId = req.query.supplierId ? Number(req.query.supplierId) : undefined;
  const from = typeof req.query.from === 'string' ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' ? req.query.to : undefined;
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  res.json(store.listCheques({ type, status, customerId, supplierId, from, to, search }));
});

app.post('/api/cheques', requireAnyPerm('cheques'), asyncHandler((req, res) => {
  const schema = z.object({
    type: z.enum(['received', 'paid']),
    customer_id: z.number().int().positive().nullable().optional(),
    supplier_id: z.number().int().positive().nullable().optional(),
    party_name: z.string().max(150).optional(),
    sales_invoice_id: z.number().int().positive().nullable().optional(),
    purchase_invoice_id: z.number().int().positive().nullable().optional(),
    reference_invoice_no: z.string().max(100).optional(),
    amount: z.number().int().positive(),
    cheque_number: z.string().min(1).max(60),
    bank_name: z.string().min(1).max(100),
    issue_date: z.string().optional(),
    due_date: z.string().min(1),
    note: z.string().max(400).optional(),
  });
  res.status(201).json(store.createCheque(schema.parse(req.body)));
}));

app.patch('/api/cheques/:id/status', requireAnyPerm('cheques', 'dashboard'), asyncHandler((req, res) => {
  const schema = z.object({
    status: z.enum(['pending', 'cleared', 'bounced']),
    note: z.string().max(400).optional(),
  });
  const data = schema.parse(req.body);
  res.json(store.updateChequeStatus(Number(req.params.id), data.status, data.note));
}));

// Waste & Stock Movements
app.get('/api/waste', requireAnyPerm('waste', 'expiry', 'accounting'), (req, res) => {
  const from = typeof req.query.from === 'string' ? req.query.from : undefined;
  const to = typeof req.query.to === 'string' ? req.query.to : undefined;
  res.json(store.listWaste({ from, to }));
});

app.post('/api/waste', requireAnyPerm('waste', 'expiry', 'inventory'), asyncHandler((req, res) => {
  const schema = z.object({
    batch_id: z.number().int().positive(),
    qty: z.number().int().positive(),
    reason: z.string().min(1, 'ثبت دلیل ضایعات الزامی است.').max(300),
    waste_date: z.string().optional(),
  });
  res.status(201).json(store.createWaste(schema.parse(req.body)));
}));

app.get('/api/stock-movements', requireAnyPerm('waste', 'inventory', 'expiry'), (req, res) => {
  const batchId = req.query.batchId ? Number(req.query.batchId) : undefined;
  const productId = req.query.productId ? Number(req.query.productId) : undefined;
  const limit = req.query.limit ? Number(req.query.limit) : 150;
  res.json(store.listStockMovements({ batchId, productId, limit }));
});

// Templates
app.get('/api/templates/invoice', (_req, res) => {
  res.json(store.listInvoiceTemplates());
});

app.post('/api/templates/invoice', requireAnyPerm('invoice_templates', 'settings'), asyncHandler((req, res) => {
  const schema = z.object({
    id: z.number().int().positive().optional(),
    name: z.string().min(1).max(150),
    is_default: z.boolean().optional(),
    config: z.any(),
  });
  res.json(store.saveInvoiceTemplate(schema.parse(req.body)));
}));

app.delete('/api/templates/invoice/:id', requireAnyPerm('invoice_templates', 'settings'), asyncHandler((req, res) => {
  store.deleteInvoiceTemplate(Number(req.params.id));
  res.json({ ok: true });
}));

app.get('/api/templates/label', (_req, res) => {
  res.json(store.listLabelTemplates());
});

app.post('/api/templates/label', requireAnyPerm('barcodes', 'settings'), asyncHandler((req, res) => {
  const schema = z.object({
    id: z.number().int().positive().optional(),
    name: z.string().min(1).max(150),
    is_default: z.boolean().optional(),
    config: z.any(),
  });
  res.json(store.saveLabelTemplate(schema.parse(req.body)));
}));

app.delete('/api/templates/label/:id', requireAnyPerm('barcodes', 'settings'), asyncHandler((req, res) => {
  store.deleteLabelTemplate(Number(req.params.id));
  res.json({ ok: true });
}));

// Accounting-Standard Backup & Restore
const BACKUP_TABLES = [
  'settings',
  'users',
  'categories',
  'units',
  'fiscal_years',
  'cash_accounts',
  'account_transfers',
  'expenses',
  'suppliers',
  'products',
  'product_units',
  'purchase_invoices',
  'batches',
  'purchase_items',
  'customers',
  'sales_invoices',
  'sale_items',
  'cheques',
  'payments',
  'stock_movements',
  'waste_records',
  'stocktakes',
  'stocktake_items',
  'invoice_templates',
  'label_templates',
] as const;

const AUTO_BACKUP_DIR = path.join(path.dirname(DB_PATH), 'backups');

function buildManifestPayload(s: StoreDb) {
  const tables: Record<string, any[]> = {};
  for (const tbl of BACKUP_TABLES) {
    tables[tbl] = s.raw.prepare(`SELECT * FROM ${tbl}`).all();
  }
  const canonicalData = JSON.stringify(tables);
  const checksum = crypto.createHash('sha256').update(canonicalData).digest('hex');
  const settings = s.getSettings();
  return {
    checksum,
    manifest: {
      format: 'hesabkala-accounting-archive',
      schema_version: '3.0.0',
      app_name: 'حساب کالا',
      exported_at: new Date().toISOString(),
      store_name: settings.store_name,
      table_counts: s.getTableRowCounts(),
      checksum_sha256: checksum,
      tables,
    },
  };
}

async function runScheduledBackup(note: string): Promise<{ filename: string; format: 'sqlite' | 'manifest-json'; size_bytes: number; checksum_sha256: string }> {
  fs.mkdirSync(AUTO_BACKUP_DIR, { recursive: true });
  const settings = store.getSettings();
  const fmt = settings.auto_backup_format === 'db' ? 'db' : 'json';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

  let filename = '';
  let sizeBytes = 0;
  let checksum = '';
  let logFormat: 'sqlite' | 'manifest-json' = 'manifest-json';

  if (fmt === 'db') {
    filename = `hesabkala-auto-${stamp}.db`;
    const outPath = path.join(AUTO_BACKUP_DIR, filename);
    await store.raw.backup(outPath);
    const buf = fs.readFileSync(outPath);
    sizeBytes = buf.byteLength;
    checksum = crypto.createHash('sha256').update(buf).digest('hex');
    logFormat = 'sqlite';
  } else {
    filename = `hesabkala-auto-${stamp}.json`;
    const outPath = path.join(AUTO_BACKUP_DIR, filename);
    const { manifest, checksum: c } = buildManifestPayload(store);
    const rawJson = JSON.stringify(manifest, null, 2);
    fs.writeFileSync(outPath, rawJson, 'utf8');
    sizeBytes = Buffer.byteLength(rawJson, 'utf8');
    checksum = c;
    logFormat = 'manifest-json';
  }

  store.recordBackupLog({ filename, format: logFormat, size_bytes: sizeBytes, checksum_sha256: checksum, note });
  store.updateSettings({ last_auto_backup_at: new Date().toISOString() });

  // Prune old scheduled backups beyond keep count
  const keep = Math.max(1, settings.auto_backup_keep_count ?? 14);
  const files = fs
    .readdirSync(AUTO_BACKUP_DIR)
    .filter((f) => f.startsWith('hesabkala-auto-') && (f.endsWith('.json') || f.endsWith('.db')))
    .map((f) => ({ name: f, mtime: fs.statSync(path.join(AUTO_BACKUP_DIR, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  for (const old of files.slice(keep)) {
    try {
      fs.unlinkSync(path.join(AUTO_BACKUP_DIR, old.name));
    } catch {
      // ignore
    }
  }
  return { filename, format: logFormat, size_bytes: sizeBytes, checksum_sha256: checksum };
}

app.get('/api/backup/scheduled', requireAnyPerm('settings'), (_req, res) => {
  fs.mkdirSync(AUTO_BACKUP_DIR, { recursive: true });
  const files = fs
    .readdirSync(AUTO_BACKUP_DIR)
    .filter((f) => (f.endsWith('.json') || f.endsWith('.db')) && !f.includes('..'))
    .map((f) => {
      const full = path.join(AUTO_BACKUP_DIR, f);
      const stat = fs.statSync(full);
      const isDb = f.endsWith('.db');
      const buf = fs.readFileSync(full);
      const checksum = crypto.createHash('sha256').update(buf).digest('hex');
      return {
        filename: f,
        format: (isDb ? 'sqlite' : 'manifest-json') as 'sqlite' | 'manifest-json',
        size_bytes: stat.size,
        created_at: stat.mtime.toISOString(),
        checksum_sha256: checksum,
      };
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  res.json(files);
});

app.post('/api/backup/run-now', requireAnyPerm('settings'), asyncHandler(async (req, res) => {
  const result = await runScheduledBackup(`پشتیبان‌گیری دوره‌ای دستی توسط ${req.authUser?.username ?? 'system'}`);
  res.json(result);
}));

app.get('/api/backup/scheduled/:filename', requireAnyPerm('settings'), (req, res) => {
  const safe = path.basename(String(req.params.filename));
  if (!safe.endsWith('.json') && !safe.endsWith('.db')) {
    res.status(400).json({ error: 'نام فایل نامعتبر است.' });
    return;
  }
  const full = path.join(AUTO_BACKUP_DIR, safe);
  if (!fs.existsSync(full)) {
    res.status(404).json({ error: 'فایل یافت نشد.' });
    return;
  }
  res.download(full, safe);
});

app.delete('/api/backup/scheduled/:filename', requireAnyPerm('settings'), (req, res) => {
  const safe = path.basename(String(req.params.filename));
  const full = path.join(AUTO_BACKUP_DIR, safe);
  if (fs.existsSync(full)) fs.unlinkSync(full);
  res.json({ ok: true });
});

app.get('/api/backup/logs', requireAnyPerm('settings'), (_req, res) => {
  res.json(store.listBackupLogs());
});

app.get('/api/backup', requireAnyPerm('settings'), asyncHandler(async (req, res) => {
  const tmpFile = path.join(os.tmpdir(), `store-backup-${Date.now()}.db`);
  try {
    await store.raw.backup(tmpFile);
    const data = await fs.promises.readFile(tmpFile);
    const checksum = crypto.createHash('sha256').update(data).digest('hex');
    const filename = `superpakhsh-backup-${new Date().toISOString().slice(0, 10)}.db`;
    store.recordBackupLog({
      filename,
      format: 'sqlite',
      size_bytes: data.byteLength,
      checksum_sha256: checksum,
      note: `توسط ${req.authUser?.username ?? 'system'}`,
    });
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-Backup-SHA256', checksum);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(data);
  } finally {
    fs.promises.unlink(tmpFile).catch(() => {});
  }
}));

app.get('/api/backup/manifest', requireAnyPerm('settings'), asyncHandler((req, res) => {
  const { manifest, checksum } = buildManifestPayload(store);
  const payload = {
    ...manifest,
    exported_by: req.authUser?.username ?? 'system',
    currency: 'IRR_TOMAN',
    calendar: 'JALALI_DISPLAY_ISO_STORAGE',
  };
  const buf = Buffer.from(JSON.stringify(payload, null, 2), 'utf8');
  const filename = `hesabkala-accounting-${new Date().toISOString().slice(0, 10)}.json`;
  store.recordBackupLog({
    filename,
    format: 'manifest-json',
    size_bytes: buf.byteLength,
    checksum_sha256: checksum,
    note: `بسته استاندارد حسابداری توسط ${req.authUser?.username ?? 'system'}`,
  });
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Backup-SHA256', checksum);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buf);
}));

app.post('/api/restore', requireAnyPerm('settings'), upload.single('backup'), asyncHandler((req, res) => {
  const file = req.file;
  if (!file || !file.buffer || file.buffer.length < 20) {
    throw new AppError('فایل پشتیبان نامعتبر است.');
  }

  const magic = file.buffer.subarray(0, 16).toString('utf8');
  if (magic === 'SQLite format 3\0') {
    // SQLite binary restore
    const tmpVerify = path.join(os.tmpdir(), `store-verify-${Date.now()}.db`);
    try {
      fs.writeFileSync(tmpVerify, file.buffer);
      const checkDb = new Database(tmpVerify, { readonly: true });
      const integrity = checkDb.pragma('integrity_check', { simple: true });
      const hasProducts = checkDb
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='products'")
        .get();
      checkDb.close();
      if (integrity !== 'ok' || !hasProducts) {
        throw new AppError('ساختار فایل پشتیبان SQLite سالم نیست یا سازگار نیست.');
      }

      store.close();
      const dbDir = path.dirname(DB_PATH);
      fs.mkdirSync(dbDir, { recursive: true });
      if (fs.existsSync(DB_PATH)) {
        fs.copyFileSync(DB_PATH, `${DB_PATH}.pre-restore`);
      }
      for (const suffix of ['-wal', '-shm']) {
        const sidecar = `${DB_PATH}${suffix}`;
        if (fs.existsSync(sidecar)) fs.unlinkSync(sidecar);
      }
      fs.writeFileSync(DB_PATH, file.buffer);
      store = createDatabase(DB_PATH, { skipSeed: true });
      res.json({ ok: true, format: 'sqlite', reloginRequired: true });
      return;
    } finally {
      if (fs.existsSync(tmpVerify)) fs.unlinkSync(tmpVerify);
    }
  }

  // Try standard JSON accounting manifest restore
  let parsed: any;
  try {
    parsed = JSON.parse(file.buffer.toString('utf8'));
  } catch {
    throw new AppError('فایل انتخاب‌شده نه دیتابیس معتبر SQLite است و نه آرشیو استاندارد JSON.');
  }

  if (
    (parsed?.format !== 'hesabkala-accounting-archive' && parsed?.format !== 'superpakhsh-accounting-archive') ||
    !parsed?.tables ||
    typeof parsed.tables !== 'object'
  ) {
    throw new AppError('فرمت فایل پشتیبان JSON با استاندارد این نرم‌افزار مطابقت ندارد.');
  }

  // Verify SHA-256 checksum
  const computed = crypto.createHash('sha256').update(JSON.stringify(parsed.tables)).digest('hex');
  if (parsed.checksum_sha256 && parsed.checksum_sha256 !== computed) {
    throw new AppError('کد صحت‌سنجی (SHA-256) فایل پشتیبان نامعتبر است؛ احتمالاً فایل دستکاری یا ناقص شده است.');
  }

  // Atomic restore in transaction
  const rawDb = store.raw;
  rawDb.pragma('foreign_keys = OFF');
  try {
    const tx = rawDb.transaction(() => {
      for (const tbl of [...BACKUP_TABLES].reverse()) {
        rawDb.prepare(`DELETE FROM ${tbl}`).run();
      }
      for (const tbl of BACKUP_TABLES) {
        const rows = Array.isArray(parsed.tables[tbl]) ? parsed.tables[tbl] : [];
        if (rows.length === 0) continue;
        const validCols = new Set(
          (rawDb.prepare(`PRAGMA table_info(${tbl})`).all() as Array<{ name: string }>).map((c) => c.name),
        );
        const firstRowCols = Object.keys(rows[0]).filter((c) => validCols.has(c));
        if (firstRowCols.length === 0) continue;
        const colList = firstRowCols.map((c) => `"${c}"`).join(', ');
        const ph = firstRowCols.map(() => '?').join(', ');
        const stmt = rawDb.prepare(`INSERT INTO ${tbl} (${colList}) VALUES (${ph})`);
        for (const row of rows) {
          stmt.run(...firstRowCols.map((c) => row[c] ?? null));
        }
      }
    });
    tx();
  } finally {
    rawDb.pragma('foreign_keys = ON');
  }
  store.recordBackupLog({
    filename: file.originalname || 'restored-manifest.json',
    format: 'manifest-json',
    size_bytes: file.buffer.byteLength,
    checksum_sha256: computed,
    note: `بازیابی موفق توسط ${req.authUser?.username ?? 'system'}`,
  });
  res.json({ ok: true, format: 'manifest-json', reloginRequired: true });
}));

// Error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: err.issues[0]?.message ?? 'ورودی نامعتبر است.' });
    return;
  }
  console.error('Server error:', err);
  res.status(500).json({ error: 'خطای داخلی سرور رخ داد.' });
});

async function start() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname);
    const publicDir = fs.existsSync(path.join(distDir, 'index.html')) ? distDir : path.resolve(process.cwd(), 'dist');
    app.use(express.static(publicDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(publicDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Periodic automatic backup checker (every 60s)
  const timer = setInterval(() => {
    try {
      const s = store.getSettings();
      if (!s.auto_backup_enabled) return;
      const intervalMs = Math.max(1, s.auto_backup_interval_hours ?? 24) * 3600 * 1000;
      const lastMs = s.last_auto_backup_at ? new Date(s.last_auto_backup_at).getTime() : 0;
      if (Date.now() - lastMs >= intervalMs) {
        runScheduledBackup('پشتیبان‌گیری خودکار دوره‌ای سیستم').catch((err) => {
          console.error('Auto backup error:', err);
        });
      }
    } catch {
      // ignore transient error
    }
  }, 60 * 1000);
  if (typeof timer.unref === 'function') timer.unref();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HesabKala (حساب کالا) server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
