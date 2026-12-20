import type { Bracket, Id, Scene } from '@tarkeeb/core';

/** A group over every word: the sentence itself (a root, or a clause with a text-level role). A
 * split group (a dashed piece over words not its own) never is, even when it reaches both ends. */
export function spansAll(S: Scene, b: Pick<Bracket, 'x1' | 'x2' | 'pieces'>): boolean {
  if (!S.tiles.length || b.pieces.some((p) => p.dashed)) return false;
  const lo = Math.min(...S.tiles.map((t) => t.x));
  const hi = Math.max(...S.tiles.map((t) => t.x + t.width));
  return b.x1 <= lo + 1 && b.x2 >= hi - 1;
}

/**
 * What a hovered word or group is tied to in the drawing, for tracing it (hover): the node itself
 * and everything inside it, its partners in its own group (the مضاف إليه of a مضاف, the مجرور
 * of a حرف جر), and the groups above it up to the sentence. Partners count only inside a group
 * smaller than the sentence: at the top every word is a partner and nothing would fade. Everything
 * else is faded, so who belongs with whom reads at a glance.
 */
export function traceSet(S: Scene, id: Id): Set<Id> {
  const parent = new Map<Id, Id>();
  const children = new Map<Id, Id[]>();
  const whole = new Set(S.brackets.filter((b) => spansAll(S, b)).map((b) => b.nodeId));
  for (const b of S.brackets)
    for (const d of b.drops) {
      parent.set(d.nodeId, b.nodeId);
      children.set(b.nodeId, [...(children.get(b.nodeId) ?? []), d.nodeId]);
    }
  const lit = new Set<Id>();
  const down = (n: Id) => {
    if (lit.has(n)) return;
    lit.add(n);
    for (const c of children.get(n) ?? []) down(c);
  };
  down(id);
  const p = parent.get(id);
  if (p && !whole.has(p)) for (const partner of children.get(p) ?? []) down(partner);
  for (let up = p; up; up = parent.get(up)) lit.add(up);
  return lit;
}
