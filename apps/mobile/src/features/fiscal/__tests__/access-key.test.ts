import {
  accessKeyCheckDigit,
  FiscalError,
  isValidAccessKey,
  parseAccessKey,
} from '@/features/fiscal';

/** Real NFC-e issued in Varginha-MG (PoC document). */
export const REAL_KEY = '31261221414958002061650050005379711951134300';

describe('parseAccessKey', () => {
  it('parses every field of a real key', () => {
    const key = parseAccessKey(REAL_KEY);
    expect(key).toMatchObject({
      value: REAL_KEY,
      uf: 'MG',
      issuedIn: '2026-12',
      issuerDocument: '21414958002061',
      model: '65',
      isNfce: true,
      series: 5,
      number: 537971,
      emissionType: 1,
      checkDigit: 0,
      formatted: '3126 1221 4149 5800 2061 6500 5000 5379 7119 5113 4300',
    });
  });

  it('ignores separators used in formatted keys', () => {
    expect(parseAccessKey('3126 1221 4149 5800 2061 6500 5000 5379 7119 5113 4300').value).toBe(
      REAL_KEY
    );
    expect(parseAccessKey('3126.1221.4149.5800.2061.6500.5000.5379.7119.5113.4300').value).toBe(
      REAL_KEY
    );
  });

  it.each([
    ['3126122141495800206165005000537971195113430', 0],
    ['5206043300991100250655012000000780026730161', 5],
    ['3515030082260200012455001000992346109923465', 6],
    ['0'.repeat(43), 0],
  ])('computes the modulo 11 check digit of %s', (first43, expected) => {
    expect(accessKeyCheckDigit(first43)).toBe(expected);
  });

  it.each([
    ['', 'ACCESS_KEY_FORMAT'],
    ['1234', 'ACCESS_KEY_FORMAT'],
    ['3126122141495800206165005000537971195113430X', 'ACCESS_KEY_FORMAT'],
    ['99261221414958002061650050005379711951134304', 'ACCESS_KEY_UF'],
    ['31261321414958002061650050005379711951134300', 'ACCESS_KEY_MONTH'],
    ['31261221414958002061990050005379711951134300', 'ACCESS_KEY_MODEL'],
    [REAL_KEY.slice(0, 43) + '7', 'ACCESS_KEY_CHECK_DIGIT'],
    [REAL_KEY.slice(0, 30) + '8' + REAL_KEY.slice(31), 'ACCESS_KEY_CHECK_DIGIT'],
  ])('rejects %s with %s', (raw, code) => {
    expect(() => parseAccessKey(raw)).toThrow(FiscalError);
    try {
      parseAccessKey(raw);
    } catch (error) {
      expect((error as FiscalError).code).toBe(code);
    }
    expect(isValidAccessKey(raw)).toBe(false);
  });

  it('rejects null and undefined', () => {
    expect(() => parseAccessKey(null)).toThrow(FiscalError);
    expect(() => parseAccessKey(undefined)).toThrow(FiscalError);
  });
});
