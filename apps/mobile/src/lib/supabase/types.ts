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
export type ProductLatestStorePriceRow = Views<'product_latest_store_prices'>;

export type InvoiceSource = InvoiceRow['source'];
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
