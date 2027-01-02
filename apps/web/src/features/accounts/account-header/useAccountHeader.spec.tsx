import type { Account } from '@cadran/api-client';
import { cleanup, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import '@/i18n';
import {
  HeaderTitleProvider,
  useHeaderSubtitleValue,
  useHeaderTitleValue,
} from '@/components/layout/header/HeaderTitleContext';
import { useAccountHeader } from './useAccountHeader';

const account = { label: 'Livret', institution: 'Banque X', productCode: 'P' } as Account;

afterEach(cleanup);

describe('useAccountHeader', () => {
  it('publishes the account name without a subtitle: institution and product are in the panel', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <HeaderTitleProvider>{children}</HeaderTitleProvider>
    );
    const { result } = renderHook(
      () => {
        useAccountHeader('/x', account);
        return [useHeaderTitleValue('/x'), useHeaderSubtitleValue('/x')] as const;
      },
      { wrapper },
    );

    expect(result.current).toEqual(['Livret', undefined]);
  });

  it('publishes the closing day of a closed account under its name', () => {
    function Title() {
      useAccountHeader('/x', { ...account, status: 'CLOSED', closedOn: '2026-05-14' } as Account);
      return <p>{useHeaderSubtitleValue('/x')}</p>;
    }
    render(
      <HeaderTitleProvider>
        <Title />
      </HeaderTitleProvider>,
    );

    expect(screen.getByText('Compte clôturé le 14/05/2026')).toBeTruthy();
  });
});
