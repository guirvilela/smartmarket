import { formatCnpj, titleCase } from '@/lib/format';

/** The subset of a store row these helpers read; RPC rows and joined selections also satisfy it. */
export interface StoreNameSource {
  display_name?: string | null;
  trade_name?: string | null;
  legal_name?: string | null;
}

export interface StoreAddressSource {
  street?: string | null;
  number?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  uf?: string | null;
}

/**
 * Name shown for a store: the administrator's display name as typed ("Supermercado Alvorada"), else the
 * trade name or the legal name from the receipt, which come upper-cased and are title-cased for display.
 */
export function storeDisplayName(store: StoreNameSource | null | undefined): string {
  if (!store) return 'Supermercado';
  if (store.display_name && store.display_name.trim().length > 0) return store.display_name.trim();
  const fallback = store.trade_name ?? store.legal_name;
  return fallback && fallback.trim().length > 0 ? titleCase(fallback) : 'Supermercado';
}

/**
 * Names coming from database functions and views are already coalesced (display name, else trade or legal
 * name). Receipt names arrive shouting in upper case and get title-cased; anything with lower-case letters
 * was typed by a person and is kept as is.
 */
export function presentStoreName(name: string | null | undefined): string {
  if (!name || name.trim().length === 0) return 'Supermercado';
  const trimmed = name.trim();
  return /[a-zà-ú]/.test(trimmed) ? trimmed : titleCase(trimmed);
}

/**
 * Secondary line under the display name: the legal name (when it is not already the title) and the CNPJ.
 * Returns null when there is nothing beyond the title to show.
 */
export function storeLegalLine(
  store: (StoreNameSource & { cnpj?: string | null }) | null | undefined
): string | null {
  if (!store) return null;
  const title = storeDisplayName(store);
  const parts: string[] = [];
  if (store.legal_name && titleCase(store.legal_name) !== title) {
    parts.push(titleCase(store.legal_name));
  }
  if (store.cnpj && /^\d{14}$/.test(store.cnpj)) parts.push(`CNPJ ${formatCnpj(store.cnpj)}`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** "Avenida Princesa do Sul, 630 · Jardim Andrade · Varginha, MG"; null when no part is known. */
export function formatStoreAddress(store: StoreAddressSource | null | undefined): string | null {
  if (!store) return null;
  const streetLine = [store.street ? titleCase(store.street) : null, store.number]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(', ');
  const cityLine = [store.city ? titleCase(store.city) : null, store.uf]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(', ');
  const parts = [
    streetLine,
    store.neighborhood ? titleCase(store.neighborhood) : null,
    cityLine,
  ].filter((part): part is string => Boolean(part && part.length > 0));
  return parts.length > 0 ? parts.join(' · ') : null;
}
