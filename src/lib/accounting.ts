import type { Batch, UnitType } from '../types';

export function convertToBaseQty(
  qty: number,
  unitType: UnitType,
  packMultiplier?: number | null,
  cartonMultiplier?: number | null,
): number {
  const safeQty = Math.max(0, Math.round(qty));
  if (unitType === 'pack') {
    const mult = packMultiplier && packMultiplier > 0 ? packMultiplier : 1;
    return safeQty * mult;
  }
  if (unitType === 'carton') {
    const mult = cartonMultiplier && cartonMultiplier > 0 ? cartonMultiplier : 1;
    return safeQty * mult;
  }
  return safeQty;
}

export function sortBatchesByStrategy<T extends Pick<Batch, 'id' | 'batch_number' | 'expiry_date' | 'entry_date' | 'remaining_qty'>>(
  batches: T[],
  strategy: 'fefo' | 'fifo' | 'lifo' = 'fefo',
): T[] {
  const copy = [...batches];
  copy.sort((a, b) => {
    if (strategy === 'fefo') {
      if (a.expiry_date && b.expiry_date && a.expiry_date !== b.expiry_date) {
        return a.expiry_date.localeCompare(b.expiry_date);
      }
      if (a.expiry_date && !b.expiry_date) return -1;
      if (!a.expiry_date && b.expiry_date) return 1;
      return a.batch_number - b.batch_number;
    }
    if (strategy === 'lifo') {
      if (a.entry_date !== b.entry_date) return b.entry_date.localeCompare(a.entry_date);
      return b.batch_number - a.batch_number;
    }
    // fifo
    if (a.entry_date !== b.entry_date) return a.entry_date.localeCompare(b.entry_date);
    return a.batch_number - b.batch_number;
  });
  return copy;
}

export interface BatchAllocation {
  batch: Batch;
  qty: number;
}

/**
 * Allocates requestedQty across available batches according to strategy.
 * Returns allocated portions and any shortfall.
 */
export function allocateBatches(
  batches: Batch[],
  requestedQty: number,
  strategy: 'fefo' | 'fifo' | 'lifo' = 'fefo',
  preferredBatchId?: number,
): { allocations: BatchAllocation[]; shortfall: number; hasMultiplePrices: boolean } {
  const positive = batches.filter((b) => b.remaining_qty > 0);
  const distinctPrices = new Set(positive.map((b) => b.sell_price));
  const sorted = sortBatchesByStrategy(positive, strategy);

  if (preferredBatchId) {
    const idx = sorted.findIndex((b) => b.id === preferredBatchId);
    if (idx > 0) {
      const [pref] = sorted.splice(idx, 1);
      sorted.unshift(pref);
    }
  }

  let remaining = Math.max(0, Math.round(requestedQty));
  const allocations: BatchAllocation[] = [];

  for (const b of sorted) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, b.remaining_qty);
    if (take > 0) {
      allocations.push({ batch: b, qty: take });
      remaining -= take;
    }
  }

  return {
    allocations,
    shortfall: remaining,
    hasMultiplePrices: distinctPrices.size > 1,
  };
}

export function calculateLineTotals(params: {
  qty: number;
  unitPrice: number;
  buyPrice: number;
  discountAmount: number;
}): { gross: number; lineTotal: number; lineCost: number; lineProfit: number } {
  const qty = Math.max(0, Math.round(params.qty));
  const unitPrice = Math.max(0, Math.round(params.unitPrice));
  const buyPrice = Math.max(0, Math.round(params.buyPrice));
  const gross = qty * unitPrice;
  const discount = Math.min(gross, Math.max(0, Math.round(params.discountAmount)));
  const lineTotal = gross - discount;
  const lineCost = qty * buyPrice;
  const lineProfit = lineTotal - lineCost;
  return { gross, lineTotal, lineCost, lineProfit };
}

export function calculateInvoiceSummary(
  items: Array<{ qty: number; unitPrice: number; buyPrice: number; discountAmount: number }>,
  invoiceDiscount: number,
): {
  subtotal: number;
  itemDiscountTotal: number;
  invoiceDiscount: number;
  totalAmount: number;
  totalCost: number;
  grossProfit: number;
} {
  let subtotal = 0;
  let itemDiscountTotal = 0;
  let totalCost = 0;
  for (const item of items) {
    const line = calculateLineTotals(item);
    subtotal += line.gross;
    itemDiscountTotal += Math.min(line.gross, Math.max(0, Math.round(item.discountAmount)));
    totalCost += line.lineCost;
  }
  const afterItems = Math.max(0, subtotal - itemDiscountTotal);
  const safeInvDiscount = Math.min(afterItems, Math.max(0, Math.round(invoiceDiscount)));
  const totalAmount = afterItems - safeInvDiscount;
  const grossProfit = totalAmount - totalCost;
  return {
    subtotal,
    itemDiscountTotal,
    invoiceDiscount: safeInvDiscount,
    totalAmount,
    totalCost,
    grossProfit,
  };
}

export function calculateAvailableCredit(creditLimit: number, pendingReceivedChequesTotal: number): number {
  return Math.max(0, Math.round(creditLimit) - Math.round(pendingReceivedChequesTotal));
}

export function checkChequeCreditAllowance(
  creditLimit: number,
  pendingReceivedChequesTotal: number,
  requestedChequeAmount: number,
): { allowed: boolean; available: number; deficit: number } {
  const available = calculateAvailableCredit(creditLimit, pendingReceivedChequesTotal);
  const req = Math.max(0, Math.round(requestedChequeAmount));
  if (req <= available) {
    return { allowed: true, available, deficit: 0 };
  }
  return { allowed: false, available, deficit: req - available };
}

export function classifyMargin(
  marginPercent: number,
  goodThreshold = 20,
  weakThreshold = 10,
): 'good' | 'normal' | 'weak' {
  if (marginPercent >= goodThreshold) return 'good';
  if (marginPercent < weakThreshold) return 'weak';
  return 'normal';
}

export function csvCell(value: unknown): string {
  const str = String(value ?? '');
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}
