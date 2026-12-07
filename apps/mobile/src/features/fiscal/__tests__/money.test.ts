import { parseBrlAmount, parseQuantity } from '@/features/fiscal';

describe('parseBrlAmount', () => {
  it.each([
    ['R$ 33,95', 33.95],
    ['R$33,95', 33.95],
    ['196,02', 196.02],
    ['R$ 1.234,56', 1234.56],
    ['1.234.567,89', 1234567.89],
    ['0,00', 0],
    ['-5,10', -5.1],
    ['12', 12],
    // MG totals block: dot decimal, no comma
    ['97.69', 97.69],
    ['R$ 0.50', 0.5],
    ['1234.56', 1234.56],
    // a lone dot followed by three digits is still a thousands separator
    ['1.234', 1234],
  ])('parses %s as %s', (text, expected) => {
    expect(parseBrlAmount(text)).toBe(expected);
  });

  it('returns null for text without a number', () => {
    expect(parseBrlAmount('R$')).toBeNull();
    expect(parseBrlAmount(null)).toBeNull();
    expect(parseBrlAmount('')).toBeNull();
  });
});

describe('parseQuantity', () => {
  it.each([
    ['1.8880', 1.888],
    ['6.0000', 6],
    ['0.1200', 0.12],
    ['2,5', 2.5],
    ['Qtde: 3', 3],
  ])('parses %s as %s', (text, expected) => {
    expect(parseQuantity(text)).toBe(expected);
  });

  it('rejects zero, negative and missing quantities', () => {
    expect(parseQuantity('0')).toBeNull();
    expect(parseQuantity('abc')).toBeNull();
    expect(parseQuantity(undefined)).toBeNull();
  });
});
