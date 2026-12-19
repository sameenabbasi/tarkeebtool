import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MEDIA } from './breakpoints.ts';
import { Collapse } from './Collapse.tsx';
import { Crossfade } from './Crossfade.tsx';
import {
  cubicBezier,
  DUR,
  prefersReducedMotion,
  ROW_EXIT,
  staggerIndex,
  useExitList,
  useLinger,
  usePresence,
  useReducedMotion,
} from './motion.ts';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

it('cubicBezier resolves progress near a flat start', () => {
  // x(t) = t³ has almost no slope here; y(t) = t gives an exact reference.
  const ease = cubicBezier([0, 1 / 3, 0, 2 / 3]);
  expect(ease(0.000125)).toBeCloseTo(0.05, 3);
});

it('staggerIndex supplies each child’s delay step to CSS', () => {
  render(<span style={staggerIndex(3)}>Role</span>);
  expect(screen.getByText('Role').style.getPropertyValue('--i')).toBe('3');
});

describe('reduced motion', () => {
  it('defaults to ordinary motion without media queries', () => {
    expect(renderHook(useReducedMotion).result.current).toBe(false);
    expect(prefersReducedMotion()).toBe(false);
  });

  it('updates both mounted content and imperative callers when the setting changes', () => {
    const query = Object.assign(new EventTarget(), { matches: true });
    vi.stubGlobal('matchMedia', (q: string) => (q === MEDIA.reducedMotion ? query : null));
    const { result } = renderHook(useReducedMotion);
    expect(result.current).toBe(true);
    expect(prefersReducedMotion()).toBe(true);
    query.matches = false;
    act(() => {
      query.dispatchEvent(new Event('change'));
    });
    expect(result.current).toBe(false);
    expect(prefersReducedMotion()).toBe(false);
  });
});

describe('presence and exit timing', () => {
  it('reopening during an exit cancels unmount; a zero delay closes immediately', () => {
    const initialProps: { open: boolean; ms: number } = { open: true, ms: DUR.fast };
    const { result, rerender } = renderHook(({ open, ms }) => usePresence(open, ms), {
      initialProps,
    });
    rerender({ open: false, ms: DUR.fast });
    expect(result.current).toEqual({ mounted: true, state: 'exit' });
    rerender({ open: true, ms: DUR.fast });
    advance(DUR.fast);
    expect(result.current).toEqual({ mounted: true, state: 'enter' });
    rerender({ open: false, ms: 0 });
    expect(result.current.mounted).toBe(false);
  });

  it('useLinger keeps the last menu during an advance and starts the exit clock on release', () => {
    const initialProps: { menu?: string | null; hold?: boolean } = { menu: 'role' };
    const { result, rerender } = renderHook(({ menu, hold }) => useLinger(menu, DUR.fast, hold), {
      initialProps,
    });
    expect(result.current).toEqual({ value: 'role', state: 'enter' });
    rerender({ menu: null, hold: true });
    advance(DUR.normal);
    expect(result.current).toEqual({ value: 'role', state: 'exit' });
    rerender({});
    advance(DUR.fast - 1);
    expect(result.current.value).toBe('role');
    advance(1);
    expect(result.current.value).toBeUndefined();
  });

  it('useExitList leaves removed rows in reading order through the fade and collapse', () => {
    const { result, rerender } = renderHook(
      (rows: string[]) => useExitList(rows, String, ROW_EXIT),
      { initialProps: ['a', 'b', 'c', 'd'] },
    );
    rerender(['b', 'd']);
    advance(ROW_EXIT - 1);
    expect(result.current.map(({ key, exiting }) => [key, exiting])).toEqual([
      ['a', true],
      ['b', false],
      ['c', true],
      ['d', false],
    ]);
    advance(1);
    expect(result.current.map((row) => row.item)).toEqual(['b', 'd']);
  });

  it('useExitList drops filtered rows at once and cancels the exit of a returning key', () => {
    const { result, rerender } = renderHook(
      (rows: string[]) => useExitList(rows, String, ROW_EXIT, (item) => item === 'removed'),
      { initialProps: ['removed', 'filtered'] },
    );
    rerender([]);
    expect(result.current).toEqual([{ key: 'removed', item: 'removed', exiting: true }]);
    rerender(['removed']);
    advance(ROW_EXIT);
    expect(result.current).toEqual([{ key: 'removed', item: 'removed', exiting: false }]);
  });

  it('useExitList skips the exit entirely with zero duration', () => {
    const { result, rerender } = renderHook((rows: string[]) => useExitList(rows, String, 0), {
      initialProps: ['a'],
    });
    rerender([]);
    expect(result.current).toEqual([]);
  });
});

it('Collapse grows the named panel on the first frame and shrinks it on exit', () => {
  const { container, rerender } = render(
    <Collapse panel="notes" state="enter">
      Notes
    </Collapse>,
  );
  const panel = container.querySelector<HTMLElement>('[data-panel="notes"]');
  expect(panel?.style.gridTemplateRows).toBe('0fr');
  act(() => {
    vi.advanceTimersToNextFrame();
  });
  expect(panel?.style.gridTemplateRows).toBe('1fr');
  rerender(
    <Collapse panel="notes" state="exit">
      Notes
    </Collapse>,
  );
  expect(panel?.style.gridTemplateRows).toBe('0fr');
  expect(panel?.textContent).toBe('Notes');
});

describe('Crossfade', () => {
  it('fades the latest children only when text changes, hiding the old copy from readers', () => {
    const { rerender } = render(<Crossfade text="role">Role</Crossfade>);
    expect(screen.getByText('Role').hasAttribute('data-xfade-new')).toBe(false);
    rerender(<Crossfade text="role">Role (2)</Crossfade>);
    expect(screen.queryByText('Role')).toBeNull();
    rerender(<Crossfade text="type">Type</Crossfade>);
    expect(screen.getByText('Role (2)').getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByText('Type').hasAttribute('data-xfade-new')).toBe(true);
    advance(DUR.fast);
    expect(screen.queryByText('Role (2)')).toBeNull();
    expect(screen.getByText('Type')).toBeTruthy();
  });

  it('replaces text immediately under reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { rerender } = render(<Crossfade text="role">Role</Crossfade>);
    rerender(<Crossfade text="type">Type</Crossfade>);
    expect(screen.queryByText('Role')).toBeNull();
    expect(screen.getByText('Type').hasAttribute('data-xfade-new')).toBe(false);
  });
});
