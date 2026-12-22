import type { Id, Scene } from '@tarkeeb/core';

/*
 * Colour by construction: the diagram as a learner colours it by hand on a printed sentence. Colour
 * says which construction a part belongs to: كان, its اسم and its خبر share one colour.
 */

/** How many construction colours tokens.css defines (`--group-1` … `--group-6`). */
export const GROUP_COLOURS = 6;

/** Colours by construction (constructionColours). */
export interface ConstructionColours {
  /** A word's colour, or a group's role chip's: the colour of the group it is a part of. */
  of: (id: Id) => string | undefined;
  /** A group's own colour: its bracket line and type label, and every part directly in it. */
  own: (id: Id) => string | undefined;
}

/**
 * Colours by construction. Every group gets a colour of its own, worn by its bracket line, its type
 * label and its parts (a word's chip, bracket and tile edge; a member group's role chip), so the
 * parts of one construction read as one: كان, اسم كان and the خبر كان chip in one colour. A group
 * never shares a colour with a group it overlaps (one inside the other, or side by side under the
 * same words), so an unrelated pair cannot look related. Colours go from the outside in, then right
 * to left; past six overlapping groups, the least used colour is reused.
 */
export function constructionColours(S: Scene): ConstructionColours {
  const parent = new Map<Id, Id>();
  for (const b of S.brackets) for (const d of b.drops) parent.set(d.nodeId, b.nodeId);
  const depth = (id: Id): number => {
    let n = 0;
    for (let p = parent.get(id); p; p = parent.get(p)) n++;
    return n;
  };
  const order = [...S.brackets].sort((a, b) => depth(a.nodeId) - depth(b.nodeId) || b.x2 - a.x2);
  const own = new Map<Id, number>();
  const placed: { x1: number; x2: number; n: number }[] = [];
  const all = Array.from({ length: GROUP_COLOURS }, (_, n) => n);
  const uses = (n: number) => placed.filter((o) => o.n === n).length;
  for (const b of order) {
    const near = new Set(placed.filter((o) => o.x1 < b.x2 && b.x1 < o.x2).map((o) => o.n));
    const free = all.filter((n) => !near.has(n));
    const pool = free.length ? free : all;
    const n = pool.reduce((best, k) => (uses(k) < uses(best) ? k : best));
    own.set(b.nodeId, n);
    placed.push({ x1: b.x1, x2: b.x2, n });
  }
  const colour = (n: number | undefined) => (n === undefined ? undefined : `var(--group-${n + 1})`);
  return {
    of: (id) => {
      const p = parent.get(id);
      return colour(p === undefined ? own.get(id) : own.get(p));
    },
    own: (id) => colour(own.get(id)),
  };
}
