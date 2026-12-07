const MONTHS_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];
const MONTHS_LONG = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];
const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "R$ 1.234,56" without relying on Intl (unavailable on some Hermes builds). */
export function formatCurrency(
  value: number | null | undefined,
  options: { symbol?: boolean } = {}
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }
  const symbol = options.symbol ?? true;
  const negative = value < 0;
  const cents = Math.round(Math.abs(value) * 100);
  const integer = Math.floor(cents / 100).toString();
  const fraction = (cents % 100).toString().padStart(2, '0');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${negative ? '-' : ''}${symbol ? 'R$ ' : ''}${grouped},${fraction}`;
}

/** Splits a currency amount for the large-price treatment: "R$", "196", ",02". */
export function splitCurrency(value: number): {
  symbol: string;
  integer: string;
  fraction: string;
} {
  const formatted = formatCurrency(value, { symbol: false });
  const [integer = '0', fraction = '00'] = formatted.split(',');
  return { symbol: 'R$', integer, fraction: `,${fraction}` };
}

/** Quantities as printed on receipts: 1.888 -> "1,888", 2 -> "2". */
export function formatQuantity(value: number, unit?: string | null): string {
  const rounded = Math.round(value * 1000) / 1000;
  const text = Number.isInteger(rounded)
    ? rounded.toString()
    : rounded.toFixed(3).replace(/0+$/, '').replace('.', ',');
  const unitText = unit ? ` ${unit.toLowerCase()}` : '';
  return `${text}${unitText}`;
}

export function formatDate(
  iso: string | null | undefined,
  style: 'short' | 'long' | 'weekday' = 'short'
): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const day = date.getDate();
  const month = date.getMonth();
  const year = date.getFullYear();
  if (style === 'long') return `${day} de ${MONTHS_LONG[month]} de ${year}`;
  if (style === 'weekday') return `${WEEKDAYS_SHORT[date.getDay()]}, ${day} ${MONTHS_SHORT[month]}`;
  return `${day} ${MONTHS_SHORT[month]} ${year}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  return `${formatDate(iso)} às ${hours}:${minutes}`;
}

export function monthName(date: Date = new Date()): string {
  return MONTHS_LONG[date.getMonth()] ?? '';
}

/** "dez", "jan"... for axis labels; `monthIndex` is 0-based like `Date#getMonth`. */
export function monthShortName(monthIndex: number): string {
  return MONTHS_SHORT[((monthIndex % 12) + 12) % 12] ?? '';
}

/** "R$ 1.235" for tight spaces (chart labels): rounds to whole reais. */
export function formatCurrencyCompact(value: number): string {
  const rounded = Math.round(Math.abs(value));
  const grouped = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${value < 0 ? '-' : ''}R$ ${grouped}`;
}

export function formatCnpj(digits: string): string {
  if (!/^\d{14}$/.test(digits)) return digits;
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

/** Store names come upper-cased from receipts; "MAGLIONI RIBEIRO & CIA LTDA" -> "Maglioni Ribeiro & Cia Ltda". */
/** Portuguese connectives that stay lower-case inside a title ("Avenida Princesa do Sul"). */
const LOWER_CASE_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'com', 'sem', 'para']);

export function titleCase(text: string): string {
  return text
    .toLowerCase()
    .split(/(\s+)/)
    .map((part, index) => {
      if (/^\s+$/.test(part)) return part;
      if (index > 0 && LOWER_CASE_WORDS.has(part)) return part;
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join('');
}
