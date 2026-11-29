import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryState } from './QueryState';

afterEach(cleanup);

describe('QueryState', () => {
  it('announces an error and offers to retry it', () => {
    const retry = vi.fn();
    render(<QueryState kind="error" title="Failed" description="Why" onRetry={retry} />);

    expect(screen.getByRole('alert').textContent).toContain('Why');
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('offers no retry on an error that cannot be retried', () => {
    render(<QueryState kind="error" title="Failed" />);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('announces a refusal without any retry', () => {
    render(<QueryState kind="unauthorized" title="Refused" onRetry={vi.fn()} />);

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows an empty panel with its action and without a role', () => {
    render(<QueryState kind="empty" title="Nothing" action={<button type="button">Add</button>} />);

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Add' })).toBeTruthy();
  });

  it('keeps level 2 headings unless level 3 is asked for', () => {
    render(
      <>
        <QueryState kind="empty" title="Second" />
        <QueryState kind="empty" title="Third" headingLevel={3} />
      </>,
    );

    expect(screen.getByRole('heading', { name: 'Second', level: 2 })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Third', level: 3 })).toBeTruthy();
  });
});
