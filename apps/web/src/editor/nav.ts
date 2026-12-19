import { constructionOf, type Id, isPartDone, type Scene, type View } from '@tarkeeb/core';

/**
 * The cursor's world (labelling flow v2 · A · Vim): every node the diagram draws that the cursor
 * can sit on, with its place on screen and its place in the tree. Built from the scene core lays
 * out, so it never measures the DOM. Pure: unit-tested in nav.test.ts.
 *
 * Keys: a part, a collapsed group or a group is its node id; a hole (empty slot) is `hole:<edge>`;
 * a relation's label is `rel:<relation>`.
 */
export type NavKind = 'part' | 'folded' | 'group' | 'hole' | 'arc';

export interface NavNode {
  key: string;
  kind: NavKind;
  /** The node it stands for (parts, folded and groups), else null. */
  nodeId: Id | null;
  /** Holes: the edge. Arcs: the relation. */
  ref: Id | null;
  /** Box in diagram (host) coordinates. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Horizontal centre. */
  cx: number;
  /** Drawn parent group (the bracket below), if any. */
  parent: string | null;
  /** Drawn children, holes included, in reading order. */
  children: string[];
  /** The child that fills the construction's head role, if drawn. */
  head: string | null;
  /** Position in reading order (0 = first). */
  index: number;
}

export interface NavGraph {
  nodes: NavNode[];
  byKey: ReadonlyMap<string, NavNode>;
  /** Keys in reading order: parts, then groups bottom-up (each followed by its holes), then arcs. */
  order: string[];
}

export const holeKey = (edgeId: Id) => `hole:${edgeId}`;
export const arcKey = (relationId: Id) => `rel:${relationId}`;

export function buildNav(S: Scene, view: View): NavGraph {
  const nodes: NavNode[] = [];
  const base = { parent: null, children: [], head: null, index: 0 };
  for (const t of S.tiles) {
    nodes.push({
      ...base,
      children: [],
      key: t.nodeId,
      kind: t.kind === 'group' ? 'folded' : 'part',
      nodeId: t.nodeId,
      ref: null,
      x: t.x,
      y: S.top + S.geo.tileY,
      width: t.width,
      height: S.geo.tileHeight,
      cx: t.x + t.width / 2,
    });
  }
  const holes: NavNode[] = [];
  for (const b of S.brackets) {
    nodes.push({
      ...base,
      children: [],
      key: b.nodeId,
      kind: 'group',
      nodeId: b.nodeId,
      ref: null,
      x: b.label.x,
      y: b.label.y,
      width: b.label.width,
      height: b.label.height,
      cx: b.label.x + b.label.width / 2,
    });
    for (const h of b.holes) {
      holes.push({
        ...base,
        children: [],
        key: holeKey(h.edgeId),
        kind: 'hole',
        nodeId: null,
        ref: h.edgeId,
        x: h.x,
        y: h.y,
        width: h.width,
        height: h.height,
        cx: h.x + h.width / 2,
        parent: b.nodeId,
      });
    }
  }
  nodes.push(...holes);
  for (const a of S.arcs) {
    nodes.push({
      ...base,
      children: [],
      key: arcKey(a.relationId),
      kind: 'arc',
      nodeId: null,
      ref: a.relationId,
      x: a.label.x,
      y: a.label.y,
      width: a.label.width,
      height: a.label.height,
      cx: a.label.x + a.label.width / 2,
    });
  }
  const byKey = new Map(nodes.map((n) => [n.key, n]));

  // Tree links, from the view: a node's drawn parent is the nearest drawn ancestor's bracket.
  for (const n of nodes) {
    if (!n.nodeId) continue;
    let p = view.parentOf.get(n.nodeId);
    while (p && !byKey.has(p.parent.id) && p.parent.construction !== 'cx/nass') {
      p = view.parentOf.get(p.parent.id);
    }
    if (p && byKey.get(p.parent.id)?.kind === 'group') n.parent = p.parent.id;
  }

  // Reading order: parts right to left (RTL), then groups bottom row first, each with its holes,
  // then relation labels.
  const rtl = (a: NavNode, b: NavNode) => b.cx - a.cx;
  const parts = nodes.filter((n) => n.kind === 'part' || n.kind === 'folded').sort(rtl);
  const groups = nodes.filter((n) => n.kind === 'group').sort((a, b) => a.y - b.y || rtl(a, b));
  const order: string[] = parts.map((n) => n.key);
  for (const g of groups) {
    order.push(g.key);
    for (const h of holes.filter((x) => x.parent === g.key).sort(rtl)) order.push(h.key);
  }
  for (const a of nodes.filter((n) => n.kind === 'arc').sort(rtl)) order.push(a.key);
  order.forEach((k, i) => {
    const n = byKey.get(k);
    if (n) n.index = i;
  });

  // Children in reading order; the head is the child in the construction's head role.
  for (const n of nodes) {
    if (n.parent) byKey.get(n.parent)?.children.push(n.key);
  }
  for (const g of nodes) {
    if (g.kind !== 'group' || !g.nodeId) continue;
    g.children.sort((a, b) => (byKey.get(a)?.index ?? 0) - (byKey.get(b)?.index ?? 0));
    const node = view.doc.nodes[g.nodeId];
    const headRole = node?.kind === 'composition' ? constructionOf(node.construction)?.head : null;
    if (headRole) {
      g.head =
        g.children.find((k) => {
          const c = byKey.get(k);
          return c?.nodeId && view.parentOf.get(c.nodeId)?.child.role === headRole;
        }) ?? null;
    }
  }
  return { nodes, byKey, order };
}

