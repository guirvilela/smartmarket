import { fireEvent, render, screen } from '@testing-library/react-native';

import { SuggestionChips } from '@/features/lists/suggestion-chips';
import type { ListSuggestionRow } from '@/lib/supabase/types';

function suggestion(product_id: string, product_name: string, unit: string | null): ListSuggestionRow {
  return {
    product_id,
    product_name,
    unit,
    in_other_lists: 0,
    purchases: 1,
    last_seen_at: '2026-12-05T00:00:00Z',
  };
}

const rows = [
  suggestion('p1', 'CAFE PILAO 500G', 'UN'),
  suggestion('p2', 'BANANA PRATA KG', 'KG'),
  suggestion('p3', 'ARROZ TIO JOAO T1 5KG', null),
];

describe('SuggestionChips', () => {
  it('shows one chip per suggestion not already in the list', async () => {
    await render(
      <SuggestionChips suggestions={rows} excludeIds={new Set(['p2'])} onAdd={jest.fn()} />
    );

    expect(screen.getByText('Cafe Pilao 500g')).toBeTruthy();
    expect(screen.getByText('Arroz Tio Joao T1 5kg')).toBeTruthy();
    expect(screen.queryByText('Banana Prata Kg')).toBeNull();
  });

  it('renders nothing when every suggestion is already in the list', async () => {
    const { toJSON } = await render(
      <SuggestionChips suggestions={rows} excludeIds={new Set(['p1', 'p2', 'p3'])} onAdd={jest.fn()} />
    );

    expect(toJSON()).toBeNull();
  });

  it('hands the tapped suggestion to onAdd and re-enables the chip once it settles', async () => {
    let finish: () => void = () => {};
    const onAdd = jest.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    await render(<SuggestionChips suggestions={rows} excludeIds={new Set()} onAdd={onAdd} />);

    const chip = screen.getByLabelText('Adicionar Cafe Pilao 500g à lista');
    // fireEvent settles only when the press handler does, and the handler waits for onAdd.
    const press = fireEvent.press(chip);
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd).toHaveBeenCalledWith(rows[0]);

    finish();
    await press;
    expect(chip).not.toBeDisabled();
  });

  it('re-enables the chip when the add fails (the caller shows the error)', async () => {
    const onAdd = jest.fn(() => Promise.reject(new Error('offline')));
    await render(<SuggestionChips suggestions={rows} excludeIds={new Set()} onAdd={onAdd} />);

    const chip = screen.getByLabelText('Adicionar Banana Prata Kg à lista');
    await fireEvent.press(chip);

    expect(onAdd).toHaveBeenCalledWith(rows[1]);
    expect(chip).not.toBeDisabled();
  });
});
