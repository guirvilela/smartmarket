/**
 * Removes consumer identification from a captured fiscal document before it is stored. The receipt
 * may carry the buyer's CPF ("CPF: 123.456.789-09" or "Consumidor ... 12345678909"), name and e-mail;
 * none of that is needed for price history.
 */
const CPF_FORMATTED = /\d{3}\.\d{3}\.\d{3}-\d{2}/g;
const CPF_AFTER_LABEL = /(CPF\s*:?\s*)(\d{11}|\d{3}\.?\d{3}\.?\d{3}-?\d{2})/gi;
const CNPJ_AFTER_CONSUMER =
  /(Consumidor[^<]{0,80}?CNPJ\s*:?\s*)(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})/gi;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const CONSUMER_BLOCK = /Consumidor/gi;
const CONSUMER_BLOCK_LENGTH = 600;
const NAME_IN_BLOCK = /((?:Nome|Destinat[áa]rio|Raz[ãa]o Social)\s*:\s*)[^<\n]{1,120}/gi;

export const REDACTED = '[removido]';

export function redactPersonalData(html: string): string {
  const withoutNames = redactConsumerNames(html);
  return withoutNames
    .replace(CPF_AFTER_LABEL, `$1${REDACTED}`)
    .replace(CPF_FORMATTED, REDACTED)
    .replace(CNPJ_AFTER_CONSUMER, `$1${REDACTED}`)
    .replace(EMAIL, REDACTED);
}

/** "Nome: ..." lines that appear shortly after a "Consumidor" heading belong to the buyer. */
function redactConsumerNames(html: string): string {
  let result = html;
  for (const match of html.matchAll(CONSUMER_BLOCK)) {
    const start = match.index + match[0].length;
    const block = result.slice(start, start + CONSUMER_BLOCK_LENGTH);
    result =
      result.slice(0, start) +
      block.replace(NAME_IN_BLOCK, `$1${REDACTED}`) +
      result.slice(start + block.length);
  }
  return result;
}
