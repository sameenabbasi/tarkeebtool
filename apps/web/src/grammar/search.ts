/**
 * The Grammar map search and its focus view, as pure rules (docs/HANDOFF-grammar-search.md §5):
 * what the question may ask, when a walk keeps it, the walk trail in history state, the crumbs,
 * how results group, what the focus view has open and what a lit path lights. No React here.
 */
import {
  focusReveal,
  focusSummary,
  type GNode,
  type GraphTerm,
  type GraphTermKind,
  type GraphView,
  graphTermOf,
  type SearchHit,
} from '@tarkeeb/core';
import { readAs } from '../ui/readAs.ts';

// ---------------------------------------------------------------------------------------------
// The search field
// ---------------------------------------------------------------------------------------------

/** What an empty, focused field suggests under "Try" (§6a). */
export const SUGGESTIONS = ['role/majrur', 'role/maful_bih', 'cat/jumla', 'class/damir_muttasil'];

/** The field's placeholder; its accessible name is "Search the grammar". */
export const SEARCH_PLACEHOLDER = 'مجرور, majrur, direct object…';

/**
 * What the list says when nothing matches. A query typed in Latin letters is also read as Arabic
 * (core text/latin.ts, docs/latin-search.md), so a miss says how it was read: "Read as مبتدا."
 */
export const noMatch = (q: string) =>
  `Nothing called “${q.trim()}”.${readAs(q)} Try Arabic (مجرور), a transliteration (majrur) or English (direct object).`;

export interface ResultGroup {
  id: string;
  caption: string;
  terms: GraphTerm[];
}

const KIND_NAMES: [GraphTermKind, string][] = [
  ['role', 'Roles'],
  ['cx', 'Constructions'],
  ['cat', 'Categories'],
  ['class', 'Word classes'],
];

/**
 * Results grouped by kind with their counts ("Roles · 3"), the group holding the best hit first
 * (ties in the order roles, constructions, categories, word classes); ranking is kept inside a
 * group. When every hit is only close, one group: "Close matches for “majoor”".
 */
export function resultGroups(query: string, hits: readonly SearchHit<GraphTerm>[]): ResultGroup[] {
  if (!hits.length) return [];
  if (hits.every((h) => h.tier === 'close'))
    return [
      {
        id: 'close',
        caption: `Close matches for “${query.trim()}”`,
        terms: hits.map((h) => h.term),
      },
    ];
  const first = (k: GraphTermKind) => hits.findIndex((h) => h.term.kind === k);
  return KIND_NAMES.map(([kind, name]) => {
    const terms = hits.filter((h) => h.term.kind === kind).map((h) => h.term);
    return { id: kind, caption: `${name} · ${terms.length}`, terms };
  })
    .filter((g) => g.terms.length)
    .sort((a, b) => first(a.id as GraphTermKind) - first(b.id as GraphTermKind));
}

/** "in 1 · takes 4": used in, filled by (§4). */
export const countsLine = (t: Pick<GraphTerm, 'usedIn' | 'takes'>) =>
  `in ${t.usedIn} · takes ${t.takes}`;

/** "8 results", "1 result", "No results" (announced once typing stops). */
export const resultsLine = (n: number) =>
  n === 0 ? 'No results' : `${n} ${n === 1 ? 'result' : 'results'}`;

/**
 * What the live region says on a pick or a walk (§8): "مجرور, object of a preposition: used in 1
 * construction, filled by 4 kinds of filler."
 */
export function pickLine(id: string): string {
  const t = graphTermOf(id);
  if (!t) return '';
  const [a, b] = focusSummary(id).split(' · ');
  const what = [a && a.charAt(0).toLowerCase() + a.slice(1), b].filter(Boolean).join(', ');
  return `${t.en ? `${t.ar}, ${t.en}` : t.ar}${what ? `: ${what}` : ''}.`;
}

// ---------------------------------------------------------------------------------------------
// The question ("Can X be a Y?")
// ---------------------------------------------------------------------------------------------

/** The question field lists the other side's kinds: fillers for a role, roles for a filler. */
export const askKinds = (centre: GraphTerm): GraphTermKind[] =>
  centre.kind === 'role' ? ['cx', 'cat', 'class'] : ['role'];

