import type { ButtonHTMLAttributes, CSSProperties } from 'react';
import studio from '../styles/instruments.module.css';
import { Icon } from './Icon.tsx';
import styles from './Tile.module.css';

export type TileProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  edge?: string;
  textColour?: string;
  labelled?: boolean;
  /** A type is recorded, so the tile does not have the unlabelled dash. */
  typed?: boolean;
  selected?: boolean;
  picked?: boolean;
  pending?: boolean;
  hiddenWord?: boolean;
  /** Shows the small ink dot: this part is in a vocab bank. */
  inBank?: boolean;
  /** The learner highlighted it (diagram notes). */
  highlight?: boolean;
  /** The learner wrote a note on it: a small corner mark. */
  noted?: boolean;
};

/** A word part as a pressable tile. Colours are CSS variable references. */
export function Tile({
  edge,
  textColour,
  labelled = true,
  typed = false,
  selected = false,
  picked = false,
  pending = false,
  hiddenWord = false,
  inBank = false,
  highlight = false,
  noted = false,
  className,
  style,
  children,
  ...rest
}: TileProps) {
  const vars = { '--tile-edge': edge, '--tile-text': textColour } as CSSProperties;
  return (
    <button
      type="button"
      lang="ar"
      dir="rtl"
      aria-pressed={selected || picked}
      data-cursor={selected ? '' : undefined}
      data-picked={picked ? '' : undefined}
      data-pending={pending ? '' : undefined}
      className={[
        styles.tile,
        !labelled && !typed && styles.unlabelled,
        selected && studio.cursor,
        hiddenWord && styles.hidden,
        highlight && styles.highlight,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ ...vars, ...style }}
      {...rest}
    >
      {inBank && (
        <>
          <span aria-hidden="true" className={styles.dot} />
          <span className="visually-hidden">, in vocab bank</span>
        </>
      )}
      {/* The caller's accessible name says "has a note". */}
      {noted && <span aria-hidden="true" className={styles.noteMark} />}
      {picked && (
        <span className={studio.pickMark} aria-hidden="true" data-pick-mark="">
          <Icon name="check" size={12} strokeWidth={2.5} />
        </span>
      )}
      {pending && <span className={studio.sourceMark} aria-hidden="true" data-source-mark="" />}
      {children}
    </button>
  );
}
