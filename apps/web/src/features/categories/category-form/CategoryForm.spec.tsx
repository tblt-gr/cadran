import { createQueryClient } from '@/lib/queryClient';
import type { Category } from '@cadran/api-client';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { CategoryForm } from './CategoryForm';

const api = vi.hoisted(() => ({ listCategories: vi.fn() }));

vi.mock('@cadran/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cadran/api-client')>()),
  ...api,
}));

const category: Category = {
  id: '00000000-0000-7000-8000-0000000000c1',
  type: 'EXPENSE',
  label: 'Restaurants',
  parentId: null,
  parentLabel: null,
  icon: 'utensils',
  color: '#AABBCC',
  effectiveColor: '#AABBCC',
  effectiveIcon: 'utensils',
  defaultAnalyticAxes: ['DISCRETIONARY'],
  budgetIncluded: true,
  sortOrder: 10,
  depth: 1,
  version: 3,
  used: true,
  typeEditable: false,
  typeEditReason: 'USED',
  canAcceptChildren: true,
  archivedAt: null,
  replacement: null,
};

function success<T>(data: T) {
  return Promise.resolve({ data, response: new Response(JSON.stringify(data), { status: 200 }) });
}

function form(value = category) {
  const onSubmit = vi.fn();
  render(
    <CategoryForm
      category={value}
      onCancel={vi.fn()}
      onSubmit={onSubmit}
      pending={false}
      submitError={null}
    />,
  );
  return onSubmit;
}

describe('CategoryForm identity', () => {
  afterEach(cleanup);

  it('tells which glyph an unmarked category inherits, and not when it has its own', () => {
    form({ ...category, icon: null, effectiveIcon: 'utensils' });
    expect(screen.getByText('Hérite de l’icône « Couverts »')).toBeTruthy();
    cleanup();
    form({ ...category, icon: 'coffee', effectiveIcon: 'coffee' });
    expect(screen.queryByText(/Hérite de l’icône/)).toBeNull();
  });

  it('shows no inheritance hint when the user clears the category own color', () => {
    form();

    fireEvent.change(screen.getByLabelText('Code couleur'), { target: { value: '' } });
    expect(screen.queryByText(/Hérite de la couleur/)).toBeNull();
  });

  it('tells which ancestor color an uncolored category inherits and still submits null', () => {
    const onSubmit = form({ ...category, color: null, effectiveColor: '#112233' });

    expect(screen.getByText('Hérite de la couleur #112233')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ color: null });
  });

  it('prefills the edit selection and previews each label, icon and colour change', () => {
    const onSubmit = form();
    const preview = screen.getByRole('status', { name: 'Aperçu de la catégorie' });
    expect((screen.getByRole('radio', { name: 'Couverts' }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect((screen.getByLabelText('Code couleur') as HTMLInputElement).value).toBe('#AABBCC');
    fireEvent.change(screen.getByLabelText('Libellé'), { target: { value: ' Sorties ' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Tasse' }));
    fireEvent.change(screen.getByLabelText('Code couleur'), { target: { value: '#bada55' } });
    expect(within(preview).getByText('Sorties')).toBeTruthy();
    expect(preview.querySelector('[data-icon="coffee"]')).toBeTruthy();
    expect(preview.querySelector('[data-icon="coffee"] path')?.getAttribute('stroke')).toBe(
      '#BADA55',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSubmit).toHaveBeenCalledWith({
      type: 'EXPENSE',
      label: 'Sorties',
      color: '#BADA55',
      icon: 'coffee',
      defaultAnalyticAxes: ['DISCRETIONARY'],
      budgetIncluded: true,
      sortOrder: 10,
      version: 3,
    });
  });

  it('previews invalid and empty colour explicitly and prevents saving invalid metadata', () => {
    const onSubmit = form();
    const preview = screen.getByRole('status', { name: 'Aperçu de la catégorie' });
    fireEvent.change(screen.getByLabelText('Code couleur'), { target: { value: '#zzzzzz' } });
    expect(within(preview).getByText(/Couleur invalide : aperçu neutre/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Donner une couleur à cette catégorie' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Sans icône' }));
    expect(within(preview).getByText('Sans couleur · Sans icône')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ color: null, icon: null }));
  });

  it('requires an explicit repair of an unknown historical icon before saving', () => {
    const onSubmit = form({ ...category, icon: 'old-unavailable-key' });
    expect(screen.getByText(/Cette ancienne icône/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('radio', { name: 'Sans icône' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ icon: null }));
  });
});

describe('CategoryForm creation parent', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('drops the chosen parent, on screen and in the payload, when the type changes', async () => {
    const parent: Category = { ...category, id: '00000000-0000-7000-8000-0000000000c2' };
    api.listCategories.mockImplementation(({ query }) => {
      const items = query.type === 'EXPENSE' ? [parent] : [];
      return success({ items, page: 1, pageSize: 50, total: items.length });
    });
    const onSubmit = vi.fn();
    render(
      <QueryClientProvider client={createQueryClient()}>
        <CategoryForm onCancel={vi.fn()} onSubmit={onSubmit} pending={false} submitError={null} />
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText('Libellé'), { target: { value: 'Sorties' } });
    const parentField = screen.getByRole('combobox', { name: 'Catégorie parente' });

    parentField.focus();
    fireEvent.mouseDown(await screen.findByRole('option', { name: 'Restaurants' }));
    expect((parentField as HTMLInputElement).value).toBe('Restaurants');

    fireEvent.change(screen.getByRole('combobox', { name: 'Type' }), {
      target: { value: 'INCOME' },
    });

    expect(
      (screen.getByRole('combobox', { name: 'Catégorie parente' }) as HTMLInputElement).value,
    ).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'INCOME', parentId: null }),
    );
  });
});
