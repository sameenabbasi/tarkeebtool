import type { Id, Scene } from '@tarkeeb/core';

/** How many group colours tokens.css defines (`--group-1` … `--group-6`). */
export const GROUP_COLOURS = 6;

/** A soft coloured box around (part of) a group: its words, its bracket, its label and role. */
export interface GroupRegion {
  /** Unique per box: a split group has one box per run of its words. */
  key: string;
  nodeId: Id;
  /** A CSS colour (`var(--group-n)`). */
  colour: string;
  x: number;
  y: number;
  width: number;
  height: number;
  level: number;
}

/**
 * Boxes in a colour of their own around each group, so the words that belong together read
 * together (مضاف with its مضاف إليه, a جار with its مجرور). A group over every word, the whole
 * sentence, gets no box: it would only tint everything. Colours go in reading order (right to
 * left), so a sentence's first group is always green, and boxes nest: an outer group's box is wider
 * and taller than the boxes inside it. A split group (its bracket dashed over words that are not
 * its own) gets one box per run of its words, so the words between stay outside; the run under
 * the label also holds the label and role.
 */
export function groupRegions(S: Scene): GroupRegion[] {
  if (!S.tiles.length) return [];
  const lo = Math.min(...S.tiles.map((t) => t.x));
  const hi = Math.max(...S.tiles.map((t) => t.x + t.width));
  const coloured = S.brackets.filter((b) => !(b.x1 <= lo + 1 && b.x2 >= hi - 1));
  const order = [...coloured].sort((a, b) => b.x2 - a.x2 || a.level - b.level);
  const index = new Map(order.map((b, i) => [b.nodeId, i]));
  const compact = S.geo.name === 'compact';
  const top = S.top + S.geo.tileY;
  const out: GroupRegion[] = [];
  for (const b of coloured) {
    const pad = (compact ? 4 : 6) + (compact ? 5 : 8) * Math.max(0, b.level - 1);
    const colour = `var(--group-${((index.get(b.nodeId) ?? 0) % GROUP_COLOURS) + 1})`;
    // Runs of solid bracket: a dashed piece crosses words that are not the group's.
    const runs: { x1: number; x2: number }[] = [];
    for (const p of [...b.pieces].sort((a, c) => a.x1 - c.x1)) {
      const last = runs[runs.length - 1];
      if (p.dashed) runs.push({ x1: Number.NaN, x2: Number.NaN });
      else if (last && !Number.isNaN(last.x1) && p.x1 <= last.x2 + 2)
        last.x2 = Math.max(last.x2, p.x2);
      else runs.push({ x1: p.x1, x2: p.x2 });
    }
    const solid = runs.filter((r) => !Number.isNaN(r.x1));
    if (!solid.length) continue;
    const boxes = [b.label, ...(b.role ? [b.role] : []), ...b.holes];
    const labelCentre = b.label.x + b.label.width / 2;
    const home = solid.reduce((a, r) =>
      Math.abs((r.x1 + r.x2) / 2 - labelCentre) < Math.abs((a.x1 + a.x2) / 2 - labelCentre) ? r : a,
    );
    solid.forEach((r, i) => {
      const withLabel = r === home;
      const left = (withLabel ? Math.min(r.x1, ...boxes.map((x) => x.x)) : r.x1) - pad;
      const right = (withLabel ? Math.max(r.x2, ...boxes.map((x) => x.x + x.width)) : r.x2) + pad;
      const bottom = (withLabel ? b.anchor.y : b.y) + pad;
      out.push({
        key: `${b.nodeId}:${i}`,
        nodeId: b.nodeId,
        colour,
        x: left,
        y: top - pad,
        width: right - left,
        height: bottom - (top - pad),
        level: b.level,
      });
    });
  }
  return out.sort((a, b) => b.level - a.level);
}
