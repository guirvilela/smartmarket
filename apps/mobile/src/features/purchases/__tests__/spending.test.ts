import {
  monthlySpending,
  purchasesInScope,
  spendingByStore,
  windowStart,
  type SpendingSource,
} from '@/features/purchases/spending';

const now = new Date(2026, 11, 7, 10, 0, 0); // 7 dez 2026

function purchase(issued_at: string, total_amount: number, store = 's1', name = 'Princesa'): SpendingSource {
  return { issued_at, total_amount, store_id: store, stores: { display_name: name } };
}

const purchases = [
  purchase('2026-12-06T12:22:47Z', 97.69),
  purchase('2026-12-02T21:22:00Z', 196.02),
  purchase('2026-11-15T14:00:00Z', 50.5, 's2', 'BH'),
  purchase('2026-07-01T10:00:00Z', 30, 's2', 'BH'),
  purchase('2026-05-20T10:00:00Z', 999), // outside a 6-month window
  purchase('not-a-date', 10),
];

describe('monthlySpending', () => {
  it('returns one bucket per month, oldest first, zero-filled, with the current month flagged', () => {
    const months = monthlySpending(purchases, 6, now);

    expect(months.map((m) => m.label)).toEqual(['jul', 'ago', 'set', 'out', 'nov', 'dez']);
    expect(months.map((m) => m.total)).toEqual([30, 0, 0, 0, 50.5, 293.71]);
    expect(months.map((m) => m.purchases)).toEqual([1, 0, 0, 0, 1, 2]);
    expect(months[5]).toMatchObject({ key: '2026-12', year: 2026, month: 11, current: true });
    expect(months.filter((m) => m.current)).toHaveLength(1);
  });

  it('crosses the year boundary', () => {
    const months = monthlySpending([], 3, new Date(2027, 0, 15));
    expect(months.map((m) => m.key)).toEqual(['2026-11', '2026-12', '2027-01']);
  });
});

describe('spendingByStore', () => {
  it('sums per store inside the window, largest first, with shares that add up to one', () => {
    const since = windowStart(6, now);
    const rows = spendingByStore(purchases, since);

    expect(since).toEqual(new Date(2026, 6, 1));
    expect(rows.map((r) => [r.storeName, r.total, r.purchases])).toEqual([
      ['Princesa', 293.71, 2],
      ['BH', 80.5, 2],
    ]);
    expect(rows.reduce((sum, r) => sum + r.share, 0)).toBeCloseTo(1);
    expect(rows[0]!.share).toBeCloseTo(293.71 / 374.21);
  });

  it('returns an empty list without purchases', () => {
    expect(spendingByStore([], windowStart(6, now))).toEqual([]);
  });
});

describe('purchasesInScope', () => {
  const rows = [
    { id: 'a', visibility: 'FAMILY', imported_by: 'me' },
    { id: 'b', visibility: 'PERSONAL', imported_by: 'me' },
    { id: 'c', visibility: 'FAMILY', imported_by: 'other' },
    { id: 'd', visibility: 'PERSONAL', imported_by: 'other' }, // never returned by the database, kept out anyway
  ];

  it('keeps shared purchases for the family scope', () => {
    expect(purchasesInScope(rows, 'FAMILY', 'me').map((r) => r.id)).toEqual(['a', 'c']);
  });

  it('keeps only the viewer\'s private purchases for the personal scope', () => {
    expect(purchasesInScope(rows, 'PERSONAL', 'me').map((r) => r.id)).toEqual(['b']);
    expect(purchasesInScope(rows, 'PERSONAL', null)).toEqual([]);
  });
});