export type Motion =
  | 'left'
  | 'right'
  | 'next'
  | 'prev'
  | 'down'
  | 'up'
  | 'first'
  | 'last'
  | 'nextTodo'
  | 'prevTodo';

/** Rows on screen: nodes whose vertical centres are this close share a row. */
const ROW_SLACK = 16;

const isPart = (n: NavNode | undefined) => n?.kind === 'part' || n?.kind === 'folded';

/**
 * Where a motion takes the cursor, or null when it can't move. With no cursor yet, every motion
 * lands on the first part (`nextTodo`, `prevTodo` and `last` on their own targets).
 * `cameFrom` remembers, per group, the child the cursor last left it from (for ↑ / k).
 */
export function move(
  g: NavGraph,
  view: View,
  from: string | null,
  motion: Motion,
  cameFrom: Readonly<Record<string, string>> = {},
): string | null {
  const here = from ? g.byKey.get(from) : undefined;
  const parts = g.order.filter((k) => isPart(g.byKey.get(k)));
  if (motion === 'first') return parts[0] ?? null;
  if (motion === 'last') return parts.at(-1) ?? null;
  if (motion === 'nextTodo' || motion === 'prevTodo') {
    return nextTodo(g, view, here?.key ?? null, motion === 'nextTodo' ? 1 : -1);
  }
  if (!here) return parts[0] ?? g.order[0] ?? null;
  switch (motion) {
    case 'next':
    case 'prev': {
      const i = here.index + (motion === 'next' ? 1 : -1);
      return g.order[i] ?? null;
    }
    case 'left':
    case 'right': {
      const mid = here.y + here.height / 2;
      const row = g.nodes.filter(
        (n) => n !== here && Math.abs(n.y + n.height / 2 - mid) <= ROW_SLACK,
      );
      const side = row.filter((n) => (motion === 'left' ? n.cx < here.cx : n.cx > here.cx));
      side.sort((a, b) => Math.abs(a.cx - here.cx) - Math.abs(b.cx - here.cx));
      return side[0]?.key ?? null;
    }
    case 'down':
      return here.parent;
    case 'up': {
      if (!here.children.length) return null;
      const back = cameFrom[here.key];
      if (back && here.children.includes(back)) return back;
      return here.head ?? here.children[0] ?? null;
    }
  }
}

