import { parse, type HTMLElement } from 'node-html-parser';

import { parseAccessKey, type AccessKey } from './access-key';
import { FiscalError } from './errors';
import { parseBrlAmount, parseQuantity, roundMoney } from './money';
import type { Receipt, ReceiptItem, ReceiptStore } from './receipt';
import type { Uf } from './uf';

/**
 * Reads the NFC-e page served by the Minas Gerais portal (portalsped.fazenda.mg.gov.br) after the user
 * completes the human verification and presses "Visualizar". Known structure (validated on a real
 * document from Varginha-MG):
 *
 *   <tbody id="myTable"> ... <tr>
 *     <h7>DESCRIÇÃO DO PRODUTO</h7> (Código: 1234)
 *     Qtde total de ítens: 1.8880   UN: KG   Valor total R$: R$ 33,95
 *   </tr> ...
 *   <strong>Valor total R$</strong> 196,02   <strong>Descontos R$</strong> 0,00   <strong>Valor a pagar R$</strong> 196,02
 *   chave de acesso em grupos de quatro dígitos; emitente com CNPJ e endereço.
 *
 * Every selector has a text-based fallback, so small changes in the markup degrade to warnings instead
 * of failures. Items and the total are mandatory; everything else is optional.
 */
export interface ParseMgReceiptOptions {
  /** Access key from the QR Code; the document must agree with it. */
  expectedAccessKey?: AccessKey;
}

const UF_UTC_OFFSET: Partial<Record<Uf, string>> = {
  AC: '-05:00',
  AM: '-04:00',
  RO: '-04:00',
  RR: '-04:00',
  MT: '-04:00',
  MS: '-04:00',
};

const ITEM_CODE = /\(\s*C[óo]digo\s*:\s*([^)]+?)\s*\)/i;
const ITEM_QUANTITY = /Qtde?\.?\s*total\s*de\s*[íi]tens\s*:\s*([\d.,]+)/i;
const ITEM_UNIT = /\bUN\s*:\s*([A-Za-zÀ-ú]{1,6})/;
const ITEM_TOTAL = /Valor\s*total\s*R\$\s*:?\s*(?:R\$\s*)?([\d.,]+)/i;
const ITEM_UNIT_PRICE = /Vl\.?\s*Unit(?:[áa]rio)?\.?\s*:?\s*(?:R\$\s*)?([\d.,]+)/i;
const ITEM_GTIN = /\b(?:GTIN|EAN|C[óo]d\.?\s*Barras)\s*:?\s*(\d{8,14})\b/i;
const DATE_TIME = /(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?/;
const EMISSION = new RegExp(`Emiss[ãa]o\\s*:?\\s*${DATE_TIME.source}`, 'i');
const EMISSION_HEADER = /^Data\s*(?:de\s*)?Emiss[ãa]o$/i;
const CNPJ = /CNPJ\s*:?\s*(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})/i;
const CONSUMER_HEADING = /Consumidor(?!\s+(?:Eletr[ôo]nica|final))/gi;
const CPF_OR_CNPJ_AFTER_LABEL =
  /(CPF|CNPJ)\s*:?\s*(\d{3}\.?\d{3}\.?\d{3}-?\d{2}|\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})(?!\d)/i;
const PERSON_DOCUMENT = /(?:^|\D)(\d{3}\.?\d{3}\.?\d{3}-?\d{2}|\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})(?!\d)/;
/**
 * The key is printed in groups of four ("3126 1221 …") on most portals and with fiscal punctuation on
 * MG ("31-26/12-21.414.958/0020-61-65-002-000.728.458-140.744.1812"); any digit run with separators
 * that amounts to 44 digits is a candidate.
 */