/** A role that accepts nothing has no question to ask (§5, guards). */
export const askable = (centre: GraphTerm) => centre.kind !== 'role' || centre.takes > 0;

/** Can `asked` be asked about from `centre`? One must be a role and the other not. */
export function fitsQuestion(centre: string, asked: string): boolean {
  const c = graphTermOf(centre);
  const a = graphTermOf(asked);
  if (!c || !a || centre === asked) return false;
  return (c.kind === 'role') !== (a.kind === 'role');
}

/** The question of an address (`?can=<term id>`), if it is one the centre can be asked. */
export function askedOf(search: string, centre: string): string | null {
  const can = new URLSearchParams(search).get('can');
  return can && fitsQuestion(centre, can) ? can : null;
}

/**
 * A walk keeps the question while it still fits (§2.10): walking from مجرور to مفعول به keeps
 * "Can جملة …?"; a new centre on the same side as the asked term drops it.
 */
export const keptQuestion = (next: string, asked: string | null): string | null =>
  asked && fitsQuestion(next, asked) ? asked : null;

// ---------------------------------------------------------------------------------------------
// The walk trail (history state) and the crumbs
// ---------------------------------------------------------------------------------------------

/** Where a focus view's walk started and the centres walked through since, oldest first. */
export interface FocusTrail {
  origin: GraphView;
  trail: string[];
}

const isOrigin = (v: unknown): v is GraphView => {
  const k = (v as GraphView | null)?.kind;
  return (
    k === 'map' ||
    k === 'overview' ||
    k === 'sarf' ||
    (k === 'construction' && typeof (v as { id?: unknown }).id === 'string')
  );
};

/** The trail kept in a history entry's state; a bare address starts from the map. */
export function trailOf(state: unknown): FocusTrail {
  const f = (state as { focus?: Partial<FocusTrail> } | null)?.focus;
  return {
    origin: isOrigin(f?.origin) ? f.origin : { kind: 'map' },
    trail: Array.isArray(f?.trail) ? f.trail.filter((t): t is string => typeof t === 'string') : [],
  };
}

/** The page's own history state (where its Back link goes), without a focus trail. */
export function baseState(state: unknown): unknown {
  if (!state || typeof state !== 'object' || !('focus' in state)) return state;
  const { focus: _, ...rest } = state as Record<string, unknown>;
  return Object.keys(rest).length ? rest : null;
}

export const withTrail = (state: unknown, f: FocusTrail) => ({
  ...((baseState(state) as object | null) ?? {}),
  focus: f,
});

/** The crumbs between the origin and the current term: the last three, earlier ones folded. */
export function crumbsOf(trail: readonly string[], max = 3) {
  const from = Math.max(0, trail.length - max);
  return {
    folded: from > 0,
    shown: trail.slice(from).map((id, k) => ({ id, index: from + k })),
  };
}

/** The origin crumb's words: "Map", "Overview", "Sarf" or the construction's English name. */
export function originLabel(v: GraphView): string {
  if (v.kind === 'overview') return 'Overview';
  if (v.kind === 'sarf') return 'Sarf';
  if (v.kind === 'construction') return graphTermOf(v.id)?.en ?? v.id;
  return 'Map';
}

/** "Back to the map", "Back to the overview", "Back to Sarf", "Back to nominal sentence". */
export function backToLabel(v: GraphView): string {
  if (v.kind === 'overview') return 'Back to the overview';
  if (v.kind === 'sarf') return 'Back to Sarf';
  if (v.kind === 'construction') return `Back to ${graphTermOf(v.id)?.en ?? 'its diagram'}`;
  return 'Back to the map';
}

// ---------------------------------------------------------------------------------------------
// What the focus view has open
// ---------------------------------------------------------------------------------------------

export interface FocusOpen {
  families: ReadonlySet<string>;
  classes: ReadonlySet<string>;
  cats: ReadonlySet<string>;
}

/** Every walk starts folded. */
export const closedFocus = (): FocusOpen => ({
  families: new Set(),
  classes: new Set(),
  cats: new Set(),
});

const SET: Record<'family' | 'class' | 'cat', keyof FocusOpen> = {
  family: 'families',
  class: 'classes',
  cat: 'cats',
};

