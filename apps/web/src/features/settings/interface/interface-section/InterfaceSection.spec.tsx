import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { InterfaceSection } from './InterfaceSection';

afterEach(cleanup);

describe('InterfaceSection', () => {
  it('is a region named by its level 3 heading, with its description and content', () => {
    render(
      <InterfaceSection description="Ce que la section change." id="settings-x" title="Rapports">
        <button type="button">Modifier</button>
      </InterfaceSection>,
    );

    const region = screen.getByRole('region', { name: 'Rapports' });
    expect(within(region).getByRole('heading', { level: 3, name: 'Rapports' })).toBeTruthy();
    expect(within(region).getByText('Ce que la section change.')).toBeTruthy();
    expect(within(region).getByRole('button', { name: 'Modifier' })).toBeTruthy();
  });
});
