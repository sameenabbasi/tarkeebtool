import type { Case } from '@tarkeeb/core';
import type { CSSProperties, HTMLAttributes } from 'react';
import styles from './Chip.module.css';

type ChipProps = HTMLAttributes<HTMLSpanElement> & {
  kind: 'type' | 'construction' | 'role' | 'rolePlaceholder' | 'status';
  /** Role chips take their colours from the case. */
  case?: Case;
  /** Or from a construction's colour (a CSS colour), when the diagram colours by group. */
  tone?: string;
};

export function Chip({ kind, case: c, tone, className, style, ...rest }: ChipProps) {
  const vars =
    kind === 'role' && tone
      ? ({
          '--chip-edge': tone,
          '--chip-fill': `color-mix(in srgb, ${tone} 14%, var(--surface-paper))`,
          '--chip-text': `color-mix(in srgb, ${tone} 72%, var(--ink))`,
        } as CSSProperties)
      : kind === 'role' && c
        ? ({
            '--chip-edge': `var(--case-${c}-edge)`,
            '--chip-fill': `var(--case-${c}-fill)`,
            '--chip-text': `var(--case-${c}-text)`,
          } as CSSProperties)
        : undefined;
  const ar = kind !== 'status';
  return (
    <span
      lang={ar ? 'ar' : undefined}
      dir={ar ? 'rtl' : undefined}
      className={[styles.chip, styles[kind], className].filter(Boolean).join(' ')}
      style={{ ...vars, ...style }}
      {...rest}
    />
  );
}
