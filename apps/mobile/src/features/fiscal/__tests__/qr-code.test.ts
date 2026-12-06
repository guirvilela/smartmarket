import { FiscalError, parseNfceQrCode } from '@/features/fiscal';

import { REAL_KEY } from './access-key.test';

const MG_V3_URL =
  'https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p=31261221414958002061650050005379711951134300%7C3%7C1';

/** Manual example key with its check digit corrected (the published one ends in 4; modulo 11 yields 8). */
const MANUAL_KEY = '28170800156225000131650110000151341562040828';
const HASH = '4615A93BB0D7C4E780F8D30EE77EDD5BA55C7D66';
const DIGEST_HEX = '797a4759685578312f5859597a6b7357422b6650523351633530633d';
const SIGNATURE =
  'ZZSKiypy7fkg22MUv6TUh71EI+wLYWr/fUHJy3PyWnL7d5mzEqtxu6bVbhE7AeNiDTirh1u9gVfC2Hw+Lsno2XNL5FRUc5NcuMTT2hA6E9HY=';

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
    return undefined;
  } catch (error) {
    return error instanceof FiscalError ? error.code : `not-fiscal:${String(error)}`;
  }
}

describe('parseNfceQrCode', () => {
  it('parses version 3 online from the real Minas Gerais QR Code', () => {
    const qr = parseNfceQrCode(MG_V3_URL);
    expect(qr.accessKey.value).toBe(REAL_KEY);
    expect(qr.version).toBe(3);
    expect(qr.environment).toBe('PRODUCTION');
    expect(qr.emissionMode).toBe('ONLINE');
    expect(qr.sourceHost).toBe('portalsped.fazenda.mg.gov.br');
    expect(qr.payload).toBe(`${REAL_KEY}|3|1`);
    expect(qr.contingency).toBeNull();
  });

  it('accepts raw pipes and a bare payload', () => {
    expect(
      parseNfceQrCode(`http://www.sefazexemplo.gov.br/nfce/qrcode?p=${REAL_KEY}|3|1`).payload
    ).toBe(`${REAL_KEY}|3|1`);
    const bare = parseNfceQrCode(`  ${REAL_KEY}|3|2 `);
    expect(bare.sourceHost).toBeNull();
    expect(bare.environment).toBe('HOMOLOGATION');
  });

  it('parses version 2 online', () => {
    const qr = parseNfceQrCode(
      `http://www.sefazexemplo.gov.br/nfce/qrcode?p=${MANUAL_KEY}|2|1|1|${HASH}`
    );
    expect(qr.version).toBe(2);
    expect(qr.emissionMode).toBe('ONLINE');
    expect(qr.sourceHost).toBe('www.sefazexemplo.gov.br');
  });

  it('parses version 2 offline contingency', () => {
    const qr = parseNfceQrCode(
      `http://www.sefazexemplo.gov.br/nfce/qrcode?p=${MANUAL_KEY}|2|1|02|60.90|${DIGEST_HEX}|1|${HASH}`
    );
    expect(qr.emissionMode).toBe('OFFLINE_CONTINGENCY');
    expect(qr.contingency).toEqual({
      emissionDay: 2,
      totalAmount: 60.9,
      digestValueHex: DIGEST_HEX,
      cscId: '1',
      hash: HASH,
    });
  });

  it('parses version 3 offline contingency with and without recipient', () => {
    const withRecipient = parseNfceQrCode(
      `https://www.sefazexemplo.gov.br/nfce/qrcode?p=${MANUAL_KEY}|3|1|02|60.90|2|12345678909|${SIGNATURE}`
    );
    expect(withRecipient.contingency).toEqual({
      emissionDay: 2,
      totalAmount: 60.9,
      recipientIdType: 'CPF',
      recipientId: '12345678909',
      signature: SIGNATURE,
    });

    const anonymous = parseNfceQrCode(
      `https://www.sefazexemplo.gov.br/nfce/qrcode?p=${MANUAL_KEY}|3|1|02|60.90|||QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo=`
    );
    expect(anonymous.contingency?.recipientIdType).toBeUndefined();
    expect(anonymous.contingency?.recipientId).toBeUndefined();
  });

  it('keeps "+" inside percent-encoded signatures', () => {
    const encoded = `https://www.sefazexemplo.gov.br/nfce/qrcode?p=${MANUAL_KEY}%7C3%7C1%7C02%7C60.90%7C%7C%7C${SIGNATURE}`;
    expect(parseNfceQrCode(encoded).contingency?.signature).toBe(SIGNATURE);
  });

  it('rejects the legacy version 1 layout', () => {
    expect(
      codeOf(() =>
        parseNfceQrCode(
          `http://www.sefazexemplo.gov.br/nfce/qrcode?chNFe=${MANUAL_KEY}&nVersao=100&tpAmb=1`
        )
      )
    ).toBe('QR_CODE_VERSION_UNSUPPORTED');
  });

  it('rejects NF-e model 55', () => {
    const nfeKey = '3126122141495800206155005000537971195113430' + '8';
    expect(codeOf(() => parseNfceQrCode(`${nfeKey}|3|1`))).toBe('QR_CODE_NOT_NFCE');
  });

  it.each([
    [null, 'QR_CODE_EMPTY'],
    ['', 'QR_CODE_EMPTY'],
    ['   ', 'QR_CODE_EMPTY'],
    ['https://example.com/produto?id=42', 'QR_CODE_LAYOUT'],
    ['WIFI:T:WPA;S:mercado;P:senha;;', 'QR_CODE_LAYOUT'],
    [`${REAL_KEY}|4|1`, 'QR_CODE_VERSION_UNSUPPORTED'],
    [`${REAL_KEY}|3|9`, 'QR_CODE_ENVIRONMENT'],
    [`${REAL_KEY}|3|1|02`, 'QR_CODE_LAYOUT'],
    [`${REAL_KEY}|2|1|1`, 'QR_CODE_LAYOUT'],
    [`${REAL_KEY}|2|1|1|nothex`, 'QR_CODE_FIELD'],
    [`${REAL_KEY}|3|1|32|60.90|||QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo=`, 'QR_CODE_FIELD'],
    [`${REAL_KEY}|3|1|02|60,90|||QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo=`, 'QR_CODE_FIELD'],
    [`${REAL_KEY}|3|1|02|60.90|7|123|QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo=`, 'QR_CODE_FIELD'],
    [`${REAL_KEY.slice(0, 43)}7|3|1`, 'ACCESS_KEY_CHECK_DIGIT'],
    [`${REAL_KEY}|3|1|${'A'.repeat(1024)}`, 'QR_CODE_LAYOUT'],
  ])('rejects %s with %s', (content, code) => {
    expect(codeOf(() => parseNfceQrCode(content))).toBe(code);
  });

  it('ignores user info and port when extracting the host', () => {
    expect(
      parseNfceQrCode(
        `https://user@Portal.Example.GOV.br:8443/nfce/qrcode?x=1&P=${REAL_KEY}%7C3%7C1`
      ).sourceHost
    ).toBe('portal.example.gov.br');
  });
});
