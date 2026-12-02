import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { TitledBox } from './TitledBox';

afterEach(cleanup);

it('names its group with the title and keeps the caller class and attributes', () => {
  render(
    <TitledBox aria-describedby="hint" className="extra" title="Axes">
      <span>Contenu</span>
    </TitledBox>,
  );

  const group = screen.getByRole('group', { name: 'Axes' });
  expect(group.classList.contains('extra')).toBe(true);
  expect(group.getAttribute('aria-describedby')).toBe('hint');
  expect(group.textContent).toBe('AxesContenu');
});
