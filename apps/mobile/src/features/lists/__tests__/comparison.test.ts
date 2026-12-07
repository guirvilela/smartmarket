import {
  coverageLabel,
  differenceFromReference,
  summarizeComparison,
} from '@/features/lists/comparison';
import type { CompareShoppingListRow } from '@/lib/supabase/types';

function row(
  store_name: string,
  estimated_total: number,
  covered: number,
  total = 5
): CompareShoppingListRow {
  return {
    store_id: store_name.toLowerCase(),
    store_name,
    estimated_total,
    covered_items: covered,
    total_items: total,
    missing_items: total - covered,
  };
}

describe('summarizeComparison', () => {
  it('ranks complete stores by total and keeps partial coverage apart', () => {
    const summary = summarizeComparison([
      row('Bretas', 145.2, 5),
      row('Super Mais', 150.3, 5),
      row('Alvorada', 137.5, 5),
      row('ABC', 99.9, 3),
      row('Mercadinho', 120, 4),
    ]);

    expect(summary.complete.map((r) => r.store_name)).toEqual(['Alvorada', 'Bretas', 'Super Mais']);
    expect(summary.partial.map((r) => r.store_name)).toEqual(['Mercadinho', 'ABC']);
    expect(summary.best?.store_name).toBe('Alvorada');
    expect(summary.reference?.store_name).toBe('Super Mais');
    expect(summary.savings).toBe(12.8);
    expect(summary.savingsPercent).toBe(8.5);
  });

  it('has no saving to report with a single complete store', () => {
    const summary = summarizeComparison([row('Alvorada', 137.5, 5), row('ABC', 50, 2)]);
    expect(summary.best?.store_name).toBe('Alvorada');
    expect(summary.reference).toBeNull();
    expect(summary.savings).toBeNull();
    expect(summary.savingsPercent).toBeNull();
  });

  it('never promotes a cheaper partial store to best', () => {
    const summary = summarizeComparison([row('ABC', 60, 4), row('Alvorada', 137.5, 5)]);
    expect(summary.best?.store_name).toBe('Alvorada');
    expect(summary.partial[0]?.store_name).toBe('ABC');
  });

  it('ignores stores without any priced item', () => {
    const summary = summarizeComparison([row('Vazio', 0, 0)]);
    expect(summary.complete).toEqual([]);
    expect(summary.partial).toEqual([]);
    expect(summary.best).toBeNull();
  });
});

describe('differenceFromReference', () => {
  it('reports the percentage against the reference, negative when cheaper', () => {
    const reference = row('Super Mais', 162, 5);
    expect(differenceFromReference(row('Alvorada', 137.5, 5), reference)).toBe(-15.1);
    expect(differenceFromReference(row('Caro', 170.1, 5), reference)).toBe(5);
    expect(differenceFromReference(row('Alvorada', 137.5, 5), null)).toBeNull();
  });
});

describe('coverageLabel', () => {
  it('spells out full and partial coverage', () => {
    expect(coverageLabel(2, 2)).toBe('Tem todos os 2 produtos da lista');
    expect(coverageLabel(1, 1)).toBe('Tem o único produto da lista');
    expect(coverageLabel(1, 3)).toBe('Tem 1 dos 3 produtos da lista · faltam 2');
    expect(coverageLabel(2, 3)).toBe('Tem 2 dos 3 produtos da lista · falta 1');
  });
});
