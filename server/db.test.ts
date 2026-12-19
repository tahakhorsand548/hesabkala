import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from './db';

test('Product A multi-batch inventory groups into 1 row with exact remaining total (20 + 200 = 220)', () => {
  const store = createDatabase(':memory:', { skipSeed: true });
  try {
    const p = store.createProduct({ name: 'محصول A', carton_multiplier: 10 });
    store.createPurchase({
      items: [{ product_id: p.id, qty: 100, buy_price: 50000, sell_price: 70000, expiry_date: '2027-01-10' }],
    });
    const b1 = store.listAllBatches({ productId: p.id })[0];
    store.createSale({
      items: [{ product_id: p.id, batch_id: b1.id, qty: 80, unit_price: 70000 }],
      payments: [{ method: 'cash', amount: 80 * 70000 }],
    });
    store.createPurchase({
      items: [{ product_id: p.id, qty: 200, buy_price: 60000, sell_price: 85000, expiry_date: '2027-08-01' }],
    });

    const products = store.listProducts();
    assert.equal(products.length, 1);
    assert.equal(products[0].total_qty, 220);
    assert.equal(products[0].batches.length, 2);
    assert.equal(products[0].has_multiple_prices, true);
  } finally {
    store.close();
  }
});

test('Customer cheque credit limit blocks 30M when 80M of 100M is pending, allows after cleared', () => {
  const store = createDatabase(':memory:', { skipSeed: true });
  try {
    const p = store.createProduct({ name: 'برنج عمده' });
    store.createPurchase({
      items: [{ product_id: p.id, qty: 500, buy_price: 400000, sell_price: 500000 }],
    });
    const batch = store.listAllBatches({ productId: p.id })[0];
    const cust = store.createCustomer({ name: 'مشتری تست', phone: '09120000001', credit_limit: 100_000_000 });

    const pendingCh = store.createCheque({
      type: 'received',
      customer_id: cust.id,
      amount: 80_000_000,
      cheque_number: '111',
      bank_name: 'ملی',
      due_date: '2027-02-01',
    });

    const sale20 = store.createSale({
      customer_id: cust.id,
      items: [{ product_id: p.id, batch_id: batch.id, qty: 40, unit_price: 500_000 }],
      payments: [
        {
          method: 'cheque',
          amount: 20_000_000,
          cheque: { cheque_number: '222', bank_name: 'ملت', issue_date: '2026-12-19', due_date: '2027-02-15' },
        },
      ],
    });
    assert.equal(sale20.total_amount, 20_000_000);

    const sale20Cheques = store.listCheques({ customerId: cust.id }).filter((c) => c.cheque_number === '222');
    store.updateChequeStatus(sale20Cheques[0].id, 'cleared');

    assert.throws(() => {
      store.createSale({
        customer_id: cust.id,
        items: [{ product_id: p.id, batch_id: batch.id, qty: 60, unit_price: 500_000 }],
        payments: [
          {
            method: 'cheque',
            amount: 30_000_000,
            cheque: { cheque_number: '333', bank_name: 'ملت', issue_date: '2026-12-19', due_date: '2027-02-20' },
          },
        ],
      });
    }, /سقف اعتبار/);

    store.updateChequeStatus(pendingCh.id, 'cleared');
    const sale30 = store.createSale({
      customer_id: cust.id,
      items: [{ product_id: p.id, batch_id: batch.id, qty: 60, unit_price: 500_000 }],
      payments: [
        {
          method: 'cheque',
          amount: 30_000_000,
          cheque: { cheque_number: '444', bank_name: 'ملت', issue_date: '2026-12-19', due_date: '2027-02-25' },
        },
      ],
    });
    assert.equal(sale30.total_amount, 30_000_000);
  } finally {
    store.close();
  }
});

