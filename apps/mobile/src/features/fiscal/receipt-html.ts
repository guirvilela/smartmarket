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

/** Value recorded as `invoices.source` for a receipt captured through the assisted WebView flow. */
export type HtmlInvoiceSource = 'HTML_MG' | 'HTML_SP';

/**
 * UFs with an assisted HTML import, each paired with its parser and the `source` recorded for the
 * invoice. Adding a new UF only means adding an entry here: `parseReceiptHtml` and `htmlSourceOf` stay
 * in sync automatically instead of needing their own per-UF conditionals.
 */
const HTML_PARSERS: Partial<
  Record<Uf, { source: HtmlInvoiceSource; parse: (html: string, options: ParseReceiptHtmlOptions) => Receipt }>
> = {
  MG: { source: 'HTML_MG', parse: parseMgReceiptHtml },
  SP: { source: 'HTML_SP', parse: parseSpReceiptHtml },
};

/** Reads the receipt page of the given UF's portal; only UFs with an HTML parser are accepted. */
export function parseReceiptHtml(
  uf: Uf,
  html: string,
  options: ParseReceiptHtmlOptions = {}
): Receipt {
  const parser = HTML_PARSERS[uf];
  if (!parser) {
    throw new FiscalError(
      'HTML_NOT_A_RECEIPT',
      'A leitura automática desta nota ainda não está disponível para o seu estado.'
    );
  }
  return parser.parse(html, options);
}

/** The `invoices.source` value for a UF's assisted HTML import, or `null` when the UF has none. */
export function htmlSourceOf(uf: Uf): HtmlInvoiceSource | null {
  return HTML_PARSERS[uf]?.source ?? null;
}
