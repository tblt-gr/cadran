import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReorderStatus } from './ReorderStatus';

const labels = { retryLabel: 'Réessayer', reloadLabel: 'Recharger' };

describe('ReorderStatus', () => {
  afterEach(cleanup);

  it('announces a saved move without any alert', () => {
    render(
      <ReorderStatus
        announcement="Déplacé"
        failureMessage={null}
        onReload={vi.fn()}
        onRetry={null}
        {...labels}
      />,
    );

    expect(screen.getByRole('status').textContent).toBe('Déplacé');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('offers to retry and reload a refused move', () => {
    const onRetry = vi.fn();
    const onReload = vi.fn();
    render(
      <ReorderStatus
        announcement={null}
        failureMessage="Échec."
        onReload={onReload}
        onRetry={onRetry}
        {...labels}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Recharger' }));

    expect(screen.getByRole('alert').textContent).toContain('Échec.');
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('offers only to reload when the move cannot be replayed', () => {
    render(
      <ReorderStatus
        announcement={null}
        failureMessage="Ordre périmé."
        onReload={vi.fn()}
        onRetry={null}
        {...labels}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Recharger' })).toBeTruthy();
  });
});
