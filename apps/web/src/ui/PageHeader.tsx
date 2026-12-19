import type { ComponentProps, ReactNode } from 'react';
import { Link } from 'react-router';
import { buttonClass } from './Button.tsx';
import { Icon } from './Icon.tsx';
import styles from './PageHeader.module.css';

/** Shared paper surface and centred frame. Each page owns its navigation and actions. */
export function PageHeader({
  children,
  className,
  rowClassName,
}: {
  children: ReactNode;
  className?: string;
  rowClassName?: string;
}) {
  return (
    <header className={[styles.surface, className].filter(Boolean).join(' ')}>
      <div className={[styles.row, rowClassName].filter(Boolean).join(' ')}>{children}</div>
    </header>
  );
}

export function BackPageHeader({
  back,
  title,
  children,
}: {
  back: { href: string; label: string; bookTitle: string };
  title: string;
  children?: ReactNode;
}) {
  return (
    <PageHeader rowClassName={styles.leaf}>
      <div className={styles.identity}>
        <Link
          to={back.href}
          aria-label={back.label}
          title={back.label}
          className={buttonClass('secondary', false, styles.back)}
        >
          <Icon name="back" />
          <span className={styles.backLabel}>{back.label}</span>
          <span className={styles.compactBack}>Back</span>
        </Link>
        <div className={styles.titleBlock}>
          <h1 className={styles.title}>{title}</h1>
          {back.href !== '/' && (
            <span dir="auto" className={styles.context} title={back.bookTitle}>
              {back.bookTitle}
            </span>
          )}
        </div>
      </div>
      {children && <div className={styles.actions}>{children}</div>}
    </PageHeader>
  );
}

export function HeaderSearch({
  label,
  ...props
}: Omit<ComponentProps<'input'>, 'aria-label' | 'type' | 'className'> & { label: string }) {
  return (
    <div className={styles.search}>
      <Icon className={styles.searchIcon} name="search" />
      <input
        className={styles.field}
        type="search"
        aria-label={label}
        autoCapitalize="none"
        autoCorrect="off"
        {...props}
      />
    </div>
  );
}
