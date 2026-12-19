import {
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { Button } from './Button.tsx';
import { keepTabInside } from './focus.ts';
import { Icon, type IconName } from './Icon.tsx';
import { keyboardInset, onKeyboard } from './keyboard.ts';
import { DUR, prefersReducedMotion, SHEET_CLOSE_AT, SHEET_FLICK } from './motion.ts';
import styles from './Sheet.module.css';

/**
 * The bottom sheet (docs/HANDOFF-mobile.md §4a, §4g; phase 4). On a phone every menu is a sheet,
 * one at a time, over the action bar; on its side it docks beside the rail. The label flow's
 * menus share one non-modal sheet (the diagram stays tappable): the editor keeps the frame up
 * (`Sheet` + `SheetSlot`) and each menu renders its content into it (`SheetContent`), so the
 * content swaps in place while the sheet stays put. ⋯ is a modal sheet with a scrim; Contents,
 * the inspector, notes, How it works and the key list are full-height modal sheets (`full`, phase
 * 5: 12 px from the top, one column).
 *
 * Closing: ×, a drag down (1:1, closes past ⅓ or on a flick, else snaps back), the phone's Back
 * (a history entry stands for the sheet), Esc. With the phone's keyboard up its bottom sits on the
 * keyboard (`ui/keyboard.ts`, §4j).
 */

// ---------------------------------------------------------------- the phone's Back

/** Dismiss callbacks of the sheets that are up, the newest last. */
const up: (() => void)[] = [];
const KEY = 'tarkeebSheet';
let pushed = false;
let ignorePops = 0;
let scheduled = false;
let listening = false;

/** One history entry stands for "a sheet is up". Settled once per tick, so a sheet that closes
 * and another that opens in the same moment (or React's double effects) keep the one entry. */
function reconcile() {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    const state = window.history.state as Record<string, unknown> | null;
    if (up.length && !pushed) {
      // The router's own state is kept, so it still knows where it is.
      window.history.pushState({ ...(state ?? {}), [KEY]: true }, '');
      pushed = true;
    } else if (!up.length && pushed) {
      pushed = false;
      if (state?.[KEY]) {
        ignorePops++;
        window.history.back();
      }
    }
  });
}

function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener('popstate', () => {
    if (ignorePops) {
      ignorePops--;
      return;
    }
    const state = window.history.state as Record<string, unknown> | null;
    if (pushed && !state?.[KEY]) {
      pushed = false;
      up.at(-1)?.();
    }
  });
}

/** While `active`, the phone's Back (and the browser's) calls `dismiss` instead of leaving. */
export function useBackDismiss(active: boolean, dismiss: () => void) {
  const fn = useRef(dismiss);
  fn.current = dismiss;
  useEffect(() => {
    if (!active) return;
    listen();
    const entry = () => fn.current();
    up.push(entry);
    reconcile();
    return () => {
      const i = up.indexOf(entry);
      if (i >= 0) up.splice(i, 1);
      reconcile();
    };
  }, [active]);
}

// ---------------------------------------------------------------- the frame

/** Modal sheets up now; while any is, the app's root (the sheets are portalled out of it) is
 * hidden from screen readers. aria-hidden, not inert: focus must still go back to the opener in
 * it as a sheet closes, before this lets go. */
let modalsUp = 0;
function hideApp() {
  const root = document.getElementById('root');
  modalsUp++;
  root?.setAttribute('aria-hidden', 'true');
  return () => {
    modalsUp--;
    if (modalsUp === 0) root?.removeAttribute('aria-hidden');
  };
}

export interface SheetProps {
  /** Presence: up, or playing its exit. */
  state: 'enter' | 'exit';
  /** A scrim, and focus kept inside: ⋯ and the full-height sheets. The label flow's menus are
   * non-modal: the diagram stays tappable (rule 11). */
  modal?: boolean;
  /** Full height, 12 px from the top (mobile §2b.1): Contents, the inspector, notes, How it works
   * and the key list. Its content lays itself out in the height (a scroller, a pinned footer). */
  full?: boolean;
  /** On its side: docked beside the rail, from the rail's side. */
  side?: boolean;
  /** The dialog's name (modal sheets; a non-modal sheet's content names itself). */
  label?: string;
  /** A drag down, the phone's Back, Esc and the scrim (modal). */
  onDismiss: () => void;
  /** The height it covers at the bottom of the screen, the keyboard under it included (0 docked
   * or once gone), for the diagram to keep the cursor above it and the page to scroll clear of it. */
  onCover?: (px: number) => void;
  className?: string;
  children: ReactNode;
}

