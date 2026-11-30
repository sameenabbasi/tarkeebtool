import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { MEDIA } from './breakpoints.ts';

// Mirrors styles/motion.css (docs/HANDOFF-labelling-flow.md §5c). motion.test.ts parses
// motion.css and fails if these drift. Never write a duration anywhere else.
export const DUR = { instant: 50, fast: 100, normal: 200, moderate: 300, brisk: 150 } as const;
export const STAGGER = 30;
export const STAGGER_CAP = 4;
export const ADVANCE_PAUSE = 80;
export const TOAST_HOLD = 5000;
/** Press and hold (mobile §4f): how long a finger stays on a word before it lifts, and how far it
 * may wander meanwhile (px) without the press turning into a scroll. */
export const HOLD = 500;
export const HOLD_SLOP = 8;
/** The ṣīgha grid's digits (docs/HANDOFF-sarf.md §3): after `1`, how long a second digit (0–4)
 * may take to make it #10–#14 before #1 is chosen. */
export const DIGIT_WAIT = 600;
/** Dragging a sheet (mobile §4g): released past this share of its height, or faster than this
 * (px/ms), it closes; else it snaps back. */
export const SHEET_CLOSE_AT = 1 / 3;
export const SHEET_FLICK = 0.5;
/** The easing curves' control points (cubic-bezier x1, y1, x2, y2), for motion run from JS. */
export const EASE = {
  standard: [0.2, 0, 0, 1],
  enter: [0, 0, 0.2, 1],
  exit: [0.3, 0, 1, 0.3],
  spring: [0.34, 1.56, 0.64, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;

/**
 * A CSS `cubic-bezier()` as a function of progress (0–1 → 0–1), for motion driven from script
 * (the grammar map's camera). Solves x(t) = p by Newton steps, falling back to bisection.
 */
export function cubicBezier([x1, y1, x2, y2]: readonly [number, number, number, number]) {
  const at = (a: number, b: number, t: number) =>
    3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
  const slope = (a: number, b: number, t: number) =>
    3 * a * (1 - t) ** 2 + 6 * (b - a) * t * (1 - t) + 3 * (1 - b) * t ** 2;
  return (p: number): number => {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    let t = p;
    for (let i = 0; i < 8; i++) {
      const dx = at(x1, x2, t) - p;
      if (Math.abs(dx) < 1e-6) return at(y1, y2, t);
      const d = slope(x1, x2, t);
      if (Math.abs(d) < 1e-6) break;
      t -= dx / d;
    }
    let lo = 0;
    let hi = 1;
    t = p;
    for (let i = 0; i < 30; i++) {
      const x = at(x1, x2, t);
      if (Math.abs(x - p) < 1e-6) break;
      if (x < p) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return at(y1, y2, t);
  };
}

const QUERY = MEDIA.reducedMotion;
const media = () => (typeof matchMedia === 'function' ? matchMedia(QUERY) : null);

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => media()?.matches ?? false);
  useEffect(() => {
    const m = media();
    if (!m) return;
    const on = () => setReduced(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return reduced;
}

/** Reduced motion right now, for code outside React (timers in the label flow). */
export const prefersReducedMotion = () => media()?.matches ?? false;

/** Keeps an element mounted through its exit animation. Interruptible: reopening during the exit
 * cancels the unmount and goes back to "enter". `exitMs` 0 unmounts at once. */
export function usePresence(open: boolean, exitMs: number) {
  const [mounted, setMounted] = useState(open);
  const [state, setState] = useState<'enter' | 'exit'>('enter');
  useEffect(() => {
    if (open) {
      setMounted(true);
      setState('enter');
      return;
    }
    if (exitMs <= 0) {
      setMounted(false);
      return;
    }
    setState('exit');
    const t = window.setTimeout(() => setMounted(false), exitMs);
    return () => window.clearTimeout(t);
  }, [open, exitMs]);
  // State follows `open` in this very render, not one effect later: reopened during its exit, an
  // element must not stay inert while its new content mounts (focus moving in would be refused),
  // keys typed right after opening must reach it, and a closed one must go inert at once.
  // Closed but still mounted is, by definition, leaving: "exit" (inert) in the same render too.
  return {
    mounted: mounted || open,
    state: open ? ('enter' as const) : mounted ? ('exit' as const) : state,
  };
}

/** usePresence for a value: while `value` is set it is shown ("enter"); once it goes away the last
 * value stays mounted ("exit") for `exitMs`, so a popover can play its exit with its last props. */
export function useLinger<T>(
  value: T | null | undefined,
  exitMs: number,
  /** Keep the last value mounted ("exit") while this holds, then for `exitMs` (a phone's sheet
   * keeps a menu's content through the advance until the next one replaces it). */
  hold = false,
) {
  const last = useRef<T | undefined>(undefined);
  if (value !== null && value !== undefined) last.current = value;
  const open = value !== null && value !== undefined;
  const { mounted } = usePresence(open || hold, exitMs);
  // A value that is here shows at once (not one effect later: keys typed right after opening must
  // reach it); only the leaving (or held) value waits for its exit.
  if (open) return { value, state: 'enter' as const };
  return { value: mounted ? last.current : undefined, state: 'exit' as const };
}

/** Exit time of a removed row or line: fade out (fast), then collapse (normal) — §5d rows 13, 30. */
export const ROW_EXIT = DUR.fast + DUR.normal;

/**
 * Keeps removed items of a keyed list in place for `exitMs`, marked `exiting`, so they can fade
 * and collapse (`data-exit` in motion.css). A key that comes back cancels its exit. `exitMs` 0
 * drops removed items at once.
 */
export function useExitList<T>(
  items: readonly T[],
  keyOf: (t: T) => string,
  exitMs: number,
  /** Only these removed items play the exit (default: all). */
  shouldExit: (t: T) => boolean = () => true,
) {
  const [gone, setGone] = useState<Map<string, { item: T; after: string | null }>>(new Map());
  const prev = useRef<readonly T[]>(items);
  const fns = useRef({ keyOf, shouldExit });
  fns.current = { keyOf, shouldExit };
  const live = new Set(items.map(keyOf));
  useEffect(() => {
    const { keyOf, shouldExit } = fns.current;
    const old = prev.current;
    prev.current = items;
    if (exitMs <= 0) return;
    const now = new Set(items.map(keyOf));
    const added = new Map<string, { item: T; after: string | null }>();
    old.forEach((t, i) => {
      const k = keyOf(t);
      if (!now.has(k) && shouldExit(t))
        added.set(k, { item: t, after: i > 0 ? keyOf(old[i - 1] as T) : null });
    });
    if (!added.size) return;
    setGone((g) => new Map([...g, ...added]));
    const t = window.setTimeout(
      () =>
        setGone((g) => {
          const n = new Map(g);
          for (const k of added.keys()) n.delete(k);
          return n;
        }),
      exitMs,
    );
    return () => window.clearTimeout(t);
  }, [items, exitMs]);
  // Live items in order, each removed one re-inserted after the item it followed.
  const out: { item: T; key: string; exiting: boolean }[] = items.map((item) => ({
    item,
    key: keyOf(item),
    exiting: false,
  }));
  for (const [key, g] of gone) {
    if (live.has(key)) continue;
    const at = g.after === null ? -1 : out.findIndex((o) => o.key === g.after);
    out.splice(at + 1, 0, { item: g.item, key, exiting: true });
  }
  return out;
}

/** `--i` for a staggered child (motion.css caps the delay at STAGGER_CAP steps). */
export const staggerIndex = (i: number) => ({ '--i': i }) as CSSProperties;
