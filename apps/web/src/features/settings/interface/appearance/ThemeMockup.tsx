import type { Accent, Theme } from '@/lib/appearance';
import styles from './ThemeMockup.module.css';

interface ThemeMockupProps {
  /** A resolved theme: the system choice is two mock-ups, see `ThemeTile`. */
  theme: Exclude<Theme, 'system'>;
  accent: Accent;
  className?: string;
}

/**
 * A small interface drawn from the tokens of its own theme and accent: the attributes on its root
 * re-scope the shared tokens, so it shows its theme whatever the current one is. Decorative.
 */
export function ThemeMockup({ theme, accent, className }: ThemeMockupProps) {
  return (
    <span
      aria-hidden="true"
      className={className === undefined ? styles.mockup : `${styles.mockup} ${className}`}
      data-accent={accent}
      data-theme={theme}
    >
      <span className={styles.sidebar}>
        <span className={styles.entry} />
        <span className={styles.entry} />
        <span className={styles.entry} />
      </span>
      <span className={styles.content}>
        <span className={styles.tabs}>
          <span className={styles.tab} />
          <span className={styles.tabIdle} />
        </span>
        <span className={styles.plate}>
          <span className={styles.line} />
          <span className={styles.lineShort} />
        </span>
        <span className={styles.button} />
      </span>
    </span>
  );
}
