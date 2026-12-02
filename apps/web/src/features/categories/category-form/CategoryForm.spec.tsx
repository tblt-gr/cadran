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

function openTab(name: 'Général' | 'Apparence') {
  fireEvent.click(screen.getByRole('tab', { name }));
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

    openTab('Apparence');
    fireEvent.click(screen.getByRole('radio', { name: 'Sans couleur' }));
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
    openTab('Apparence');
    expect((screen.getByRole('radio', { name: 'Sans couleur' }) as HTMLInputElement).checked).toBe(
      false,
    );
    expect((screen.getByRole('radio', { name: 'Couverts' }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect((screen.getByLabelText('Sélecteur de couleur') as HTMLInputElement).value).toBe(
      '#aabbcc',
    );
    fireEvent.change(screen.getByLabelText('Libellé'), { target: { value: ' Sorties ' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Tasse' }));
    fireEvent.change(screen.getByLabelText('Sélecteur de couleur'), {
      target: { value: '#bada55' },
    });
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

  it('previews an empty colour and icon explicitly and saves them as null', () => {
    const onSubmit = form();
    const preview = screen.getByRole('status', { name: 'Aperçu de la catégorie' });
    openTab('Apparence');
    fireEvent.click(screen.getByRole('radio', { name: 'Sans couleur' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Sans icône' }));
    expect(within(preview).getByText('Sans couleur · Sans icône').className).toBe('sr-only');
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ color: null, icon: null }));
  });

  it('saves a typed hexadecimal code in the canonical format', () => {
    const onSubmit = form();
    openTab('Apparence');

    fireEvent.change(screen.getByRole('textbox', { name: 'Code hexadécimal' }), {
      target: { value: '#bada55' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ color: '#BADA55' }));
  });

  it.each(['#12', 'BADA55', '#GGGGGG', '#1234567'])(
    'blocks the invalid code %s, selects Appearance and focuses the field',
    (code) => {
      const onSubmit = form();
      openTab('Apparence');
      const field = screen.getByRole('textbox', { name: 'Code hexadécimal' });
      fireEvent.change(field, { target: { value: code } });
      expect(screen.queryByRole('alert')).toBeNull();
      openTab('Général');

      fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

      expect(onSubmit).not.toHaveBeenCalled();
      expect(screen.getByRole('tab', { name: 'Apparence' }).getAttribute('aria-selected')).toBe(
        'true',
      );
      expect(document.activeElement).toBe(field);
      expect(field.getAttribute('aria-invalid')).toBe('true');
      expect(screen.getByRole('alert').textContent).toContain('#RRGGBB');
    },
  );

  it('requires an explicit repair of an unknown historical icon before saving', () => {
    const onSubmit = form({ ...category, icon: 'old-unavailable-key' });
    expect(screen.getByText(/Cette ancienne icône/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('tab', { name: 'Apparence' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Sans icône' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Sans icône' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ icon: null }));
  });
});

describe('CategoryForm tabs', () => {
  afterEach(cleanup);

  it('keeps the preview above the two tabs and each setting in its own panel', () => {
    form();
    const preview = screen.getByRole('status', { name: 'Aperçu de la catégorie' });
    const tablist = screen.getByRole('tablist', { name: 'Réglages de la catégorie' });
    expect(preview.compareDocumentPosition(tablist)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(preview.closest('[role="tabpanel"]')).toBeNull();

    const general = screen.getByRole('tabpanel', { name: 'Général' });
    expect(within(general).getByLabelText('Libellé')).toBeTruthy();
    expect(within(general).getByLabelText('Ordre d’affichage')).toBeTruthy();
    expect(general.querySelector('input[type="color"], input[type="search"]')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();

    openTab('Apparence');
    const appearance = screen.getByRole('tabpanel', { name: 'Apparence' });
    expect(within(appearance).getByRole('group', { name: 'Couleur' })).toBeTruthy();
    expect(within(appearance).getByRole('group', { name: 'Icône' })).toBeTruthy();
    expect(within(appearance).queryByLabelText('Libellé')).toBeNull();
  });

  it('keeps every input across tab changes and sends the same request body', () => {
    const onSubmit = form({ ...category, color: '#E5484D' });
    fireEvent.change(screen.getByLabelText('Libellé'), { target: { value: 'Sorties' } });
    fireEvent.change(screen.getByLabelText('Ordre d’affichage'), { target: { value: '7' } });
    openTab('Apparence');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'tasse' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Tasse' }));
    openTab('Général');
    expect((screen.getByLabelText('Libellé') as HTMLInputElement).value).toBe('Sorties');
    openTab('Apparence');
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('tasse');

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSubmit).toHaveBeenCalledWith({
      type: 'EXPENSE',
      label: 'Sorties',
      color: '#E5484D',
      icon: 'coffee',
      defaultAnalyticAxes: ['DISCRETIONARY'],
      budgetIncluded: true,
      sortOrder: 7,
      version: 3,
    });
  });

  it('selects the General tab and focuses the label when it is invalid', () => {
    const onSubmit = form();
    fireEvent.change(screen.getByLabelText('Libellé'), { target: { value: '' } });
    openTab('Apparence');

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('tab', { name: 'Général' }).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: /^Libellé/ }));
  });

  it('opens the advanced fields to focus an invalid order', () => {
    form({ ...category, sortOrder: 0, defaultAnalyticAxes: [] });
    const order = screen.getByLabelText('Ordre d’affichage');
    expect(order.closest('details')?.open).toBe(false);
    fireEvent.change(order, { target: { value: 'x' } });
    openTab('Apparence');

    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(order.closest('details')?.open).toBe(true);
    expect(screen.getByRole('tab', { name: 'Général' }).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(order);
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
