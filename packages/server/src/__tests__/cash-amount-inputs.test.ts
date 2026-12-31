import { describe, expect, it } from 'vitest';
import {
  closeCashSessionInput,
  openCashSessionInput,
  recordCashMovementInput,
} from '../trpc/schemas/cashSessions.js';
import { saveOpeningDraftInput } from '../trpc/schemas/openingBalances.js';
import { createSaleInput } from '../trpc/schemas/sales.js';

describe('cash amount input validation', () => {
  it('accepts finite non-negative opening, closing, and opening-day cash totals', () => {
    expect(openCashSessionInput.safeParse({ openingFloat: 5650.5 }).success).toBe(true);
    expect(closeCashSessionInput.safeParse({ actualCount: 5650.5 }).success).toBe(true);
    expect(
      saveOpeningDraftInput.safeParse({
        sessionId: 'opening-1',
        openingCashAmount: 5650.5,
        lines: [],
      }).success
    ).toBe(true);
  });

  it('rejects negative or non-finite register cash values on the server', () => {
    expect(openCashSessionInput.safeParse({ openingFloat: -1 }).success).toBe(false);
    expect(closeCashSessionInput.safeParse({ actualCount: Number.POSITIVE_INFINITY }).success).toBe(
      false
    );
    expect(
      recordCashMovementInput.safeParse({ type: 'paid_in', amount: -1, note: 'cash top up' })
        .success
    ).toBe(false);
    expect(
      saveOpeningDraftInput.safeParse({ sessionId: 'opening-1', openingCashAmount: -1, lines: [] })
        .success
    ).toBe(false);
    expect(
      createSaleInput.safeParse({
        items: [{ productId: 'product-1', unitId: 'unit-1', quantity: 1, unitPrice: 10 }],
        amountReceived: -1,
      }).success
    ).toBe(false);
  });
});
