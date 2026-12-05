import type { InterfacePreferences } from '@cadran/api-client';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { AppearanceSetting } from './AppearanceSetting';

const preferences = { theme: 'dark', accent: 'platine' } as InterfacePreferences;

afterEach(cleanup);

describe('AppearanceSetting', () => {
  it('shows the stored choice and reports the new one', () => {
    const onChange = vi.fn();
    render(<AppearanceSetting onChange={onChange} preferences={preferences} />);

    expect(screen.getByRole('button', { name: 'Sombre' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect((screen.getByRole('radio', { name: 'platine' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getAllByRole('radio')).toHaveLength(6);

    fireEvent.click(screen.getByRole('button', { name: 'Système' }));
    fireEvent.click(screen.getByRole('radio', { name: 'orchidée' }));

    expect(onChange.mock.calls).toEqual([[{ theme: 'system' }], [{ accent: 'orchidee' }]]);
  });

  it('keeps the real controls, disabled and unchosen, while loading', () => {
    render(<AppearanceSetting onChange={vi.fn()} preferences={null} />);

    for (const name of ['Sombre', 'Clair', 'Système']) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
    }
    expect(screen.getByRole('group', { name: 'Couleur principale' }).matches(':disabled')).toBe(
      true,
    );
    expect(screen.queryByRole('radio', { checked: true })).toBeNull();
  });
});
