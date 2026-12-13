import { parse, type HTMLElement } from 'node-html-parser';

import { parseAccessKey, type AccessKey } from './access-key';
import { FiscalError } from './errors';
import { parseBrlAmount, parseQuantity, roundMoney } from './money';
import type { Receipt, ReceiptItem, ReceiptStore } from './receipt';

/**
 * Reads the NFC-e page served by the São Paulo portal (www.nfce.fazenda.sp.gov.br, path
 * /NFCeConsultaPublica/Paginas/ConsultaQRCode.aspx). The QR Code link opens the receipt directly, with
 * no human verification. Known structure (validated on a real document from São José dos Campos-SP):
 *
 *   <div id="u20" class="txtTopo">STORE NAME</div>
 *   <div class="text">CNPJ: 61.412.110/0296-41</div>
 *   <div class="text">STREET , NUMBER , COMPLEMENT , NEIGHBOURHOOD , CITY , UF</div>
 *   <table id="tabResult"> <tr>
 *     <span class="txtTit">DESCRIPTION</span> <span class="RCod">(Código: 773255)</span>
 *     <span class="Rqtd">Qtde.:1</span> <span class="RUN">UN: UN</span> <span class="RvlUnit">Vl. Unit.: 15,59</span>
 *     <span class="valor">15,59</span>
 *   </tr> ...
 *   <div id="totalNota"> <label>Valor a pagar R$:</label> <span class="totalNumb">26,58</span> ...
 *   <span class="chave">3526 1261 4121 ...</span>   (key in groups of four)
 *   <strong>Emissão: </strong>12/12/2026 09:45:29
 *
 * Items and the total are mandatory; everything else is optional and degrades to a warning.
 */
export interface ParseSpReceiptOptions {
  /** Access key from the QR Code; the document must agree with it. */
  expectedAccessKey?: AccessKey;
}

const EMISSION = /Emiss[ãa]o\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?/i;
const ITEM_CODE = /\(\s*C[óo]digo\s*:\s*([^)]+?)\s*\)/i;
const UF_CODE = /^[A-Z]{2}$/;
const CPF_LABELED = /CPF\s*:?\s*\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/i;

