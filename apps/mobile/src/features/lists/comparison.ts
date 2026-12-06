import type { CompareShoppingListRow } from '@/lib/supabase/types';

export interface ComparisonSummary {
  /** Stores that price every item, cheapest first. Only these can be called "mais barato". */
  complete: CompareShoppingListRow[];
  /** Stores missing at least one item, most coverage first. */
  partial: CompareShoppingListRow[];
  best: CompareShoppingListRow | null;
  /** The most expensive complete store: what the same list would cost without comparing. */
  reference: CompareShoppingListRow | null;
  savings: number | null;
  savingsPercent: number | null;
}

/**
 * Splits the database ranking into complete and partial coverage and derives the potential saving:
 * the gap between the most and the least expensive stores that have the whole list. A store missing
 * items is never the "best", however cheap its partial total looks.
 */
export function summarizeComparison(rows: readonly CompareShoppingListRow[]): ComparisonSummary {
  const priced = rows.filter((row) => row.estimated_total !== null && row.covered_items > 0);
  const complete = priced
    .filter((row) => row.missing_items === 0)
    .sort((a, b) => (a.estimated_total ?? 0) - (b.estimated_total ?? 0));
  const partial = priced
    .filter((row) => row.missing_items > 0)
    .sort(
      (a, b) =>
        b.covered_items - a.covered_items || (a.estimated_total ?? 0) - (b.estimated_total ?? 0)
    );

  const best = complete[0] ?? null;
  const reference = complete.length > 1 ? (complete[complete.length - 1] ?? null) : null;
  const savings =
    best && reference
      ? Math.round(((reference.estimated_total ?? 0) - (best.estimated_total ?? 0)) * 100) / 100
      : null;
  const savingsPercent =
    savings !== null && reference && (reference.estimated_total ?? 0) > 0
      ? Math.round((savings / (reference.estimated_total ?? 1)) * 1000) / 10
      : null;

  return { complete, partial, best, reference, savings, savingsPercent };
}

/** Percentage difference of a store against the reference total, negative when cheaper. */
export function differenceFromReference(
  row: CompareShoppingListRow,
  reference: CompareShoppingListRow | null
): number | null {
  if (!reference || row.estimated_total === null || !reference.estimated_total) return null;
  return (
    Math.round(
      ((row.estimated_total - reference.estimated_total) / reference.estimated_total) * 1000
    ) / 10
  );
}
