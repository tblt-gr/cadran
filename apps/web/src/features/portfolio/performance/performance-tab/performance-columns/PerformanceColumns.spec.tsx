import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it } from 'vitest';
import '@/i18n';
import { lineColumns } from '@/features/portfolio/performance/performance-tab/lineColumns';
import { columnsPatch, PERFORMANCE_COLUMN_IDS, shownColumns } from './performanceColumnChoice';
import { PerformanceColumns } from './PerformanceColumns';

function Picker({ initial = PERFORMANCE_COLUMN_IDS }: { initial?: readonly string[] }) {
  const [selected, setSelected] = useState<readonly string[]>(initial);
  return <PerformanceColumns selected={selected} onChange={setSelected} />;
}

afterEach(cleanup);

const open = () => fireEvent.click(screen.getByRole('button', { name: 'Colonnes affichées' }));
const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });

it('declares the same ids as the table columns', () => {
  expect(lineColumns.map((column) => column.id)).toEqual([...PERFORMANCE_COLUMN_IDS]);
});

it('keeps the known stored ids in table order and falls back to every column', () => {
  expect(shownColumns(['taxes', 'unknown', 'gain'])).toEqual(['gain', 'taxes']);
  expect(shownColumns([])).toEqual(PERFORMANCE_COLUMN_IDS);
  expect(shownColumns(['unknown'])).toEqual(PERFORMANCE_COLUMN_IDS);
  expect(shownColumns(undefined)).toEqual(PERFORMANCE_COLUMN_IDS);
});

it('stores one account, prunes the accounts that are gone and drops an all-columns entry', () => {
  const current = { performanceColumns: { a: ['gain'], gone: ['fees'] } };
  expect(columnsPatch('b', ['taxes'], ['a', 'b'])(current).performanceColumns).toEqual({
    a: ['gain'],
    b: ['taxes'],
  });
  expect(columnsPatch('a', PERFORMANCE_COLUMN_IDS)(current).performanceColumns).toEqual({
    gone: ['fees'],
  });
});

it('toggles a column and keeps at least one', () => {
  render(<Picker initial={['taxes']} />);
  open();
  expect(box('Taxes').disabled).toBe(true);
  fireEvent.click(box('Gain'));
  expect(box('Taxes').disabled).toBe(false);
});

it('closes with Escape and outside press, and restores trigger focus', () => {
  render(<Picker />);
  const trigger = screen.getByRole('button', { name: 'Colonnes affichées' });
  expect(trigger.className).toContain('icon-button');
  expect(screen.queryByRole('group')).toBeNull();
  open();
  expect(screen.getByRole('group', { name: 'Colonnes affichées' })).toBeTruthy();
  expect(document.activeElement?.getAttribute('type')).toBe('checkbox');
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('group')).toBeNull();
  expect(document.activeElement).toBe(trigger);
  open();
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole('group')).toBeNull();
});
