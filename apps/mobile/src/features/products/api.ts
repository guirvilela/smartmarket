import { useQuery } from '@tanstack/react-query';

import { requireSupabase } from '@/lib/supabase/client';
import type { ProductLatestStorePriceRow, ProductRow, ProductStats } from '@/lib/supabase/types';
import { fromPostgrestError } from '@/lib/supabase/errors';

export const productKeys = {
  all: ['products'] as const,
  detail: (id: string) => ['products', 'detail', id] as const,
  stats: (id: string) => ['products', 'stats', id] as const,
  storePrices: (id: string) => ['products', 'store-prices', id] as const,
  search: (term: string) => ['products', 'search', term] as const,
};

export function useProduct(id: string | null) {
  return useQuery({
    queryKey: productKeys.detail(id ?? ''),
    enabled: id !== null,
    queryFn: async (): Promise<ProductRow> => {
      const { data, error } = await requireSupabase()
        .from('products')
        .select('*')
        .eq('id', id!)
        .single();
      if (error) throw fromPostgrestError(error);
      return data;
    },
  });
}

export function useProductStats(id: string | null, days = 90) {
  return useQuery({
    queryKey: [...productKeys.stats(id ?? ''), days],
    enabled: id !== null,
    queryFn: async (): Promise<ProductStats> => {
      const { data, error } = await requireSupabase().rpc('product_stats', {
        p_product_id: id!,
        p_days: days,
      });
      if (error) throw fromPostgrestError(error);
      return data as unknown as ProductStats;
    },
  });
}

export type StorePrice = ProductLatestStorePriceRow & {
  store_name: string;
  store_city: string | null;
};

export function useProductStorePrices(id: string | null) {
  return useQuery({
    queryKey: productKeys.storePrices(id ?? ''),
    enabled: id !== null,
    queryFn: async (): Promise<StorePrice[]> => {
      const { data, error } = await requireSupabase()
        .from('product_latest_store_prices')
        .select('*')
        .eq('product_id', id!)
        .order('unit_price', { ascending: true })
        .overrideTypes<StorePrice[], { merge: false }>();
      if (error) throw fromPostgrestError(error);
      return data;
    },
  });
}

/** Catalog search for the shopping list screen; matches accent-free upper-case names. */
export function useProductSearch(term: string) {
  const normalized = term
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  return useQuery({
    queryKey: productKeys.search(normalized),
    enabled: normalized.length >= 2,
    queryFn: async (): Promise<ProductRow[]> => {
      const { data, error } = await requireSupabase()
        .from('products')
        .select('*')
        .ilike('normalized_name', `%${normalized.replace(/[%_]/g, ' ')}%`)
        .order('name')
        .limit(12);
      if (error) throw fromPostgrestError(error);
      return data;
    },
  });
}
