/**
 * Who sees a purchase or a list: the whole household or only the person who created it. Prices always
 * feed the shared catalog; visibility is about the record, never about the price history.
 */
export type Visibility = 'FAMILY' | 'PERSONAL';

export const VISIBILITY_OPTIONS: { value: Visibility; label: string }[] = [
  { value: 'FAMILY', label: 'Da família' },
  { value: 'PERSONAL', label: 'Só minha' },
];

export function isVisibility(value: unknown): value is Visibility {
  return value === 'FAMILY' || value === 'PERSONAL';
}

/** Normalises what the database returns (plain text) into the union. */
export function asVisibility(value: string | null | undefined): Visibility {
  return value === 'PERSONAL' ? 'PERSONAL' : 'FAMILY';
}

export function visibilityLabel(value: string | null | undefined): string {
  return asVisibility(value) === 'PERSONAL' ? 'Pessoal' : 'Da família';
}
