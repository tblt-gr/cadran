import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingSummary } from './SettingSummary';

afterEach(cleanup);

describe('SettingSummary', () => {
  it('keeps the real button and draws a block while the summary loads', () => {
    const { container } = render(
      <SettingSummary actionLabel="Modifier" disabled onEdit={vi.fn()} summary={null} />,
    );

    expect(container.querySelector('p [data-skeleton]')).toBeTruthy();
    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Modifier' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('shows the summary and opens the editor', () => {
    const onEdit = vi.fn();
    render(
      <SettingSummary actionLabel="Modifier" disabled={false} onEdit={onEdit} summary="2 axes" />,
    );

    expect(screen.getByText('2 axes')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Modifier' }));
    expect(onEdit).toHaveBeenCalledOnce();
  });

  it('offers no button to a reader', () => {
    render(<SettingSummary actionLabel="Modifier" disabled={false} summary="2 axes" />);

    expect(screen.queryByRole('button')).toBeNull();
  });
});
