import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { requireSupabase } from '@/lib/supabase/client';
import type { Database, ProductLatestStorePriceRow, StoreRow } from '@/lib/supabase/types';
import { fromPostgrestError } from '@/lib/supabase/errors';

export const storeKeys = {
  all: ['stores'] as const,
  detail: (id: string) => ['stores', 'detail', id] as const,
  prices: (id: string) => ['stores', 'prices', id] as const,
  forHousehold: (householdId: string) => ['stores', 'household', householdId] as const,
};

export type HouseholdStore = Database['public']['Functions']['household_stores']['Returns'][number];

export function useStore(id: string | null) {
  return useQuery({
    queryKey: storeKeys.detail(id ?? ''),
    enabled: id !== null,
    queryFn: async (): Promise<StoreRow> => {
      const { data, error } = await requireSupabase()
        .from('stores')
        .select('*')
        .eq('id', id!)
        .single();
      if (error) throw fromPostgrestError(error);
      return data;
    },
  });
}

/** Latest price of every product seen at a store, most recent first. */
export function useStorePrices(storeId: string | null, limit = 300) {
  return useQuery({
    queryKey: [...storeKeys.prices(storeId ?? ''), limit],
    enabled: storeId !== null,
    queryFn: async (): Promise<ProductLatestStorePriceRow[]> => {
      const { data, error } = await requireSupabase()
        .from('product_latest_store_prices')
        .select('*')
        .eq('store_id', storeId!)
        .order('observed_at', { ascending: false })
        .limit(limit);
      if (error) throw fromPostgrestError(error);
      return data;
    },
  });
}

/**
 * Sets the display name of a store (blank clears it). The database accepts it from administrators only
 * (`rename_store`, code STORE_RENAME_FORBIDDEN otherwise). Every surface naming stores is refreshed.
 */
export function useRenameStore() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      storeId,
      displayName,
    }: {
      storeId: string;
      displayName: string;
    }): Promise<StoreRow> => {
      const { data, error } = await requireSupabase().rpc('rename_store', {
        p_store_id: storeId,
        p_display_name: displayName,
      });
      if (error) throw fromPostgrestError(error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: storeKeys.all });
      queryClient.invalidateQueries({ queryKey: ['lists'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
    },
  });
}

/** Stores the household bought from, plus stores with shared prices, for the home screen. */
export function useHouseholdStores(householdId: string | null) {
  return useQuery({
    queryKey: storeKeys.forHousehold(householdId ?? ''),
    enabled: householdId !== null,
    queryFn: async (): Promise<HouseholdStore[]> => {
      const { data, error } = await requireSupabase().rpc('household_stores', {
        p_household_id: householdId!,
      });
      if (error) throw fromPostgrestError(error);
      return data;
    },
  });
}
