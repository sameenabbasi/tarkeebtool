/**
 * The focus view (handoff "Grammar map search" §6c): one term in the middle, what uses it on the
 * right, what fills it on the left, laid out like the map (direction LEFT, read right to left).
 * Links follow `usesOf` (§4). Every node carries its column (`side`); a node standing for a term
 * has that term as its key (the map's key for it, so the two views can glide into each other),
 * except a duplicate or a "via" node, which carry the term in `term` only.
 */

import { caseColours } from '../colour/tokens.ts';
import {
  categoryOf,
  classAncestry,
  classOf,
  familyOf,
  type Role,
  roleOf,
  subclassesOf,
} from '../registry/index.ts';
import {
  ANY,
  catShort,
  familyNode,
  fillerNode,
  type GEdge,
  type GGroup,
  type GNode,
  type Graph,
  type GraphLine,
  isOpen,
  type MapOpen,
  NEUTRAL,
  roleCase,
  roleNode,
  STRUCT,
} from './model.ts';
import {
  BY_CHILDREN_NOTE,
  categoryHolds,
  graphTermOf,
  holdsWords,
  type UseLink,
  usesOf,
} from './uses.ts';

/** Right-side roles fold into one node per family past this many. */
export const FOLD_PAST = 8;

type Side = NonNullable<GNode['side']>;

/** A node standing for a registry term, with the map's look (label, sub line, title). */
function termNode(term: string): GNode | undefined {
  const r = roleOf(term);
  return r ? roleNode(r) : fillerNode(term);
}

const termName = (id: string) => graphTermOf(id)?.ar ?? id;

const PLACEHOLDER: Record<Exclude<Side, 'centre'>, string> = {
  used: 'Used in no construction',
  fills: 'Takes nothing',
};

/**
 * One term's links as a graph. `open` says which toggles are open: right-side families
 * (`families`), left-side categories (`cats`) and word classes (`classes`). As on the map, an
 * omitted set means everything open (the files); the app passes empty sets to start folded.
 */
