import type { Category } from '@cadran/api-client';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CategoryTreeSelect } from './CategoryTreeSelect';
import { categoryTreeOptions } from './categoryTreeOptions';

afterEach(cleanup);

function category(id: string, label: string, parentId: string | null, sortOrder = 1): Category {
  return {
    id,
    label,
    parentId,
    sortOrder,
    effectiveColor: null,
    effectiveIcon: null,
    archivedAt: null,
  } as Category;
}

const categories = new Map(
  [
    category('a1', 'Courses', 'a'),
    category('a', 'Alimentation', null),
    category('b', 'Transport', null, 2),
  ].map((item) => [item.id, item]),
);

const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });

function renderTree(
  eligible: (item: Category) => boolean,
  selected: string[] = [],
  full = false,
  onToggle = vi.fn(),
) {
  render(
    <CategoryTreeSelect
      emptyLabel="Vide"
      full={full}
      legend="Catégories"
      onToggle={onToggle}
      options={categoryTreeOptions(categories, eligible)}
      selected={selected}
    />,
  );
  return onToggle;
}

describe('CategoryTreeSelect', () => {
  it('shows an ineligible parent of an eligible child as a disabled row, in tree order', () => {
    const onToggle = renderTree((item) => item.id === 'a1');
    expect(screen.getAllByRole('checkbox').map((item) => item.getAttribute('aria-label'))).toEqual([
      'Alimentation',
      'Alimentation › Courses',
    ]);
    expect(box('Alimentation').disabled).toBe(true);
    fireEvent.click(box('Alimentation › Courses'));
    expect(onToggle).toHaveBeenCalledWith('a1');
  });

  it('keeps an eligible parent enabled even when its child comes first', () => {
    renderTree(() => true);
    expect(box('Alimentation').disabled).toBe(false);
  });

  it('disables unchecked rows at the limit', () => {
    renderTree(() => true, ['a'], true);
    expect(box('Alimentation').disabled).toBe(false);
    expect(box('Transport').disabled).toBe(true);
  });

  it('states when nothing is eligible', () => {
    renderTree(() => false);
    expect(screen.getByText('Vide')).toBeTruthy();
  });
});