test('Manual price override keeps snapshot profit based on batch buy price and waste impacts net profit', () => {
  const store = createDatabase(':memory:', { skipSeed: true });
  try {
    const p = store.createProduct({ name: 'روغن' });
    store.createPurchase({
      items: [{ product_id: p.id, qty: 20, buy_price: 70000, sell_price: 90000, expiry_date: '2027-03-01' }],
    });
    const b = store.listAllBatches({ productId: p.id })[0];

    const sale = store.createSale({
      items: [{ product_id: p.id, batch_id: b.id, qty: 5, unit_price: 100000 }],
      payments: [{ method: 'cash', amount: 500000 }],
    });
    assert.equal(sale.gross_profit, 150000);

    store.createPurchase({
      items: [{ product_id: p.id, qty: 10, buy_price: 80000, sell_price: 110000, apply_price_to_all: true }],
    });
    const updatedB1 = store.listAllBatches({ productId: p.id }).find((x) => x.id === b.id)!;
    assert.equal(updatedB1.sell_price, 110000);

    store.createWaste({ batch_id: b.id, qty: 2, reason: 'آسیب‌دیده' });

    const dash = store.getDashboard();
    assert.equal(dash.summary.gross_profit, 150000);
    assert.equal(dash.summary.total_waste_loss, 140000);
    assert.equal(dash.summary.net_profit, 10000);
  } finally {
    store.close();
  }
});

test('Payment mismatch (partial/credit sale) is rejected', () => {
  const store = createDatabase(':memory:', { skipSeed: true });
  try {
    const p = store.createProduct({ name: 'شکر' });
    store.createPurchase({ items: [{ product_id: p.id, qty: 10, buy_price: 30000, sell_price: 40000 }] });
    const b = store.listAllBatches({ productId: p.id })[0];
    assert.throws(() => {
      store.createSale({
        items: [{ product_id: p.id, batch_id: b.id, qty: 5, unit_price: 40000 }],
        payments: [{ method: 'cash', amount: 100000 }],
      });
    }, /نسیه/);
  } finally {
    store.close();
  }
});

test('Barcode scan finds exact batch and voiding invoice restores batch stock', () => {
  const store = createDatabase(':memory:', { skipSeed: true });
  try {
    const p = store.createProduct({ name: 'چای' });
    store.createPurchase({ items: [{ product_id: p.id, qty: 10, buy_price: 100000, sell_price: 130000 }] });
    const b = store.listAllBatches({ productId: p.id })[0];
    const found = store.findBatchByBarcode(b.barcode);
    assert.equal(found?.id, b.id);

    const sale = store.createSale({
      items: [{ product_id: p.id, batch_id: b.id, qty: 4, unit_price: 130000 }],
      payments: [{ method: 'card', amount: 520000 }],
    });
    assert.equal(store.findBatchByBarcode(b.barcode)?.remaining_qty, 6);

    store.voidSale(sale.id, 'انصراف مشتری');
    assert.equal(store.findBatchByBarcode(b.barcode)?.remaining_qty, 10);
  } finally {
    store.close();
  }
});

test('Default admin/admin login, granular user permissions, and category restriction work', () => {
  const store = createDatabase(':memory:', { skipSeed: true });
  try {
    const auth = store.authenticateUser('admin', 'admin');
    assert.ok(auth);
    assert.equal(auth.user.is_admin, true);
    assert.equal(store.getUserByToken(auth.token)?.username, 'admin');
    assert.equal(store.authenticateUser('admin', 'wrong'), null);

    store.createProduct({ name: 'نوشابه', category: 'نوشیدنی' });
    store.createProduct({ name: 'پنیر', category: 'لبنیات' });

    const cashier = store.createUser({
      username: 'cashier1',
      password: 'secret',
      full_name: 'صندوق‌دار اول',
      permissions: ['pos'],
      allowed_categories: ['نوشیدنی'],
    });
    assert.deepEqual(cashier.permissions, ['pos']);
    assert.deepEqual(cashier.allowed_categories, ['نوشیدنی']);

    const filtered = store.listProducts({ allowedCategories: cashier.allowed_categories });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].name, 'نوشابه');

    store.logoutToken(auth.token);
    assert.equal(store.getUserByToken(auth.token), null);
  } finally {
    store.close();
  }
});