/** Does this node still need something from the learner? */
export function needsWork(view: View, n: NavNode | undefined): boolean {
  if (!n) return false;
  if (n.kind === 'hole') return true;
  if (n.kind === 'arc' || !n.nodeId) return false;
  return nodeNeedsWork(view, n.nodeId);
}

/** A part not done (no class, no role, not left out: `isPartDone`), or a group without
 * construction or role. */
export function nodeNeedsWork(view: View, id: Id): boolean {
  const node = view.doc.nodes[id];
  const edge = view.parentOf.get(id);
  if (!node) return false;
  if (node.kind === 'leaf' || node.kind === 'implicit')
    return !isPartDone({ node, wordClass: node.wordClass, role: edge?.child.role ?? null });
  if (node.kind === 'composition') return !node.construction || (!!edge && !edge.child.role);
  return false;
}

/** The sentence's group: one straight under the text root (cx/nass), or a root itself. */
export function isTopGroup(view: View, id: string | null): boolean {
  const node = id ? view.doc.nodes[id] : undefined;
  if (node?.kind !== 'composition' || node.construction === 'cx/nass') return false;
  const p = view.parentOf.get(node.id);
  return !p || p.parent.construction === 'cx/nass';
}

/**
 * Which nodes a search for work may stop on: parts; groups and holes; or `inner`, groups and holes
 * but not the sentence's group (the groups' auto-advance: grouping may not be finished, and the
 * app can't know that without analysing).
 */
export type TodoScope = 'parts' | 'groups' | 'inner';

/**
 * The next node in reading order (wrapping, never `from` itself) that still needs work, or null.
 * `only` limits where it may stop (the auto-advance's phases).
 */
export function nextTodo(
  g: NavGraph,
  view: View,
  from: string | null,
  dir: 1 | -1 = 1,
  only?: TodoScope,
): string | null {
  const n = g.order.length;
  if (!n) return null;
  const start = from ? (g.byKey.get(from)?.index ?? -1) : dir === 1 ? -1 : n;
  for (let k = 1; k <= n; k++) {
    const i = (((start + dir * k) % n) + n) % n;
    const key = g.order[i] as string;
    if (key === from) continue;
    const node = g.byKey.get(key);
    if (only === 'parts' && !isPart(node)) continue;
    if (only && only !== 'parts' && node?.kind !== 'group' && node?.kind !== 'hole') continue;
    if (only === 'inner' && node?.kind === 'group' && isTopGroup(view, node.nodeId)) continue;
    if (needsWork(view, node)) return key;
  }
  return null;
}

/**
 * The next key after `from` in `order` (wrapping, never `from` itself) for which `ok` holds, or
 * null; `dir` -1 walks backwards. With `from` not in `order` the walk starts at the beginning (or,
 * backwards, the end). The ṣarf pass walks its words with it (docs/HANDOFF-sarf.md §2c).
 */
export function nextAround(
  order: readonly string[],
  from: string | null,
  ok: (key: string) => boolean,
  dir: 1 | -1 = 1,
): string | null {
  const n = order.length;
  const at = from ? order.indexOf(from) : -1;
  const start = at >= 0 ? at : dir === 1 ? -1 : n;
  for (let k = 1; k <= n; k++) {
    const key = order[(((start + dir * k) % n) + n) % n] as string;
    if (key !== from && ok(key)) return key;
  }
  return null;
}

/**
 * The sentence's group that still needs work, for the cursor to wait on once nothing else does:
 * the one `from` sits in, else the next one in reading order, else null.
 */
