import { monthShortName } from '@/lib/format';

/** The slice of a purchase these aggregations need; `PurchaseListEntry` satisfies it. */
export interface SpendingSource {
  issued_at: string;
  total_amount: number;
  store_id: string;
  stores?: { display_name?: string | null; trade_name?: string | null; legal_name?: string | null } | null;
}

export interface MonthSpending {
  /** "2026-12" */
  key: string;
  /** "dez" */
  label: string;
  year: number;
  /** 0-based like `Date#getMonth`. */
  month: number;
  total: number;
  purchases: number;
  /** The month `now` falls in. */
  current: boolean;
}

export interface StoreSpending {
  storeId: string;
  /** Already-coalesced store name as stored on the purchase join; null when the store is unknown. */
  storeName: string | null;
  total: number;
  purchases: number;
  /** 0..1 share of the period total. */
  share: number;
}

/**
 * Spending per calendar month for the last `months` months ending at `now`, oldest first, with empty
 * months kept at zero so the chart keeps a steady axis. Purchases outside the window are ignored.
 */
export function monthlySpending(
  purchases: readonly SpendingSource[],
  months = 6,
  now: Date = new Date()
): MonthSpending[] {
  const buckets: MonthSpending[] = [];
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    buckets.push({
      key: monthKey(date),
      label: monthShortName(date.getMonth()),
      year: date.getFullYear(),
      month: date.getMonth(),
      total: 0,
      purchases: 0,
      current: offset === 0,
    });
  }
  const byKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));
  for (const purchase of purchases) {
    const date = new Date(purchase.issued_at);
    if (Number.isNaN(date.getTime())) continue;
    const bucket = byKey.get(monthKey(date));
    if (!bucket) continue;
    bucket.total = round2(bucket.total + purchase.total_amount);
    bucket.purchases += 1;
  }
  return buckets;
}

/** Spending per store since `since` (inclusive), largest first, with each store's share of the total. */
export function spendingByStore(
  purchases: readonly SpendingSource[],
  since: Date
): StoreSpending[] {
  const totals = new Map<string, StoreSpending>();
  for (const purchase of purchases) {
    const date = new Date(purchase.issued_at);
    if (Number.isNaN(date.getTime()) || date < since) continue;
    const entry = totals.get(purchase.store_id) ?? {
      storeId: purchase.store_id,
      storeName:
        purchase.stores?.display_name ??
        purchase.stores?.trade_name ??
        purchase.stores?.legal_name ??
        null,
      total: 0,
      purchases: 0,
      share: 0,
    };
    entry.total = round2(entry.total + purchase.total_amount);
    entry.purchases += 1;
    totals.set(purchase.store_id, entry);
  }
  const grand = [...totals.values()].reduce((sum, entry) => sum + entry.total, 0);
  return [...totals.values()]
    .map((entry) => ({ ...entry, share: grand > 0 ? entry.total / grand : 0 }))
    .sort((a, b) => b.total - a.total || (a.storeName ?? '').localeCompare(b.storeName ?? ''));
}

/** What the Histórico tab shows: the household's shared purchases or the viewer's private ones. */
export type Scope = 'FAMILY' | 'PERSONAL';

/**
 * Filters purchases for a scope. FAMILY keeps what the whole household sees; PERSONAL keeps the viewer's
 * private imports only (other people's private purchases never reach the app in the first place).
 */
export function purchasesInScope<T extends { visibility: string; imported_by: string | null }>(
  purchases: readonly T[],
  scope: Scope,
  viewerId: string | null
): T[] {
  return purchases.filter((purchase) =>
    scope === 'FAMILY'
      ? purchase.visibility !== 'PERSONAL'
      : purchase.visibility === 'PERSONAL' && purchase.imported_by === viewerId
  );
}

/** First day of the month `months - 1` months before `now` (the start of a `months`-long window). */
export function windowStart(months: number, now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