const translate = (side: boolean, px: string) => (side ? `translateX(${px})` : `translateY(${px})`);

export function Sheet({
  state,
  modal = false,
  full = false,
  side = false,
  label,
  onDismiss,
  onCover,
  className,
  children,
}: SheetProps) {
  const ref = useRef<HTMLDivElement>(null);
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  useBackDismiss(state === 'enter', () => dismiss.current());

  // ---- dragging (§4g): the grip and the header follow the finger 1:1, never above rest. Native
  // listeners: the editor's menus are portalled into the sheet, so React's events from them never
  // reach this frame.
  const settle = useRef(0);
  const clear = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    // Once dragged it has arrived: `data-dragged` keeps its entrance keyframes from playing again
    // when `data-drag` goes (CSS animations restart when they are re-applied).
    el.setAttribute('data-dragged', '');
    el.removeAttribute('data-drag');
    el.style.transition = '';
    el.style.transform = '';
  }, []);
  const live = state === 'enter';
  useEffect(() => {
    const el = ref.current;
    if (!el || !live) return;
    let d: {
      id: number;
      start: number;
      size: number;
      last: number;
      t: number;
      v: number;
      moved: number;
    } | null = null;
    const at = (e: PointerEvent) => (side ? e.clientX : e.clientY);
    const down = (e: PointerEvent) => {
      const t = e.target as Element;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!t.closest('[data-sheet-drag]') || t.closest('button, a, input, [role="option"]')) return;
      window.clearTimeout(settle.current);
      const p = at(e);
      d = {
        id: e.pointerId,
        start: p,
        size: side ? el.offsetWidth : el.offsetHeight,
        last: p,
        t: e.timeStamp,
        v: 0,
        moved: 0,
      };
      el.setPointerCapture?.(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!d || e.pointerId !== d.id) return;
      const p = at(e);
      d.v = (p - d.last) / Math.max(1, e.timeStamp - d.t);
      d.last = p;
      d.t = e.timeStamp;
      d.moved = Math.max(0, p - d.start);
      el.setAttribute('data-drag', 'follow');
      el.style.transition = 'none';
      el.style.transform = translate(side, `${d.moved}px`);
    };
    const up = (e: PointerEvent) => {
      if (!d || e.pointerId !== d.id) return;
      const { moved, size, v } = d;
      d = null;
      if (el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId);
      if (moved < 1) {
        clear();
        return;
      }
      if (e.type !== 'pointercancel' && (moved > size * SHEET_CLOSE_AT || v > SHEET_FLICK)) {
        // Closes from where it is (150, exit), not from its resting place.
        el.setAttribute('data-drag', 'close');
        el.style.transition = 'transform var(--dur-brisk) var(--ease-exit)';
        el.style.transform = translate(side, '100%');
        dismiss.current();
        return;
      }
      el.setAttribute('data-drag', 'snap');
      el.style.transition = 'transform var(--dur-normal) var(--ease-standard)';
      el.style.transform = translate(side, '0px');
      settle.current = window.setTimeout(clear, prefersReducedMotion() ? 0 : DUR.normal);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
  }, [live, side, clear]);
  useEffect(() => () => window.clearTimeout(settle.current), []);
  // Reopened while a drag-close was still playing: back to rest, sliding in again.
  useLayoutEffect(() => {
    if (state === 'enter' && ref.current?.getAttribute('data-drag') === 'close') clear();
  }, [state, clear]);

  // ---- the height it covers, for following the cursor (§4h) and the page's padding.
  const cover = useRef(onCover);
  cover.current = onCover;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !cover.current) return;
    const report = () => cover.current?.(side ? 0 : el.offsetHeight + keyboardInset());
    report();
    const off = onKeyboard(report);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(report);
    ro?.observe(el);
    return () => {
      off();
      ro?.disconnect();
      cover.current?.(0);
    };
  }, [side]);

  // ---- a modal sheet takes focus (unless its content already did) and keeps Tab inside; again
  // when it comes back up while still playing its exit.
  useEffect(() => {
    const el = ref.current;
    if (!modal || state !== 'enter' || !el || el.contains(document.activeElement)) return;
    const first = el.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), [tabindex="0"]',
    );
    (first ?? el).focus({ preventScroll: true });
  }, [modal, state]);

  // ---- a modal sheet hides the app behind it from screen readers, as a modal <dialog> does
  // (mobile §4k, phase 6): aria-modal alone leaves the page to TalkBack's swipes. Tab stays inside
  // (keepTabInside), the scrim takes the pointer.
  useEffect(() => {
    if (!modal || state !== 'enter') return;
    return hideApp();
  }, [modal, state]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!modal) return;
    if (e.key === 'Escape') {
      e.stopPropagation();
      dismiss.current();
    }
    keepTabInside(e, ref.current);
  };

  const motion = side ? 'sheet-side' : 'sheet';
  return createPortal(
    <>
      {modal && (
        // biome-ignore lint/a11y/noStaticElementInteractions: the scrim is a pointer convenience; Esc, Back and × close it too.
        // biome-ignore lint/a11y/useKeyWithClickEvents: as above.
        <div
          className={styles.scrim}
          data-motion="scrim"
          data-state={state}
          onClick={() => dismiss.current()}
        />
      )}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the grip drags the sheet (a pointer gesture); × and Back close it from the keyboard. */}
      <div
        ref={ref}
        // A modal sheet is the dialog; a non-modal one holds the dialogs of its menus.
        {...(modal
          ? { role: 'dialog', 'aria-modal': true, 'aria-label': label, tabIndex: -1 }
          : {})}
        data-sheet=""
        data-motion={motion}
        data-state={state}
        data-side={side || undefined}
        data-modal={modal || undefined}
        data-full={full || undefined}
        inert={state === 'exit'}
        className={[styles.sheet, className].filter(Boolean).join(' ')}
        onKeyDown={onKeyDown}
      >
        <div className={styles.grip} data-sheet-drag="" aria-hidden="true">
          <span className={styles.handle} />
        </div>
        {children}
      </div>
    </>,
    document.body,
  );
}

