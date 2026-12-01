import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { CategoryColorPicker } from './CategoryColorPicker';

function Picker({ initial = '' }: { initial?: string }) {
  const [value, onChange] = useState(initial);
  return <CategoryColorPicker onChange={onChange} value={value} />;
}

const none = () => screen.getByRole('radio', { name: 'Sans couleur' }) as HTMLInputElement;
const native = () => screen.getByLabelText('Sélecteur de couleur') as HTMLInputElement;

describe('CategoryColorPicker', () => {
  afterEach(cleanup);

  it('offers only No colour and the native selector, starting on No colour', () => {
    render(<Picker />);

    expect(screen.getAllByRole('radio')).toHaveLength(1);
    expect(none().checked).toBe(true);
    expect(native().type).toBe('color');
    expect(screen.queryByLabelText('Code couleur')).toBeNull();
    expect(screen.queryByText('Couleur personnalisée')).toBeNull();
  });

  it('picks a colour, then clears back to No colour', () => {
    const onChange = vi.fn();
    render(<CategoryColorPicker onChange={onChange} value="" />);

    fireEvent.change(native(), { target: { value: '#3e63dd' } });
    expect(onChange).toHaveBeenLastCalledWith('#3E63DD');

    cleanup();
    render(<Picker initial="#3E63DD" />);
    expect(none().checked).toBe(false);
    fireEvent.click(none());
    expect(none().checked).toBe(true);
  });

  it('keeps a stored colour, whatever its value, in the selector', () => {
    render(<Picker initial="#AABBCC" />);

    expect(native().value).toBe('#aabbcc');
    expect(none().checked).toBe(false);
    expect(native().closest('label')?.querySelector('[data-selected-mark]')).toBeTruthy();
    expect(native().closest('label')?.hasAttribute('data-selected')).toBe(true);
  });

  it('tabs from No colour to the selector', () => {
    render(<Picker />);
    const inputs = Array.from(document.querySelectorAll('input'));

    expect(inputs).toEqual([none(), native()]);
  });
});
