import {
  FiscalError,
  parseAccessKey,
  parseMgReceiptHtml,
  redactPersonalData,
} from '@/features/fiscal';

import CHALLENGE_HTML from '../__fixtures__/mg-challenge-page.html';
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
});