/** A sheet's header row (§4a): Back where the step has one, a caption over the word (Amiri 24
 * 700) or over an English heading (Contents, How it works), Close. It is part of the drag zone,
 * its buttons aside. */
export function SheetHead({
  kicker,
  title,
  aside,
  heading,
  onBack,
  backLabel = 'Back',
  backIcon = 'back',
  closeLabel = 'Close',
  onClose,
}: {
  kicker?: ReactNode;
  /** The Arabic word the sheet is about. */
  title?: ReactNode;
  /** Beside the word: a chip (the notes' word class). */
  aside?: ReactNode;
  /** An English heading instead of a word. */
  heading?: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  /** The back button's icon (the ṣarf pass's ‹ previous word). */
  backIcon?: IconName;
  closeLabel?: string;
  onClose: () => void;
}) {
  return (
    <div className={styles.head} data-sheet-drag="">
      {onBack && (
        <Button
          variant="ghost"
          iconOnly
          aria-label={backLabel}
          icon={<Icon name={backIcon} />}
          className={styles.back}
          onClick={onBack}
        />
      )}
      <div className={styles.title}>
        {kicker !== undefined && <span className={styles.kicker}>{kicker}</span>}
        {title !== undefined && (
          <span className={styles.wordRow}>
            <span lang="ar" dir="rtl" className={styles.word}>
              {title}
            </span>
            {aside}
          </span>
        )}
        {heading !== undefined && <h2 className={styles.heading}>{heading}</h2>}
      </div>
      <Button
        variant="ghost"
        iconOnly
        aria-label={closeLabel}
        icon={<Icon name="close" />}
        className={styles.close}
        onClick={onClose}
      />
    </div>
  );
}

// ---------------------------------------------------------------- a full-height sheet's layout

/** The class for a full-height sheet's own root inside the frame (a card's section, the Contents
 * panel): a column that takes the height under the grip, so its body scrolls and its footer stays. */
