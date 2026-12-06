import type { InterfacePreferences } from '@cadran/api-client';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { AppearanceSetting } from './AppearanceSetting';

const preferences = { theme: 'dark', accent: 'platine' } as InterfacePreferences;

afterEach(cleanup);

function mockups(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-theme]')];
}

describe('AppearanceSetting', () => {
  it('shows the stored choice and reports the new one', () => {
    const onChange = vi.fn();
    render(<AppearanceSetting onChange={onChange} preferences={preferences} />);

    const themes = screen.getByRole('group', { name: 'Thème' });
    expect((screen.getByRole('radio', { name: /^Sombre/ }) as HTMLInputElement).checked).toBe(true);
    expect(themes.querySelectorAll('input[type="radio"]')).toHaveLength(3);
    expect((screen.getByRole('radio', { name: 'platine' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getAllByRole('radio')).toHaveLength(9);

    fireEvent.click(screen.getByRole('radio', { name: /^Système/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'orchidée' }));

    expect(onChange.mock.calls).toEqual([[{ theme: 'system' }], [{ accent: 'orchidee' }]]);
  });

  it('draws each theme with its own tokens and the chosen colour, the system tile in halves', () => {
    render(
      <AppearanceSetting onChange={vi.fn()} preferences={{ ...preferences, accent: 'azur' }} />,
    );

    expect(mockups().map((mockup) => mockup.dataset.theme)).toEqual([
      'dark',
      'light',
      'dark',
      'light',
    ]);
    expect(mockups().every((mockup) => mockup.dataset.accent === 'azur')).toBe(true);
    expect(mockups().every((mockup) => mockup.getAttribute('aria-hidden') === 'true')).toBe(true);
  });

  it('names a tile by its theme alone, the check and the pictures being decorative', () => {
    render(<AppearanceSetting onChange={vi.fn()} preferences={preferences} />);

    expect(screen.getByRole('radio', { name: 'Sombre' })).toBeTruthy();
  });

  it('keeps the real controls, disabled and unchosen, while loading', () => {
    render(<AppearanceSetting onChange={vi.fn()} preferences={null} />);

    expect(screen.getByRole('group', { name: 'Thème' }).matches(':disabled')).toBe(true);
    expect(screen.getByRole('group', { name: 'Couleur principale' }).matches(':disabled')).toBe(
      true,
    );
    expect(screen.queryByRole('radio', { checked: true })).toBeNull();
  });
});
