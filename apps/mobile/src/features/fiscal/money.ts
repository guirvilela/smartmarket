/**
 * Parses Brazilian-formatted amounts and quantities as printed by the SEFAZ portals:
 * "R$ 1.234,56" -> 1234.56, "33,95" -> 33.95, "1.8880" -> 1.888 (quantities use a dot).
 */
export function parseBrlAmount(text: string | null | undefined): number | null {
  if (!text) return null;
  const cleaned = text.replace(/R\$/gi, '').replace(/\s/g, '');
  const match = /-?\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|-?\d+(?:,\d{1,2})?/.exec(cleaned);
  if (!match) return null;
  const normalized = match[0].replace(/\./g, '').replace(',', '.');
  const value = Number(normalized);
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
}

/** Quantities on the MG portal come with a dot decimal separator and up to four decimals ("1.8880"). */
export function parseQuantity(text: string | null | undefined): number | null {
  if (!text) return null;
  const match = /\d+(?:[.,]\d+)?/.exec(text.replace(/\s/g, ''));
  if (!match) return null;
  const value = Number(match[0].replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? Math.round(value * 10000) / 10000 : null;
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
