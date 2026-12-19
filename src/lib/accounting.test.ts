import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateBatches,
  calculateAvailableCredit,
  calculateInvoiceSummary,
  calculateLineTotals,
  checkChequeCreditAllowance,
  classifyMargin,
  convertToBaseQty,
} from './accounting';
import type { Batch } from '../types';

function makeBatch(partial: Partial<Batch> & { id: number; batch_number: number }): Batch {
  return {
    product_id: 1,
    purchase_invoice_id: null,
    buy_price: 1000,
    sell_price: 1500,
    expiry_date: '2026-12-31',
    initial_qty: 100,
    remaining_qty: 100,
    entry_date: '2026-01-01',
    barcode: `SP000100${partial.batch_number}00`,
    note: '',
    created_at: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

test('unit conversion converts pack and carton into count', () => {
  assert.equal(convertToBaseQty(5, 'count', 6, 12), 5);
  assert.equal(convertToBaseQty(3, 'pack', 6, 12), 18);
  assert.equal(convertToBaseQty(5, 'carton', 6, 12), 60);
});

test('FEFO allocates earliest expiring batch first and splits cleanly', () => {
  const batches = [
    makeBatch({ id: 2, batch_number: 2, remaining_qty: 200, expiry_date: '2027-06-01', sell_price: 2000 }),
    makeBatch({ id: 1, batch_number: 1, remaining_qty: 20, expiry_date: '2027-01-15', sell_price: 1500 }),
  ];
  const res = allocateBatches(batches, 35, 'fefo');
  assert.equal(res.hasMultiplePrices, true);
  assert.equal(res.shortfall, 0);
  assert.equal(res.allocations.length, 2);
  assert.equal(res.allocations[0].batch.id, 1);
  assert.equal(res.allocations[0].qty, 20);
  assert.equal(res.allocations[1].batch.id, 2);
  assert.equal(res.allocations[1].qty, 15);
});

test('profit uses snapshot buy price and subtracts item and invoice discounts', () => {
  const line = calculateLineTotals({ qty: 10, unitPrice: 10000, buyPrice: 7000, discountAmount: 5000 });
  assert.equal(line.gross, 100000);
  assert.equal(line.lineTotal, 95000);
  assert.equal(line.lineCost, 70000);
  assert.equal(line.lineProfit, 25000);

  const inv = calculateInvoiceSummary(
    [{ qty: 10, unitPrice: 10000, buyPrice: 7000, discountAmount: 5000 }],
    10000,
  );
  assert.equal(inv.totalAmount, 85000);
  assert.equal(inv.grossProfit, 15000);
});

test('credit limit rule enforces 100M limit minus 80M pending cheque', () => {
  assert.equal(calculateAvailableCredit(100_000_000, 80_000_000), 20_000_000);
  assert.equal(checkChequeCreditAllowance(100_000_000, 80_000_000, 20_000_000).allowed, true);
  const blocked = checkChequeCreditAllowance(100_000_000, 80_000_000, 30_000_000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.deficit, 10_000_000);
});

test('margin classification respects thresholds', () => {
  assert.equal(classifyMargin(25, 20, 10), 'good');
  assert.equal(classifyMargin(15, 20, 10), 'normal');
  assert.equal(classifyMargin(8, 20, 10), 'weak');
});
