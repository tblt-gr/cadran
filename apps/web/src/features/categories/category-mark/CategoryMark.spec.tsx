import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CategoryMark } from './CategoryMark';

const mark = (container: HTMLElement) => container.firstElementChild as HTMLElement | null;

describe('CategoryMark', () => {
  afterEach(cleanup);

  it('strokes the icon in the canonical colour, decorative by default', () => {
    const { container } = render(<CategoryMark color="#aabbcc" icon="utensils" label="Repas" />);

    expect(mark(container)?.getAttribute('data-icon')).toBe('utensils');
    expect(mark(container)?.getAttribute('data-color')).toBe('#AABBCC');
    expect(mark(container)?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('path')?.getAttribute('stroke')).toBe('#AABBCC');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('draws a dot without an icon and announces its label when not decorative', () => {
    const { container } = render(
      <CategoryMark color="#2E7D32" decorative={false} icon={null} label="Courses" />,
    );

    expect(screen.getByRole('img', { name: 'Courses' }).getAttribute('title')).toBe('Courses');
    expect(mark(container)?.getAttribute('data-icon')).toBe('none');
    expect(container.querySelector('[data-color-dot] circle')?.getAttribute('fill')).toBe(
      '#2E7D32',
    );
  });

  it('draws a dot in the accent of the interface without an icon nor a colour', () => {
    const { container } = render(<CategoryMark color={null} icon={null} />);

    expect(mark(container)?.getAttribute('data-color')).toBe('var(--accent)');
    expect(container.querySelector('[data-color-dot] circle')?.getAttribute('fill')).toBe(
      'var(--accent)',
    );
  });

  it('strokes the icon in the accent when the category has no colour of its own', () => {
    const { container } = render(<CategoryMark color={null} icon="utensils" />);

    expect(container.querySelector('path')?.getAttribute('stroke')).toBe('var(--accent)');
  });

  it.each(['unknown-old-icon', '__proto__', '<svg onload=alert(1)>', 'https://evil/icon.svg'])(
    'lets no hostile value through for %s',
    (icon) => {
      const { container } = render(<CategoryMark color="url(https://evil/color)" icon={icon} />);

      expect(container.innerHTML).not.toContain('evil');
      expect(container.querySelector('svg path')).toBeNull();
    },
  );

  it.each(['#FFF', '#12345678', '#AABBCC\n', 'red', 'var(--accent)', '#000000;stroke:red'])(
    'replaces the noncanonical colour %s by the accent',
    (color) => {
      const { container } = render(<CategoryMark color={color} icon="utensils" />);

      expect(mark(container)?.getAttribute('data-color')).toBe('var(--accent)');
      expect(container.querySelector('path')?.getAttribute('stroke')).toBe('var(--accent)');
      expect(container.querySelector('[style]')).toBeNull();
    },
  );
});
