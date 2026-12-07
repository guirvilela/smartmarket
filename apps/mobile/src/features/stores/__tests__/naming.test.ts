import {
  formatStoreAddress,
  presentStoreName,
  storeDisplayName,
  storeLegalLine,
} from '@/features/stores/naming';

const alvorada = {
  cnpj: '21414958002061',
  legal_name: 'MAGLIONI RIBEIRO & CIA LTDA',
  trade_name: 'PRINCESA',
  display_name: 'Supermercado Alvorada',
  street: 'AVENIDA PRINCESA DO SUL',
  number: '630',
  neighborhood: 'JARDIM ANDRADE',
  city: 'VARGINHA',
  uf: 'MG',
};

describe('storeDisplayName', () => {
  it('prefers the display name as typed, then the trade name, then the legal name', () => {
    expect(storeDisplayName(alvorada)).toBe('Supermercado Alvorada');
    expect(storeDisplayName({ ...alvorada, display_name: null })).toBe('Princesa');
    expect(storeDisplayName({ ...alvorada, display_name: '  ', trade_name: null })).toBe(
      'Maglioni Ribeiro & Cia Ltda'
    );
    expect(storeDisplayName(null)).toBe('Supermercado');
  });
});

describe('presentStoreName', () => {
  it('title-cases shouting receipt names and keeps typed names untouched', () => {
    expect(presentStoreName('MAGLIONI RIBEIRO & CIA LTDA')).toBe('Maglioni Ribeiro & Cia Ltda');
    expect(presentStoreName('Supermercado Alvorada')).toBe('Supermercado Alvorada');
    expect(presentStoreName('  ')).toBe('Supermercado');
    expect(presentStoreName(null)).toBe('Supermercado');
  });
});

describe('storeLegalLine', () => {
  it('shows the legal name and CNPJ when the title is a nickname', () => {
    expect(storeLegalLine(alvorada)).toBe('Maglioni Ribeiro & Cia Ltda · CNPJ 21.414.958/0020-61');
  });

  it('omits the legal name when it already is the title', () => {
    expect(storeLegalLine({ ...alvorada, display_name: null, trade_name: null })).toBe(
      'CNPJ 21.414.958/0020-61'
    );
    expect(storeLegalLine({ legal_name: 'X', cnpj: null })).toBeNull();
  });
});

describe('formatStoreAddress', () => {
  it('joins street, number, neighbourhood and city/UF', () => {
    expect(formatStoreAddress(alvorada)).toBe(
      'Avenida Princesa do Sul, 630 · Jardim Andrade · Varginha, MG'
    );
  });

  it('skips unknown parts and returns null when nothing is known', () => {
    expect(formatStoreAddress({ city: 'VARGINHA', uf: 'MG' })).toBe('Varginha, MG');
    expect(formatStoreAddress({ street: 'RUA A', number: null, uf: 'MG' })).toBe('Rua A · MG');
    expect(formatStoreAddress({})).toBeNull();
    expect(formatStoreAddress(null)).toBeNull();
  });
});
