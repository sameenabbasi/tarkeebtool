import type { Geometry, Id, Scene } from '@tarkeeb/core';

/*
 * The study view: the diagram as a learner draws it by hand on a printed sentence. Each word gets
 * a small bracket right under it and one label, its most specific (حرف استئناف, not حرف and then
 * حرف استئناف); each group one label too, its role (خبر كان) or, for the sentence, its type. And
 * colour says which construction a part belongs to: كان, its اسم and its خبر share one colour.
 */

/** How many construction colours tokens.css defines (`--group-1` … `--group-6`). */
export const GROUP_COLOURS = 6;

/**
 * One label per word: the class row goes, and the word's bracket moves up under the word with its
 * one label below it. Groups keep both their labels (what the group is, and its role in the larger
 * one), so their rows keep the full analysis's spacing.
 */
export function oneLabelGeometry(geo: Geometry): Geometry {
  const compact = geo.name === 'compact';
  const gap = compact ? 4 : 6;
  const barHeight = compact ? 8 : 10;
  const barY = geo.tileY + geo.tileHeight + gap;
  const roleY = barY + barHeight + gap;
  const rl = geo.rowLabels;
  return {
    ...geo,
    barY,
    barHeight,
    roleY,
    typeY: roleY,
    bracketTop: roleY + geo.roleHeight + (compact ? 20 : 24),
    rowLabels: rl ? { ...rl, type: roleY, role: roleY + geo.roleHeight / 2 - 8 } : null,
  };
}

/** The scene for one label per word: the class row's caption goes (the geometry has no class row). */
export function oneLabelScene(S: Scene): Scene {
  return { ...S, rows: S.rows.filter((r) => r.id !== 'type') };
}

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
  const uses = new Array<number>(GROUP_COLOURS).fill(0);
  const placed: { x1: number; x2: number; n: number }[] = [];
  for (const b of order) {
    const near = new Set(placed.filter((o) => o.x1 < b.x2 && b.x1 < o.x2).map((o) => o.n));
    const free = [...uses.keys()].filter((n) => !near.has(n));
    const pool = free.length ? free : [...uses.keys()];
    const n = pool.reduce((best, k) => ((uses[k] ?? 0) < (uses[best] ?? 0) ? k : best));
    own.set(b.nodeId, n);
    uses[n] = (uses[n] ?? 0) + 1;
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