export function parseSpReceiptHtml(html: string, options: ParseSpReceiptOptions = {}): Receipt {
  const root = parse(html, { blockTextElements: { script: false, style: false } });
  const table = root.querySelector('#tabResult');
  if (!table) {
    throw new FiscalError(
      'HTML_NOT_A_RECEIPT',
      'A página ainda não mostra a nota. Aguarde o portal carregar ou abra a nota de novo.'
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

  const itemsSum = roundMoney(items.reduce((sum, item) => sum + item.totalAmount, 0));
  const totals = parseTotals(root);
  const itemsTotal = totals.itemsTotal ?? itemsSum;
  const discountAmount = totals.discount ?? 0;
  const otherAmount = totals.other ?? 0;
  const totalAmount = totals.payable ?? roundMoney(itemsTotal - discountAmount + otherAmount);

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

  const accessKey = findAccessKey(root, options.expectedAccessKey);
  const pageText = normalizeWhitespace(root.text);
  const issuedAt = parseEmission(pageText);
  if (!issuedAt) {
    warnings.push('A data de emissão não foi encontrada; a data da importação será usada.');
  }

  return {
    accessKey,
    store: parseStore(root, accessKey),
    issuedAt,
    items,
    itemsTotal,
    discountAmount,
    otherAmount,
    totalAmount,
    consumerIdentified: detectConsumer(root),
    warnings,
  };
}

function parseItems(table: HTMLElement, warnings: string[]): ReceiptItem[] {
  const items: ReceiptItem[] = [];
  for (const row of table.querySelectorAll('tr')) {
    const description = normalizeWhitespace(row.querySelector('span.txtTit')?.text ?? '');
    const quantity = parseQuantity(
      normalizeWhitespace(row.querySelector('.Rqtd')?.text ?? '').replace(/^Qtde?\.?\s*:?/i, '')
    );
    const totalAmount = parseBrlAmount(row.querySelector('.valor')?.text);
    if (!description || quantity === null || totalAmount === null) {
      const text = normalizeWhitespace(row.text);
      if (text.length > 0) {
        warnings.push(`Uma linha da nota não pôde ser lida: "${text.slice(0, 60)}".`);
      }
      continue;
    }
    const unit = normalizeWhitespace(row.querySelector('.RUN')?.text ?? '')
      .replace(/^UN\s*:\s*/i, '')
      .toUpperCase();
    const unitPriceText = normalizeWhitespace(row.querySelector('.RvlUnit')?.text ?? '').replace(
      /^Vl\.?\s*Unit\.?\s*:?/i,
      ''
    );
    items.push({
      lineNumber: items.length + 1,
      storeCode:
        ITEM_CODE.exec(normalizeWhitespace(row.querySelector('.RCod')?.text ?? ''))?.[1]?.trim() ||
        null,
      description,
      gtin: null,
      quantity,
      unit: unit || 'UN',
      totalAmount,
      unitPrice: parseBrlAmount(unitPriceText),
    });
  }
  return items;
}

interface Totals {
  itemsTotal: number | null;
  discount: number | null;
  other: number | null;
  payable: number | null;
}

/** Each line of #totalNota is a <label> followed by a <span class="totalNumb"> with the amount. */
function parseTotals(root: HTMLElement): Totals {
  const totals: Totals = { itemsTotal: null, discount: null, other: null, payable: null };
  const block = root.querySelector('#totalNota');
  if (!block) return totals;
  for (const line of block.querySelectorAll('div')) {
    const label = normalizeWhitespace(line.querySelector('label')?.text ?? '');
    const amount = parseBrlAmount(line.querySelector('span.totalNumb')?.text);
    if (!label || amount === null) continue;
    if (/Valor\s*a\s*pagar/i.test(label)) totals.payable = amount;
    else if (/Valor\s*total/i.test(label)) totals.itemsTotal = amount;
    else if (/Desconto/i.test(label)) totals.discount = amount;
    else if (/Acr[ée]scimo|Outras?\s*despesas/i.test(label)) totals.other = amount;
  }
  return totals;
}

function findAccessKey(root: HTMLElement, expected?: AccessKey): AccessKey {
  const digits = (root.querySelector('.chave')?.text ?? '').replace(/\D/g, '');
  let found: AccessKey | null = null;
  if (digits.length === 44) {
    try {
      found = parseAccessKey(digits);
    } catch {
      found = null;
    }
  }
  if (expected) {
    if (found && found.value !== expected.value) {
      throw new FiscalError(
        'HTML_ACCESS_KEY_MISMATCH',
        'A nota exibida não corresponde ao QR Code lido. Abra a nota de novo a partir do QR Code.'
      );
    }
    return expected;
  }
  if (!found) {
    throw new FiscalError('HTML_ACCESS_KEY_MISSING', 'Não encontramos a chave de acesso na nota.');
  }
  return found;
}

function parseStore(root: HTMLElement, accessKey: AccessKey): ReceiptStore {
  const name = normalizeWhitespace(root.querySelector('#u20, .txtTopo')?.text ?? '');
  const lines = root
    .querySelectorAll('.txtCenter .text')
    .map((element) => normalizeWhitespace(element.text));
  const address = lines.find((line) => !/^CNPJ/i.test(line)) ?? null;
  const parts = address
    ? address
        .split(',')
        .map((part) => part.trim())
        .filter((part) => part.length > 0)
    : [];
  const uf = parts.length > 0 && UF_CODE.test(parts[parts.length - 1]!) ? parts.pop()! : null;
  const city = uf && parts.length > 0 ? parts.pop()! : null;
  // What is left reads: street, number, [complement], neighbourhood.
  const hasLocation = parts.length >= 3;
  return {
    cnpj: accessKey.issuerDocument,
    legalName: name ? name.slice(0, 200) : null,
    tradeName: null,
    street: parts[0] ?? null,
    number: parts.length >= 2 ? parts[1]! : null,
    neighborhood: hasLocation ? parts[parts.length - 1]! : null,
    city,
    uf: uf ?? accessKey.uf,
    rawAddress: parts.length > 0 || city ? normalizeWhitespace(address ?? '') : null,
  };
}

/** São Paulo prints local time (UTC-3). */
function parseEmission(pageText: string): string | null {
  const match = EMISSION.exec(pageText);
  if (!match) return null;
  const [, day, month, year, hour, minute, second = '00'] = match;
  const iso = `${year}-${month}-${day}T${hour}:${minute}:${second}-03:00`;
  return Number.isNaN(new Date(iso).getTime()) ? null : iso;
}

/** "Consumidor não identificado" is the anonymous case; any CPF/CNPJ in that section means identified. */
function detectConsumer(root: HTMLElement): boolean {
  const heading = root.querySelectorAll('h4').find((h) => /^Consumidor$/i.test(h.text.trim()));
  if (!heading) {
    // Layout changed: fail safe by looking for a CPF printed anywhere on the page.
    return CPF_LABELED.test(normalizeWhitespace(root.text));
  }
  const section = normalizeWhitespace(heading.parentNode?.text ?? '')
    .replace(/^Consumidor/i, '')
    .trim();
  if (section.length === 0 || /n[ãa]o\s+identificado/i.test(section)) return false;
  // Anything other than "not identified" counts as identified, even without a recognisable document.
  return true;
}

function normalizeWhitespace(text: string): string {
  return text.replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
}
