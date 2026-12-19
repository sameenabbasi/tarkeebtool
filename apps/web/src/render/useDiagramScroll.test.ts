import { type AnalysisDoc, type Bracket, makeView, scene } from '@tarkeeb/core';
import { act, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { examples } from '../app/examples.ts';
import { buildNav, type NavNode } from '../editor/nav.ts';
import { DUR } from '../ui/motion.ts';
import { ABOVE_SHEET, setBottomInset, setOverview, useDiagramView } from './follow.ts';
import { useFollow, useLabelsAndEdges, useOverview, useWidth } from './useDiagramScroll.ts';

const doc = examples.ex01 as AnalysisDoc;
const view = makeView(doc);
const measure = { sentence: () => 64, typeChip: () => 64, roleChip: () => 64, label: () => 48 };
const S = scene(doc, measure, view);
const nav = buildNav(S, view);
const subject = nav.byKey.get('ex01:n2') as NavNode;
const book = nav.byKey.get('ex01:n3') as NavNode;

function viewport() {
  const sc = document.createElement('div');
  Object.defineProperties(sc, {
    clientWidth: { value: 300, configurable: true },
    scrollWidth: { value: S.width },
  });
  const options = {
    scroller: { current: sc },
    S,
    nav,
    selected: null as string | null,
    viewWidth: sc.clientWidth,
    backTo: { current: null as string | null },
    docId: doc.id,
    instant: false,
    frozen: false,
    follows: true,
    picking: false,
  };
  return { sc, options };
}

const frame = () =>
  act(() => {
    vi.advanceTimersToNextFrame();
  });
const finish = () =>
  act(() => {
    vi.runAllTimers();
  });

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'scrollingElement');
  useDiagramView.setState(useDiagramView.getInitialState());
});

describe('scroller width', () => {
  it('uses whole pixels even without an observer, starting at zero before mount', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    const el = document.createElement('div');
    el.getBoundingClientRect = () => new DOMRect(0, 0, 311.9, 200);
    const { result, rerender } = renderHook(useWidth, {
      initialProps: { current: null as HTMLElement | null },
    });
    expect(result.current).toBe(0);
    rerender({ current: el });
    expect(result.current).toBe(311);
  });

  it('tracks resize entries until unmount and ignores empty notifications', () => {
    let resize: (entries: Partial<ResizeObserverEntry>[]) => void;
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = observe;
        disconnect = disconnect;
        constructor(callback: typeof resize) {
          resize = callback;
        }
      },
    );
    const el = document.createElement('div');
    const { result, unmount } = renderHook(useWidth, { initialProps: { current: el } });
    expect(observe).toHaveBeenCalledWith(el);
    act(() => resize([{ contentRect: new DOMRect(0, 0, 429.8, 200) }]));
    act(() => resize([]));
    expect(result.current).toBe(429);
    unmount();
    expect(disconnect).toHaveBeenCalledOnce();
  });
});