export function sentenceTodo(g: NavGraph, view: View, from: string | null): string | null {
  let k = from ? (g.byKey.get(from)?.key ?? null) : null;
  while (k) {
    const node = g.byKey.get(k);
    if (node?.kind === 'group' && isTopGroup(view, node.nodeId)) break;
    k = node?.parent ?? null;
  }
  const mine = k ? g.byKey.get(k) : undefined;
  if (mine && needsWork(view, mine)) return mine.key;
  const tops = g.order.filter((key) => {
    const node = g.byKey.get(key);
    return node?.kind === 'group' && isTopGroup(view, node.nodeId) && needsWork(view, node);
  });
  const after = mine?.index ?? -1;
  return tops.find((key) => (g.byKey.get(key)?.index ?? 0) > after) ?? tops[0] ?? null;
}

/** Where to show the word row when a phone goes back to picking after labelling a bracket. */
export function groupPickStart(
  g: NavGraph,
  cursor: string | null,
  fromGroup: string | null = null,
): string | null {
  const partUnder = (key: string | null): string | null => {
    const n = key ? g.byKey.get(key) : undefined;
    if (n?.kind === 'part' || n?.kind === 'folded') return n.key;
    for (const child of n?.children ?? []) {
      const part = partUnder(child);
      if (part) return part;
    }
    return null;
  };
  const from = fromGroup ? g.byKey.get(fromGroup) : undefined;
  const siblings = from?.parent ? g.byKey.get(from.parent)?.children : undefined;
  if (from && siblings) {
    const i = siblings.indexOf(from.key);
    const nearby = [...siblings.slice(0, i).reverse(), ...siblings.slice(i + 1)];
    for (const other of nearby) {
      const part = partUnder(other);
      if (part) return part;
    }
  }
  return partUnder(cursor) ?? g.order.find((key) => isPart(g.byKey.get(key))) ?? null;
}

/**
 * Visual mode's contiguous range: the nodes in reading order from `a` to `b`, of the same family
 * as `a` (parts and folded groups together; groups together). Holes and arcs never join a range.
 */
export function rangeBetween(g: NavGraph, a: string, b: string): string[] {
  const na = g.byKey.get(a);
  const nb = g.byKey.get(b);
  if (!na || !nb) return na ? [a] : [];
  const family = (n: NavNode | undefined) =>
    isPart(n) ? 'part' : n?.kind === 'group' ? 'group' : 'other';
  const fa = family(na);
  if (fa === 'other') return [a];
  const [lo, hi] = na.index <= nb.index ? [na.index, nb.index] : [nb.index, na.index];
  return g.order.slice(lo, hi + 1).filter((k) => family(g.byKey.get(k)) === fa);
}

/** Jump hints (`f`): the home row first, then the top row, then the bottom row. */
export const HINT_KEYS = [
  ...'asdfghjkl;',
  ...'qwertyuiop',
  ...'zxcvbnm',
] as const satisfies readonly string[];

/** `count` distinct hint labels: one letter each while they last, else two letters each. */
export function hintLabels(count: number): string[] {
  const keys = HINT_KEYS as readonly string[];
  if (count <= keys.length) return keys.slice(0, count);
  const out: string[] = [];
  for (const a of keys) for (const b of keys) out.push(a + b);
  return out.slice(0, count);
}

/** Labels for the nodes, in reading order; `shown` keeps only those on screen (a wide diagram
 * scrolls), so the shortest labels go to what you can see. */
export function hintsFor(g: NavGraph, shown?: (key: string) => boolean): Map<string, string> {
  const keys = shown ? g.order.filter(shown) : g.order;
  const labels = hintLabels(keys.length);
  return new Map(keys.map((k, i) => [k, labels[i] as string]));
}

/** One typed hint letter: the node it picks, or still typing, or no such hint. */
export function hintStep(
  hints: ReadonlyMap<string, string>,
  typed: string,
): { match: string } | { typing: string } | { miss: true } {
  const live = [...hints].filter(([, label]) => label.startsWith(typed));
  if (!live.length) return { miss: true };
  const exact = live.find(([, label]) => label === typed);
  if (exact && live.length === 1) return { match: exact[0] };
  return { typing: typed };
}