export function focusGraph(id: string, open: MapOpen = {}): Graph {
  const term = graphTermOf(id);
  if (!term) throw new Error(`Unknown term: ${id}`);
  const uses = usesOf(id);
  const nodes = new Map<string, GNode>();
  const edges: GEdge[] = [];
  const groups: GGroup[] = [];
  const pairs = new Set<string>();

  const centre = termNode(id) as GNode;
  nodes.set(id, { ...centre, id, key: id, side: 'centre', term: id });

  /** The node for a term on a side: its own, or a duplicate when it is already elsewhere. */
  const place = (t: string, side: Side, sub?: string): string => {
    const have = nodes.get(t);
    const nid = !have || (have.side === side && t !== id) ? t : `ref:${side}:${t}`;
    if (!nodes.has(nid)) {
      const n = termNode(t) as GNode;
      nodes.set(nid, { ...n, id: nid, key: nid, side, term: t, ...(sub ? { sub } : {}) });
    }
    return nid;
  };
  const edge = (
    source: string,
    target: string,
    line: GraphLine,
    colour: string,
    title?: string,
  ) => {
    const k = `${source}\u0000${target}`;
    if (pairs.has(k)) return;
    pairs.add(k);
    edges.push({ source, target, line, colour, ...(title ? { title } : {}) });
  };

  // ------------------------------------------------------------------- right: used in
  if (term.kind === 'role') {
    const colour = caseColours[term.colour].edge;
    for (const l of uses.usedIn) {
      if (l.id === 'any' || l.id === 'any_clause') {
        nodes.set(l.id, { ...ANY[l.id], side: 'used' });
        edge(l.id, id, l.line, colour, l.note);
      } else edge(place(l.id, 'used'), id, l.line, colour, l.note);
    }
  } else {
    const viaCat = (l: UseLink) => Boolean(l.via && categoryOf(l.via));
    const title = (l: UseLink) =>
      [l.via ? `through ${termName(l.via)}` : '', l.note].filter(Boolean).join(': ');
    const direct = uses.usedIn.filter((l) => roleOf(l.id) && !viaCat(l));
    if (direct.length <= FOLD_PAST)
      for (const l of direct) edge(place(l.id, 'used'), id, l.line, NEUTRAL, title(l));
    else {
      const byFamily = new Map<string, UseLink[]>();
      for (const l of direct) {
        const f = (roleOf(l.id) as Role).family;
        byFamily.set(f, [...(byFamily.get(f) ?? []), l]);
      }
      for (const [fid, links] of byFamily) {
        const fam = familyOf(fid) ?? { id: fid, ar: fid };
        if (isOpen(open.families, fid)) {
          const members: string[] = [];
          for (const l of links) {
            const nid = place(l.id, 'used');
            members.push(nid);
            edge(nid, id, l.line, NEUTRAL, title(l));
          }
          groups.push({ id: fid, kind: 'family', ar: fam.ar, en: fam.en, members });
        } else {
          const roles = links.map((l) => roleOf(l.id) as Role);
          nodes.set(fid, { ...familyNode(fam, roles), side: 'used' });
          const line = links.some((l) => l.line === 'solid') ? 'solid' : 'dashed';
          edge(fid, id, line, NEUTRAL);
        }
      }
    }
    // Roles that take it through a category: one dashed node per category, a click walks there.
    const byVia = new Map<string, UseLink[]>();
    for (const l of uses.usedIn)
      if (viaCat(l)) byVia.set(l.via as string, [...(byVia.get(l.via as string) ?? []), l]);
    for (const [cat, links] of byVia) {
      const ar = termName(cat);
      const nid = `via:${cat}`;
      const n = links.length;
      nodes.set(nid, {
        id: nid,
        key: nid,
        kind: 'cat',
        ar,
        en: `via ${catShort(cat)}`,
        sub: `${n} ${n === 1 ? 'role' : 'roles'}`,
        colour: 'none',
        dashed: true,
        title: links.map((l) => termName(l.id)).join('، '),
        side: 'used',
        term: cat,
      });
      edge(
        nid,
        id,
        term.kind === 'class' ? 'dotted' : 'solid',
        NEUTRAL,
        `${n} ${n === 1 ? 'role takes' : 'roles take'} it through ${ar}`,
      );
    }
    const parts = uses.usedIn.find((l) => l.id === 'by_children');
    if (parts) {
      nodes.set('by_children', {
        id: 'by_children',
        key: 'by_children',
        kind: 'any',
        ar: 'ما تملؤه أجزاؤه',
        en: 'whatever its parts fill',
        colour: 'none',
        dashed: true,
        title: BY_CHILDREN_NOTE,
        side: 'used',
      });
      edge('by_children', id, parts.line, NEUTRAL, parts.note);
    }
  }

  // ------------------------------------------------------------------- left: filled by
  /** A word class, its subclasses folded as on the map. */
  const addClass = (cls: string, from: string, line: GraphLine, colour: string, title?: string) => {
    const nid = place(cls, 'fills');
    edge(from, nid, line, colour, title);
    const kids = subclassesOf(cls).map((c) => c.id);
    if (!kids.length) return;
    const n = nodes.get(nid) as GNode;
    const opened = isOpen(open.classes, cls);
    n.toggle = { kind: 'class', id: cls, open: opened };
    if (!opened) {
      const hidden = descendantCount(cls);
      n.sub = `+${hidden} ${hidden === 1 ? 'subclass' : 'subclasses'}`;
      return;
    }
    for (const k of kids) addClass(k, nid, 'solid', STRUCT);
  };
  /** A category: a closed toggle that shows its count; open, its fillers in place. */
  const addCat = (cat: string, from: string, line: GraphLine, colour: string, title?: string) => {
    const nid = place(cat, 'fills');
    edge(from, nid, line, colour, title);
    const fillers = usesOf(cat).filledBy;
    if (!fillers.length) return;
    const n = nodes.get(nid) as GNode;
    const opened = isOpen(open.cats, cat);
    n.toggle = { kind: 'cat', id: cat, open: opened };
    n.sub = holdsWords(cat).join(' · ');
    if (opened) for (const f of fillers) addFiller(f, nid, STRUCT);
  };
  /** A category's filler: a construction, a subcategory or a word class that defaults to it. */
  const addFiller = (l: UseLink, from: string, colour: string) => {
    if (categoryOf(l.id)) addCat(l.id, from, l.line, colour, l.note);
    else if (classOf(l.id)) addClass(l.id, from, l.line, colour, l.note);
    else edge(from, place(l.id, 'fills'), l.line, colour, l.note);
  };

  for (const l of uses.filledBy) {
    if (term.kind === 'role' || term.kind === 'cx') {
      const slot = term.kind === 'cx' ? roleOf(l.id) : undefined;
      addFiller(l, id, slot ? caseColours[roleCase(slot)].edge : NEUTRAL);
    } else if (term.kind === 'cat') addFiller(l, id, STRUCT);
    else if (l.parent) {
      const nid = place(l.id, 'fills', 'a kind of');
      edge(id, nid, 'solid', STRUCT, `${term.ar} is a kind of ${termName(l.id)}`);
    } else addClass(l.id, id, l.line, STRUCT);
  }

  // ------------------------------------------------------------------- empty sides
  for (const side of ['used', 'fills'] as const) {
    if ([...nodes.values()].some((n) => n.side === side)) continue;
    const pid = `empty:${side}`;
    nodes.set(pid, {
      id: pid,
      key: pid,
      kind: 'any',
      ar: '',
      en: PLACEHOLDER[side],
      colour: 'none',
      dashed: true,
      title: PLACEHOLDER[side],
      side,
      placeholder: true,
    });
    // Laid out only, so the placeholder lands in its column; not drawn.
    const e: GEdge =
      side === 'used'
        ? { source: pid, target: id, line: 'dashed', colour: NEUTRAL, hidden: true }
        : { source: id, target: pid, line: 'dashed', colour: NEUTRAL, hidden: true };
    edges.push(e);
  }

  return { nodes: [...nodes.values()], edges, groups, direction: 'LEFT' };
}

