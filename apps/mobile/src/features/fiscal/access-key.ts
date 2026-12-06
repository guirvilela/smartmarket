import { FiscalError } from './errors';
import { UF_BY_IBGE_CODE, type Uf } from './uf';

/**
 * The 44-digit access key (chave de acesso) of an NF-e/NFC-e:
 * cUF(2) AAMM(4) CNPJ(14) mod(2) serie(3) nNF(9) tpEmis(1) cNF(8) cDV(1)
 */
export interface AccessKey {
  value: string;
  uf: Uf;
  /** "2026-12" */
  issuedIn: string;
  issuerDocument: string;
  model: '55' | '65';
  isNfce: boolean;
  series: number;
  number: number;
  emissionType: number;
  checkDigit: number;
  /** Groups of four digits separated by spaces, as printed on the receipt. */
  formatted: string;
}

export const ACCESS_KEY_LENGTH = 44;

/** Modulo 11 check digit over the first 43 digits (weights 2..9 from the right; remainders 0 and 1 map to 0). */
export function accessKeyCheckDigit(first43: string): number {
  if (!/^\d{43}$/.test(first43)) {
    throw new Error('Expected 43 digits');
  }
  let sum = 0;
  let weight = 2;
  for (let i = first43.length - 1; i >= 0; i--) {
    sum += Number(first43[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

/** Parses user or scanner input, ignoring spaces, dots and dashes used in formatted keys. */
export function parseAccessKey(raw: string | null | undefined): AccessKey {
  const value = (raw ?? '').replace(/[\s.-]/g, '');
  if (!/^\d{44}$/.test(value)) {
    throw new FiscalError('ACCESS_KEY_FORMAT', 'A chave de acesso deve ter 44 dígitos numéricos.');
  }
  const uf = UF_BY_IBGE_CODE[Number(value.slice(0, 2))];
  if (!uf) {
    throw new FiscalError(
      'ACCESS_KEY_UF',
      'A chave de acesso não começa com um código de UF válido.'
    );
  }
  const month = Number(value.slice(4, 6));
  if (month < 1 || month > 12) {
    throw new FiscalError('ACCESS_KEY_MONTH', 'A chave de acesso tem um mês de emissão inválido.');
  }
  const model = value.slice(20, 22);
  if (model !== '55' && model !== '65') {
    throw new FiscalError(
      'ACCESS_KEY_MODEL',
      'A chave de acesso não é de uma NF-e nem de uma NFC-e.'
    );
  }
  if (accessKeyCheckDigit(value.slice(0, 43)) !== Number(value[43])) {
    throw new FiscalError(
      'ACCESS_KEY_CHECK_DIGIT',
      'A chave de acesso tem um dígito verificador inválido. Confira os 44 dígitos.'
    );
  }
  return {
    value,
    uf,
    issuedIn: `20${value.slice(2, 4)}-${value.slice(4, 6)}`,
    issuerDocument: value.slice(6, 20),
    model,
    isNfce: model === '65',
    series: Number(value.slice(22, 25)),
    number: Number(value.slice(25, 34)),
    emissionType: Number(value[34]),
    checkDigit: Number(value[43]),
    formatted: value.match(/.{4}/g)?.join(' ') ?? value,
  };
}

export function isValidAccessKey(raw: string | null | undefined): boolean {
  try {
    parseAccessKey(raw);
    return true;
  } catch {
    return false;
  }
}
