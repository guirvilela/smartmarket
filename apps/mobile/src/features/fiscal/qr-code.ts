import { parseAccessKey, type AccessKey } from './access-key';
import { FiscalError } from './errors';

export type FiscalEnvironment = 'PRODUCTION' | 'HOMOLOGATION';
export type EmissionMode = 'ONLINE' | 'OFFLINE_CONTINGENCY';
export type RecipientIdType = 'CNPJ' | 'CPF' | 'FOREIGN';

export interface QrCodeContingency {
  emissionDay: number;
  totalAmount: number;
  digestValueHex?: string;
  cscId?: string;
  hash?: string;
  recipientIdType?: RecipientIdType;
  recipientId?: string;
  signature?: string;
}

/**
 * Content of a DANFE NFC-e QR Code after parsing (Manual de Especificações Técnicas do DANFE NFC-e e
 * QR Code v6.0, layouts 2.00 and 3.00):
 *
 *   online  v2: chNFe|2|tpAmb|cIdToken|cHashQRCode
 *   offline v2: chNFe|2|tpAmb|diaEmi|vNF|digVal(hex)|cIdToken|cHashQRCode
 *   online  v3: chNFe|3|tpAmb
 *   offline v3: chNFe|3|tpAmb|diaEmi|vNF|tpIdDest|idDest|assinatura
 */
export interface NfceQrCode {
  accessKey: AccessKey;
  version: 2 | 3;
  environment: FiscalEnvironment;
  emissionMode: EmissionMode;
  /** Lower-case host printed in the QR Code, when the content was a URL. */
  sourceHost: string | null;
  /** The `p` parameter exactly as encoded in the QR Code. */
  payload: string;
  contingency: QrCodeContingency | null;
}

export const MAX_QR_CONTENT_LENGTH = 1024;

const EMISSION_DAY = /^\d{2}$/;
const TOTAL_AMOUNT = /^\d{1,13}(\.\d{1,2})?$/;
const DIGEST_VALUE_HEX = /^[0-9A-Fa-f]{56}$/;
const CSC_ID = /^\d{1,6}$/;
const HASH = /^[0-9A-Fa-f]{40}$/;
const RECIPIENT_ID = /^[0-9A-Za-z]{3,14}$/;
const SIGNATURE = /^[A-Za-z0-9+/=]{20,}$/;

export function parseNfceQrCode(content: string | null | undefined): NfceQrCode {
  if (!content || content.trim().length === 0) {
    throw new FiscalError('QR_CODE_EMPTY', 'O QR Code está vazio.');
  }
  const trimmed = content.trim();
  if (trimmed.length > MAX_QR_CONTENT_LENGTH) {
    throw new FiscalError(
      'QR_CODE_LAYOUT',
      'O conteúdo do QR Code é maior do que o esperado para uma NFC-e.'
    );
  }

  let sourceHost: string | null = null;
  let payload: string;
  const queryStart = trimmed.indexOf('?');
  if (queryStart >= 0) {
    sourceHost = extractHost(trimmed.slice(0, queryStart));
    payload = extractPayload(trimmed.slice(queryStart + 1));
  } else {
    payload = trimmed;
  }

  const fields = payload.split('|');
  if (fields.length < 3) {
    throw new FiscalError('QR_CODE_LAYOUT', 'Este QR Code não parece ser de uma NFC-e.');
  }
  const accessKey = parseAccessKey(fields[0]);
  if (!accessKey.isNfce) {
    throw new FiscalError(
      'QR_CODE_NOT_NFCE',
      'O documento não é uma NFC-e (cupom fiscal eletrônico). Só notas de consumidor são aceitas.'
    );
  }
  const version = parseVersion(fields[1]);
  const environment = parseEnvironment(fields[2]);

  const base = { accessKey, version, environment, sourceHost, payload } as const;
  if (version === 2) {
    if (fields.length === 5) {
      requireMatch(fields[3], CSC_ID, 'identificador do CSC');
      requireMatch(fields[4], HASH, 'código hash');
      return { ...base, emissionMode: 'ONLINE', contingency: null };
    }
    if (fields.length === 8) {
      return {
        ...base,
        emissionMode: 'OFFLINE_CONTINGENCY',
        contingency: {
          emissionDay: parseEmissionDay(fields[3]),
          totalAmount: parseTotalAmount(fields[4]),
          digestValueHex: requireMatch(fields[5], DIGEST_VALUE_HEX, 'digest value'),
          cscId: requireMatch(fields[6], CSC_ID, 'identificador do CSC'),
          hash: requireMatch(fields[7], HASH, 'código hash'),
        },
      };
    }
    throw unexpectedFieldCount(2, fields.length);
  }

  if (fields.length === 3) {
    return { ...base, emissionMode: 'ONLINE', contingency: null };
  }
  if (fields.length === 8) {
    const contingency: QrCodeContingency = {
      emissionDay: parseEmissionDay(fields[3]),
      totalAmount: parseTotalAmount(fields[4]),
      signature: requireMatch(fields[7], SIGNATURE, 'assinatura'),
    };
    const recipientType = fields[5] ?? '';
    const recipientId = fields[6] ?? '';
    if (recipientType !== '') {
      contingency.recipientIdType = parseRecipientIdType(recipientType);
    }
    if (recipientId !== '') {
      contingency.recipientId = requireMatch(
        recipientId,
        RECIPIENT_ID,
        'identificação do destinatário'
      );
    }
    return { ...base, emissionMode: 'OFFLINE_CONTINGENCY', contingency };
  }
  throw unexpectedFieldCount(3, fields.length);
}

