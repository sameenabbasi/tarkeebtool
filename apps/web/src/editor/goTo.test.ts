import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DUR } from '../ui/motion.ts';
import { arrived, isPlainClick, useGoTo } from './goTo.ts';

const journey = () =>
  renderHook(() => ({ go: useGoTo(), path: useLocation().pathname }), { wrapper: MemoryRouter });
const leaving = () => document.documentElement.hasAttribute('data-leaving');

afterEach(() => {
  arrived();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('sentence navigation', () => {
  it('fades the old page before navigating, then clears the mark even outside the editor', () => {
    vi.useFakeTimers();
    const { result } = journey();
    act(() => result.current.go('/terms'));
    expect(leaving()).toBe(true);
    act(() => {
      vi.advanceTimersByTime(DUR.fast - 1);
    });
    expect(result.current.path).toBe('/');
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.path).toBe('/terms');
    expect(leaving()).toBe(true);
    act(() => {
      vi.advanceTimersByTime(DUR.moderate);
    });
    expect(leaving()).toBe(false);
  });

  it('navigates immediately without fading under reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    }));
    const { result } = journey();
    act(() => result.current.go('/books/practice/2'));
    expect(result.current.path).toBe('/books/practice/2');
    expect(leaving()).toBe(false);
  });

  it('leaves modified clicks and other buttons to the browser', () => {
    expect(isPlainClick(new MouseEvent('click'))).toBe(true);
    for (const init of [
      { button: 1 },
      { button: 2 },
      { ctrlKey: true },
      { metaKey: true },
      { altKey: true },
      { shiftKey: true },
    ]) {
      expect(isPlainClick(new MouseEvent('click', init))).toBe(false);
    }
  });
});