test('Suppliers credit limit, unique random invoice numbers, search filters, and backup logs work', () => {
  const store = createDatabase(':memory:', { skipSeed: true });
  try {
    const sup = store.createSupplier({ name: 'پخش گلستان', phone: '02188001122', credit_limit: 50_000_000 });
    const p1 = store.createProduct({ name: 'چای ارل‌گری', category: 'نوشیدنی', min_stock: 15 });
    const po = store.createPurchase({
      supplier_id: sup.id,
      items: [{ product_id: p1.id, qty: 20, buy_price: 100000, sell_price: 135000 }],
    });
    assert.match(po.invoice_number, /^PO-/);

    store.createCheque({
      type: 'paid',
      supplier_id: sup.id,
      purchase_invoice_id: po.id,
      reference_invoice_no: po.invoice_number,
      amount: 10_000_000,
      cheque_number: '998877',
      bank_name: 'سامان',
      due_date: '2027-01-20',
    });

    const hydratedSup = store.getSupplier(sup.id)!;
    assert.equal(hydratedSup.pending_cheques_total, 10_000_000);
    assert.equal(hydratedSup.available_credit, 40_000_000);

    // Search purchases by product name and invoice number
    assert.equal(store.listPurchases({ search: 'ارل‌گری' }).length, 1);
    assert.equal(store.listPurchases({ search: po.invoice_number }).length, 1);
    assert.equal(store.listPurchases({ search: 'ناموجود' }).length, 0);

    // Anonymous sales get unique random invoice numbers
    const b1 = store.listAllBatches({ productId: p1.id })[0];
    const s1 = store.createSale({
      items: [{ product_id: p1.id, batch_id: b1.id, qty: 2, unit_price: 135000 }],
      payments: [{ method: 'cash', amount: 270000 }],
    });
    const s2 = store.createSale({
      items: [{ product_id: p1.id, batch_id: b1.id, qty: 1, unit_price: 135000 }],
      payments: [{ method: 'card', amount: 135000 }],
    });
    assert.notEqual(s1.invoice_number, s2.invoice_number);
    assert.match(s1.invoice_number, /^INV-/);
    assert.equal(store.listSales({ search: 'ارل‌گری' }).length, 2);
    assert.equal(store.listSales({ search: s1.invoice_number }).length, 1);

    // Cheques search by reference invoice number & cheque number
    assert.equal(store.listCheques({ search: po.invoice_number }).length, 1);
    assert.equal(store.listCheques({ search: '998877' }).length, 1);

    // Backup logs & dashboard product profits clarity
    store.recordBackupLog({
      filename: 'test.json',
      format: 'manifest-json',
      size_bytes: 1234,
      checksum_sha256: 'abc123',
    });
    assert.equal(store.listBackupLogs().length, 1);
    const dash = store.getDashboard();
    assert.ok(dash.product_profits.length > 0);
    assert.equal(dash.product_profits[0].avg_sell_price, 135000);
    assert.equal(dash.product_profits[0].avg_buy_price, 100000);
    assert.equal(dash.product_profits[0].profit_per_unit, 35000);
  } finally {
    store.close();
  }
});

