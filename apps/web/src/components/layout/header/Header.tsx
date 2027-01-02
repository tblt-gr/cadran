import { useHeaderActionsSlot } from './HeaderActionsContext';
import type { ReactNode, Ref } from 'react';
import styles from './Header.module.css';

interface HeaderProps {
  accountSlot?: ReactNode;
  /** Phone back arrow of a detail page, drawn on the left of the title. */
  backLink?: ReactNode;
  /** Where the page sits; rendered on the left of the bar, which stays pinned while the page scrolls. */
  breadcrumb?: ReactNode;
  title: string;
  /** Receives focus after a navigation, so keyboard and screen reader users land on the new page. */
  titleRef?: Ref<HTMLHeadingElement>;
  subtitle?: ReactNode;
}

/**
 * Two rows: a thin bar pinned to the top (where the page is, the account)
 * and the title row below it, which carries the page's own actions and scrolls with the content.
 */
export function Header({
  accountSlot,
  backLink,
  breadcrumb,
  title,
  titleRef,
  subtitle,
}: HeaderProps) {
  const setActionsSlot = useHeaderActionsSlot();

  return (
    <>
      <header className={styles.bar} data-bare={accountSlot ? undefined : ''}>
        <div className={styles.trail}>{breadcrumb}</div>
        <div className={styles.actions}>{accountSlot}</div>
      </header>
      <div className={styles.titleBlock}>
        {backLink}
        <div className={styles.titleText} data-page-title>
          <h1 ref={titleRef} tabIndex={-1}>
            {title}
          </h1>
          {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
        </div>
        <div className={styles.pageActions} data-page-actions ref={setActionsSlot} />
      </div>
    </>
  );
}
