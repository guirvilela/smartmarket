import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuthSession } from '@/features/auth/auth-session';
import type { Visibility } from '@/features/visibility';
import { requireSupabase } from '@/lib/supabase/client';
import type {
  CompareShoppingListRow,
  ListSuggestionRow,
  ShoppingListItemRow,
  ShoppingListRow,
} from '@/lib/supabase/types';
import { fromPostgrestError } from '@/lib/supabase/errors';

export const listKeys = {
  all: ['lists'] as const,
  byHousehold: (householdId: string) => ['lists', 'household', householdId] as const,
  detail: (listId: string) => ['lists', 'detail', listId] as const,
  compare: (listId: string) => ['lists', 'compare', listId] as const,
  suggestions: (listId: string) => ['lists', 'suggestions', listId] as const,
};

export type ShoppingListWithCount = ShoppingListRow & { shopping_list_items: { count: number }[] };

export function useShoppingLists(householdId: string | null) {
  return useQuery({
    queryKey: listKeys.byHousehold(householdId ?? ''),
    enabled: householdId !== null,
    queryFn: async (): Promise<ShoppingListWithCount[]> => {
      const { data, error } = await requireSupabase()
        .from('shopping_lists')
        .select('*, shopping_list_items(count)')
        .eq('household_id', householdId!)
        .is('archived_at', null)
        .order('created_at', { ascending: false })
        .overrideTypes<ShoppingListWithCount[], { merge: false }>();
      if (error) throw fromPostgrestError(error);
      return data;
    },
  });
}

export type ShoppingListDetail = ShoppingListRow & { shopping_list_items: ShoppingListItemRow[] };

export function useShoppingList(listId: string | null) {
  return useQuery({
    queryKey: listKeys.detail(listId ?? ''),
    enabled: listId !== null,
    queryFn: async (): Promise<ShoppingListDetail> => {
      const { data, error } = await requireSupabase()
        .from('shopping_lists')
        .select('*, shopping_list_items(*)')
        .eq('id', listId!)
        .order('position', { referencedTable: 'shopping_list_items', ascending: true })
        .order('created_at', { referencedTable: 'shopping_list_items', ascending: true })
        .single()
        .overrideTypes<ShoppingListDetail, { merge: false }>();
      if (error) throw fromPostgrestError(error);
      return data;
    },
  });
}

/**
 * Creates a list. A plain string keeps the old call sites (family list); an object also chooses who
 * sees it: FAMILY (everyone in the household) or PERSONAL (only its creator).
 */
export function useCreateShoppingList(householdId: string | null) {
  const queryClient = useQueryClient();
  const { user } = useAuthSession();
  return useMutation({
    mutationFn: async (
      input: string | { name: string; visibility?: Visibility }
    ): Promise<ShoppingListRow> => {
      if (!householdId || !user) throw new Error('Nenhuma família selecionada.');
      const name = typeof input === 'string' ? input : input.name;
      const visibility = typeof input === 'string' ? 'FAMILY' : (input.visibility ?? 'FAMILY');
      const { data, error } = await requireSupabase()
        .from('shopping_lists')
        .insert({ household_id: householdId, name: name.trim(), created_by: user.id, visibility })
        .select('*')
        .single();
      if (error) throw fromPostgrestError(error);
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKeys.all }),
  });
}

export function useAddListItem(listId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      description: string;
      productId: string | null;
      quantity: number;
      unit?: string | null;
    }) => {
      const { error } = await requireSupabase()
        .from('shopping_list_items')
        .insert({
          list_id: listId,
          description: input.description.trim(),
          product_id: input.productId,
          quantity: input.quantity,
          unit: input.unit ?? null,
        });
      if (error) throw fromPostgrestError(error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: listKeys.detail(listId) });
      queryClient.invalidateQueries({ queryKey: listKeys.compare(listId) });
      queryClient.invalidateQueries({ queryKey: listKeys.suggestions(listId) });
      queryClient.invalidateQueries({ queryKey: listKeys.all });
    },
  });
}

/** Deletes a list and, through the database cascade, its items. Members of the household only (RLS). */
export function useDeleteShoppingList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (listId: string) => {
      const { error } = await requireSupabase().from('shopping_lists').delete().eq('id', listId);
      if (error) throw fromPostgrestError(error);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKeys.all }),
  });
}

