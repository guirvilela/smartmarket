import type { Database, Json } from './database.types';

type PublicSchema = Database['public'];

export type Tables<Name extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][Name]['Row'];
export type Views<Name extends keyof PublicSchema['Views']> = PublicSchema['Views'][Name]['Row'];

export type ProfileRow = Tables<'profiles'>;
export type HouseholdRow = Tables<'households'>;
export type HouseholdMemberRow = Tables<'household_members'>;
export type StoreRow = Tables<'stores'>;
export type ProductRow = Tables<'products'>;
export type InvoiceRow = Tables<'invoices'>;
export type InvoiceItemRow = Tables<'invoice_items'>;
export type PriceRecordRow = Tables<'price_records'>;
export type ShoppingListRow = Tables<'shopping_lists'>;
export type ShoppingListItemRow = Tables<'shopping_list_items'>;

/**
 * The generator marks every column of this view nullable (Postgres doesn't expose NOT NULL through a
 * `distinct on` + join query); these columns never are in practice, since they come straight from NOT
 * NULL columns in `price_records`/`products`. `store_name`, `store_city`, `store_category`, `store_uf`,
 * `product_image_path` and the package columns are genuinely nullable and keep the generated type.
 */
export type ProductLatestStorePriceRow = Omit<
  Views<'product_latest_store_prices'>,
  | 'product_id'
  | 'store_id'
  | 'observed_at'
  | 'unit'
  | 'unit_price'
  | 'unit_price_source'
  | 'base_unit'
  | 'base_unit_price'
  | 'product_name'
> & {
  product_id: string;
  store_id: string;
  observed_at: string;
  unit: string;
  unit_price: number;
  unit_price_source: string;
  base_unit: string;
  base_unit_price: number;
  product_name: string;
};

/**
 * Mirrors the `invoices_source_check` constraint (see supabase/migrations); the column itself is an
 * untyped `text` in Postgres, so the generated `InvoiceRow['source']` is just `string`.
 */
export type InvoiceSource = 'HTML_MG' | 'HTML_SP' | 'XML' | 'MANUAL';
export type MatchMethod = NonNullable<InvoiceItemRow['match_method']>;

/** Shapes returned by database functions (jsonb), not expressed in the generated types. */
export interface ProductStats {
  product_id: string;
  window_days: number;
  records: number;
  stores: number;
  min_price: number | null;
  max_price: number | null;
  avg_price: number | null;
  last_price: number | null;
  last_store_id: string | null;
  last_observed_at: string | null;
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface HouseholdSummary {
  month_total: number;
  month_invoices: number;
  last_invoice_id: string | null;
  last_invoice_at: string | null;
  last_invoice_total: number | null;
  last_store_id: string | null;
}

export interface ImportInvoiceResult {
  invoice_id: string;
  already_imported: boolean;
}

export type CompareShoppingListRow =
  PublicSchema['Functions']['compare_shopping_list']['Returns'][number];
/** `unit` is nullable in practice: list items may carry no unit and the generator cannot tell. */
export type ListSuggestionRow = Omit<
  PublicSchema['Functions']['suggest_list_products']['Returns'][number],
  'unit'
> & { unit: string | null };

export type { Database, Json };