/** How many word classes sit below a class, at any depth (the "+N subclasses" of a fold). */
const descendantCount = (cls: string): number =>
  subclassesOf(cls).reduce((n, c) => n + 1 + descendantCount(c.id), 0);

/**
 * `open` plus whatever families, categories and word classes must open for every term in
 * `termIds` to be drawn in the focus view of `id` (to light an answer's path). A term that no
 * toggle can show (one folded into a "via" node) stays hidden.
 */
export function focusReveal(id: string, termIds: readonly string[], open: MapOpen = {}): MapOpen {
  let next: MapOpen = { ...open };
  // A path runs to one side of the centre: filled by (the centre is its role) or used in. A term
  // drawn only on the other side (مفعول به's clause is also a construction it is used in) is not
  // on the path's drawing yet.
  const side: Side = termIds[0] === id ? 'fills' : 'used';
  for (let round = 0; round < 16; round++) {
    const g = focusGraph(id, next);
    const drawn = new Set(
      g.nodes.flatMap((n) => (n.term && (n.side === side || n.side === 'centre') ? [n.term] : [])),
    );
    const missing = termIds.filter((t) => t !== id && !drawn.has(t));
    if (!missing.length) break;
    const closed = g.nodes.flatMap((n) => (n.toggle && !n.toggle.open ? [n.toggle] : []));
    let changed = false;
    for (const t of missing) {
      const holding = closed.filter((tg) => holds(tg, t));
      const pick = holding.find((tg) => termIds.includes(tg.id)) ?? holding[0];
      if (!pick) continue;
      const key = pick.kind === 'family' ? 'families' : pick.kind === 'cat' ? 'cats' : 'classes';
      const set = next[key];
      if (set === undefined || set === 'all' || set.has(pick.id)) continue;
      next = { ...next, [key]: new Set([...set, pick.id]) };
      changed = true;
    }
    if (!changed) break;
  }
  return next;
}

/** Does opening this toggle (at some depth) show the term? */
function holds(tg: NonNullable<GNode['toggle']>, t: string): boolean {
  if (tg.kind === 'family') return roleOf(t)?.family === tg.id;
  if (tg.kind === 'cat') return categoryHolds(tg.id).has(t);
  return t !== tg.id && classAncestry(t).includes(tg.id);
}
