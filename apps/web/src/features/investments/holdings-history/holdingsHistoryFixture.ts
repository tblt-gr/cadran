import type { AccountGroup, HoldingsHistory } from '@cadran/api-client';

const PEA_ID = '00000000-0000-7000-8000-0000000000a1';
const CTO_ID = '00000000-0000-7000-8000-0000000000a2';
const GROUP_ID = '00000000-0000-7000-8000-0000000000f1';
const MSCI_ID = '00000000-0000-7000-8000-0000000000b1';
const ACTION_ID = '00000000-0000-7000-8000-0000000000b2';

const DATES = ['2026-09-30', '2026-10-31', '2026-11-30'];

/** The accounts of the holdings fixture over three month ends, the last one partial for the CTO. */
export function accountHistoryFixture(overrides: Partial<HoldingsHistory> = {}): HoldingsHistory {
  return {
    by: 'ACCOUNT',
    from: null,
    to: '2026-12-04',
    assetCode: 'EUR',
    reason: null,
    truncated: false,
    dates: DATES,
    series: [
      {
        key: CTO_ID,
        kind: 'ACCOUNT',
        label: 'CTO',
        accountId: CTO_ID,
        primaryGroupId: GROUP_ID,
        values: ['1400.00', '1510.00', null],
      },
      {
        key: PEA_ID,
        kind: 'ACCOUNT',
        label: 'PEA',
        accountId: PEA_ID,
        primaryGroupId: GROUP_ID,
        values: ['900.00', '1000.00', '1100.00'],
      },
    ],
    ...overrides,
  };
}

/** The instruments of the holdings fixture, plus the accounts valued as a total. */
export function instrumentHistoryFixture(
  overrides: Partial<HoldingsHistory> = {},
): HoldingsHistory {
  return {
    ...accountHistoryFixture(),
    by: 'INSTRUMENT',
    series: [
      {
        key: ACTION_ID,
        kind: 'INSTRUMENT',
        label: 'Action A',
        accountId: null,
        primaryGroupId: null,
        values: [null, '1000.00', '1100.00'],
      },
      {
        key: MSCI_ID,
        kind: 'INSTRUMENT',
        label: 'MSCI World',
        accountId: null,
        primaryGroupId: null,
        values: ['2300.00', '2510.00', '2600.00'],
      },
      {
        key: 'UNSPLIT',
        kind: 'UNSPLIT',
        label: 'Comptes valorisés en total',
        accountId: null,
        primaryGroupId: null,
        values: ['800.00', '800.00', null],
      },
    ],
    ...overrides,
  };
}

export function groupFixture(
  resolvedColor = '#6fa8dc',
  colorMode: AccountGroup['colorMode'] = 'CUSTOM',
): AccountGroup {
  return { id: GROUP_ID, resolvedColor, colorMode, parentId: null } as AccountGroup;
}
