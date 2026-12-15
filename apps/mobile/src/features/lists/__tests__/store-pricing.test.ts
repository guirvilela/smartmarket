import { priceListAtStore } from '@/features/lists/store-pricing';
import type { ProductLatestStorePriceRow, ShoppingListItemRow } from '@/lib/supabase/types';

function item(id: string, product_id: string | null, quantity: number): ShoppingListItemRow {
  return {
    id,
    list_id: 'l1',
    product_id,
    description: id,
    quantity,
    unit: null,
    checked: false,
    position: 0,
    created_at: '2026-12-06T00:00:00Z',
  };
}

function price(product_id: string, unit_price: number): ProductLatestStorePriceRow {
  return {
    product_id,
    store_id: 's1',
    store_name: 'Alvorada',
    store_city: 'Varginha',
    observed_at: '2026-12-05T00:00:00Z',
    unit: 'UN',
    unit_price,
    unit_price_source: 'DERIVED',
    base_unit: 'UN',
    base_unit_price: unit_price,
    product_name: product_id.toUpperCase(),
    product_package_quantity: null,
    product_package_unit: null,
    product_image_path: null,
    store_uf: null,
    store_category: null,
  };
}

describe('priceListAtStore', () => {
  it('prices covered items, counts missing and unlinked ones', () => {
    const result = priceListAtStore(
      [
        item('arroz', 'p-arroz', 2),
        item('leite', 'p-leite', 6),
        item('cafe', 'p-cafe', 1),
        item('pão', null, 1),
      ],
      [price('p-arroz', 32.9), price('p-leite', 4.9)]
    );

    expect(result.covered).toBe(2);
    expect(result.missing).toBe(2);
    expect(result.unlinked).toBe(1);
    expect(result.subtotal).toBe(95.2);
    expect(result.items[0]?.subtotal).toBe(65.8);
    expect(result.items[2]?.price).toBeNull();
    expect(result.items[3]?.price).toBeNull();
  });

  it('handles an empty list', () => {
    expect(priceListAtStore([], [price('p', 1)])).toEqual({
      items: [],
      covered: 0,
      missing: 0,
      unlinked: 0,
      subtotal: 0,
    });
  });
});
