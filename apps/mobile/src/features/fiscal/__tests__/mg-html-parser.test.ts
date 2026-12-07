import {
  FiscalError,
  isCpf,
  parseAccessKey,
  parseMgReceiptHtml,
  REDACTED,
  redactPersonalData,
} from '@/features/fiscal';

import CHALLENGE_HTML from '../__fixtures__/mg-challenge-page.html';
import REAL_RECEIPT_HTML from '../__fixtures__/mg-real-receipt.html';
import RECEIPT_HTML from '../__fixtures__/mg-synthetic-receipt.html';
import { REAL_KEY } from './access-key.test';

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
    return undefined;
  } catch (error) {
    return error instanceof FiscalError ? error.code : `not-fiscal:${String(error)}`;
  }
}

describe('parseMgReceiptHtml', () => {
  it('reads items, totals, issuer, emission date and access key', () => {
    const receipt = parseMgReceiptHtml(RECEIPT_HTML);

    expect(receipt.accessKey.value).toBe(REAL_KEY);
    expect(receipt.items).toHaveLength(12);
    expect(receipt.items[0]).toEqual({
      lineNumber: 1,
      storeCode: '1001',
      description: 'BANANA PRATA KG',
      gtin: null,
      quantity: 1.888,
      unit: 'KG',
      totalAmount: 33.95,
      unitPrice: null,
    });
    expect(receipt.items[4]).toMatchObject({
      description: 'LEITE INTEGRAL ITAMBE 1L',
      quantity: 6,
      unit: 'UN',
      totalAmount: 29.4,
    });
    expect(receipt.items[11]).toMatchObject({
      description: 'ALHO KG',
      quantity: 0.12,
      unit: 'KG',
      totalAmount: 3.99,
    });
    expect(receipt.itemsTotal).toBe(196.02);
    expect(receipt.discountAmount).toBe(0);
    expect(receipt.totalAmount).toBe(196.02);
    expect(receipt.store).toMatchObject({
      cnpj: '21414958002061',
      legalName: 'MAGLIONI RIBEIRO & CIA LTDA',
      city: 'VARGINHA',
      uf: 'MG',
    });
    expect(receipt.issuedAt).toBe('2026-12-02T18:22:41-03:00');
    expect(receipt.consumerIdentified).toBe(true);
    expect(receipt.warnings).toEqual([]);
  });

  it('accepts the QR Code key as the expected key and rejects a different document', () => {
    const expected = parseAccessKey(REAL_KEY);
    expect(parseMgReceiptHtml(RECEIPT_HTML, { expectedAccessKey: expected }).accessKey.value).toBe(
      REAL_KEY
    );

    const otherKey = parseAccessKey('35150300822602000124550010009923461099234656');
    expect(codeOf(() => parseMgReceiptHtml(RECEIPT_HTML, { expectedAccessKey: otherKey }))).toBe(
      'HTML_ACCESS_KEY_MISMATCH'
    );
  });

  it('recognizes the challenge page as not being a receipt yet', () => {
    expect(codeOf(() => parseMgReceiptHtml(CHALLENGE_HTML))).toBe('HTML_NOT_A_RECEIPT');
    expect(codeOf(() => parseMgReceiptHtml('<html><body><p>nada</p></body></html>'))).toBe(
      'HTML_NOT_A_RECEIPT'
    );
  });

  it('rejects a receipt whose items do not add up to the printed total', () => {
    const tampered = RECEIPT_HTML.replace(
      '<span class="totalNumb">196,02</span>',
      '<span class="totalNumb">150,00</span>'
    );
    expect(codeOf(() => parseMgReceiptHtml(tampered))).toBe('HTML_TOTAL_MISMATCH');
  });

  it('falls back to the items sum and warns when the totals block is missing', () => {
    const withoutTotals = RECEIPT_HTML.replace(/<div id="totalNota">[\s\S]*?<\/div>\s*<\/div>/, '');
    const receipt = parseMgReceiptHtml(withoutTotals);
    expect(receipt.itemsTotal).toBe(196.02);
    expect(receipt.totalAmount).toBe(196.02);
  });

  it('skips rows it cannot read and reports them as warnings', () => {
    const broken = RECEIPT_HTML.replace(
      'Qtde total de &iacute;tens: 0.1200',
      'Qtde total de &iacute;tens: ???'
    ).replace('<span class="totalNumb">196,02</span>', '<span class="totalNumb">192,03</span>');
    const receipt = parseMgReceiptHtml(broken);
    expect(receipt.items).toHaveLength(11);
    expect(receipt.warnings.some((w) => w.includes('não pôde ser lida'))).toBe(true);
  });
});

