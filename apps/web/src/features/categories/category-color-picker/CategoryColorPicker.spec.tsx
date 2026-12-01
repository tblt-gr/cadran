import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { CategoryColorPicker } from './CategoryColorPicker';

function Picker({ initial = '' }: { initial?: string }) {
  const [value, onChange] = useState(initial);
  return <CategoryColorPicker onChange={onChange} value={value} />;
}

const radio = (name: string) => screen.getByRole('radio', { name }) as HTMLInputElement;
const hex = () => screen.getByLabelText('Code couleur') as HTMLInputElement;
const native = () => screen.getByLabelText('Sélecteur de couleur') as HTMLInputElement;

describe('CategoryColorPicker', () => {
  afterEach(cleanup);

  it('offers one native radio group: no colour, ten swatches, then a custom colour', () => {
    render(<Picker />);
    const radios = screen.getAllByRole('radio') as HTMLInputElement[];

    expect(radios.map((input) => input.closest('label')?.textContent)).toEqual([
      'Sans couleur',
      'Rouge',
      'Orange',
      'Ambre',
      'Vert',
      'Sarcelle',
      'Cyan',
      'Bleu',
      'Violet',
      'Rose',
      'Gris',
      'Couleur personnalisée',
    ]);
    expect(new Set(radios.map((input) => input.name)).size).toBe(1);
    expect(radio('Sans couleur').checked).toBe(true);
    expect(screen.queryByLabelText('Code couleur')).toBeNull();
    expect(screen.queryByLabelText('Sélecteur de couleur')).toBeNull();
  });

  it('selects a swatch and reports its value, then clears back to no colour', () => {
    const onChange = vi.fn();
    render(<CategoryColorPicker onChange={onChange} value="#E5484D" />);
    expect(radio('Rouge').checked).toBe(true);
    // The selected mark is a drawn check, shown by the stylesheet beside the checked radio only.
    expect(radio('Rouge').closest('label')?.querySelector('[data-selected-mark]')).toBeTruthy();

    fireEvent.click(radio('Bleu'));
    expect(onChange).toHaveBeenLastCalledWith('#3E63DD');
    fireEvent.click(radio('Sans couleur'));
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('reveals the native control and the exact value for a custom colour', () => {
    render(<Picker />);

    fireEvent.click(radio('Couleur personnalisée'));

    expect(radio('Couleur personnalisée').checked).toBe(true);
    expect(hex().value).toBe('#808080');
    expect(native().value).toBe('#808080');
  });

  it('shows a stored colour outside the swatches as custom, with its value', () => {
    render(<Picker initial="#AABBCC" />);

    expect(radio('Couleur personnalisée').checked).toBe(true);
    expect(hex().value).toBe('#AABBCC');
  });

  it('stays custom while a typed value happens to match a swatch', () => {
    render(<Picker initial="#AABBCC" />);

    fireEvent.change(hex(), { target: { value: '#e5484d' } });

    expect(radio('Couleur personnalisée').checked).toBe(true);
    expect(radio('Rouge').checked).toBe(false);
  });

  it('synchronizes the editable hex with the native picker in both directions', () => {
    render(<Picker initial="#808080" />);

    fireEvent.change(hex(), { target: { value: '#aabbcc' } });
    expect(native().value).toBe('#aabbcc');

    fireEvent.change(native(), { target: { value: '#123456' } });
    expect(hex().value).toBe('#123456');
  });

  it('describes invalid hex without propagating it to the native colour input', () => {
    render(<Picker initial="#808080" />);

    fireEvent.change(hex(), { target: { value: '#zzzzzz' } });

    expect(hex().getAttribute('aria-invalid')).toBe('true');
    expect(
      document.getElementById(hex().getAttribute('aria-describedby') ?? '')?.textContent,
    ).toContain('#RRGGBB');
    // A half-typed value must not drag the swatch to black mid-edit.
    expect(native().value).toBe('#808080');
  });
});
