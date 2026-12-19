import type { GNode, GraphView } from '@tarkeeb/core';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { actionOf, type GraphUi, GraphUiContext, showsLinks, useGraphUi } from './GraphUi.tsx';

it('gives nodes the current canvas actions and fails clearly outside a canvas', () => {
  expect(() => renderHook(useGraphUi)).toThrow('useGraphUi outside GraphUiContext');
  const ui: GraphUi = {
    view: { kind: 'map' },
    hovered: null,
    lit: null,
    path: null,
    asked: new Set(),
    chosen: null,
    cards: true,
    hover: vi.fn(),
    activate: vi.fn(),
    closeFamily: vi.fn(),
    intent: vi.fn(),
    reveal: vi.fn(),
  };
  const { result } = renderHook(useGraphUi, {
    wrapper: ({ children }) => (
      <GraphUiContext.Provider value={ui}>{children}</GraphUiContext.Provider>
    ),
  });
  result.current.hover('cat/jumla');
  expect(ui.hover).toHaveBeenCalledWith('cat/jumla');
});

const category: GNode = {
  id: 'cat/jumla',
  key: 'cat/jumla',
  ar: 'جملة',
  kind: 'cat',
  colour: 'none',
  title: 'clause',
};
const map = { kind: 'map' } as const;
const focus = { kind: 'focus', id: 'role/maful_bih' } as const;

describe('node action descriptions and the show-links shortcut', () => {
  it('distinguishes walking to a term from opening a category in place', () => {
    expect(showsLinks(category, map)).toBe(true);
    expect(actionOf(category, focus)).toBe('walk to it');
    expect(showsLinks(category, focus)).toBe(false);
    const toggle = { ...category, toggle: { kind: 'cat', id: category.id, open: false } } as const;
    expect(actionOf(toggle, focus)).toBe('open or close');
    expect(showsLinks(toggle, focus)).toBe(true);
    expect(showsLinks(toggle, { kind: 'focus', id: category.id })).toBe(false);
    expect(
      actionOf({ ...category, side: 'centre' }, { kind: 'focus', id: category.id }),
    ).toBeUndefined();
  });

  it('offers no action on an empty column or a non-term', () => {
    const empty = { ...category, placeholder: true };
    expect(actionOf(empty, focus)).toBeUndefined();
    expect(showsLinks(empty, map)).toBe(false);
    expect(actionOf({ ...category, key: 'any' }, focus)).toBeUndefined();
  });

  it.each([
    ['family', 'fam/umda', 'roles'],
    ['class', 'class/ism', 'subclasses'],
  ] as const)('names what a %s toggle shows or hides', (kind, id, what) => {
    const node = { ...category, kind, key: id, id };
    expect(actionOf({ ...node, toggle: { kind, id, open: false } }, map)).toBe(`show its ${what}`);
    expect(actionOf({ ...node, toggle: { kind, id, open: true } }, map)).toBe(`hide its ${what}`);
  });

  it('offers to open a diagram only when it would change views', () => {
    const to = { kind: 'construction', id: 'cx/jar_majrur' } as const;
    const link = { ...category, kind: 'cx', key: to.id, to } as const;
    expect(actionOf(link, map)).toBe('open its diagram');
    expect(actionOf(link, { kind: 'construction', id: 'cx/nass' })).toBe('open its diagram');
    const views: GraphView[] = [map, { kind: 'overview' }, { kind: 'sarf' }, to];
    for (const view of views) expect(actionOf({ ...link, to: view }, view)).toBeUndefined();
  });
});
