import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import en from '@/locales/en/translation.json';
import { OperationTypeSelect } from './OperationTypeSelect';

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('fr');
});

describe('OperationTypeSelect', () => {
  it('offers insurance types without ordinary deposits, withdrawals or security transfers', () => {
    render(<OperationTypeSelect accountKind="INSURANCE_CONTRACT" onChange={vi.fn()} value={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Types d’opération Tous les types' }));
    expect(screen.getByRole('checkbox', { name: 'Versement' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Rachat total' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Retrait' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Transfert de titres entrant' })).toBeNull();
  });
  it('stays closed until the trigger opens the type group', () => {
    render(<OperationTypeSelect onChange={vi.fn()} value={[]} />);

    expect(screen.queryByRole('group', { name: 'Types d’opération' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Types d’opération Tous les types' }));

    expect(screen.getByRole('checkbox', { name: 'Achat' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Scission' })).toBeTruthy();
  });

  it('adds and removes a type without closing the group', () => {
    const onChange = vi.fn();
    const { rerender } = render(<OperationTypeSelect onChange={onChange} value={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Types d’opération Tous les types' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Achat' }));

    expect(onChange).toHaveBeenCalledWith(['BUY']);
    expect(screen.getByRole('group', { name: 'Types d’opération' })).toBeTruthy();

    rerender(<OperationTypeSelect onChange={onChange} value={['BUY']} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Achat' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('names the single selected type and counts several', () => {
    const { rerender } = render(<OperationTypeSelect onChange={vi.fn()} value={['BUY']} />);
    expect(screen.getByRole('button', { name: 'Types d’opération Achat' }).textContent).toBe(
      'Achat',
    );

    rerender(<OperationTypeSelect onChange={vi.fn()} value={['BUY', 'SELL']} />);
    expect(screen.getByRole('button', { name: 'Types d’opération 2 types' }).textContent).toBe(
      '2 types',
    );
  });

  it.each([
    ['fr', 'Types d’opération', 'Tous les types', '2 types'],
    ['en', 'Operation types', 'All types', '2 types'],
  ])('translates the closed summaries in %s', async (language, label, all, two) => {
    // The Vitest setup only loads French.
    i18n.addResourceBundle('en', 'translation', en);
    await i18n.changeLanguage(language);
    const { container, rerender } = render(<OperationTypeSelect onChange={vi.fn()} value={[]} />);
    expect(screen.getByRole('button', { name: `${label} ${all}` }).textContent).toBe(all);
    const sizer = container.querySelector('[data-sizer]')!;
    expect([...sizer.children].map((child) => child.textContent)).toContain(all);

    rerender(<OperationTypeSelect onChange={vi.fn()} value={['BUY', 'SELL']} />);
    expect(screen.getByRole('button', { name: `${label} ${two}` }).textContent).toBe(two);
  });
});
