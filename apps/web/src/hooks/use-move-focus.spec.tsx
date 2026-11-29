import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useMoveFocus } from './use-move-focus';

function Harness({
  order,
  disabled,
  upDisabled = false,
}: {
  order: string;
  disabled: boolean;
  upDisabled?: boolean;
}) {
  const focus = useMoveFocus(order, disabled);
  return (
    <>
      <button
        disabled={disabled || upDisabled}
        onClick={() => focus.remember('a', 'up')}
        ref={focus.buttonRef('a', 'up')}
        type="button"
      >
        up
      </button>
      <button disabled={disabled} ref={focus.buttonRef('a', 'down')} type="button">
        down
      </button>
    </>
  );
}

const button = (name: string) => screen.getByRole('button', { name });

describe('useMoveFocus', () => {
  afterEach(cleanup);

  it('returns to the pressed button once the write settles', () => {
    const view = render(<Harness disabled={false} order="a|b" />);
    fireEvent.click(button('up'));
    view.rerender(<Harness disabled order="a|b" />);
    expect(document.activeElement).not.toBe(button('up'));
    view.rerender(<Harness disabled={false} order="b|a" />);

    expect(document.activeElement).toBe(button('up'));
  });

  it('takes the opposite button when the pressed one ends disabled', () => {
    const view = render(<Harness disabled={false} order="a|b" />);
    fireEvent.click(button('up'));
    view.rerender(<Harness disabled={false} order="b|a" upDisabled />);

    expect(document.activeElement).toBe(button('down'));
  });

  it('moves no focus when nothing was remembered', () => {
    const view = render(<Harness disabled={false} order="a|b" />);
    view.rerender(<Harness disabled={false} order="b|a" />);

    expect(document.activeElement).toBe(document.body);
  });
});
