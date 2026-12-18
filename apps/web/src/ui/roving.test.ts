import { fireEvent, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KeyLike } from '../editor/keymap.ts';
import { gridStep, rovingKey, searchFieldKey, useSlashToSearch } from './roving.ts';

/** Squares in a grid of `cols` columns, 40px apart, as the Contents panel lays them out. */
function grid(n: number, cols: number): HTMLElement[] {
  return Array.from({ length: n }, (_, i) => {
    const el = document.createElement('button');
    const x = (i % cols) * 40;
    const y = Math.floor(i / cols) * 40;
    el.getBoundingClientRect = () =>
      ({ left: x, right: x + 32, top: y, bottom: y + 32, width: 32, height: 32 }) as DOMRect;
    document.body.append(el);
    return el;
  });
}

const key = (code: string, key: string, target: EventTarget | null = null) => ({
  code,
  key,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  target,
  preventDefault: vi.fn(),
  stopPropagation: vi.fn(),
});

describe('roving keys', () => {
  it('left and right step through the order; up and down go by rows', () => {
    const sq = grid(10, 4);
    expect(gridStep(sq, sq[1] as HTMLElement, 'right')).toBe(sq[2]);
    expect(gridStep(sq, sq[4] as HTMLElement, 'left')).toBe(sq[3]); // wraps to the row above
    expect(gridStep(sq, sq[1] as HTMLElement, 'down')).toBe(sq[5]);
    expect(gridStep(sq, sq[9] as HTMLElement, 'up')).toBe(sq[5]);
    expect(gridStep(sq, sq[0] as HTMLElement, 'up')).toBeNull();
    expect(gridStep(sq, sq[6] as HTMLElement, 'down')).toBe(sq[9]); // nearest on a short row
    expect(gridStep(sq, sq[5] as HTMLElement, 'last')).toBe(sq[9]);
    // Right to left (the particles grid): left is the next one.
    expect(gridStep(sq, sq[1] as HTMLElement, 'left', true)).toBe(sq[2]);
  });

  it('h j k l and arrows focus the item; in a field only ↑ ↓; modifiers never', () => {
    const sq = grid(8, 4);
    const e = key('KeyJ', 'j', sq[0]);
    expect(rovingKey(e, sq)).toBe(sq[4]);
    expect(document.activeElement).toBe(sq[4]);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(rovingKey({ ...key('KeyL', 'ل', sq[4]) }, sq)).toBe(sq[5]); // Arabic layout
    expect(rovingKey({ ...key('KeyJ', 'j', sq[0]), ctrlKey: true }, sq)).toBeNull();
    expect(rovingKey(key('ArrowDown', 'ArrowDown', sq[0]), sq, { horizontal: true })).toBeNull();
    const input = document.createElement('input');
    expect(rovingKey(key('KeyJ', 'j', input), sq)).toBeNull();
  });

  it('a search field: Esc clears, a second Esc leaves for the list, ↓ goes to the first', () => {
    const clear = vi.fn();
    const toList = vi.fn(() => true);
    const esc = key('Escape', 'Escape') as KeyLike & ReturnType<typeof key>;
    searchFieldKey(esc, 'fa', clear, toList);
    expect(clear).toHaveBeenCalledOnce();
    expect(toList).not.toHaveBeenCalled();
    searchFieldKey(key('Escape', 'Escape'), '', clear, toList);
    expect(toList).toHaveBeenLastCalledWith('current');
    const down = key('ArrowDown', 'ArrowDown');
    searchFieldKey(down, 'fa', clear, toList);
    expect(toList).toHaveBeenLastCalledWith('first');
    expect(down.preventDefault).toHaveBeenCalled();
  });
});

afterEach(() => {
  document.body.replaceChildren();
});

it('gridStep handles an empty grid, entry from outside and a row with no height', () => {
  for (const move of ['first', 'last', 'down'] as const)
    expect(gridStep([], null, move)).toBeNull();
  const items = grid(2, 1);
  expect(gridStep(items, null, 'down')).toBe(items[0]);
  expect(gridStep(items, items[1] as HTMLElement, 'first')).toBe(items[0]);
  const hidden = document.createElement('button');
  expect(gridStep([hidden, ...items], hidden, 'down')).toBeNull();
});

it('leaves horizontal keys alone in a vertical list and does not trap keys at the ends', () => {
  const items = grid(2, 1);
  const right = key('ArrowRight', 'ArrowRight', items[0]);
  expect(rovingKey(right, items, { vertical: true })).toBeNull();
  expect(right.preventDefault).not.toHaveBeenCalled();
  const left = key('ArrowLeft', 'ArrowLeft', items[0]);
  expect(rovingKey(left, items)).toBeNull();
  expect(left.preventDefault).not.toHaveBeenCalled();
});

it('searchFieldKey leaves modified keys and a down arrow without results to the field', () => {
  const clear = vi.fn();
  const toList = vi.fn(() => false);
  searchFieldKey({ ...key('Escape', 'Escape'), metaKey: true }, 'text', clear, toList);
  expect(clear).not.toHaveBeenCalled();
  const down = key('ArrowDown', 'ArrowDown');
  searchFieldKey(down, 'text', clear, toList);
  expect(toList).toHaveBeenCalledWith('first');
  expect(down.preventDefault).not.toHaveBeenCalled();
});

it('useSlashToSearch selects the full query, except while typing or behind an active modal', () => {
  const current = document.createElement('input');
  current.value = 'verbs';
  const modal = document.createElement('div');
  modal.setAttribute('aria-modal', 'true');
  document.body.append(current, modal);
  const { unmount } = renderHook(() => useSlashToSearch({ current }));
  const slash = { key: '/', code: 'Slash' };
  expect(fireEvent.keyDown(window, slash)).toBe(true);
  expect(document.activeElement).not.toBe(current);
  modal.setAttribute('inert', ''); // the sheet is leaving
  expect(fireEvent.keyDown(window, { ...slash, ctrlKey: true })).toBe(true);
  expect(fireEvent.keyDown(window, { key: 'a', code: 'KeyA' })).toBe(true);
  expect(fireEvent.keyDown(window, slash)).toBe(false);
  expect(document.activeElement).toBe(current);
  expect([current.selectionStart, current.selectionEnd]).toEqual([0, current.value.length]);
  expect(fireEvent.keyDown(current, slash)).toBe(true);
  unmount();
  expect(fireEvent.keyDown(window, slash)).toBe(true);
});