const ACCESS_KEY_CANDIDATE = /\d[\d\s.\-/]{42,90}\d/g;
const CITY_UF = /([A-ZÀ-Ú][A-Za-zÀ-ú'\s]{2,40}?)\s*[-,/]\s*([A-Z]{2})\b/;
/** "AVENIDA PRINCESA DO SUL, 630, JARDIM ANDRADE, 3170701 - VARGINHA, MG" (IBGE code before the city). */
const MG_ADDRESS = /^(.+?),\s*([^,]+?),\s*(.+?),\s*(\d{7})\s*-\s*([^,]+?),\s*([A-Z]{2})$/;
const TRADE_NAME_SUFFIX = /^(.*\S)\s*\(([^()]{2,80})\)$/;

export function parseMgReceiptHtml(html: string, options: ParseMgReceiptOptions = {}): Receipt {
  const root = parse(html, { blockTextElements: { script: false, style: false } });
  const table = root.querySelector('#myTable') ?? root.querySelector('table.table tbody') ?? null;
  if (!table) {
    throw new FiscalError(
      'HTML_NOT_A_RECEIPT',
      'A página ainda não mostra a nota. Conclua a verificação e toque em "Visualizar" para continuar.'
    );
  }

  const warnings: string[] = [];
  const items = parseItems(table, warnings);
  if (items.length === 0) {
    throw new FiscalError(
      'HTML_WITHOUT_ITEMS',
      'Não encontramos itens na nota. Tente abrir a nota de novo.'
    );
  }

  // Item rows also say "Valor total R$"; the summary is read from the page without the table.
  table.remove();
  const pageText = normalizeWhitespace(root.structuredText);
  const itemsSum = roundMoney(items.reduce((sum, item) => sum + item.totalAmount, 0));
  const itemsTotal = labeledAmount(root, pageText, /Valor\s*total\s*R\$/i) ?? itemsSum;
  const discountAmount = labeledAmount(root, pageText, /Descontos?\s*R\$/i) ?? 0;
  const otherAmount =
    labeledAmount(root, pageText, /(?:Acr[ée]scimos?|Outras?\s*despesas?)\s*R\$/i) ?? 0;
  const totalAmount =
    labeledAmount(root, pageText, /Valor\s*(?:a\s*)?pag(?:ar|o)\s*R\$/i) ??
    roundMoney(itemsTotal - discountAmount + otherAmount);

  if (Math.abs(itemsSum - itemsTotal) > 0.05) {
    throw new FiscalError(
      'HTML_TOTAL_MISMATCH',
      `A soma dos itens (R$ ${itemsSum.toFixed(2).replace('.', ',')}) não confere com o total impresso (R$ ${itemsTotal.toFixed(2).replace('.', ',')}).`
    );
  }
  if (Math.abs(itemsTotal - discountAmount + otherAmount - totalAmount) > 0.05) {
    warnings.push(
      'O valor a pagar impresso não confere com total menos descontos; usamos os valores impressos.'
    );
  }

  const accessKey = findAccessKey(pageText, options.expectedAccessKey);
  const store = parseStore(root, pageText, accessKey);
  const issuedAt = parseEmission(root, pageText, accessKey.uf);
  if (!issuedAt) {
    warnings.push('A data de emissão não foi encontrada; a data da importação será usada.');
  }
  const consumerIdentified = detectConsumer(pageText);

  return {
    accessKey,
    store,
    issuedAt,
    items,
    itemsTotal,
    discountAmount,
    otherAmount,
    totalAmount,
    consumerIdentified,
    warnings,
  };
}

function parseItems(table: HTMLElement, warnings: string[]): ReceiptItem[] {
  const rows = table.querySelectorAll('tr').filter((row) => row.querySelector('tr') === null);
  const items: ReceiptItem[] = [];
  for (const row of rows) {
    const text = normalizeWhitespace(row.structuredText);
    const description = row.querySelector('h7')?.text.trim() || descriptionFromText(text);
    const quantity = parseQuantity(ITEM_QUANTITY.exec(text)?.[1]);
    const totalAmount = parseBrlAmount(ITEM_TOTAL.exec(text)?.[1]);
    if (!description || quantity === null || totalAmount === null) {
      if (text.length > 0 && /Valor\s*total/i.test(text)) {
        warnings.push(`Uma linha da nota não pôde ser lida: "${text.slice(0, 60)}".`);
      }
      continue;
    }
    const unit = (ITEM_UNIT.exec(text)?.[1] ?? 'UN').toUpperCase();
    const unitPrice = parseBrlAmount(ITEM_UNIT_PRICE.exec(text)?.[1]);
    items.push({
      lineNumber: items.length + 1,
      storeCode: ITEM_CODE.exec(text)?.[1]?.trim() || null,
      description: normalizeWhitespace(description),
      gtin: ITEM_GTIN.exec(text)?.[1] ?? null,
      quantity,
      unit,
      totalAmount,
      unitPrice,
    });
  }
  return items;
}

function descriptionFromText(text: string): string | null {
  const beforeCode = text.split(/\(\s*C[óo]digo/i)[0]?.trim();
  return beforeCode && beforeCode.length > 0 ? beforeCode : null;
}

/**
 * Finds an amount next to a label such as <strong>Valor total R$</strong> 196,02. Looks at the
 * label element's siblings and parent first, then falls back to the page text after the label.
 */
function labeledAmount(root: HTMLElement, pageText: string, label: RegExp): number | null {
  const candidates = root
    .querySelectorAll('strong, b, label, span, td, th, div, p, dt, li')
    .filter(
      (element) =>
        label.test(normalizeWhitespace(element.text)) &&
        normalizeWhitespace(element.text).length < 60
    );
  for (const element of candidates) {
    const own = normalizeWhitespace(element.text).replace(label, '').trim();
    const fromOwnText = parseBrlAmount(firstAmount(own));
    if (fromOwnText !== null) return fromOwnText;
    const sibling = element.nextElementSibling;
    const fromSibling = sibling
      ? parseBrlAmount(firstAmount(normalizeWhitespace(sibling.text)))
      : null;
    if (fromSibling !== null) return fromSibling;
    const parentText = normalizeWhitespace(element.parentNode?.text ?? '');
    const afterLabel = parentText.replace(label, '').trim();
    const fromParent = parseBrlAmount(firstAmount(afterLabel));
    if (fromParent !== null) return fromParent;
  }
  const pattern = new RegExp(`${label.source}\\s*:?\\s*(?:R\\$\\s*)?([\\d.]+,\\d{2}|\\d+\\.\\d{2})`, 'i');
  return parseBrlAmount(pattern.exec(pageText)?.[1]);
}

/** "1.234,56", "33,95" or the dot-decimal "97.69" of MG's totals block. */
function firstAmount(text: string): string | null {
  return /\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}|\d+\.\d{2}(?!\d)/.exec(text)?.[0] ?? null;
}

function findAccessKey(pageText: string, expected?: AccessKey): AccessKey {
  const found: AccessKey[] = [];
  for (const match of pageText.matchAll(ACCESS_KEY_CANDIDATE)) {
    const digits = match[0].replace(/\D/g, '');
    // A run may glue the key to a neighbouring number; every 44-digit window is tried and only a
    // sequence with a valid check digit and model counts.
    for (let start = 0; start + 44 <= digits.length; start += 1) {
      try {
        found.push(parseAccessKey(digits.slice(start, start + 44)));
        break;
      } catch {
        // Protocol numbers and other digit runs are not keys.
      }
    }
  }
  if (expected) {
    if (found.length > 0 && !found.some((key) => key.value === expected.value)) {
      throw new FiscalError(
        'HTML_ACCESS_KEY_MISMATCH',
        'A nota exibida não corresponde ao QR Code lido. Abra a nota de novo a partir do QR Code.'
      );
    }
    return expected;
  }
  const first = found[0];
  if (!first) {
    throw new FiscalError('HTML_ACCESS_KEY_MISSING', 'Não encontramos a chave de acesso na nota.');
  }
  return first;
}

function parseStore(root: HTMLElement, pageText: string, accessKey: AccessKey): ReceiptStore {
  const cnpjMatch = CNPJ.exec(pageText);
  const cnpjDigits = cnpjMatch ? cnpjMatch[1]!.replace(/\D/g, '') : accessKey.issuerDocument;
  const cnpj = cnpjDigits === accessKey.issuerDocument ? cnpjDigits : accessKey.issuerDocument;
  // MG prints the issuer as <th class="text-uppercase"><h4><b>NAME (TRADE NAME)</b></h4></th>.
  let legalName: string | null =
    root
      .querySelector('.txtTopo, #u20, .emitente h4, .emitente .nome, th.text-uppercase h4')
      ?.text.trim() || null;
  if (cnpjMatch && !legalName) {
    const before = pageText.slice(Math.max(0, cnpjMatch.index - 160), cnpjMatch.index);
    const line = before
      .split(/\s{2,}|\n/)
      .filter((part) => part.trim().length > 0)
      .pop();
    legalName = line?.replace(/^(Emitente|Nome|Raz[ãa]o Social)\s*:?\s*/i, '').trim() || null;
  }
  legalName = legalName ? normalizeWhitespace(legalName).slice(0, 200) : null;
  let tradeName: string | null = null;
  const suffix = legalName ? TRADE_NAME_SUFFIX.exec(legalName) : null;
  if (suffix) {
    legalName = suffix[1]!;
    tradeName = suffix[2]!.trim();
  }

  const address = parseAddress(root, pageText, cnpjMatch);
  return {
    cnpj,
    legalName,
    tradeName,
    street: address.street,
    number: address.number,
    neighborhood: address.neighborhood,
    city: address.city,
    uf: address.uf ?? accessKey.uf,
    rawAddress: address.raw,
  };
}

interface ParsedAddress {
  raw: string | null;
  street: string | null;
  number: string | null;
  neighborhood: string | null;
  city: string | null;
  uf: string | null;
}

/**
 * The address is a single line. MG's layout ("STREET, NUMBER, NEIGHBOURHOOD, IBGE - CITY, UF") is
 * split into fields; any other line ending in "CITY - UF" or "CITY, UF" gives at least the city.
 */
function parseAddress(
  root: HTMLElement,
  pageText: string,
  cnpjMatch: RegExpExecArray | null
): ParsedAddress {
  const empty: ParsedAddress = {
    raw: null,
    street: null,
    number: null,
    neighborhood: null,
    city: null,
    uf: null,
  };
  const lines = root
    .querySelectorAll('td, div, p, span, li')
    .map((element) => normalizeWhitespace(element.text))
    .filter((text) => text.length > 0 && text.length < 200 && !text.includes('\n'));
  const structured = lines.find((text) => MG_ADDRESS.test(text));
  if (structured) {
    const [, street, number, neighborhood, , city, uf] = MG_ADDRESS.exec(structured)!;
    return {
      raw: structured,
      street: street!.trim(),
      number: number!.trim(),
      neighborhood: neighborhood!.trim(),
      city: city!.trim(),
      uf: uf!,
    };
  }
  let raw: string | null = null;
  if (cnpjMatch) {
    const after = pageText.slice(
      cnpjMatch.index + cnpjMatch[0].length,
      cnpjMatch.index + cnpjMatch[0].length + 240
    );
    const addressEnd = after.search(
      /Consumidor|Emiss[ãa]o|Chave de acesso|Protocolo|Inscri[çc][ãa]o Estadual|IE\s*:/i
    );
    raw = normalizeWhitespace(addressEnd >= 0 ? after.slice(0, addressEnd) : after) || null;
  }
  const cityUf = raw ? CITY_UF.exec(raw) : null;
  if (!cityUf) return { ...empty, raw };
  return { ...empty, raw, city: cityUf[1]!.trim(), uf: cityUf[2]! };
}

/**
 * Emission date and time. MG shows it in a table whose header row reads "Modelo | Série | Número |
 * Data Emissão", so the value is the cell under that header; other layouts print "Emissão: dd/mm/aaaa".
 */
function parseEmission(root: HTMLElement, pageText: string, uf: Uf): string | null {
  const fromTable = root
    .querySelectorAll('th')
    .filter((header) => EMISSION_HEADER.test(normalizeWhitespace(header.text)))
    .map((header) => {
      const columns = header.parentNode?.querySelectorAll('th') ?? [];
      const column = columns.indexOf(header);
      const table = closest(header, 'table');
      const firstRow = table?.querySelector('tbody tr') ?? null;
      const cell = firstRow?.querySelectorAll('td')[column];
      return cell ? DATE_TIME.exec(normalizeWhitespace(cell.text)) : null;
    })
    .find((match) => match !== null);
  const match = fromTable ?? EMISSION.exec(pageText);
  if (!match) return null;
  const [, day, month, year, hour, minute, second = '00'] = match;
  const offset = UF_UTC_OFFSET[uf] ?? '-03:00';
  const iso = `${year}-${month}-${day}T${hour}:${minute}:${second}${offset}`;
  return Number.isNaN(new Date(iso).getTime()) ? null : iso;
}

/**
 * Whether the buyer is identified on the document: a CPF/CNPJ-shaped number in the text that follows
 * a "Consumidor" heading, up to the next section. MG lays it out as a table (Nome / Razão Social |
 * CPF | UF) whose cells are empty for anonymous purchases; other layouts print "CPF: 123.456.789-09".
 * "Nota Fiscal de Consumidor Eletrônica" and "Consumidor final" are not headings of that kind.
 */
function detectConsumer(pageText: string): boolean {
  for (const match of pageText.matchAll(CONSUMER_HEADING)) {
    const window = pageText.slice(match.index, match.index + 400);
    const cutAt = window
      .slice(match[0].length)
      .search(/Chave de acesso|Emitente|Informa[çc][õo]es|Protocolo|Emiss[ãa]o/i);
    const block = cutAt >= 0 ? window.slice(0, match[0].length + cutAt) : window;
    if (CPF_OR_CNPJ_AFTER_LABEL.test(block) || PERSON_DOCUMENT.test(block)) return true;
  }
  return false;
}

function closest(element: HTMLElement, selector: string): HTMLElement | null {
  let current: HTMLElement | null = element.parentNode;
  while (current) {
    if (matchesSelector(current, selector)) return current;
    current = current.parentNode;
  }
  return null;
}

function matchesSelector(element: HTMLElement, selector: string): boolean {
  if (selector.startsWith('.')) {
    return element.classList?.contains(selector.slice(1)) ?? false;
  }
  return element.rawTagName?.toLowerCase() === selector;
}


function normalizeWhitespace(text: string): string {
  return text
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}
