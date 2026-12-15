import { categoryFromCnae, STORE_CATEGORIES, STORE_CATEGORY_LABELS } from '@/features/stores/categories';

describe('categoryFromCnae', () => {
  it('maps known CNAE groups regardless of formatting', () => {
    expect(categoryFromCnae('4711-3/02')).toBe('SUPERMARKET');
    expect(categoryFromCnae('47113')).toBe('SUPERMARKET');
    expect(categoryFromCnae(4711302)).toBe('SUPERMARKET');
    expect(categoryFromCnae('4771-7/01')).toBe('PHARMACY');
    expect(categoryFromCnae('4712-1/00')).toBe('CONVENIENCE');
    expect(categoryFromCnae('4721-1/02')).toBe('BAKERY');
    expect(categoryFromCnae('4729-6/99')).toBe('GROCERY');
  });

  it('falls back to OTHER for unmapped or missing CNAE codes', () => {
    expect(categoryFromCnae('4789-0/99')).toBe('OTHER');
    expect(categoryFromCnae(null)).toBe('OTHER');
    expect(categoryFromCnae(undefined)).toBe('OTHER');
    expect(categoryFromCnae('')).toBe('OTHER');
  });

  it('has a label for every category', () => {
    for (const category of STORE_CATEGORIES) {
      expect(STORE_CATEGORY_LABELS[category]).toBeTruthy();
    }
  });
});