export const sheetPanel = styles.panel;

/** A full-height sheet's body: one column that scrolls (mobile §2b.1). */
export function SheetScroll({
  className,
  label,
  children,
}: {
  className?: string;
  /** Text only (How it works, the key list): the scroller itself is a Tab stop, named, so a
   * keyboard can scroll it. */
  label?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={[styles.scroll, className].filter(Boolean).join(' ')}
      {...(label ? { role: 'region', 'aria-label': label, tabIndex: 0 } : {})}
    >
      {children}
    </div>
  );
}

/** Pinned under a full-height sheet's body: the notes' Save to vocab bank, Contents' links. */
export function SheetFooter({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={[styles.footer, className].filter(Boolean).join(' ')}>{children}</div>;
}

// ---------------------------------------------------------------- the editor's shared sheet

/** Where the editor's sheet takes content, and whether it was already up when a content came. */
const useHost = create<{ slot: HTMLElement | null; up: boolean }>(() => ({
  slot: null,
  up: false,
}));

/** The body of the editor's one non-modal sheet: the label flow's menus render into it. */
export function SheetSlot({ state }: { state: 'enter' | 'exit' }) {
  const setSlot = useCallback((el: HTMLDivElement | null) => useHost.setState({ slot: el }), []);
  // "Up" from the commit after it arrived: content that comes later swaps in (fades), content
  // that came with it rides in with the sheet.
  useEffect(() => {
    useHost.setState({ up: state === 'enter' });
  }, [state]);
  useEffect(() => () => useHost.setState({ up: false }), []);
  return <div ref={setSlot} className={styles.slot} />;
}

export interface SheetContentProps {
  /** The dialog's name ("Choose the role of تُ"). */
  label: string;
  /** Presence: the content leaving (a swap, the advance) is inert and fades. */
  state: 'enter' | 'exit';
  /** Replaces SheetHead. Mark the header's drag zone with `data-sheet-drag`. */
  header?: ReactNode;
  kicker?: ReactNode;
  title?: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  backIcon?: IconName;
  onClose: () => void;
  /** Pinned under the body, in thumb reach (the ṣarf pass's Skip and Next ›). */
  footer?: ReactNode;
  /** Keys inside the content, before its own Esc (a handler that took the key prevents it). */
  onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void;
  /** Marks the content for its owner (`data-sarf-pass`). */
  data?: Record<`data-${string}`, string>;
  ref?: Ref<HTMLDivElement>;
  children: ReactNode;
}

/**
 * One menu's content in the editor's sheet: a non-modal dialog (role="dialog", aria-modal false)
 * with the sheet's header. Esc and × close it; Tab stays inside. On a swap the content leaving is
 * drawn over the one arriving and fades; while the advance waits for the next part it holds the
 * sheet's height (the height never animates, so options don't slide under a finger).
 */
export function SheetContent({
  label,
  state,
  header,
  kicker,
  title,
  onBack,
  backLabel,
  backIcon,
  onClose,
  footer,
  onKeyDown,
  data,
  ref,
  children,
}: SheetContentProps) {
  const slot = useHost((s) => s.slot);
  const [swap] = useState(() => useHost.getState().up);
  const own = useRef<HTMLDivElement | null>(null);
  const setRef = useCallback(
    (el: HTMLDivElement | null) => {
      own.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    },
    [ref],
  );
  if (!slot) return null;
  return createPortal(
    <div
      ref={setRef}
      role="dialog"
      aria-modal="false"
      aria-label={label}
      tabIndex={-1}
      data-sheet-content=""
      data-state={state}
      data-swap={swap || undefined}
      inert={state === 'exit'}
      className={styles.content}
      {...data}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (e.defaultPrevented) {
          keepTabInside(e, own.current);
          return;
        }
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
        keepTabInside(e, own.current);
      }}
    >
      {header ?? (
        <SheetHead
          kicker={kicker}
          title={title}
          onBack={onBack}
          backLabel={backLabel}
          backIcon={backIcon}
          onClose={onClose}
        />
      )}
      <div className={styles.body}>{children}</div>
      {footer && <div className={styles.contentFooter}>{footer}</div>}
    </div>,
    slot,
  );
}
