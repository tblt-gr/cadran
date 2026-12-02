import type { ComponentPropsWithoutRef } from 'react';
import styles from './TitledBox.module.css';

interface TitledBoxProps extends ComponentPropsWithoutRef<'fieldset'> {
  title: string;
}

/** A bordered group whose title sits on the top border. */
export function TitledBox({ children, className, title, ...props }: TitledBoxProps) {
  return (
    <fieldset {...props} className={className ? `${styles.box} ${className}` : styles.box}>
      <legend className={styles.title}>{title}</legend>
      {children}
    </fieldset>
  );
}