/**
 * Adds a product to whichever list the caller picks (the store screen offers a list picker). If the
 * product is already there, its quantity grows instead of creating a duplicate row.
 */
export function useAddProductToList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      listId: string;
      productId: string;
      description: string;
      quantity?: number;
      unit?: string | null;
      /** Existing row for this product in the list, when known; its quantity is incremented. */
      existing?: Pick<ShoppingListItemRow, 'id' | 'quantity'> | null;
    }) => {
      const client = requireSupabase();
      const quantity = input.quantity ?? 1;
      if (input.existing) {
        const { error } = await client
          .from('shopping_list_items')
          .update({ quantity: input.existing.quantity + quantity })
          .eq('id', input.existing.id);
        if (error) throw fromPostgrestError(error);
        return;
      }
      const { error } = await client.from('shopping_list_items').insert({
        list_id: input.listId,
        description: input.description.trim(),
        product_id: input.productId,
        quantity,
        unit: input.unit ?? null,
      });
      if (error) throw fromPostgrestError(error);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKeys.all }),
  });
}

/** Rows of the household's lists that hold a given product (for "já na lista" hints and increments). */
export function useListItemsForProduct(productId: string | null) {
  return useQuery({
    queryKey: [...listKeys.all, 'product', productId ?? ''],
    enabled: productId !== null,
    queryFn: async (): Promise<Pick<ShoppingListItemRow, 'id' | 'list_id' | 'quantity'>[]> => {
      const { data, error } = await requireSupabase()
        .from('shopping_list_items')
        .select('id, list_id, quantity')
        .eq('product_id', productId!);
      if (error) throw fromPostgrestError(error);
      return data;
    },
  });
}

export function useUpdateListItemQuantity(listId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, quantity }: { id: string; quantity: number }) => {
      if (!(quantity > 0)) throw new Error('A quantidade precisa ser maior que zero.');
      const { error } = await requireSupabase()
        .from('shopping_list_items')
        .update({ quantity })
        .eq('id', id);
      if (error) throw fromPostgrestError(error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: listKeys.detail(listId) });
      queryClient.invalidateQueries({ queryKey: listKeys.compare(listId) });
    },
  });
}

export function useToggleListItem(listId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, checked }: { id: string; checked: boolean }) => {
      const { error } = await requireSupabase()
        .from('shopping_list_items')
        .update({ checked })
        .eq('id', id);
      if (error) throw fromPostgrestError(error);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKeys.detail(listId) }),
  });
}

export function useRemoveListItem(listId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await requireSupabase().from('shopping_list_items').delete().eq('id', id);
      if (error) throw fromPostgrestError(error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: listKeys.detail(listId) });
      queryClient.invalidateQueries({ queryKey: listKeys.compare(listId) });
      queryClient.invalidateQueries({ queryKey: listKeys.suggestions(listId) });
      queryClient.invalidateQueries({ queryKey: listKeys.all });
    },
  });
}

/**
 * Products to offer as one-tap additions: what the household keeps in its other lists and what it has
 * bought, minus what this list already has. Ranked by the database (`suggest_list_products`).
 */
export function useListSuggestions(listId: string | null, limit = 12) {
  return useQuery({
    queryKey: [...listKeys.suggestions(listId ?? ''), limit],
    enabled: listId !== null,
    queryFn: async (): Promise<ListSuggestionRow[]> => {
      const { data, error } = await requireSupabase().rpc('suggest_list_products', {
        p_list_id: listId!,
        p_limit: limit,
      });
      if (error) throw fromPostgrestError(error);
      return data as ListSuggestionRow[];
    },
  });
}

export function useCompareShoppingList(listId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: listKeys.compare(listId ?? ''),
    enabled: listId !== null && enabled,
    queryFn: async (): Promise<CompareShoppingListRow[]> => {
      const { data, error } = await requireSupabase().rpc('compare_shopping_list', {
        p_list_id: listId!,
        p_days: 90,
      });
      if (error) throw fromPostgrestError(error);
      return data as CompareShoppingListRow[];
    },
  });
}
