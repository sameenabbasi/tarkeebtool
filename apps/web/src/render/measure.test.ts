import { readFileSync } from 'node:fs';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loadMeasure, useMeasure } from './measure.ts';

const styles = document.createElement('style');
styles.textContent = readFileSync('src/styles/tokens.css', 'utf8');
const load = vi.fn(async () => []);

beforeEach(() => {
  document.head.append(styles);
  Object.defineProperty(document, 'fonts', { configurable: true, value: { load } });
});

afterEach(() => {
  styles.remove();
  Reflect.deleteProperty(document, 'fonts');
  vi.restoreAllMocks();
  load.mockClear();
});

function canvas() {
  const ctx = {
    font: '',
    direction: '',
    measureText: vi.fn((text: string) => ({ width: text.length * 12 })),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  return ctx;
}

it('loads Arabic samples and measures RTL text once per font and string, even at zero width', async () => {
  const ctx = canvas();
  const measure = await loadMeasure();
  expect(load).toHaveBeenCalledWith(expect.stringMatching(/^400 40px Amiri/), 'ذَهَبْتُ مِنَ');
  expect(measure?.sentence('من')).toBe(24);
  expect(ctx.direction).toBe('rtl');
  expect(ctx.font).toMatch(/^400 40px Amiri/);
  expect(measure?.typeChip('من')).toBe(24);
  expect(ctx.font).toMatch(/^400 16px Amiri/);
  expect(measure?.label('من')).toBe(24);
  expect(ctx.font).toMatch(/^700 16px Amiri/);
  expect(measure?.roleChip('من')).toBe(24);
  expect(ctx.font).toMatch(/^700 20px Amiri/);
  expect(measure?.sentence('')).toBe(0);
  expect(measure?.sentence('')).toBe(0);
  expect(measure?.sentence('من')).toBe(24);
  expect(ctx.measureText).toHaveBeenCalledTimes(5);
});

it('shares both sizes across diagrams, so a breakpoint switch and a new sentence are ready immediately', async () => {
  const ctx = canvas();
  const previous = renderHook(() => useMeasure());
  expect(previous.result.current).toBeNull();
  previous.unmount();
  const diagram = renderHook(useMeasure, {
    initialProps: 'standard' as 'standard' | 'compact',
  });
  await act(async () => {});
  const standard = diagram.result.current?.measure;
  expect(diagram.result.current?.size).toBe('standard');
  diagram.rerender('compact');
  expect(diagram.result.current?.size).toBe('compact');
  diagram.result.current?.measure.sentence('من');
  expect(ctx.font).toMatch(/^400 32px Amiri/);
  diagram.result.current?.measure.roleChip('من');
  expect(ctx.font).toMatch(/^700 18px Amiri/);
  const next = renderHook(() => useMeasure());
  expect(next.result.current?.measure).toBe(standard);
  await act(async () => {});
  expect(next.result.current?.measure).toBe(standard);
  expect(load).toHaveBeenCalledTimes(8);
});

it('stays unavailable when the browser has no canvas context', async () => {
  vi.resetModules(); // A fresh page without the measurers cached by other diagrams.
  const { useMeasure } = await import('./measure.ts');
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const diagram = renderHook(() => useMeasure());
  await act(async () => {});
  expect(getContext).toHaveBeenCalledWith('2d');
  expect(diagram.result.current).toBeNull();
});
