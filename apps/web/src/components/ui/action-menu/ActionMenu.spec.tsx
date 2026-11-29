import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActionMenu, type ActionMenuItem } from './ActionMenu';

afterEach(cleanup);

function item(id: string, extra: Partial<ActionMenuItem> = {}): ActionMenuItem {
  return { icon: 'more', id, label: id, onSelect: vi.fn(), text: id, ...extra };
}

function open(items: ActionMenuItem[]) {
  render(<ActionMenu items={items} label="Actions de la ligne" />);
  const trigger = screen.getByRole('button', { name: 'Actions de la ligne' });
  fireEvent.click(trigger);
  return trigger;
}

describe('ActionMenu', () => {
  it('exposes a named menu of menu items and takes the focus on the first enabled one', () => {
    const trigger = open([
      item('Archiver', { disabled: true, hint: 'Solde non nul' }),
      item('Modifier'),
      item('Supprimer'),
    ]);

    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(screen.getByRole('menu', { name: 'Actions de la ligne' })).toBeTruthy();
    const items = screen.getAllByRole('menuitem');
    expect(items.map((element) => element.tabIndex)).toEqual([-1, -1, -1]);
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Modifier' }));
    expect(items[0].getAttribute('aria-describedby')).toBe(screen.getByText('Solde non nul').id);
  });

  it('moves with the arrows, Home and End, skipping a disabled item', () => {
    open([item('Modifier'), item('Archiver', { disabled: true }), item('Supprimer')]);
    const first = screen.getByRole('menuitem', { name: 'Modifier' });
    const last = screen.getByRole('menuitem', { name: 'Supprimer' });

    fireEvent.keyDown(first, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(last, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: 'End' });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(last, { key: 'Home' });
    expect(document.activeElement).toBe(first);
  });

  it.each(['Tab', 'Escape'])('closes on %s and gives the focus back to its trigger', (key) => {
    const trigger = open([item('Modifier')]);
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });

    fireEvent(screen.getByRole('menuitem', { name: 'Modifier' }), event);

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    // Tab keeps its default action, so the browser moves on from the trigger.
    expect(event.defaultPrevented).toBe(false);
  });

  it('closes after an action and returns the focus first', () => {
    const onSelect = vi.fn();
    const trigger = open([item('Modifier', { onSelect })]);

    fireEvent.click(screen.getByRole('menuitem', { name: 'Modifier' }));

    expect(onSelect).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps a checkable menu open while its selection changes', () => {
    const onSelect = vi.fn();
    open([item('Taxes', { checked: true, onSelect })]);
    const entry = screen.getByRole('menuitemcheckbox', { name: 'Taxes' });

    expect(entry.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(entry);
    fireEvent.click(entry);

    expect(onSelect).toHaveBeenCalledOnce();
    expect(screen.getByRole('menu')).toBeTruthy();
  });
});
