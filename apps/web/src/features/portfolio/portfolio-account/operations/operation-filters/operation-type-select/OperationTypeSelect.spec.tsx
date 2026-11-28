import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OperationTypeSelect } from './OperationTypeSelect';

afterEach(cleanup);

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
});
