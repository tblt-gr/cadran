import type { ReactNode } from 'react';
import styles from './InterfaceSection.module.css';

interface InterfaceSectionProps {
  /** Unique on the screen; the section and its heading are named after it. */
  id: string;
  title: string;
  /** One line saying what the choices of the section change. */
  description: string;
  children: ReactNode;
}

/** One block of the Interface settings; its chrome is static, so it never waits for a query. */
export function InterfaceSection({ id, title, description, children }: InterfaceSectionProps) {
  const titleId = `${id}-title`;

  return (
    <section aria-labelledby={titleId} className={`card ${styles.section}`} id={id}>
      <header className={styles.header}>
        <h3 id={titleId}>{title}</h3>
        <p>{description}</p>
      </header>
      {children}
    </section>
  );
}
