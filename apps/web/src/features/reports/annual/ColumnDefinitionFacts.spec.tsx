import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import i18n from 'i18next';
import '@/i18n';
import englishTexts from '@/locales/en/translation.json';
import { annualReport } from './annualFixtures';
import { ColumnDefinitionFacts } from './ColumnDefinitionFacts';

i18n.addResourceBundle('en', 'translation', englishTexts);

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('fr');
});

const column = (id: string) => ({ ...annualReport.columns[0]!, id });

describe('ColumnDefinitionFacts', () => {
  it.each([
    ['account:a1', /^Valeur du compte =/, /^Le seul compte de la colonne/, /^Account value =/],
    ['category:c1', /^Total de la catégorie =/, /^Montants comptabilisés/, /^Category total =/],
    ['group:g1', /^Valeur du groupe =/, /^Comptes éligibles du groupe/, /^Group value =/],
    ['axis:FIXED', /^Dépenses de l’axe =/, /^Ventilations comptabilisées/, /^Axis spending =/],
  ])('explains %s with its own sentence', async (id, formula, scope, english) => {
    const view = render(
      <dl>
        <ColumnDefinitionFacts column={column(id)} />
      </dl>,
    );
    expect(screen.getByText(formula)).toBeTruthy();
    expect(screen.getByText(scope)).toBeTruthy();
    view.unmount();

    await i18n.changeLanguage('en');
    render(
      <dl>
        <ColumnDefinitionFacts column={column(id)} />
      </dl>,
    );
    expect(screen.getByText(english)).toBeTruthy();
  });

  it('falls back to the server texts for a column the client has no key for', () => {
    render(
      <dl>
        <ColumnDefinitionFacts column={column('unheardOf')} />
      </dl>,
    );
    expect(screen.getByText('cash income (server text)')).toBeTruthy();
    expect(screen.getByText('income scope (server text)')).toBeTruthy();
  });
});