describe('cursor follow', () => {
  it('opens at the RTL start, glides to the cursor, then recentres instantly after a resize', () => {
    const { sc, options } = viewport();
    const initialProps: Parameters<typeof useFollow>[0] = {
      ...options,
      scroller: { current: null },
    };
    const { rerender } = renderHook(useFollow, { initialProps });
    expect(sc.scrollLeft).toBe(0);
    rerender(options);
    expect(sc.scrollLeft).toBe(S.width - sc.clientWidth);
    const selected = { ...options, selected: subject.key };
    rerender(selected);
    frame();
    expect(sc.scrollLeft).toBeLessThan(S.width - sc.clientWidth);
    expect(sc.scrollLeft).toBeGreaterThan(subject.cx - sc.clientWidth / 2);
    finish();
    expect(sc.scrollLeft).toBe(subject.cx - sc.clientWidth / 2);
    Object.defineProperty(sc, 'clientWidth', { value: 240 });
    rerender({ ...selected, S: { ...S } });
    expect(sc.scrollLeft).toBe(subject.cx - 120);
    rerender({ ...options, docId: 'next', selected: book.key });
    expect(sc.scrollLeft).toBe(book.cx - 120);
  });

  it('recentres a stationary cursor immediately on entering touch picking, not on every pick', () => {
    const { sc, options } = viewport();
    const selected = { ...options, selected: subject.key };
    const { rerender } = renderHook(useFollow, { initialProps: selected });
    sc.scrollLeft = 0;
    rerender({ ...selected, picking: true });
    expect(sc.scrollLeft).toBe(subject.cx - sc.clientWidth / 2);
    rerender({ ...selected, picking: true, selected: book.key });
    expect(sc.scrollLeft).toBe(subject.cx - sc.clientWidth / 2);
    finish();
    expect(sc.scrollLeft).toBe(book.cx - sc.clientWidth / 2);
  });

  it('tracks the destination of an unfinished glide when the layout changes under a word', () => {
    const { sc, options } = viewport();
    const { rerender } = renderHook(useFollow, { initialProps: options });
    const selected = { ...options, selected: book.key };
    rerender(selected);
    frame();
    const moved = { ...book, x: book.x + 24, cx: book.cx + 24 };
    rerender({ ...selected, nav: { ...nav, byKey: new Map([[book.key, moved]]) } });
    finish();
    expect(sc.scrollLeft).toBe(moved.cx - sc.clientWidth / 2);
    rerender({ ...selected, instant: true });
    expect(sc.scrollLeft).toBe(book.cx - sc.clientWidth / 2);
    rerender(options);
    rerender({ ...options, S: { ...S, width: S.width - 40 }, instant: true });
    expect(sc.scrollLeft).toBe(book.cx - sc.clientWidth / 2 - 40);
  });

  it.each(['wheel', 'touchstart'])('hands a glide over to %s without snapping back', (event) => {
    const { sc, options } = viewport();
    const { rerender } = renderHook(useFollow, { initialProps: options });
    rerender({ ...options, selected: book.key });
    frame();
    fireEvent(sc, new Event(event));
    sc.scrollLeft = 50;
    finish();
    expect(sc.scrollLeft).toBe(50);
    rerender({ ...options, selected: subject.key, frozen: true });
    finish();
    expect(sc.scrollLeft).toBe(50);
  });

  it('on desktop brings only clipped words into view and leaves a cleared cursor alone', () => {
    const { sc, options } = viewport();
    const desktop = { ...options, follows: false };
    const { rerender } = renderHook(useFollow, { initialProps: desktop });
    sc.scrollLeft = book.x;
    rerender({ ...desktop, selected: book.key });
    expect(sc.scrollLeft).toBe(book.x);
    sc.scrollLeft = 0;
    rerender({ ...desktop, selected: subject.key });
    expect(sc.scrollLeft).toBe(subject.x + subject.width - sc.clientWidth);
    rerender(desktop);
    expect(sc.scrollLeft).toBe(subject.x + subject.width - sc.clientWidth);
  });

  it('scrolls the page just enough to clear a bottom sheet, never back down as it closes', () => {
    const { sc, options } = viewport();
    const page = document.createElement('div');
    Object.defineProperty(document, 'scrollingElement', { configurable: true, value: page });
    page.scrollTop = 30;
    const inset = 200;
    const top = window.innerHeight - inset - subject.y - subject.height;
    sc.getBoundingClientRect = () => new DOMRect(0, top, 300, 500);
    renderHook(useFollow, { initialProps: { ...options, selected: subject.key } });
    act(() => setBottomInset(inset));
    expect(page.scrollTop).toBe(30);
    finish();
    expect(page.scrollTop).toBe(30 + ABOVE_SHEET);
    act(() => setBottomInset(50));
    finish();
    expect(page.scrollTop).toBe(30 + ABOVE_SHEET);
  });
});

