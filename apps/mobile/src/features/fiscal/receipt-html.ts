import type { AccessKey } from './access-key';
import { FiscalError } from './errors';
import { parseMgReceiptHtml } from './mg-html-parser';
import type { Receipt } from './receipt';
import { parseSpReceiptHtml } from './sp-html-parser';
import type { Uf } from './uf';

export interface ParseReceiptHtmlOptions {
  /** Access key from the QR Code; the document must agree with it. */
  expectedAccessKey?: AccessKey;
}

/** Reads the receipt page of the given UF's portal; only UFs with an HTML parser are accepted. */
export function parseReceiptHtml(
  uf: Uf,
  html: string,
  options: ParseReceiptHtmlOptions = {}
): Receipt {
  switch (uf) {
    case 'MG':
      return parseMgReceiptHtml(html, options);
    case 'SP':
      return parseSpReceiptHtml(html, options);
    default:
      throw new FiscalError(
        'HTML_NOT_A_RECEIPT',
        'A leitura automática desta nota ainda não está disponível para o seu estado.'
      );
  }
}
