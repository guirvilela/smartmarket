import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { categoryFromCnae } from '@/features/stores/categories';
import { fetchCompanyByCnpj } from '@/lib/brasilapi';
import { requireSupabase } from '@/lib/supabase/client';
import type { Database, Json, ProductLatestStorePriceRow, StoreRow } from '@/lib/supabase/types';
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
        .limit(limit)
        .overrideTypes<ProductLatestStorePriceRow[], { merge: false }>();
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

/**
 * Fills in a store's address and category from BrasilAPI, the first time anyone opens it. The category
 * comes from the CNPJ's CNAE (`categoryFromCnae`); everything else BrasilAPI returns (including partner
 * data, "qsa") is dropped before it reaches `enrich_store` (see docs/adr/0003-supabase-backend.md).
 * Best-effort: resolves with `false` instead of throwing when BrasilAPI has nothing for this CNPJ, so a
 * network hiccup never surfaces as an error to the person just browsing a store.
 */
export function useEnrichStore() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ cnpj }: { cnpj: string }): Promise<boolean> => {
      const company = await fetchCompanyByCnpj(cnpj);
      if (!company) return false;
      const { error } = await requireSupabase().rpc('enrich_store', {
        p_cnpj: cnpj,
        p_data: {
          razao_social: company.razao_social,
          nome_fantasia: company.nome_fantasia,
          descricao_tipo_de_logradouro: company.descricao_tipo_de_logradouro,
          logradouro: company.logradouro,
          numero: company.numero,
          bairro: company.bairro,
          municipio: company.municipio,
          uf: company.uf,
          cep: company.cep,
          category: categoryFromCnae(company.cnae_fiscal),
          cnae_code: company.cnae_fiscal !== null ? String(company.cnae_fiscal) : null,
          cnae_description: company.cnae_fiscal_descricao,
        } satisfies Record<string, Json | undefined>,
      });
      if (error) throw fromPostgrestError(error);
      return true;
    },
    onSuccess: (enriched) => {
      if (enriched) queryClient.invalidateQueries({ queryKey: storeKeys.all });
    },
  });
}
