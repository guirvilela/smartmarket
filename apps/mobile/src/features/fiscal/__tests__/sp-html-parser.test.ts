import {
  FiscalError,
  htmlSourceOf,
  parseNfceQrCode,
  parseReceiptHtml,
  parseSpReceiptHtml,
  redactPersonalData,
} from '@/features/fiscal';

import REAL_RECEIPT_HTML from '../__fixtures__/sp-real-receipt.html';
import { REAL_KEY as OTHER_VALID_KEY } from './access-key.test';

const KEY = '35261261412110029641650530000550101747047628';
const QR_LINK = `https://www.nfce.fazenda.sp.gov.br/NFCeConsultaPublica/Paginas/ConsultaQRCode.aspx?p=${KEY}%7C2%7C1%7C1%7Cfd827afa3cbf5c6d60ffed617702710f7468a98b`;

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
    return undefined;
  } catch (error) {
    return error instanceof FiscalError ? error.code : `not-fiscal:${String(error)}`;
  }
}

describe('parseSpReceiptHtml', () => {
  it('reads items, totals, issuer, emission date and access key of a real receipt', () => {
    const receipt = parseSpReceiptHtml(REAL_RECEIPT_HTML);

    expect(receipt.accessKey.value).toBe(KEY);
    expect(receipt.items).toEqual([
      {
        lineNumber: 1,
        storeCode: '773255',
        description: 'OLEO PAIXAO INSP 100ML',
        gtin: null,
        quantity: 1,
        unit: 'UN',
        totalAmount: 15.59,
        unitPrice: 15.59,
      },
      {
        lineNumber: 2,
        storeCode: '800260',
        description: 'PIRAC 23G CACAU 250ML',
        gtin: null,
        quantity: 1,
        unit: 'UN',
        totalAmount: 10.99,
        unitPrice: 10.99,
      },
    ]);
    expect(receipt.itemsTotal).toBe(26.58);
    expect(receipt.totalAmount).toBe(26.58);
    expect(receipt.discountAmount).toBe(0);
    expect(receipt.issuedAt).toBe('2026-12-12T09:45:29-03:00');
    expect(receipt.consumerIdentified).toBe(false);
    expect(receipt.warnings).toEqual([]);
    expect(receipt.store).toMatchObject({
      cnpj: '61412110029641',
      legalName: 'DROGARIA SAO PAULO S.A',
      street: 'AVENIDA SALMAO',
      number: '35',
      neighborhood: 'PQ. RESIDENCIAL AQUARIUS',
      city: 'Sao Jose dos Campos',
      uf: 'SP',
    });
  });

  it('accepts the document when it matches the key read from the QR Code', () => {
    const qrCode = parseNfceQrCode(QR_LINK);
    expect(qrCode.sourceHost).toBe('www.nfce.fazenda.sp.gov.br');
    const receipt = parseSpReceiptHtml(REAL_RECEIPT_HTML, { expectedAccessKey: qrCode.accessKey });
    expect(receipt.items).toHaveLength(2);
  });

  it('rejects a document whose key differs from the QR Code', () => {
    const other = parseNfceQrCode(QR_LINK.replace(KEY, OTHER_VALID_KEY));
    expect(
      codeOf(() => parseSpReceiptHtml(REAL_RECEIPT_HTML, { expectedAccessKey: other.accessKey }))
    ).toBe('HTML_ACCESS_KEY_MISMATCH');
  });

  it('weighs items sold by kilo with a comma decimal', () => {
    const html = REAL_RECEIPT_HTML.replace(
      '<strong>Qtde.:</strong>1</span>',
      '<strong>Qtde.:</strong>0,350</span>'
    ).replace('<strong>UN: </strong>UN</span>', '<strong>UN: </strong>KG</span>');
    const first = parseSpReceiptHtml(html).items[0];
    expect(first?.quantity).toBe(0.35);
    expect(first?.unit).toBe('KG');
  });

  it('uses the discount and total lines when the portal prints them', () => {
    const html = REAL_RECEIPT_HTML.replace(
      '<div id="linhaTotal" class="linhaShade">',
      `<div id="linhaTotal"><label>Valor total R$:</label><span class="totalNumb">26,58</span></div>
       <div id="linhaTotal"><label>Descontos R$:</label><span class="totalNumb">1,58</span></div>
       <div id="linhaTotal" class="linhaShade">`
    ).replace(
      '<span class="totalNumb txtMax">26,58</span>',
      '<span class="totalNumb txtMax">25,00</span>'
    );
    const receipt = parseSpReceiptHtml(html);
    expect(receipt.itemsTotal).toBe(26.58);
    expect(receipt.discountAmount).toBe(1.58);
    expect(receipt.totalAmount).toBe(25);
    expect(receipt.warnings).toEqual([]);
  });

  it('flags an identified consumer so the CPF is redacted before storage', () => {
    const html = REAL_RECEIPT_HTML.replace(
      '<strong>Consumidor não identificado</strong>',
      '<strong>CPF: 123.456.789-09</strong>'
    );
    expect(parseSpReceiptHtml(html).consumerIdentified).toBe(true);
  });

  it('treats an unrecognised consumer section as identified, and finds a CPF when the heading is gone', () => {
    const named = REAL_RECEIPT_HTML.replace(
      '<strong>Consumidor não identificado</strong>',
      '<strong>FULANO DE TAL</strong>'
    );
    expect(parseSpReceiptHtml(named).consumerIdentified).toBe(true);
    const noHeading = REAL_RECEIPT_HTML.replace(
      '<h4>Consumidor</h4>',
      '<h4>Comprador</h4>'
    ).replace('<strong>Consumidor não identificado</strong>', 'CPF: 123.456.789-09');
    expect(parseSpReceiptHtml(noHeading).consumerIdentified).toBe(true);
  });

  it('wipes the identified consumer list of a São Paulo page before storage', () => {
    const identified = REAL_RECEIPT_HTML.replace(
      '<strong>Consumidor não identificado</strong>',
      '<strong>CPF: 123.456.789-09</strong> FULANO DE TAL'
    );
    const stored = redactPersonalData(identified);
    expect(stored).not.toContain('FULANO');
    expect(stored).not.toContain('123.456.789-09');
    expect(redactPersonalData(REAL_RECEIPT_HTML)).toContain('Consumidor não identificado');
  });

  it('refuses a total that does not match the items', () => {
    const html = REAL_RECEIPT_HTML.replace(
      '<div id="linhaTotal" class="linhaShade">',
      '<div id="linhaTotal"><label>Valor total R$:</label><span class="totalNumb">99,99</span></div><div id="linhaTotal" class="linhaShade">'
    );
    expect(codeOf(() => parseSpReceiptHtml(html))).toBe('HTML_TOTAL_MISMATCH');
  });

  it('waits when the page is not showing the receipt', () => {
    expect(codeOf(() => parseSpReceiptHtml('<html><body>Request Rejected</body></html>'))).toBe(
      'HTML_NOT_A_RECEIPT'
    );
  });
});

describe('parseReceiptHtml', () => {
  it('routes São Paulo documents to the São Paulo reader', () => {
    expect(parseReceiptHtml('SP', REAL_RECEIPT_HTML).items).toHaveLength(2);
  });

  it('refuses UFs without a reader', () => {
    expect(codeOf(() => parseReceiptHtml('RJ', REAL_RECEIPT_HTML))).toBe('HTML_NOT_A_RECEIPT');
  });
});

describe('htmlSourceOf', () => {
  it('returns the invoice source for each UF with an HTML reader', () => {
    expect(htmlSourceOf('SP')).toBe('HTML_SP');
    expect(htmlSourceOf('MG')).toBe('HTML_MG');
  });

  it('returns null for UFs without a reader', () => {
    expect(htmlSourceOf('RJ')).toBeNull();
  });
});
