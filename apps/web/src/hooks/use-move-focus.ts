import { useCallback, useEffect, useRef } from 'react';

export type MoveDirection = 'up' | 'down';

/**
 * Hands the focus back to the reorder button that was used once the write settles (saved or
 * refused): it was disabled during the request and the refetch re-inserts the moved row. When
 * that button is now disabled, the opposite one takes the focus.
 */
export function useMoveFocus(order: string, disabled: boolean) {
  const pending = useRef<{ id: string; direction: MoveDirection } | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const refs = useRef(new Map<string, (button: HTMLButtonElement | null) => void>());

  useEffect(() => {
    const target = pending.current;
    if (target === null || disabled) return;
    const preferred = buttons.current.get(`${target.id}:${target.direction}`);
    const other = buttons.current.get(`${target.id}:${target.direction === 'up' ? 'down' : 'up'}`);
    (preferred && !preferred.disabled ? preferred : other)?.focus();
    pending.current = null;
  }, [order, disabled]);

  const remember = useCallback((id: string, direction: MoveDirection) => {
    pending.current = { id, direction };
  }, []);

  // One stable callback per button, so React does not detach and reattach it on every render.
  const buttonRef = useCallback((id: string, direction: MoveDirection) => {
    const key = `${id}:${direction}`;
    let ref = refs.current.get(key);
    if (ref === undefined) {
      ref = (button) => {
        if (button === null) buttons.current.delete(key);
        else buttons.current.set(key, button);
      };
      refs.current.set(key, ref);
    }
    return ref;
  }, []);

  return { remember, buttonRef };
}
