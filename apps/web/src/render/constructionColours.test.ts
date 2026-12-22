import type { Scene } from '@tarkeeb/core';
import { describe, expect, it } from 'vitest';
import { constructionColours, GROUP_COLOURS } from './constructionColours.ts';

type B = { id: string; x1: number; x2: number; drops: string[] };
const scene = (brackets: B[]) =>
  ({
    brackets: brackets.map((b) => ({
      nodeId: b.id,
      x1: b.x1,
      x2: b.x2,
      drops: b.drops.map((nodeId) => ({ nodeId, x: 0, y1: 0, y2: 0 })),
    })),
  }) as unknown as Scene;

describe('constructionColours', () => {
  it('gives a group its own colour, its parts that colour, and a nested group another', () => {
    const c = constructionColours(
      scene([
        { id: 'clause', x1: 0, x2: 100, drops: ['kana', 'ism', 'khabar'] },
        { id: 'khabar', x1: 0, x2: 40, drops: ['a', 'b'] },
      ]),
    );
    expect(c.own('clause')).toBe('var(--group-1)');
    expect(c.of('kana')).toBe(c.own('clause'));
    expect(c.of('ism')).toBe(c.own('clause'));
    // The khabar's role chip wears the clause's colour; its own parts wear its own.
    expect(c.of('khabar')).toBe(c.own('clause'));
    expect(c.own('khabar')).not.toBe(c.own('clause'));
    expect(c.of('a')).toBe(c.own('khabar'));
    // The outermost group has no parent: it wears its own colour. A word in no group has none.
    expect(c.of('clause')).toBe(c.own('clause'));
    expect(c.of('loose')).toBeUndefined();
    expect(c.own('loose')).toBeUndefined();
  });

  it('spreads groups side by side over the colours, least used first', () => {
    const c = constructionColours(
      scene([
        { id: 'right', x1: 50, x2: 100, drops: [] },
        { id: 'left', x1: 0, x2: 40, drops: [] },
      ]),
    );
    expect(c.own('right')).toBe('var(--group-1)');
    expect(c.own('left')).toBe('var(--group-2)');
  });

  it('reuses the least used colour once every colour overlaps', () => {
    const many = Array.from({ length: GROUP_COLOURS + 1 }, (_, i) => ({
      id: `g${i}`,
      x1: 0,
      x2: 100 - i,
      drops: i ? [] : ['w'],
    }));
    const c = constructionColours(scene(many));
    const used = many.map((b) => c.own(b.id));
    expect(new Set(used.slice(0, GROUP_COLOURS)).size).toBe(GROUP_COLOURS);
    expect(used[GROUP_COLOURS]).toBe('var(--group-1)');
  });
});
