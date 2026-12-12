import { parseAccessKey, parseMgReceiptHtml, parseNfceQrCode } from '@/features/fiscal';
import RECEIPT_HTML from '@/features/fiscal/__fixtures__/mg-synthetic-receipt.html';
import { buildImportPayload, documentPathFor } from '@/features/purchases/api';
import {
  CHALLENGE_PATIENCE_MS,
  parseWebViewMessage,
  portalPhase,
  RECEIPT_CAPTURE_SCRIPT,
} from '@/features/purchases/receipt-capture';

const QR =
  'https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p=31261221414958002061650050005379711951134300%7C3%7C1';

describe('buildImportPayload', () => {
  it('maps a parsed receipt to the import_invoice payload', () => {
    const qrCode = parseNfceQrCode(QR);
    const receipt = parseMgReceiptHtml(RECEIPT_HTML, {
      expectedAccessKey: parseAccessKey(qrCode.accessKey.value),
    });
    const payload = buildImportPayload(
      { householdId: 'h-1', receipt, qrCode, source: 'HTML_MG' },
      'h-1/key.html'
    ) as Record<string, unknown>;

    expect(payload).toMatchObject({
      household_id: 'h-1',
      access_key: '31261221414958002061650050005379711951134300',
      source: 'HTML_MG',
      environment: 'PRODUCTION',
      issued_at: '2026-12-02T18:22:41-03:00',
      store: { cnpj: '21414958002061', legal_name: 'MAGLIONI RIBEIRO & CIA LTDA', uf: 'MG' },
      items_total: 196.02,
      discount_amount: 0,
      total_amount: 196.02,
      document_path: 'h-1/key.html',
    });
    const items = payload.items as Record<string, unknown>[];
    expect(items).toHaveLength(12);
    expect(items[0]).toEqual({
      line_number: 1,
      store_code: '1001',
      description: 'BANANA PRATA KG',
      gtin: null,
      quantity: 1.888,
      unit: 'KG',
      total_amount: 33.95,
      unit_price: null,
    });
  });

  it('places documents under the household folder expected by storage policies', () => {
    expect(documentPathFor('h-1', '31261221414958002061650050005379711951134300', 'html')).toBe(
      'h-1/31261221414958002061650050005379711951134300.html'
    );
  });
});

describe('WebView capture messages', () => {
  it('accepts well-formed capture and state messages only', () => {
    expect(parseWebViewMessage(JSON.stringify({ type: 'receipt-html', html: '<html/>' }))).toEqual({
      type: 'receipt-html',
      html: '<html/>',
    });
    expect(parseWebViewMessage(JSON.stringify({ type: 'page-state', challenge: true }))).toEqual({
      type: 'page-state',
      challenge: true,
      token: false,
      submitted: false,
      styled: false,
    });
    expect(parseWebViewMessage(JSON.stringify({ type: 'receipt-html', html: 42 }))).toBeNull();
    expect(parseWebViewMessage('not json')).toBeNull();
    expect(parseWebViewMessage('"string"')).toBeNull();
  });

  it('injected script looks for the receipt table, submits only after the challenge token exists, and ends with a boolean', () => {
    expect(RECEIPT_CAPTURE_SCRIPT).toContain("document.querySelector('#myTable, #tabResult')");
    expect(RECEIPT_CAPTURE_SCRIPT).toContain('cf-turnstile-response');
    expect(RECEIPT_CAPTURE_SCRIPT).toContain('button && challengeToken()');
    expect(RECEIPT_CAPTURE_SCRIPT).toContain('__smartComprasFullPage');
    expect(RECEIPT_CAPTURE_SCRIPT.trim().endsWith('true;')).toBe(true);
  });

  it('asks the person to act only after Cloudflare has been waiting on them for a while', () => {
    const challenge = {
      type: 'page-state' as const,
      challenge: true,
      token: false,
      submitted: false,
      styled: true,
    };
    expect(portalPhase(null, 0)).toBe('loading');
    expect(portalPhase(challenge, CHALLENGE_PATIENCE_MS - 1)).toBe('loading');
    expect(portalPhase(challenge, CHALLENGE_PATIENCE_MS)).toBe('needs-person');
    expect(portalPhase({ ...challenge, token: true }, CHALLENGE_PATIENCE_MS * 2)).toBe('reading');
    expect(portalPhase({ ...challenge, submitted: true }, 0)).toBe('reading');
  });
});
