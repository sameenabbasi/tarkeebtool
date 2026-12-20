import type { Bracket, Geometry } from '@tarkeeb/core';

/**
 * Where a group's bracket begins and ends: its outermost member edges. A short upturned cap is drawn
 * at each end, so the line reads as a bracket (⎣ … ⎦) with a clear start and finish instead of a
 * rule that could belong to the word beside it. Arabic reads right to left: the right cap is where
 * the group begins.
 */
export function bracketEnds(b: Pick<Bracket, 'pieces' | 'y'>, geo: Pick<Geometry, 'name'>) {
  if (!b.pieces.length) return null;
  const x1 = Math.min(...b.pieces.map((p) => p.x1));
  const x2 = Math.max(...b.pieces.map((p) => p.x2));
  const rise = geo.name === 'compact' ? 10 : 14;
  return { x1, x2, y: b.y, rise };
}

/** The two caps as one SVG path (left cap, right cap). */
export function bracketCapsPath(ends: NonNullable<ReturnType<typeof bracketEnds>>): string {
  const { x1, x2, y, rise } = ends;
  return `M ${x1} ${y - rise} L ${x1} ${y} M ${x2} ${y - rise} L ${x2} ${y}`;
}
