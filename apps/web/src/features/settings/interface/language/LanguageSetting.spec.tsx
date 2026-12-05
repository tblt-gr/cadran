import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InterfacePreferences } from '@cadran/api-client';
import { LanguageSetting } from './LanguageSetting';

const preferences = { language: 'fr' } as InterfacePreferences;

describe('LanguageSetting', () => {
  afterEach(cleanup);

  it('lists each language in its own language and reports the choice', () => {
    const onChange = vi.fn();
    render(<LanguageSetting onChange={onChange} preferences={preferences} />);

    expect(screen.getByRole('option', { name: 'Français' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'English' })).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Langue' }), {
      target: { value: 'en' },
    });

    expect(onChange).toHaveBeenCalledWith({ language: 'en' });
  });

  it('keeps the control real and disabled while the preference loads', () => {
    render(<LanguageSetting onChange={vi.fn()} preferences={null} />);

    const select = screen.getByRole('combobox', { name: 'Langue' }) as HTMLSelectElement;
    expect(select.disabled).toBe(true);
    expect(select.value).toBe('fr');
  });
});
