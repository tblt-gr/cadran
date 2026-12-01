import { Children, isValidElement, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { ModalActions } from './ModalActions';
import styles from './FormLayout.module.css';

interface ModalFormProps extends ComponentPropsWithoutRef<'form'> {
  /** Kept above the scrolling fields, so it stays visible while they move. */
  header?: ReactNode;
}

/** The fields scroll independently of the footer, while native form ownership remains intact. */
export function ModalForm({ children, className, header, ...props }: ModalFormProps) {
  const parts = Children.toArray(children);
  const isActions = (part: (typeof parts)[number]) =>
    isValidElement(part) && part.type === ModalActions;

  return (
    <form
      {...props}
      className={className ? `${styles.form} ${className}` : styles.form}
      data-modal-form
    >
      {header ? <div className={styles.header}>{header}</div> : null}
      <div className={styles.content} data-form-content>
        {parts.filter((part) => !isActions(part))}
      </div>
      {parts.filter(isActions)}
    </form>
  );
}