describe('parseMgReceiptHtml on the real portal page', () => {
  const REAL_PAGE_KEY = '31261221414958002061650020007284581407441812';

  it('reads the whole document: punctuated key, issuer with trade name, address, emission, totals', () => {
    const receipt = parseMgReceiptHtml(REAL_RECEIPT_HTML);

    expect(receipt.accessKey.value).toBe(REAL_PAGE_KEY);
    expect(receipt.items).toHaveLength(12);
    expect(receipt.items[0]).toEqual({
      lineNumber: 1,
      storeCode: '64028',
      description: 'OLEO DE SOJA LIZA PET 900ml',
      gtin: null,
      quantity: 1,
      unit: 'UN',
      totalAmount: 7.99,
      unitPrice: null,
    });
    expect(receipt.items[1]).toMatchObject({
      description: 'ABOBRINHA ITALIA KG1',
      quantity: 0.885,
      unit: 'KG',
      totalAmount: 6.19,
    });
    expect(receipt.itemsTotal).toBe(97.69);
    expect(receipt.totalAmount).toBe(97.69);
    expect(receipt.discountAmount).toBe(0);
    expect(receipt.store).toEqual({
      cnpj: '21414958002061',
      legalName: 'MAGLIONI RIBEIRO & CIA LTDA',
      tradeName: 'PRINCESA',
      street: 'AVENIDA PRINCESA DO SUL',
      number: '630',
      neighborhood: 'JARDIM ANDRADE',
      city: 'VARGINHA',
      uf: 'MG',
      rawAddress: 'AVENIDA PRINCESA DO SUL, 630, JARDIM ANDRADE, 3170701 - VARGINHA, MG',
    });
    expect(receipt.issuedAt).toBe('2026-12-06T09:22:47-03:00');
    expect(receipt.consumerIdentified).toBe(true);
    expect(receipt.warnings).toEqual([]);
  });

  it('reads the printed total, so a tampered items table is rejected', () => {
    const tampered = REAL_RECEIPT_HTML.replace(
      '<td>Valor total R$: R$ 7,99</td>',
      '<td>Valor total R$: R$ 1,99</td>'
    );
    expect(codeOf(() => parseMgReceiptHtml(tampered))).toBe('HTML_TOTAL_MISMATCH');
  });

  it('does not flag a consumer when the panel cells are empty', () => {
    const anonymous = REAL_RECEIPT_HTML.replace(
      '<td width="25%">12345678909</td>',
      '<td width="25%"></td>'
    );
    expect(parseMgReceiptHtml(anonymous).consumerIdentified).toBe(false);
  });
});

describe('redactPersonalData', () => {
  it('removes consumer CPF, name and e-mail but keeps the issuer CNPJ and prices', () => {
    const html = `${RECEIPT_HTML}<div>Contato: fulano@example.com</div><div>Consumidor CPF: 12345678909</div>`;
    const redacted = redactPersonalData(html);
    expect(redacted).not.toContain('123.456.789-09');
    expect(redacted).not.toContain('12345678909');
    expect(redacted).not.toContain('FULANO DE TAL');
    expect(redacted).not.toContain('fulano@example.com');
    expect(redacted).toContain('21.414.958/0020-61');
    expect(redacted).toContain('196,02');
    expect(parseMgReceiptHtml(redacted).items).toHaveLength(12);
  });

  it('wipes the consumer table of the real page and leaves the access key untouched', () => {
    const withName = REAL_RECEIPT_HTML.replace(
      '<td width="25%"></td><td width="25%">12345678909</td>',
      '<td width="25%">FULANO DE TAL</td><td width="25%">12345678909</td>'
    );
    const redacted = redactPersonalData(withName);

    expect(redacted).not.toContain('12345678909');
    expect(redacted).not.toContain('FULANO DE TAL');
    // The formatted key contains "000.728.458-14", which looks like a CPF but is not one.
    expect(redacted).toContain('31-26/12-21.414.958/0020-61-65-002-000.728.458-140.744.1812');
    // Issuer data and every item survive.
    expect(redacted).toContain('CNPJ: 21414958002061');
    expect(redacted).toContain('AVENIDA PRINCESA DO SUL, 630');
    const reparsed = parseMgReceiptHtml(redacted);
    expect(reparsed.items).toHaveLength(12);
    expect(reparsed.totalAmount).toBe(97.69);
    expect(reparsed.consumerIdentified).toBe(false); // the cells now read "[removido]"
  });

  it('redacts plain 11-digit numbers only when they carry CPF check digits', () => {
    expect(redactPersonalData('<td>52998224725</td>')).toBe(`<td>${REDACTED}</td>`);
    expect(redactPersonalData('<td>12345678901</td>')).toBe('<td>12345678901</td>');
    expect(redactPersonalData('<td>11111111111</td>')).toBe('<td>11111111111</td>');
    // Longer fiscal numbers (IE, CNPJ, protocol, key) are never touched.
    expect(redactPersonalData('IE 5962831452090 CNPJ 21414958002061 Prot. 131263160126583')).toBe(
      'IE 5962831452090 CNPJ 21414958002061 Prot. 131263160126583'
    );
  });
});

describe('isCpf', () => {
  it.each([
    ['52998224725', true],
    ['12345678909', true],
    ['12345678901', false],
    ['00000000000', false],
    ['5299822472', false],
  ])('%s -> %s', (digits, expected) => {
    expect(isCpf(digits)).toBe(expected);
  });
});
