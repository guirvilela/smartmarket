import {
  formatCnpj,
  formatCurrency,
  formatDate,
  formatQuantity,
  splitCurrency,
  titleCase,
} from '@/lib/format';

describe('format', () => {
  it('formats currency in pt-BR without Intl', () => {
    expect(formatCurrency(196.02)).toBe('R$ 196,02');
    expect(formatCurrency(1234567.5)).toBe('R$ 1.234.567,50');
    expect(formatCurrency(0)).toBe('R$ 0,00');
    expect(formatCurrency(-5.1)).toBe('-R$ 5,10');
    expect(formatCurrency(null)).toBe('—');
    expect(formatCurrency(33.95, { symbol: false })).toBe('33,95');
  });

  it('splits amounts for the large price treatment', () => {
    expect(splitCurrency(196.02)).toEqual({ symbol: 'R$', integer: '196', fraction: ',02' });
    expect(splitCurrency(1000)).toEqual({ symbol: 'R$', integer: '1.000', fraction: ',00' });
  });

  it('formats quantities as printed on receipts', () => {
    expect(formatQuantity(1.888, 'KG')).toBe('1,888 kg');
    expect(formatQuantity(6, 'UN')).toBe('6 un');
    expect(formatQuantity(0.5)).toBe('0,5');
  });

  it('formats dates in Portuguese', () => {
    expect(formatDate('2026-12-02T18:22:41-03:00')).toBe('2 dez 2026');
    expect(formatDate('2026-12-02T18:22:41-03:00', 'long')).toBe('2 de dezembro de 2026');
    expect(formatDate(null)).toBe('—');
  });

  it('formats CNPJ and title-cases shouting receipt text', () => {
    expect(formatCnpj('21414958002061')).toBe('21.414.958/0020-61');
    expect(titleCase('MAGLIONI RIBEIRO & CIA LTDA')).toBe('Maglioni Ribeiro & Cia Ltda');
    expect(titleCase('AVENIDA PRINCESA DO SUL')).toBe('Avenida Princesa do Sul');
    expect(titleCase('OLEO DE SOJA LIZA PET 900ml')).toBe('Oleo de Soja Liza Pet 900ml');
    expect(titleCase('DE')).toBe('De');
  });
});
