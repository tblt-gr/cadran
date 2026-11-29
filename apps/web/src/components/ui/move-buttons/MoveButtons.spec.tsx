import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MoveButtons } from './MoveButtons';

function renderButtons(props: { disabled?: boolean; canMoveUp?: boolean } = {}) {
  const handlers = { onMoveUp: vi.fn(), onMoveDown: vi.fn() };
  const upRef = createRef<HTMLButtonElement>();
  const downRef = createRef<HTMLButtonElement>();
  render(
    <MoveButtons
      canMoveDown
      canMoveUp={props.canMoveUp ?? true}
      disabled={props.disabled ?? false}
      downLabel="Descendre"
      downRef={downRef}
      upLabel="Monter"
      upRef={upRef}
      {...handlers}
    />,
  );
  const up = screen.getByRole('button', { name: 'Monter' }) as HTMLButtonElement;
  const down = screen.getByRole('button', { name: 'Descendre' }) as HTMLButtonElement;
  return { ...handlers, up, down, upRef, downRef };
}

describe('MoveButtons', () => {
  afterEach(cleanup);

  it('moves in both directions and exposes both buttons', () => {
    const { up, down, upRef, downRef, onMoveUp, onMoveDown } = renderButtons();
    fireEvent.click(up);
    fireEvent.click(down);

    expect(onMoveUp).toHaveBeenCalledTimes(1);
    expect(onMoveDown).toHaveBeenCalledTimes(1);
    expect(upRef.current).toBe(up);
    expect(downRef.current).toBe(down);
  });

  it('disables a direction that has no target, and both during a write', () => {
    expect(renderButtons({ canMoveUp: false }).up.disabled).toBe(true);
    cleanup();
    const writing = renderButtons({ disabled: true });
    expect(writing.up.disabled).toBe(true);
    expect(writing.down.disabled).toBe(true);
  });
});
