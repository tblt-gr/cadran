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
const hex = () => screen.getByRole('textbox', { name: 'Code hexadécimal' }) as HTMLInputElement;

describe('CategoryColorPicker', () => {
  afterEach(cleanup);

  it('offers No colour, the native selector and an empty hex field, starting on No colour', () => {
    render(<Picker />);

    expect(screen.getAllByRole('radio')).toHaveLength(1);
    expect(none().checked).toBe(true);
    expect(native().type).toBe('color');
    expect(hex().value).toBe('');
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

  it('selects a typed hexadecimal code and keeps the selector in step', () => {
    render(<Picker />);

    fireEvent.change(hex(), { target: { value: '#3e63dd' } });

    expect(none().checked).toBe(false);
    expect(native().value).toBe('#3e63dd');
    expect(hex().value).toBe('#3e63dd');
  });

  it('writes the selector choice into the hex field, and No colour clears both', () => {
    render(<Picker />);

    fireEvent.change(native(), { target: { value: '#bada55' } });
    expect(hex().value).toBe('#BADA55');

    fireEvent.click(none());
    expect(hex().value).toBe('');
    expect(native().value).toBe('#808080');
  });

  it('keeps an incomplete code as typed without selecting a colour', () => {
    render(<Picker />);

    fireEvent.change(hex(), { target: { value: '#12' } });

    expect(hex().value).toBe('#12');
    expect(none().checked).toBe(false);
    expect(native().closest('label')?.hasAttribute('data-selected')).toBe(false);
    fireEvent.change(hex(), { target: { value: '' } });
    expect(none().checked).toBe(true);
  });

  it('describes the hex field with the error it is given', () => {
    render(<CategoryColorPicker errorId="colour-error" onChange={vi.fn()} value="#12" />);

    expect(hex().getAttribute('aria-invalid')).toBe('true');
    expect(hex().getAttribute('aria-describedby')).toBe('colour-error');
  });

  it('tabs from No colour to the selector, then the hex field', () => {
    render(<Picker />);
    const inputs = Array.from(document.querySelectorAll('input'));

    expect(inputs).toEqual([none(), native(), hex()]);
  });
});
