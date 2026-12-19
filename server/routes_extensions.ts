import type express from 'express';
import { z } from 'zod';
import type { StoreDb } from './db';
import type { PermissionKey } from '../src/types';

type AsyncHandler = (fn: (req: express.Request, res: express.Response) => Promise<void> | void) => express.RequestHandler;
type RequirePerm = (...perms: PermissionKey[]) => express.RequestHandler;

export function registerExtensionRoutes(
  app: express.Express,
  getStore: () => StoreDb,
  requireAnyPerm: RequirePerm,
  asyncHandler: AsyncHandler,
) {
  // === CATEGORIES MANAGEMENT ===
  app.get('/api/categories/detailed', asyncHandler((req, res) => {
    const includeInactive = req.query.includeInactive !== 'false';
    res.json(getStore().ext.listCategoriesDetailed(includeInactive));
  }));

  app.post('/api/categories', requireAnyPerm('categories', 'inventory', 'purchases'), asyncHandler((req, res) => {
    const data = z
      .object({
        name: z.string().min(1, 'نام دسته‌بندی الزامی است.').max(100),
        code: z.string().max(40).optional(),
        color: z.string().max(20).optional(),
        description: z.string().max(300).optional(),
      })
      .parse(req.body);
    res.status(201).json(getStore().ext.createCategory(data));
  }));

  app.put('/api/categories/:id', requireAnyPerm('categories', 'inventory'), asyncHandler((req, res) => {
    const data = z
      .object({
        name: z.string().min(1).max(100).optional(),
        code: z.string().max(40).optional(),
        color: z.string().max(20).optional(),
        description: z.string().max(300).optional(),
        is_active: z.boolean().optional(),
      })
      .parse(req.body);
    res.json(getStore().ext.updateCategory(Number(req.params.id), data));
  }));

  app.delete('/api/categories/:id', requireAnyPerm('categories', 'inventory'), asyncHandler((req, res) => {
    getStore().ext.deleteCategory(Number(req.params.id));
    res.json({ ok: true });
  }));

  app.post('/api/categories/:id/assign-products', requireAnyPerm('categories', 'inventory'), asyncHandler((req, res) => {
    const data = z
      .object({
        product_ids: z.array(z.number().int().positive()).min(1, 'حداقل یک محصول انتخاب کنید.'),
      })
      .parse(req.body);
    res.json(getStore().ext.assignProductsToCategory(Number(req.params.id), data.product_ids));
  }));

  // === UNITS MANAGEMENT ===
  app.get('/api/units', asyncHandler((req, res) => {
    const includeInactive = req.query.includeInactive !== 'false';
    res.json(getStore().ext.listUnits(includeInactive));
  }));

  app.post('/api/units', requireAnyPerm('units', 'settings', 'inventory', 'purchases'), asyncHandler((req, res) => {
    const data = z
      .object({
        name: z.string().min(1, 'نام واحد الزامی است.').max(60),
        symbol: z.string().max(20).optional(),
        default_multiplier: z.number().int().min(1).max(100000).optional(),
        description: z.string().max(200).optional(),
      })
      .parse(req.body);
    res.status(201).json(getStore().ext.createUnit(data));
  }));

  app.put('/api/units/:id', requireAnyPerm('units', 'settings', 'inventory'), asyncHandler((req, res) => {
    const data = z
      .object({
        name: z.string().min(1).max(60).optional(),
        symbol: z.string().max(20).optional(),
        default_multiplier: z.number().int().min(1).max(100000).optional(),
        description: z.string().max(200).optional(),
        is_active: z.boolean().optional(),
      })
      .parse(req.body);
    res.json(getStore().ext.updateUnit(Number(req.params.id), data));
  }));

  app.delete('/api/units/:id', requireAnyPerm('units', 'settings', 'inventory'), asyncHandler((req, res) => {
    getStore().ext.deleteUnit(Number(req.params.id));
    res.json({ ok: true });
  }));

  // === FISCAL YEARS ===
  app.get('/api/fiscal-years', asyncHandler((_req, res) => {
    res.json(getStore().ext.listFiscalYears());
  }));

  app.get('/api/fiscal-years/active', asyncHandler((_req, res) => {
    res.json(getStore().ext.getActiveFiscalYear());
  }));

  app.post('/api/fiscal-years', requireAnyPerm('fiscal_years', 'accounting', 'settings'), asyncHandler((req, res) => {
    const data = z
      .object({
        title: z.string().min(1, 'عنوان سال مالی الزامی است.').max(120),
        start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'تاریخ شروع نامعتبر است.'),
        end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'تاریخ پایان نامعتبر است.'),
        opening_cash: z.number().int().min(0).optional(),
        opening_inventory_value: z.number().int().min(0).optional(),
        set_active: z.boolean().optional(),
        note: z.string().max(400).optional(),
      })
      .parse(req.body);
    res.status(201).json(getStore().ext.createFiscalYear(data));
  }));

  app.post('/api/fiscal-years/:id/activate', requireAnyPerm('fiscal_years', 'accounting', 'settings'), asyncHandler((req, res) => {
    res.json(getStore().ext.activateFiscalYear(Number(req.params.id)));
  }));

  app.post('/api/fiscal-years/:id/close', requireAnyPerm('fiscal_years', 'accounting', 'settings'), asyncHandler((req, res) => {
    res.json(getStore().ext.closeFiscalYear(Number(req.params.id)));
  }));

  app.post('/api/fiscal-years/:id/reopen', requireAnyPerm('fiscal_years', 'settings'), asyncHandler((req, res) => {
    res.json(getStore().ext.reopenFiscalYear(Number(req.params.id)));
  }));

  // === CASH & BANK ACCOUNTS ===
  app.get('/api/accounts', requireAnyPerm('accounts', 'accounting', 'expenses', 'settings', 'pos'), asyncHandler((_req, res) => {
    res.json(getStore().ext.listAccounts());
  }));

  app.post('/api/accounts', requireAnyPerm('accounts', 'accounting', 'settings'), asyncHandler((req, res) => {
    const data = z
      .object({
        name: z.string().min(1, 'نام حساب الزامی است.').max(120),
        type: z.enum(['cash', 'bank', 'pos']),
        bank_name: z.string().max(80).optional(),
        account_number: z.string().max(80).optional(),
        opening_balance: z.number().int().optional(),
        note: z.string().max(300).optional(),
      })
      .parse(req.body);
    res.status(201).json(getStore().ext.createAccount(data));
  }));

  app.put('/api/accounts/:id', requireAnyPerm('accounts', 'accounting', 'settings'), asyncHandler((req, res) => {
    const data = z
      .object({
        name: z.string().min(1).max(120).optional(),
        type: z.enum(['cash', 'bank', 'pos']).optional(),
        bank_name: z.string().max(80).optional(),
        account_number: z.string().max(80).optional(),
        opening_balance: z.number().int().optional(),
        note: z.string().max(300).optional(),
        is_active: z.boolean().optional(),
      })
      .parse(req.body);
    res.json(getStore().ext.updateAccount(Number(req.params.id), data));
  }));

  app.get('/api/account-transfers', requireAnyPerm('accounts', 'accounting'), asyncHandler((_req, res) => {
    res.json(getStore().ext.listTransfers());
  }));

  app.post('/api/account-transfers', requireAnyPerm('accounts', 'accounting'), asyncHandler((req, res) => {
    const data = z
      .object({
        from_account_id: z.number().int().positive(),
        to_account_id: z.number().int().positive(),
        amount: z.number().int().positive('مبلغ انتقال باید بیشتر از صفر باشد.'),
        transfer_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        note: z.string().max(300).optional(),
      })
      .parse(req.body);
    res.status(201).json(getStore().ext.createTransfer(data));
  }));

  // === EXPENSES & OTHER INCOME ===
  app.get('/api/expenses', requireAnyPerm('expenses', 'accounting', 'dashboard'), asyncHandler((req, res) => {
    res.json(
      getStore().ext.listExpenses({
        type: typeof req.query.type === 'string' ? req.query.type : undefined,
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
      }),
    );
  }));

  app.post('/api/expenses', requireAnyPerm('expenses', 'accounting'), asyncHandler((req, res) => {
    const data = z
      .object({
        type: z.enum(['expense', 'income']),
        category: z.string().min(1).max(80),
        title: z.string().min(1, 'شرح سند الزامی است.').max(180),
        amount: z.number().int().positive('مبلغ باید بیشتر از صفر باشد.'),
        payment_method: z.enum(['cash', 'card', 'bank']).optional(),
        account_id: z.number().int().positive().nullable().optional(),
        expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        note: z.string().max(400).optional(),
      })
      .parse(req.body);
    res.status(201).json(getStore().ext.createExpense(data));
  }));

  app.delete('/api/expenses/:id', requireAnyPerm('expenses', 'accounting'), asyncHandler((req, res) => {
    getStore().ext.deleteExpense(Number(req.params.id));
    res.json({ ok: true });
  }));

  // === STOCKTAKE SESSIONS ===
  app.get('/api/stocktakes', requireAnyPerm('stocktakes', 'inventory', 'waste'), asyncHandler((_req, res) => {
    res.json(getStore().ext.listStocktakes());
  }));

  app.get('/api/stocktakes/:id', requireAnyPerm('stocktakes', 'inventory', 'waste'), asyncHandler((req, res) => {
    res.json(getStore().ext.getStocktake(Number(req.params.id)));
  }));

  app.post('/api/stocktakes', requireAnyPerm('stocktakes', 'inventory'), asyncHandler((req, res) => {
    const data = z
      .object({
        title: z.string().min(1, 'عنوان انبارگردانی الزامی است.').max(150),
        category_filter: z.string().max(100).optional(),
        stocktake_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        note: z.string().max(400).optional(),
      })
      .parse(req.body);
    res.status(201).json(getStore().ext.createStocktake(data));
  }));

  app.put('/api/stocktakes/:id/counts', requireAnyPerm('stocktakes', 'inventory'), asyncHandler((req, res) => {
    const data = z
      .object({
        counts: z.array(
          z.object({
            item_id: z.number().int().positive(),
            counted_qty: z.number().int().min(0),
          }),
        ),
      })
      .parse(req.body);
    res.json(getStore().ext.updateStocktakeCounts(Number(req.params.id), data.counts));
  }));

  app.post('/api/stocktakes/:id/apply', requireAnyPerm('stocktakes', 'inventory'), asyncHandler((req, res) => {
    res.json(getStore().ext.applyStocktake(Number(req.params.id)));
  }));
}
