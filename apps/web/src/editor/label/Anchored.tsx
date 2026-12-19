import {
  arrow,
  autoUpdate,
  FloatingPortal,
  flip,
  offset,
  shift,
  size,
  useFloating,
} from '@floating-ui/react';
import { G } from '@tarkeeb/core';
import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { Button } from '../../ui/Button.tsx';
import { usePhone } from '../../ui/breakpoints.ts';
import { keepTabInside } from '../../ui/focus.ts';
import { Icon } from '../../ui/Icon.tsx';
import { onPressOutside } from '../../ui/outside.ts';
import { SheetContent } from '../../ui/Sheet.tsx';
import { focusHome } from '../vimRuntime.ts';
import styles from './LabelPopover.module.css';

/**
 * A card anchored under an element of the diagram (a part's column or a group's label), in the
 * label popover's look: caret, title row with a close button, Esc and outside clicks close it.
 * On a phone the same content goes into the editor's sheet (docs/HANDOFF-mobile.md §4a, §4d).
 */
export function Anchored({
  anchor,
  label,
  caption,
  title,
  width = G.labelPopover.roleIsm,
  onClose,
  onBack,
  state = 'enter',
  className,
  children,
}: {
  /** CSS selector of the anchor element. */
  anchor: string;
  /** Accessible name of the dialog. */
  label: string;
  /** Omit the caption and title when the content supplies its own header. */
  caption?: ReactNode;
  title?: ReactNode;
  className?: string;
  width?: number;
  onClose: () => void;
  /** Shows a Back button in the title row. */
  onBack?: () => void;
  /** Presence state from usePresence/useLinger; the exiting card is inert. */
  state?: 'enter' | 'exit';
  children: ReactNode;
}) {
  const phone = usePhone();
  const sheetRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<SVGSVGElement>(null);
  const { refs, floatingStyles, placement, middlewareData } = useFloating({
    placement: 'bottom',
    transform: false,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(G.labelPopover.offset),
      flip({ padding: G.labelPopover.viewportPadding }),
      shift({ padding: G.labelPopover.viewportPadding, crossAxis: true }),
      size({
        padding: G.labelPopover.viewportPadding,
        apply({ availableHeight, availableWidth, elements }) {
          const { style } = elements.floating;
          style.setProperty('--label-room', `${Math.floor(availableHeight)}px`);
          style.maxWidth = `${Math.floor(availableWidth)}px`;
        },
      }),
      arrow({ element: caretRef }),
    ],
  });
  useLayoutEffect(() => {
    refs.setReference(phone ? null : document.querySelector<HTMLElement>(anchor));
  }, [anchor, refs, phone]);

  // Leaving with focus inside (Esc, a pick): focus goes back to the cursor now, not a frame later,
  // so the next key is the editor's and never lands in the inert field.
  useLayoutEffect(() => {
    const box = refs.floating.current ?? sheetRef.current;
    if (state === 'exit' && box?.contains(document.activeElement)) focusHome();
  }, [state, refs]);

  // Close on a click outside the card (clicks on the diagram's own controls act first). A phone's
  // sheet closes only by ×, a drag, Back or Esc (mobile §4a).
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (state === 'exit' || phone) return;
    return onPressOutside(
      (t) =>
        !!refs.floating.current?.contains(t) ||
        !!t.closest('[data-group-label],[data-part-id],[data-nav]'),
      () => close.current(),
    );
  }, [refs, state, phone]);

  if (phone) {
    return (
      <SheetContent
        ref={sheetRef}
        label={label}
        state={state}
        kicker={caption}
        title={title}
        onBack={onBack}
        onClose={onClose}
      >
        {children}
      </SheetContent>
    );
  }

  const above = placement.startsWith('top');
  const caretX = middlewareData.arrow?.x;
  return (
    <FloatingPortal>
      <div
        ref={refs.setFloating}
        role="dialog"
        aria-modal="false"
        aria-label={label}
        tabIndex={-1}
        data-motion={above ? 'pop-up' : 'pop'}
        data-state={state}
        inert={state === 'exit'}
        className={[styles.popover, className].filter(Boolean).join(' ')}
        style={
          {
            ...floatingStyles,
            width,
            transformOrigin: `${caretX === undefined ? '50%' : `${caretX + 9}px`} ${above ? '100%' : '0'}`,
          } as CSSProperties
        }
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
          keepTabInside(e, refs.floating.current);
        }}
      >
        <svg
          ref={caretRef}
          aria-hidden="true"
          className={[styles.caret, above && styles.caretBelow].filter(Boolean).join(' ')}
          width="18"
          height="10"
          viewBox="0 0 18 10"
          style={{ left: caretX ?? 0 }}
        >
          <path d="M0 10 L9 1 L18 10" />
        </svg>
        <div className={styles.step}>
          {(caption !== undefined || title !== undefined) && (
            <div className={styles.header}>
              {onBack && (
                <Button
                  variant="secondary"
                  iconOnly
                  aria-label="Back"
                  icon={<Icon name="back" />}
                  onClick={onBack}
                />
              )}
              <div className={styles.title}>
                <span className={styles.caption}>{caption}</span>
                <span lang="ar" className={styles.word}>
                  {title}
                </span>
              </div>
              <Button
                iconOnly
                aria-label="Close"
                icon={<Icon name="close" />}
                className={styles.close}
                onClick={onClose}
              />
            </div>
          )}
          {children}
        </div>
      </div>
    </FloatingPortal>
  );
}