it('keeps each label block clear of faded edges on scroll and resets in overview', () => {
  const { sc, options } = viewport();
  const host = document.createElement('div');
  const frame = document.createElement('div');
  const b = S.brackets[0] as Bracket;
  const label = { ...b.label, x: 300, width: 80 };
  const layout = {
    ...S,
    brackets: [
      { ...b, x1: 0, x2: S.width, label, role: null },
      {
        ...b,
        x1: 0,
        x2: S.width,
        label,
        role: { ...label, x: 280 },
        choiceId: 'choice',
        holes: [{ ...label, x: 390, edgeId: 'hole' }],
      },
    ],
  };
  const props = {
    frame: { current: frame },
    scroller: options.scroller,
    host: { current: host },
    S: layout,
    side: { before: 8, after: 12 },
    overview: false,
  };
  const initialProps: Parameters<typeof useLabelsAndEdges>[0] = {
    ...props,
    S: null,
    scroller: { current: null },
  };
  const { rerender, unmount } = renderHook(useLabelsAndEdges, { initialProps });
  expect(frame.hasAttribute('data-more-right')).toBe(false);
  rerender(props);
  const shift = (i: number) => host.style.getPropertyValue(`--label-shift-${i}`);
  expect(frame.hasAttribute('data-more-right')).toBe(true);
  expect(frame.hasAttribute('data-more-left')).toBe(false);
  expect(shift(0)).toBe(`${300 - S.geo.edgeFade - (380 + 12)}px`);
  expect(shift(1)).toBe(`${300 - S.geo.edgeFade - (470 + 12)}px`);
  sc.scrollLeft = S.width - sc.clientWidth;
  fireEvent.scroll(sc);
  expect(frame.hasAttribute('data-more-left')).toBe(true);
  expect(frame.hasAttribute('data-more-right')).toBe(false);
  expect(shift(1)).toBe(`${sc.scrollLeft + S.geo.edgeFade - (280 - 8)}px`);
  rerender({ ...props, overview: true });
  expect(shift(1)).toBe('0px');
  expect(frame.hasAttribute('data-more-left')).toBe(false);
  unmount();
  host.style.removeProperty('--label-shift-1');
  fireEvent.scroll(sc);
  expect(shift(1)).toBe('');
});

describe('diagram overview', () => {
  it('moves scroll onto the transform, then returns to the tapped word rather than the cursor', () => {
    const { sc, options } = viewport();
    sc.scrollLeft = 210;
    const { result, unmount } = renderHook(useOverview, {
      initialProps: { ...options, selected: subject.key },
    });
    expect(useDiagramView.getState().canOverview).toBe(true);
    act(() => setOverview(true));
    expect(result.current.zoom).toEqual({ phase: 'pre', left: 210 });
    expect(sc.scrollLeft).toBe(0);
    frame();
    expect(result.current.zoom.phase).toBe('pre');
    frame();
    expect(result.current.zoom.phase).toBe('in');
    options.backTo.current = book.key;
    act(() => setOverview(false));
    const to = book.cx - sc.clientWidth / 2;
    expect(result.current.zoom).toEqual({ phase: 'out', to });
    expect(options.backTo.current).toBeNull();
    act(() => {
      vi.advanceTimersByTime(DUR.moderate - 1);
    });
    expect(sc.scrollLeft).toBe(0);
    finish();
    expect(result.current.zoom.phase).toBe('off');
    expect(sc.scrollLeft).toBe(to);
    unmount();
    expect(useDiagramView.getState().canOverview).toBe(false);
  });

  it('can leave before the second frame and restores the RTL start without a cursor', () => {
    const { sc, options } = viewport();
    const initialProps: Parameters<typeof useOverview>[0] = {
      ...options,
      scroller: { current: null },
      S: null,
    };
    const { result, rerender } = renderHook(useOverview, { initialProps });
    expect(result.current.fits).toBe(true);
    rerender(options);
    act(() => setOverview(true));
    frame();
    act(() => setOverview(false));
    finish();
    expect(result.current.zoom.phase).toBe('off');
    expect(sc.scrollLeft).toBe(S.width - sc.clientWidth);
  });

  it('jumps back to the cursor with reduced motion and ends overview when the scene fits', () => {
    vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: true }));
    const { sc, options } = viewport();
    const selected = { ...options, selected: subject.key };
    const { result, rerender } = renderHook(useOverview, { initialProps: selected });
    act(() => setOverview(true));
    finish();
    act(() => setOverview(false));
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(sc.scrollLeft).toBe(subject.cx - sc.clientWidth / 2);
    act(() => setOverview(true));
    finish();
    rerender({ ...selected, viewWidth: S.width });
    finish();
    expect(result.current).toMatchObject({ fits: true, on: false, zoom: { phase: 'off' } });
    expect(useDiagramView.getState().canOverview).toBe(false);
    expect(sc.scrollLeft).toBe(0);
  });
});
