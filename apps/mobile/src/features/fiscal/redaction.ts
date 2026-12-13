/**
 * Removes consumer identification from a captured fiscal document before it is stored. The receipt
 * may carry the buyer's CPF, name and e-mail; none of that is needed for price history.
 *
 * Layouts seen so far:
 * - MG portal: a "Consumidor" panel with a table whose header row is "Nome / Razão Social | CPF | UF"
 *   and whose cells hold the values (the CPF comes as 11 plain digits).
 * - Inline labels: "CPF: 123.456.789-09", "Consumidor ... CPF 12345678909", "Nome: FULANO".
 * Everything inside the consumer panel is wiped; the inline rules and a check-digit test for plain
 * 11-digit numbers cover the rest. Issuer data (CNPJ, address) and prices are kept.
 */
export const REDACTED = '[removido]';

/**
 * A heading whose whole text is "Consumidor" (panel title, strong, th...), followed by a table: wipe
 * every cell in it. "Via Consumidor" or "Consumidor final" inside other text do not qualify.
 */
const CONSUMER_HEADING = />\s*Consumidor\s*<\/(?:h[1-6]|strong|b|th|legend|label)>/gi;
const CONSUMER_PANEL_LENGTH = 2500;
const TABLE_CELL = /(<td\b[^>]*>)[\s\S]*?(<\/td>)/gi;
const NEXT_SECTION = /<h[1-6]\b/i;
/** SP portal: <h4>Consumidor</h4><ul><li>buyer data</li></ul>; everything in the list is buyer data. */
const SP_CONSUMER_LIST = /(<h4\b[^>]*>\s*Consumidor\s*<\/h4>\s*<ul\b[^>]*>)([\s\S]*?)(<\/ul>)/gi;
const NOT_IDENTIFIED = /n[ãa]o\s+identificado/i;

const CPF_AFTER_LABEL = /(CPF\s*:?\s*)(\d{11}|\d{3}\.?\d{3}\.?\d{3}-?\d{2})(?!\d)/gi;
/** Formatted CPF not embedded in a longer fiscal number (MG prints the access key as 000.728.458-14…). */
const CPF_FORMATTED = /(^|[^\d.\-/])(\d{3}\.\d{3}\.\d{3}-\d{2})(?![\d.\-/])/g;
/** Plain 11-digit numbers are redacted only when their check digits are those of a CPF. */
const ELEVEN_DIGITS = /(^|\D)(\d{11})(?!\d)/g;
const CNPJ_AFTER_CONSUMER =
  /(Consumidor[^<]{0,80}?CNPJ\s*:?\s*)(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})/gi;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const CONSUMER_WORD = /Consumidor/gi;
const CONSUMER_BLOCK_LENGTH = 600;
const NAME_IN_BLOCK = /((?:Nome|Destinat[áa]rio|Raz[ãa]o Social)\s*:\s*)[^<\n]{1,120}/gi;

export function redactPersonalData(html: string): string {
  return redactConsumerNames(redactConsumerList(redactConsumerPanels(html)))
    .replace(CPF_AFTER_LABEL, `$1${REDACTED}`)
    .replace(CPF_FORMATTED, `$1${REDACTED}`)
    .replace(ELEVEN_DIGITS, (match, prefix: string, digits: string) =>
      isCpf(digits) ? `${prefix}${REDACTED}` : match
    )
    .replace(CNPJ_AFTER_CONSUMER, `$1${REDACTED}`)
    .replace(EMAIL, REDACTED);
}

/** The first table after a "Consumidor" heading holds only buyer data: every cell is wiped. */
function redactConsumerPanels(html: string): string {
  return replaceAfterEach(html, CONSUMER_HEADING, CONSUMER_PANEL_LENGTH, (window) => {
    const tableStart = window.search(/<table\b/i);
    if (tableStart < 0) return window;
    const tableEnd = window.indexOf('</table>', tableStart);
    if (tableEnd < 0) return window;
    const table = window.slice(tableStart, tableEnd);
    // A heading before the table means the table belongs to another section.
    if (NEXT_SECTION.test(window.slice(0, tableStart))) return window;
    return (
      window.slice(0, tableStart) +
      table.replace(TABLE_CELL, `$1${REDACTED}$2`) +
      window.slice(tableEnd)
    );
  });
}

/** SP layout: the list under the "Consumidor" heading is wiped unless it says the buyer is not identified. */
function redactConsumerList(html: string): string {
  return html.replace(SP_CONSUMER_LIST, (match, open: string, inner: string, close: string) =>
    NOT_IDENTIFIED.test(inner) ? match : `${open}<li>${REDACTED}</li>${close}`
  );
}

/** "Nome: ..." lines that appear shortly after the word "Consumidor" belong to the buyer. */
function redactConsumerNames(html: string): string {
  return replaceAfterEach(html, CONSUMER_WORD, CONSUMER_BLOCK_LENGTH, (window) =>
    window.replace(NAME_IN_BLOCK, `$1${REDACTED}`)
  );
}

/**
 * Applies `edit` to the `length` characters following every match of `anchor`. Matches are processed
 * from the last to the first so that edits (which change the length) never shift a pending index.
 */
function replaceAfterEach(
  html: string,
  anchor: RegExp,
  length: number,
  edit: (window: string) => string
): string {
  let result = html;
  const matches = [...html.matchAll(anchor)].reverse();
  for (const match of matches) {
    const start = match.index + match[0].length;
    const window = result.slice(start, start + length);
    result = result.slice(0, start) + edit(window) + result.slice(start + window.length);
  }
  return result;
}

/** CPF check digits (module 11 over 9 then 10 digits); sequences of one repeated digit are not CPFs. */
export function isCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  const digit = (length: number): number => {
    let sum = 0;
    for (let index = 0; index < length; index += 1) {
      sum += Number(digits[index]) * (length + 1 - index);
    }
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };
  return digit(9) === Number(digits[9]) && digit(10) === Number(digits[10]);
}
