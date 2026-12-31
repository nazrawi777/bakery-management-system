import type { PriceTier } from '@puntovivo/shared/price-tier';
import type { SaleCartItem } from './saleCart';

export interface LiveSalePrice {
  productId: string;
  unitId: string;
  tierPrices: NonNullable<SaleCartItem['tierPrices']>;
  catalogUnitPrice: number;
  catalogUnitPrice2: number;
  catalogUnitPrice3: number;
  isBaseUnit: boolean;
  price1: number;
  price2: number;
  price3: number;
}

/** Apply current catalog snapshots to an editable ticket without changing cashier overrides. */
export function syncCartPrices(
  items: readonly SaleCartItem[],
  livePrices: readonly LiveSalePrice[],
  tier: PriceTier
): SaleCartItem[] {
  const byLine = new Map(livePrices.map(price => [`${price.productId}:${price.unitId}`, price]));
  return items.map(item => {
    const live = byLine.get(`${item.productId}:${item.unitId}`);
    if (!live) return item;
    const unitPrice =
      item.priceEdited === true
        ? item.unitPrice
        : tier === 1
          ? live.price1
          : tier === 2
            ? live.price2
            : live.price3;
    const catalogPricesMatch =
      item.tierPrices?.price === live.tierPrices.price &&
      item.tierPrices.price2 === live.tierPrices.price2 &&
      item.tierPrices.price3 === live.tierPrices.price3;
    if (
      item.unitPrice === unitPrice &&
      catalogPricesMatch &&
      item.catalogUnitPrice === live.catalogUnitPrice &&
      item.catalogUnitPrice2 === live.catalogUnitPrice2 &&
      item.catalogUnitPrice3 === live.catalogUnitPrice3 &&
      item.isBaseUnit === live.isBaseUnit
    ) {
      return item;
    }
    return {
      ...item,
      unitPrice,
      tierPrices: live.tierPrices,
      catalogUnitPrice: live.catalogUnitPrice,
      catalogUnitPrice2: live.catalogUnitPrice2,
      catalogUnitPrice3: live.catalogUnitPrice3,
      isBaseUnit: live.isBaseUnit,
    };
  });
}
