import type { Scene } from '@tarkeeb/core';
import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { NavGraph } from '../editor/nav.ts';
import { DUR, useReducedMotion } from '../ui/motion.ts';
import {
  ABOVE_SHEET,
  animateScroll,
  centredLeft,
  keepIn,
  labelBlocks,
  nearestLeft,
  setOverview,
  shiftVar,
  useDiagramView,
} from './follow.ts';

type Ref<T> = RefObject<T | null>;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** The scroller's width in whole pixels (the scene's minimum width, phase 3a); 0 until known. */
export function useWidth(ref: Ref<HTMLElement>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Whole pixels, rounded down (as below): a drawing a fraction wider than its box would scroll.
    setWidth(Math.floor(el.getBoundingClientRect().width));
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => {
      if (e) setWidth(Math.floor(e.contentRect.width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

interface FollowOptions {
  scroller: Ref<HTMLDivElement>;
  S: Scene | null;
  nav: NavGraph | null;
  /** The cursor's key. */
  selected: string | null;
  /** A new document opens at its first word or the cursor; the same one follows. */
  docId: string;
  /** Phones and touch: centre the cursor, animated. Otherwise just bring it into view (as before). */
  follows: boolean;
  /** Entering touch picking brings the part row back, even if the cursor stayed put. */
  picking: boolean;
  /** The overview is on: nothing scrolls. */
  frozen: boolean;
  /** This layout only resized or changed geometry: jump, don't glide. */
  instant: boolean;
}

/**
 * The scroller's sideways position (phases 3a and 3c):
 * - a sentence opens at its first word (the right end, RTL), or centred on the cursor;
 * - every cursor move centres the cursor's node, clamped, 300 ms with --ease-standard (a jump with
 *   reduced motion), and keeps it 12 px above a bottom sheet; without `follows` the move only
 *   brings the node into view, at once, as the desktop always did;
 * - a new layout with the cursor in place (a role chip widened a word, a split, an undo) keeps
 *   the cursor's word where it was on screen while the words glide (in step with their `.m-move`
 *   transition), or the first word without a cursor. That replaces the old jump to the far right.
 */
export function useFollow({
  scroller,
  S,
  nav,
  selected,
  docId,
  follows,
  picking,
  frozen,
  instant,
}: FollowOptions) {
  const reduced = useReducedMotion();
  const inset = useDiagramView((s) => s.bottomInset);
  const anim = useRef<ReturnType<typeof animateScroll> | null>(null);
  const last = useRef<{
    docId: string;
    key: string | null;
    cx: number | null;
    width: number;
    inset: number;
    view: number;
    picking: boolean;
  } | null>(null);

  // A finger or a wheel on the diagram takes over from a running follow.
  useEffect(() => {
    const sc = scroller.current;
    if (!sc) return;
    const stop = () => {
      anim.current?.stop();
      anim.current = null;
    };
    sc.addEventListener('wheel', stop, { passive: true });
    sc.addEventListener('touchstart', stop, { passive: true });
    return () => {
      sc.removeEventListener('wheel', stop);
      sc.removeEventListener('touchstart', stop);
    };
  }, [scroller]);

  useLayoutEffect(() => {
    const sc = scroller.current;
    if (!sc || !S || !nav) return;
    const node = selected ? nav.byKey.get(selected) : undefined;
    const prev = last.current;
    const view = sc.clientWidth;
    last.current = {
      docId,
      key: selected,
      cx: node?.cx ?? null,
      width: S.width,
      inset,
      view,
      picking,
    };
    if (frozen) return;
    const max = Math.max(0, sc.scrollWidth - view);
    const go = (to: number, glide: boolean) => {
      anim.current?.stop();
      anim.current = animateScroll(sc, 'left', clamp(to, 0, max), reduced || !glide);
    };
    if (!prev || prev.docId !== docId) {
      go(node ? centredLeft(node.x, node.width, view, sc.scrollWidth) : max, false);
      return;
    }
    if (follows && picking && !prev.picking && node) {
      go(centredLeft(node.x, node.width, view, sc.scrollWidth), false);
      return;
    }
    // The scroller changed width under the cursor (a side sheet docked beside the rail, a phone
    // turned): on phones and touch the cursor is centred again, at once.
    if (follows && node && prev.view !== view && selected === prev.key) {
      go(centredLeft(node.x, node.width, view, sc.scrollWidth), false);
      return;
    }
    // Where the scroll is going: a glide under way (a relayout's) counts as arrived.
    const at = anim.current?.running() ? anim.current.to : sc.scrollLeft;
    if (selected !== prev.key || inset !== prev.inset) {
      if (!node) return;
      if (follows) go(centredLeft(node.x, node.width, view, sc.scrollWidth), true);
      else {
        const to = nearestLeft(node.x, node.width, at, view, sc.scrollWidth);
        if (to !== at) go(to, false);
      }
      if (inset > 0) {
        // Above the sheet: the page scrolls so the node's box ends 12 px over the sheet's top.
        const bottom = sc.getBoundingClientRect().top + node.y + node.height;
        const limit = window.innerHeight - inset - ABOVE_SHEET;
        const page = document.scrollingElement;
        if (page && bottom > limit)
          animateScroll(page, 'top', page.scrollTop + bottom - limit, reduced || !follows);
      }
      return;
    }
    const delta = node && prev.cx !== null ? node.cx - prev.cx : S.width - prev.width;
    if (delta) go(at + delta, !instant);
  }, [scroller, S, nav, selected, docId, follows, picking, frozen, instant, inset, reduced]);
}

/**
 * While the diagram scrolls: the faded edges show on a side that can scroll (`data-more-left`,
 * `data-more-right` on the frame), and each bracket's labels slide into the part of their bracket
 * that shows (phase 3d), through one CSS custom property per bracket on the host. Runs in the
 * scroll event itself, so labels never trail the scroll by a frame.
 */
export function useLabelsAndEdges(o: {
  frame: Ref<HTMLDivElement>;
  scroller: Ref<HTMLDivElement>;
  host: Ref<HTMLDivElement>;
  S: Scene | null;
  /** Room the alternatives marker and the collapse button take beside a label. */
  side: { before: number; after: number };
  /** The overview: no edges, labels where they were laid out. */
  overview: boolean;
}) {
  const { S, overview } = o;
  const { before, after } = o.side;
  const blocks = useMemo(() => (S ? labelBlocks(S, { before, after }) : []), [S, before, after]);
  const sync = useCallback(() => {
    const sc = o.scroller.current;
    const host = o.host.current;
    const frame = o.frame.current;
    if (!sc || !host || !frame || !S) return;
    const left = sc.scrollLeft;
    const view = sc.clientWidth;
    const max = sc.scrollWidth - view;
    const moreLeft = !overview && left > 1;
    const moreRight = !overview && left < max - 1;
    frame.toggleAttribute('data-more-left', moreLeft);
    frame.toggleAttribute('data-more-right', moreRight);
    const pad = S.geo.edgeFade;
    const from = left + (moreLeft ? pad : 0);
    const to = left + view - (moreRight ? pad : 0);
    blocks.forEach((b, i) => {
      host.style.setProperty(shiftVar(i), `${overview ? 0 : keepIn(b, from, to)}px`);
    });
  }, [o.scroller, o.host, o.frame, S, blocks, overview]);

  useLayoutEffect(() => {
    sync();
  });
  useEffect(() => {
    const sc = o.scroller.current;
    if (!sc) return;
    sc.addEventListener('scroll', sync, { passive: true });
    return () => sc.removeEventListener('scroll', sync);
  }, [o.scroller, sync]);
}

export type Zoom =
  | { phase: 'off' }
  /** The current scroll moved onto the host, so the scale starts from what shows. */
  | { phase: 'pre'; left: number }
  | { phase: 'in' }
  /** Back to the word: the host slides from the scale to its place, then scrolls there. */
  | { phase: 'out'; to: number };

/**
 * The overview (§4h, row 51): the scene scales to the scroller's width (300, standard) and stops
 * scrolling; the scroller's height follows. The current scroll becomes the starting transform so
 * nothing jumps. Leaving goes back to `backTo` (a tapped word), else the cursor, else the first
 * word, by the same transform, then scrolls there.
 */
export function useOverview(o: {
  scroller: Ref<HTMLDivElement>;
  S: Scene | null;
  nav: NavGraph | null;
  selected: string | null;
  viewWidth: number;
  backTo: RefObject<string | null>;
}) {
  const reduced = useReducedMotion();
  const on = useDiagramView((s) => s.overview);
  const [zoom, setZoom] = useState<Zoom>({ phase: 'off' });
  const fits = !o.S || o.S.width <= o.viewWidth;

  // Nothing to zoom out of: the overview ends (a resize, a shorter sentence after an undo).
  useEffect(() => {
    if (fits && on) setOverview(false);
  }, [fits, on]);
  useEffect(() => {
    useDiagramView.setState({ canOverview: !fits });
  }, [fits]);
  // A new sentence starts at full size.
  useEffect(() => () => useDiagramView.setState({ overview: false, canOverview: false }), []);

  useLayoutEffect(() => {
    const sc = o.scroller.current;
    if (!sc || !o.S) return;
    if (on && !fits && zoom.phase === 'off') {
      const left = sc.scrollLeft;
      setZoom({ phase: 'pre', left });
      return;
    }
    if (!on && (zoom.phase === 'in' || zoom.phase === 'pre')) {
      const key = o.backTo.current ?? o.selected;
      o.backTo.current = null;
      const node = key ? o.nav?.byKey.get(key) : undefined;
      const max = Math.max(0, o.S.width - o.viewWidth);
      const to = node ? centredLeft(node.x, node.width, o.viewWidth, o.S.width) : max;
      setZoom({ phase: 'out', to });
    }
  }, [on, fits, zoom.phase, o.scroller, o.S, o.nav, o.selected, o.viewWidth, o.backTo]);

  // 'pre' → 'in' two frames later (the start transform has been painted); 'out' → 'off' after the
  // move, then the scroller takes over the position.
  useEffect(() => {
    if (zoom.phase === 'pre') {
      let r2 = 0;
      const r1 = requestAnimationFrame(() => {
        r2 = requestAnimationFrame(() => setZoom({ phase: 'in' }));
      });
      return () => {
        cancelAnimationFrame(r1);
        cancelAnimationFrame(r2);
      };
    }
    if (zoom.phase === 'out') {
      const t = window.setTimeout(() => setZoom({ phase: 'off' }), reduced ? 0 : DUR.moderate);
      return () => window.clearTimeout(t);
    }
  }, [zoom, reduced]);

  // The scroll moves onto the transform (pre) and back (off), in the same frame as the styles.
  const lastTo = useRef(0);
  useLayoutEffect(() => {
    const sc = o.scroller.current;
    if (!sc) return;
    if (zoom.phase === 'pre') sc.scrollLeft = 0;
    if (zoom.phase === 'out') lastTo.current = zoom.to;
    if (zoom.phase === 'off' && lastTo.current) {
      sc.scrollLeft = lastTo.current;
      lastTo.current = 0;
    }
  }, [zoom, o.scroller]);

  return { zoom, on, fits };
}
