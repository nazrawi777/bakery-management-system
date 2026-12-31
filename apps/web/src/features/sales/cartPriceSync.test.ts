import { describe, expect, it } from 'vitest';
import { syncCartPrices, type LiveSalePrice } from './cartPriceSync';
import type { SaleCartItem } from './saleCart';

const item: SaleCartItem = {
  key: 'product-1:unit-1',
  productId: 'product-1',
  productName: 'Bread',
  productSku: 'BREAD',
  unitId: 'unit-1',
  unitName: 'each',
  unitEquivalence: 1,
  quantity: 1,
  unitPrice: 10,
  discount: 0,
  taxRate: 0,
  availableStock: 4,
  sellByFraction: false,
  fractionStep: null,
  fractionMinimum: null,
  tierPrices: { price: 10, price2: 8, price3: 7 },
  catalogUnitPrice: 10,
  catalogUnitPrice2: 8,
  catalogUnitPrice3: 7,
  isBaseUnit: true,
  priceEdited: false,
};

const live: LiveSalePrice = {
  productId: 'product-1',
  unitId: 'unit-1',
  tierPrices: { price: 12, price2: 9, price3: 8 },
  catalogUnitPrice: 12,
  catalogUnitPrice2: 9,
  catalogUnitPrice3: 8,
  isBaseUnit: true,
  price1: 12,
  price2: 9,
  price3: 8,
};

describe('syncCartPrices', () => {
  it('refreshes the ticket line and its tier snapshot at the active tier', () => {
    const [updated] = syncCartPrices([item], [live], 2);
    expect(updated).toMatchObject({
      unitPrice: 9,
      catalogUnitPrice: 12,
      tierPrices: live.tierPrices,
    });
  });

  it('uses the current site price when the active tier is tier 1', () => {
    const [updated] = syncCartPrices([item], [live], 1);
    expect(updated?.unitPrice).toBe(12);
  });

  it('keeps an explicitly edited line price while refreshing catalog references', () => {
    const edited = { ...item, unitPrice: 6, priceEdited: true };
    const [updated] = syncCartPrices([edited], [live], 1);
    expect(updated?.unitPrice).toBe(6);
    expect(updated?.catalogUnitPrice).toBe(12);
  });

  it('keeps stable line identities when the live snapshot has not changed', () => {
    const stableItem = {
      ...item,
      unitPrice: 12,
      tierPrices: live.tierPrices,
      catalogUnitPrice: 12,
      catalogUnitPrice2: 9,
      catalogUnitPrice3: 8,
    };
    expect(syncCartPrices([stableItem], [live], 1)[0]).toBe(stableItem);
  });
});
