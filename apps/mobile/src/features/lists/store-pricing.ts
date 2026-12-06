import type { ProductLatestStorePriceRow, ShoppingListItemRow } from '@/lib/supabase/types';

export interface PricedListItem {
  item: ShoppingListItemRow;
  price: ProductLatestStorePriceRow | null;
  /** price × quantity when the store has the product. */
  subtotal: number | null;
}

export interface StoreListPricing {
  items: PricedListItem[];
  covered: number;
  missing: number;
  /** Items without a catalog product cannot be priced anywhere. */
  unlinked: number;
  subtotal: number;
}

/** Joins a shopping list with the latest prices of one store. */
export function priceListAtStore(
  items: readonly ShoppingListItemRow[],
  prices: readonly ProductLatestStorePriceRow[]
): StoreListPricing {
  const byProduct = new Map(prices.map((price) => [price.product_id, price]));
  const priced = items.map<PricedListItem>((item) => {
    const price = item.product_id ? (byProduct.get(item.product_id) ?? null) : null;
    const subtotal = price ? Math.round(price.unit_price * item.quantity * 100) / 100 : null;
    return { item, price, subtotal };
  });
  const covered = priced.filter((entry) => entry.price !== null).length;
  const unlinked = items.filter((item) => item.product_id === null).length;
  return {
    items: priced,
    covered,
    missing: items.length - covered,
    unlinked,
    subtotal: Math.round(priced.reduce((sum, entry) => sum + (entry.subtotal ?? 0), 0) * 100) / 100,
  };
}
