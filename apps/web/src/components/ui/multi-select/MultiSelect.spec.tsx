import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { Modal } from '@/components/ui/modal/Modal';
import { MultiSelect } from './MultiSelect';

afterEach(cleanup);

const options = [
  { value: 'BUY', label: 'Achat' },
  { value: 'SELL', label: 'Vente' },
] as const;

function Field() {
  const [value, setValue] = useState<('BUY' | 'SELL')[]>([]);
  return (
    <MultiSelect
      countLabel={(count) => `${count} types`}
      emptyLabel="Tous les types"
      label="Types"
      onChange={setValue}
      options={options}
      value={value}
    />
  );
}

function open() {
  const trigger = screen.getByRole('button', { name: /^Types/ });
  trigger.focus();
  fireEvent.click(trigger);
  return trigger;
}

describe('MultiSelect', () => {
  it('sizes itself on every summary through a sizer hidden from assistive technology', () => {
    const { container } = render(<Field />);
    const sizer = container.querySelector('[data-sizer]')!;

    expect(sizer.getAttribute('aria-hidden')).toBe('true');
    expect([...sizer.children].map((child) => child.textContent)).toEqual([
      'Achat',
      'Vente',
      'Tous les types',
      '2 types',
    ]);
    expect(screen.getByRole('button', { name: 'Types Tous les types' })).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(1);

    open();
    expect(screen.getByRole('checkbox', { name: 'Achat' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Types' }).contains(sizer)).toBe(false);
  });

  it('discloses a labelled group of native checkboxes in the Tab order', () => {
    render(<Field />);
    const trigger = screen.getByRole('button', { name: /^Types/ });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.hasAttribute('aria-haspopup')).toBe(false);

    open();

    const group = screen.getByRole('group', { name: 'Types' });
    expect(trigger.getAttribute('aria-controls')).toBe(group.id);
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes.map((box) => box.closest('label')?.textContent)).toEqual(['Achat', 'Vente']);
    for (const box of boxes) {
      expect(box.tabIndex).toBe(0);
      expect(box.hasAttribute('aria-hidden')).toBe(false);
    }
  });

  it('toggles a native checkbox, which Space activates, and keeps the group open', () => {
    render(<Field />);
    open();
    const box = screen.getByRole('checkbox', { name: 'Achat' }) as HTMLInputElement;
    box.focus();

    // jsdom does not turn Space into the native activation click.
    fireEvent.click(box);
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(box.checked).toBe(false);
    expect(screen.getByRole('group', { name: 'Types' })).toBeTruthy();
  });

  it('closes on Escape back to the trigger without closing the surrounding dialog', () => {
    const close = vi.fn();
    render(
      <Modal close={close} intent="create" title="Opération">
        <Field />
      </Modal>,
    );
    const trigger = open();
    const box = screen.getByRole('checkbox', { name: 'Achat' });
    box.focus();

    fireEvent.keyDown(box, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Types' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(close).not.toHaveBeenCalled();

    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(close).toHaveBeenCalledOnce();
  });

  it('stays open while the focus is inside the field and closes when it leaves', () => {
    render(
      <>
        <Field />
        <button type="button">Ailleurs</button>
      </>,
    );
    open();

    fireEvent.blur(screen.getByRole('button', { name: /^Types/ }), {
      relatedTarget: screen.getByRole('checkbox', { name: 'Achat' }),
    });
    expect(screen.getByRole('group', { name: 'Types' })).toBeTruthy();

    screen.getByRole('checkbox', { name: 'Achat' }).focus();
    fireEvent.blur(screen.getByRole('checkbox', { name: 'Achat' }), {
      relatedTarget: screen.getByRole('button', { name: 'Ailleurs' }),
    });
    expect(screen.queryByRole('group', { name: 'Types' })).toBeNull();
  });
});
