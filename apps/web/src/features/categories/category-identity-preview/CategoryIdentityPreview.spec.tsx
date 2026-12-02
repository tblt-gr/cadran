import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import '@/i18n';
import { CategoryIdentityPreview } from './CategoryIdentityPreview';

describe('CategoryIdentityPreview', () => {
  afterEach(cleanup);

  it('shows the identity under a titled box, without icon name nor hex code', () => {
    render(<CategoryIdentityPreview color="#BADA55" icon="coffee" label="Sorties" />);

    expect(screen.getByRole('group', { name: 'Aperçu de la catégorie' })).toBeTruthy();
    const status = screen.getByRole('status', { name: 'Aperçu de la catégorie' });
    const visible = status.cloneNode(true) as HTMLElement;
    visible.querySelector('.sr-only')?.remove();
    expect(visible.textContent).toBe('Sorties');
    expect(status.querySelector('[data-icon="coffee"]')).toBeTruthy();
  });

  it('keeps the colour and icon available to assistive technology', () => {
    render(<CategoryIdentityPreview color="#BADA55" icon="coffee" label="Sorties" />);

    expect(screen.getByText('#BADA55 · Tasse').className).toBe('sr-only');
  });
});
