import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { keepTabInside } from './focus.ts';
import styles from './Popover.module.css';

export interface PopoverProps {
  onClose: () => void;
  /** Position in the positioned parent: below an anchor (`top`, its bottom edge) or above one
   * (`bottom`, distance from the parent's bottom edge; the caret then points down). */
  top?: number;
  bottom?: number;
  left: number;
  width?: number;
  /** Caret x, relative to the popover's left edge (points at the anchor). */
  caretX: number;
  label: string;
  className?: string;
  /** Reports the popover's bottom edge so the parent can grow to fit it. */
  onBottom?: (bottom: number) => void;
  /** Close on a click outside (default true). */
  closeOnOutside?: boolean;
  /** Presence state from usePresence; a popover with none just pops in on mount. */
  state?: 'enter' | 'exit';
  children: ReactNode;
}

/**
 * Anchored panel with a caret; closes on Escape or an outside click. Focus moves into it when it
 * opens (unless its content already took it) and Tab stays inside; the owner hands focus back to
 * its opener when it closes. With focus inside, no editor shortcut fires (role="dialog").
 */
export function Popover({
  onClose,
  top,
  bottom,
  left,
  width,
  caretX,
  label,
  className,
  onBottom,
  closeOnOutside = true,
  state = 'enter',
  children,
}: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state === 'exit') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (closeOnOutside && ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [onClose, closeOnOutside, state]);

  // After the content's own effects (the split popover focuses its letter keys itself).
  useEffect(() => {
    const el = ref.current;
    if (state !== 'enter' || !el || el.contains(document.activeElement)) return;
    const first = el.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex="0"]',
    );
    (first ?? el).focus({ preventScroll: true });
  }, [state]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !onBottom) return;
    const report = () => onBottom(el.offsetTop + el.offsetHeight);
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => {
      ro.disconnect();
      onBottom(0);
    };
  }, [onBottom]);

  const above = bottom !== undefined;
  // Grows from the caret: opening downward from its top edge, upward from its bottom edge.
  const style: CSSProperties = {
    ...(above ? { bottom } : { top }),
    left,
    width,
    transformOrigin: `${caretX}px ${above ? '100%' : '0'}`,
  };
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={(e) => keepTabInside(e, ref.current)}
      data-motion={above ? 'pop-up' : 'pop'}
      data-state={state}
      inert={state === 'exit'}
      className={[styles.popover, above && styles.above, className].filter(Boolean).join(' ')}
      style={style}
    >
      <svg
        aria-hidden="true"
        className={styles.caret}
        width="18"
        height="10"
        viewBox="0 0 18 10"
        style={{ left: caretX - 9 }}
      >
        <path d="M0 10 L9 1 L18 10" />
      </svg>
      {children}
    </div>
  );
}
