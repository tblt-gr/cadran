import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { InlineError } from './InlineError';

afterEach(cleanup);

describe('InlineError', () => {
  it('announces the message and offers a retry only when one can help', () => {
    const onRetry = vi.fn();
    const { rerender } = render(<InlineError message="Lecture impossible." onRetry={onRetry} />);

    expect(screen.getByRole('alert').textContent).toContain('Lecture impossible.');
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(onRetry).toHaveBeenCalledOnce();

    rerender(<InlineError message="Écriture refusée." />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
