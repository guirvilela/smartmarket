export type FiscalErrorCode =
  | 'ACCESS_KEY_FORMAT'
  | 'ACCESS_KEY_UF'
  | 'ACCESS_KEY_MONTH'
  | 'ACCESS_KEY_MODEL'
  | 'ACCESS_KEY_CHECK_DIGIT'
  | 'QR_CODE_EMPTY'
  | 'QR_CODE_NOT_NFCE'
  | 'QR_CODE_VERSION_UNSUPPORTED'
  | 'QR_CODE_LAYOUT'
  | 'QR_CODE_ENVIRONMENT'
  | 'QR_CODE_FIELD'
  | 'HTML_NOT_A_RECEIPT'
  | 'HTML_WITHOUT_ITEMS'
  | 'HTML_ITEM_INVALID'
  | 'HTML_TOTAL_MISSING'
  | 'HTML_TOTAL_MISMATCH'
  | 'HTML_ACCESS_KEY_MISSING'
  | 'HTML_ACCESS_KEY_MISMATCH';

/** Error with a stable code and a message written for the person using the app. */
export class FiscalError extends Error {
  readonly code: FiscalErrorCode;

  constructor(code: FiscalErrorCode, message: string) {
    super(message);
    this.name = 'FiscalError';
    this.code = code;
  }
}
