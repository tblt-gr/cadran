import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Tooltip } from './Tooltip';

afterEach(cleanup);

it('shows the label on hover and on focus, and hides it afterwards', () => {
  render(
    <Tooltip label="Cœur">
      <button type="button">Choisir</button>
    </Tooltip>,
  );
  const button = screen.getByRole('button');

  expect(document.querySelector('[role="tooltip"]')).toBeNull();
  fireEvent.mouseEnter(button.parentElement as HTMLElement);
  expect(document.querySelector('[role="tooltip"]')?.textContent).toBe('Cœur');
  fireEvent.mouseLeave(button.parentElement as HTMLElement);
  expect(document.querySelector('[role="tooltip"]')).toBeNull();

  fireEvent.focus(button);
  expect(document.querySelector('[role="tooltip"]')?.textContent).toBe('Cœur');
  fireEvent.blur(button);
  expect(document.querySelector('[role="tooltip"]')).toBeNull();
});
