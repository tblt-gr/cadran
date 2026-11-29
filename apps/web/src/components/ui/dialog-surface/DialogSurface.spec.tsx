import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DialogSurface } from './DialogSurface';

afterEach(cleanup);

function renderSurface(close: () => void, dismissOnBackdrop?: boolean) {
  render(
    <DialogSurface
      ariaLabel="Dialogue"
      backdropClassName="backdrop"
      className="panel"
      close={close}
      dismissOnBackdrop={dismissOnBackdrop}
    >
      <input aria-label="Libellé" />
    </DialogSurface>,
  );
  const dialog = screen.getByRole('dialog', { name: 'Dialogue' });
  return { dialog, backdrop: dialog.parentElement as HTMLElement };
}

function press(down: Element, up: Element, clicked: Element) {
  fireEvent.mouseDown(down);
  fireEvent.mouseUp(up);
  fireEvent.click(clicked);
}

describe('DialogSurface', () => {
  it('closes on a full click on the backdrop', () => {
    const close = vi.fn();
    const { backdrop } = renderSurface(close);

    fireEvent.mouseDown(backdrop);
    expect(close).not.toHaveBeenCalled();
    fireEvent.mouseUp(backdrop);
    fireEvent.click(backdrop);
    expect(close).toHaveBeenCalledOnce();
  });

  it('stays open when a drag crosses the edge of the dialog in either direction', () => {
    const close = vi.fn();
    const { backdrop } = renderSurface(close);
    const field = screen.getByRole('textbox', { name: 'Libellé' });

    // The browser dispatches the click of such a drag on the common ancestor, the backdrop.
    press(field, backdrop, backdrop);
    press(backdrop, field, backdrop);
    press(field, field, field);
    expect(close).not.toHaveBeenCalled();
  });

  it('does not reuse an earlier backdrop press', () => {
    const close = vi.fn();
    const { backdrop } = renderSurface(close);

    press(backdrop, backdrop, backdrop);
    fireEvent.click(backdrop);
    expect(close).toHaveBeenCalledOnce();
  });

  it('never closes from the backdrop when dismissal is off', () => {
    const close = vi.fn();
    const { backdrop } = renderSurface(close, false);

    press(backdrop, backdrop, backdrop);
    expect(close).not.toHaveBeenCalled();
  });

  it('returns the focus to its opener after a backdrop click', async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      const opener = useRef<HTMLButtonElement>(null);
      return (
        <>
          <button onClick={() => setOpen(true)} ref={opener} type="button">
            Ouvrir
          </button>
          {open ? (
            <DialogSurface
              ariaLabel="Dialogue"
              backdropClassName="backdrop"
              className="panel"
              close={() => setOpen(false)}
              returnFocus={opener}
            >
              <button type="button">Corps</button>
            </DialogSurface>
          ) : null}
        </>
      );
    }
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Ouvrir' });
    fireEvent.click(opener);
    const backdrop = screen.getByRole('dialog').parentElement as HTMLElement;
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Corps' })),
    );

    press(backdrop, backdrop, backdrop);
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });
});
