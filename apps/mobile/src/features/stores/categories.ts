/**
 * Establishment categories the app recognizes, matching the `stores.category` check constraint
 * (see supabase/migrations/20261215110000_store_categories.sql). Nullable in the database: a store
 * keeps working with no category until something enriches it.
 */
export type StoreCategory =
  | 'SUPERMARKET'
  | 'PHARMACY'
  | 'BAKERY'
  | 'GROCERY'
  | 'CONVENIENCE'
  | 'OTHER';

export const STORE_CATEGORIES: readonly StoreCategory[] = [
  'SUPERMARKET',
  'PHARMACY',
  'BAKERY',
  'GROCERY',
  'CONVENIENCE',
  'OTHER',
];

export const STORE_CATEGORY_LABELS: Record<StoreCategory, string> = {
  SUPERMARKET: 'Supermercado',
  PHARMACY: 'Farmácia',
  BAKERY: 'Padaria',
  GROCERY: 'Mercearia',
  CONVENIENCE: 'Conveniência',
  OTHER: 'Estabelecimento',
};

/**
 * CNAE "grupo" (first 4 digits of the subclass, e.g. "4711" of "4711-3/02") to category, for the
 * divisions 47xx (varejo) that show up on NFC-e receipts. Anything else — or no CNAE at all — falls back
 * to OTHER; extend this table as new establishment types show up instead of guessing from the name.
 */
const CNAE_GROUP_CATEGORIES: Record<string, StoreCategory> = {
  '4711': 'SUPERMARKET', // hiper/supermercados
  '4712': 'CONVENIENCE', // minimercados, mercearias e armazéns
  '4721': 'BAKERY', // padaria, confeitaria, laticínios e frios, doces
  '4722': 'GROCERY', // açougue, peixaria
  '4729': 'GROCERY', // demais produtos alimentícios
  '4771': 'PHARMACY', // produtos farmacêuticos (com ou sem manipulação), veterinários
};

/** Maps a CNAE code (e.g. "4711-3/02", "47113", 4711302) to one of the app's fixed categories. */
export function categoryFromCnae(cnae: string | number | null | undefined): StoreCategory {
  const digits = String(cnae ?? '').replace(/\D/g, '');
  return CNAE_GROUP_CATEGORIES[digits.slice(0, 4)] ?? 'OTHER';
}

/**
 * Label for `stores.category` (plain `text` in Postgres, not a narrower type at the generated-types
 * level). Falls back to "Estabelecimento" for `null` (not yet enriched) or any unrecognized value.
 */
export function storeCategoryLabel(category: string | null | undefined): string {
  return category != null && isStoreCategory(category)
    ? STORE_CATEGORY_LABELS[category]
    : STORE_CATEGORY_LABELS.OTHER;
}

function isStoreCategory(value: string): value is StoreCategory {
  return (STORE_CATEGORIES as readonly string[]).includes(value);
}
