import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { CategoryRedirection } from './CategoryRedirection';

const replacement = {
  kind: 'REPLACEMENT' as const,
  targetId: '0197b2a0-0000-7000-8000-000000000001',
  targetLabel: 'Loisirs',
  effectiveFrom: '2026-10-01',
};

describe('CategoryRedirection', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it('shows the effective calendar day in a browser west of UTC', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles');

    render(<CategoryRedirection replacement={replacement} />);

    expect(screen.getByText('Remplacée par « Loisirs » à partir du 1 octobre 2026')).toBeTruthy();
  });

  it('shows a replacement without a date as such', () => {
    render(<CategoryRedirection replacement={{ ...replacement, effectiveFrom: null }} />);

    expect(screen.getByText('Remplacée par « Loisirs »')).toBeTruthy();
  });
});
