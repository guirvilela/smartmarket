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
const EMISSION = /Emiss[ãa]o\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?/i;
const CNPJ = /CNPJ\s*:?\s*(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})/i;
const CPF_OR_CNPJ_CONSUMER =
  /Consumidor[\s\S]{0,400}?(CPF|CNPJ)\s*:?\s*(\d{3}\.?\d{3}\.?\d{3}-?\d{2}|\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})/i;
const ACCESS_KEY_CANDIDATE = /\b(\d{4}(?:\s?\d{4}){10})\b/g;
const CITY_UF = /([A-ZÀ-Ú][A-Za-zÀ-ú'\s]{2,40}?)\s*[-,/]\s*([A-Z]{2})\b/;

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
    labeledAmount(root, pageText, /Valor\s*a\s*pagar\s*R\$/i) ??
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
  const issuedAt = parseEmission(pageText, accessKey.uf);
  if (!issuedAt) {
    warnings.push('A data de emissão não foi encontrada; a data da importação será usada.');
  }

  return {
    accessKey,
    store,
    issuedAt,
    items,
    itemsTotal,
    discountAmount,
    otherAmount,
    totalAmount,
    consumerIdentified: CPF_OR_CNPJ_CONSUMER.test(pageText),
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
  const pattern = new RegExp(`${label.source}\\s*:?\\s*(?:R\\$\\s*)?([\\d.]+,\\d{2})`, 'i');
  return parseBrlAmount(pattern.exec(pageText)?.[1]);
}

function firstAmount(text: string): string | null {
  return /\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}/.exec(text)?.[0] ?? null;
}

function findAccessKey(pageText: string, expected?: AccessKey): AccessKey {
  const found: AccessKey[] = [];
  for (const match of pageText.matchAll(ACCESS_KEY_CANDIDATE)) {
    try {
      found.push(parseAccessKey(match[1]));
    } catch {
      // Other 44-digit sequences (protocol numbers) are not keys.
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

  let legalName: string | null =
    root.querySelector('.txtTopo, #u20, .emitente h4, .emitente .nome')?.text.trim() || null;
  let rawAddress: string | null = null;
  if (cnpjMatch) {
    const before = pageText.slice(Math.max(0, cnpjMatch.index - 160), cnpjMatch.index);
    const after = pageText.slice(
      cnpjMatch.index + cnpjMatch[0].length,
      cnpjMatch.index + cnpjMatch[0].length + 240
    );
    if (!legalName) {
      const line = before
        .split(/\s{2,}|\n/)
        .filter((part) => part.trim().length > 0)
        .pop();
      legalName = line?.replace(/^(Emitente|Nome|Raz[ãa]o Social)\s*:?\s*/i, '').trim() || null;
    }
    const addressEnd = after.search(
      /Consumidor|Emiss[ãa]o|Chave de acesso|Protocolo|Inscri[çc][ãa]o Estadual|IE\s*:/i
    );
    rawAddress = normalizeWhitespace(addressEnd >= 0 ? after.slice(0, addressEnd) : after) || null;
  }
  const cityUf = rawAddress ? CITY_UF.exec(rawAddress) : null;
  return {
    cnpj,
    legalName: legalName ? normalizeWhitespace(legalName).slice(0, 200) : null,
    tradeName: null,
    city: cityUf?.[1]?.trim() ?? null,
    uf: cityUf?.[2] ?? accessKey.uf,
    rawAddress,
  };
}

function parseEmission(pageText: string, uf: Uf): string | null {
  const match = EMISSION.exec(pageText);
  if (!match) return null;
  const [, day, month, year, hour, minute, second = '00'] = match;
  const offset = UF_UTC_OFFSET[uf] ?? '-03:00';
  const iso = `${year}-${month}-${day}T${hour}:${minute}:${second}${offset}`;
  return Number.isNaN(new Date(iso).getTime()) ? null : iso;
}

function normalizeWhitespace(text: string): string {
  return text
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}
