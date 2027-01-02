import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import '@/i18n';
import { ClosedAccountSubtitle } from './ClosedAccountSubtitle';

afterEach(cleanup);

it('states the closing day and explains behind the "i" how to reopen', () => {
  render(<ClosedAccountSubtitle closedOn="2026-05-14" />);

  expect(screen.getByText('Compte clôturé le 14/05/2026')).toBeTruthy();
  expect(screen.queryByText(/effacez la date de clôture/)).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Ce que permet un compte clôturé' }));
  const dialog = screen.getByRole('dialog', { name: 'Compte clôturé' });
  expect(within(dialog).getByText(/effacez la date de clôture/)).toBeTruthy();
});
