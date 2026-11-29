import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FormField } from './FormField';

function Field(props: { error?: string; hint?: string; fullWidth?: boolean }) {
  return (
    <FormField label="Libellé" {...props}>
      {({ fieldId, describedBy }) => <input aria-describedby={describedBy} id={fieldId} />}
    </FormField>
  );
}

const messageOf = (input: Element) =>
  document.getElementById(input.getAttribute('aria-describedby') ?? '');

describe('FormField', () => {
  afterEach(cleanup);

  it('describes the control with its message, outside the label that names it', () => {
    const { container } = render(<Field hint="Conseil" />);
    const input = screen.getByRole('textbox', { name: 'Libellé' });

    expect(messageOf(input)?.textContent).toBe('Conseil');
    expect(container.querySelector('label small')).toBeNull();
  });

  it('replaces the hint with the error', () => {
    render(<Field error="Requis" hint="Conseil" />);

    expect(messageOf(screen.getByRole('textbox', { name: 'Libellé' }))?.textContent).toBe('Requis');
    expect(screen.queryByText('Conseil')).toBeNull();
  });

  it('has no description without a message, and spans the grid on request', () => {
    const { container } = render(<Field fullWidth />);

    expect(screen.getByRole('textbox').getAttribute('aria-describedby')).toBeNull();
    expect(container.firstElementChild?.getAttribute('data-span')).toBe('full');
  });

  it('never shares an id between two instances', () => {
    render(
      <>
        <Field hint="Un" />
        <Field hint="Deux" />
      </>,
    );
    const [first, second] = screen.getAllByRole('textbox') as [HTMLElement, HTMLElement];

    expect(first.id).not.toBe(second.id);
    expect(first.getAttribute('aria-describedby')).not.toBe(
      second.getAttribute('aria-describedby'),
    );
  });
});