function parseVersion(field: string | undefined): 2 | 3 {
  if (field === '2') return 2;
  if (field === '3') return 3;
  throw unsupportedVersion();
}

function parseEnvironment(field: string | undefined): FiscalEnvironment {
  if (field === '1') return 'PRODUCTION';
  if (field === '2') return 'HOMOLOGATION';
  throw new FiscalError(
    'QR_CODE_ENVIRONMENT',
    'O QR Code tem um identificador de ambiente inválido.'
  );
}

function parseEmissionDay(field: string | undefined): number {
  if (!field || !EMISSION_DAY.test(field)) throw fieldError('dia de emissão');
  const day = Number(field);
  if (day < 1 || day > 31) throw fieldError('dia de emissão');
  return day;
}

function parseTotalAmount(field: string | undefined): number {
  if (!field || !TOTAL_AMOUNT.test(field)) throw fieldError('valor total');
  return Number(field);
}

function parseRecipientIdType(field: string): RecipientIdType {
  if (field === '1') return 'CNPJ';
  if (field === '2') return 'CPF';
  if (field === '3') return 'FOREIGN';
  throw fieldError('tipo de identificação do destinatário');
}

function requireMatch(field: string | undefined, pattern: RegExp, description: string): string {
  if (field === undefined || !pattern.test(field)) throw fieldError(description);
  return field;
}

function extractHost(urlPrefix: string): string | null {
  const lower = urlPrefix.toLowerCase();
  const schemeEnd = lower.indexOf('://');
  if (schemeEnd < 0) return null;
  const authorityAndPath = lower.slice(schemeEnd + 3);
  const pathStart = authorityAndPath.indexOf('/');
  let authority = pathStart >= 0 ? authorityAndPath.slice(0, pathStart) : authorityAndPath;
  const userInfo = authority.lastIndexOf('@');
  if (userInfo >= 0) authority = authority.slice(userInfo + 1);
  const port = authority.indexOf(':');
  const host = port >= 0 ? authority.slice(0, port) : authority;
  return host.length > 0 ? host : null;
}

function extractPayload(query: string): string {
  let legacyLayout = false;
  for (const pair of query.split('&')) {
    const equals = pair.indexOf('=');
    const key = equals >= 0 ? pair.slice(0, equals) : pair;
    if (key.toLowerCase() === 'p' && equals >= 0) {
      // "|" may be raw or %7C. A literal "+" is Base64 data (v3 signature), not a space.
      return decodeURIComponent(pair.slice(equals + 1).replace(/\+/g, '%2B'));
    }
    if (key.toLowerCase() === 'chnfe' || key.toLowerCase() === 'nversao') {
      legacyLayout = true;
    }
  }
  if (legacyLayout) {
    throw new FiscalError(
      'QR_CODE_VERSION_UNSUPPORTED',
      'Este QR Code usa um leiaute antigo (versão 1), que não é mais aceito pela SEFAZ.'
    );
  }
  throw new FiscalError('QR_CODE_LAYOUT', 'Este QR Code não parece ser de uma NFC-e.');
}

function unsupportedVersion(): FiscalError {
  return new FiscalError(
    'QR_CODE_VERSION_UNSUPPORTED',
    'A versão deste QR Code não é reconhecida. Só as versões 2 e 3 são aceitas.'
  );
}

function unexpectedFieldCount(version: number, count: number): FiscalError {
  return new FiscalError(
    'QR_CODE_LAYOUT',
    `O QR Code (versão ${version}) tem ${count} campos, o que não corresponde a nenhum leiaute conhecido.`
  );
}

function fieldError(description: string): FiscalError {
  return new FiscalError(
    'QR_CODE_FIELD',
    `O campo "${description}" do QR Code está em um formato inválido.`
  );
}