test('Turn 3 ERP extensions: categories, units, fiscal years, expenses in P&L, accounts & transfers, stocktakes', () => {
  const store = createDatabase(':memory:', { skipSeed: true });
  try {
    // 1. Categories CRUD & assign products
    const cat = store.ext.createCategory({ name: 'شوینده و بهداشتی', code: 'DET-01' });
    const p1 = store.createProduct({ name: 'مایع ظرفشویی', category: 'عمومی', min_stock: 5 });
    const assigned = store.ext.assignProductsToCategory(cat.id, [p1.id]);
    assert.equal(assigned.updated, 1);
    assert.equal(store.getProduct(p1.id)!.category, 'شوینده و بهداشتی');

    // 2. Units CRUD (seeded defaults + custom unit)
    const defaultUnits = store.ext.listUnits();
    assert.ok(defaultUnits.length >= 10);
    const sack = store.ext.createUnit({ name: 'گونی ۲۵ کیلویی', symbol: 'گونی', default_multiplier: 25 });
    assert.equal(sack.default_multiplier, 25);

    // 3. Fiscal Years create / activate / close / reopen
    const fy = store.ext.createFiscalYear({
      title: 'سال مالی ۱۴۰۵',
      start_date: '2026-03-21',
      end_date: '2027-03-20',
      opening_cash: 50_000_000,
      set_active: true,
    });
    assert.equal(store.ext.getActiveFiscalYear()?.id, fy.id);
    const closedFy = store.ext.closeFiscalYear(fy.id);
    assert.equal(closedFy.is_closed, 1);
    const reopenedFy = store.ext.reopenFiscalYear(fy.id);
    assert.equal(reopenedFy.is_closed, 0);

    // 4. Accounts, transfer, and expenses affecting P&L net_profit
    const acc1 = store.ext.createAccount({ name: 'صندوق اصلی', type: 'cash', opening_balance: 1_000_000 });
    const acc2 = store.ext.createAccount({ name: 'بانک ملی', type: 'bank', opening_balance: 2_000_000 });
    store.ext.createTransfer({ from_account_id: acc1.id, to_account_id: acc2.id, amount: 300_000 });
    const afterTransfer = store.ext.listAccounts();
    assert.equal(afterTransfer.find((a) => a.id === acc1.id)!.current_balance, 700_000);
    assert.equal(afterTransfer.find((a) => a.id === acc2.id)!.current_balance, 2_300_000);

    // Seed a purchase & sale so gross profit > 0
    store.createPurchase({
      items: [{ product_id: p1.id, qty: 10, buy_price: 50_000, sell_price: 80_000 }],
    });
    const batch = store.listAllBatches({ productId: p1.id })[0];
    const sale = store.createSale({
      items: [{ product_id: p1.id, batch_id: batch.id, qty: 4, unit_price: 80_000 }],
      payments: [{ method: 'cash', amount: 320_000 }],
    });
    // Gross profit = 4 * (80_000 - 50_000) = 120_000
    store.ext.createExpense({
      type: 'expense',
      category: 'اجاره',
      title: 'قبض برق',
      amount: 50_000,
      account_id: acc1.id,
      expense_date: sale.sale_date,
    });
    store.ext.createExpense({
      type: 'income',
      category: 'سایر',
      title: 'فروش کارتن خالی',
      amount: 10_000,
      account_id: acc1.id,
      expense_date: sale.sale_date,
    });
    const dash = store.getDashboard(sale.sale_date, sale.sale_date);
    assert.equal(dash.summary.gross_profit, 120_000);
    assert.equal(dash.summary.total_expenses, 50_000);
    assert.equal(dash.summary.total_other_income, 10_000);
    assert.equal(dash.summary.net_profit, 80_000);

    // 5. Stocktake session create -> count -> atomic apply
    const st = store.ext.createStocktake({ title: 'انبارگردانی تستی', category_filter: 'شوینده و بهداشتی' });
    assert.equal(st.items!.length, 1);
    assert.equal(st.items![0].system_qty, 6);
    store.ext.updateStocktakeCounts(st.id, [{ item_id: st.items![0].id, counted_qty: 4 }]);
    const applied = store.ext.applyStocktake(st.id);
    assert.equal(applied.status, 'applied');
    assert.equal(applied.total_discrepancy_value, -100_000);
    assert.equal(store.listAllBatches({ productId: p1.id })[0].remaining_qty, 4);
  } finally {
    store.close();
  }
});

