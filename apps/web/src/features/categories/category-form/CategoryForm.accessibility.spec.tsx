import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import '@/i18n';
import { CategoryForm } from './CategoryForm';
afterEach(cleanup);
function renderForm() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <CategoryForm pending={false} submitError={null} onCancel={vi.fn()} onSubmit={vi.fn()} />
    </QueryClientProvider>,
  );
}

it('associates category validation with the invalid label', () => {
  renderForm();
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
  const input = document.querySelector('[aria-invalid="true"]')!;
  const id = input.getAttribute('aria-describedby');
  expect(id).toBeTruthy();
  expect(document.getElementById(id!)?.textContent).toBeTruthy();
});

it('moves between the General and Appearance tabs with the arrow keys', () => {
  renderForm();
  const general = screen.getByRole('tab', { name: 'Général' });
  const appearance = screen.getByRole('tab', { name: 'Apparence' });
  expect(general.getAttribute('tabindex')).toBe('0');
  expect(appearance.getAttribute('tabindex')).toBe('-1');

  general.focus();
  fireEvent.keyDown(general, { key: 'ArrowRight' });

  expect(document.activeElement).toBe(appearance);
  expect(appearance.getAttribute('aria-selected')).toBe('true');
  expect(screen.getByRole('radio', { name: 'Sans couleur' })).toBeTruthy();
});