/** Opens or closes one family, word class or category, in place. */
export function flipFocus(open: FocusOpen, kind: 'family' | 'class' | 'cat', id: string) {
  const k = SET[kind];
  const set = new Set(open[k]);
  if (set.has(id)) set.delete(id);
  else set.add(id);
  return { ...open, [k]: set };
}

export const isOpenIn = (open: FocusOpen, kind: 'family' | 'class' | 'cat', id: string) =>
  open[SET[kind]].has(id);

export const focusOpenKey = (o: FocusOpen) =>
  (['families', 'classes', 'cats'] as const).map((k) => [...o[k]].sort().join(',')).join('|');

const asSet = (s: ReadonlySet<string> | 'all' | undefined, was: ReadonlySet<string>) =>
  s instanceof Set ? s : was;

/** `open` plus whatever must open for every term of a lit path to be drawn (core focusReveal). */
export function revealed(id: string, path: readonly string[], open: FocusOpen): FocusOpen {
  if (path.length < 2) return open;
  const r = focusReveal(id, path, open);
  const next = {
    families: asSet(r.families, open.families),
    classes: asSet(r.classes, open.classes),
    cats: asSet(r.cats, open.cats),
  };
  return focusOpenKey(next) === focusOpenKey(open) ? open : next;
}

/** The first toggle `next` opened that `prev` had closed: the node a reveal holds still. */
export function newlyOpened(prev: FocusOpen, next: FocusOpen): string | undefined {
  for (const k of ['cats', 'families', 'classes'] as const)
    for (const id of next[k]) if (!prev[k].has(id)) return id;
  return undefined;
}

// ---------------------------------------------------------------------------------------------
// Nodes: what a node stands for, what a lit path lights
// ---------------------------------------------------------------------------------------------

/**
 * The term a node stands for (where `f` or a walk goes), or undefined for a family chip, `any`,
 * a placeholder or a group. On the map a node's key is its term's id; a construction a role
 * accepts is drawn there as `ref:<id>`.
 */
export function termOfNode(g: Pick<GNode, 'key' | 'term' | 'placeholder'>): string | undefined {
  if (g.placeholder) return undefined;
  if (g.term) return g.term;
  if (graphTermOf(g.key)) return g.key;
  const ref = g.key.startsWith('ref:') ? g.key.slice(4) : '';
  return ref && graphTermOf(ref) ? ref : undefined;
}

interface PathNode {
  id: string;
  side?: GNode['side'];
  term?: string;
}
interface PathEdge {
  id: string;
  source: string;
  target: string;
}

/**
 * What an answer's path lights in a focus view (§6c): the centre, the nodes on the path's side
 * that stand for its terms, and the links between neighbours on it. The path runs from the role
 * to the filler, so it lies on the left (filled by) when the centre is its role, else on the right.
 */
export function litPath(
  nodes: readonly PathNode[],
  edges: readonly PathEdge[],
  centre: string,
  path: readonly string[],
): { nodes: Set<string>; edges: Set<string> } | null {
  if (path.length < 2) return null;
  const side = path[0] === centre ? 'fills' : 'used';
  const termOf = new Map<string, string>();
  const lit = new Set<string>();
  for (const n of nodes) {
    if (!n.term || !(n.side === 'centre' || n.side === side) || !path.includes(n.term)) continue;
    termOf.set(n.id, n.term);
    lit.add(n.id);
  }
  const step = new Set(path.slice(1).map((t, i) => `${path[i]}\u0000${t}`));
  const litEdges = new Set<string>();
  for (const e of edges) {
    const a = termOf.get(e.source);
    const b = termOf.get(e.target);
    if (a && b && (step.has(`${a}\u0000${b}`) || step.has(`${b}\u0000${a}`))) litEdges.add(e.id);
  }
  return { nodes: lit, edges: litEdges };
}

/** The nodes that wear the asked term's dashed ring: those standing for it on the path's side. */
export function askedNodes(
  nodes: readonly PathNode[],
  centre: string,
  asked: string | null,
): Set<string> {
  const out = new Set<string>();
  if (!asked) return out;
  const c = graphTermOf(centre);
  const side = c?.kind === 'role' ? 'fills' : 'used';
  for (const n of nodes) if (n.term === asked && n.side === side) out.add(n.id);
  return out;
}
