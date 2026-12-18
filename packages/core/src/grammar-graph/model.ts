/**
 * The grammar registry (spec §12) as a graph: the model behind `npm run graph` (SVG files) and the
 * app's Grammar map. Five views: the whole map, the constructions overview, one construction, one
 * term's links (the focus view, `focus.ts`) and word forms (the Ṣarf view, `sarf.ts`). Pure: no
 * layout here (see `elk.ts`), no drawing (see `svg.ts`).
 */
import { cmMax, cmOrder, cmRequired, contentModel } from '../advise/contentModel.ts';
import { type Case, caseColours, caseOfPosition, gold, semantic } from '../colour/tokens.ts';
import {
  type Acceptance,
  type Construction,
  categoryOf,
  classAncestry,
  classOf,
  constructionOf,
  familyOf,
  labelOf,
  type Role,
  registry,
  roleOf,
  slugOf,
  TARKIB,
} from '../registry/index.ts';

// ---------------------------------------------------------------------------------------------
// Graph model
// ---------------------------------------------------------------------------------------------

/**
 * What a click on a construction opens: one of the views. `focus`: one term and its links;
 * `sarf`: word forms (verb forms, kinds of noun, declension classes).
 */
export type GraphView =
  | { kind: 'map' }
  | { kind: 'overview' }
  | { kind: 'construction'; id: string }
  | { kind: 'focus'; id: string }
  | { kind: 'sarf' };

/**
 * `ref` stands in for a construction a role accepts, so the drawing stays acyclic. `family` is a
 * role family folded into one node (the app's map, until it is opened). The Ṣarf view's own:
 * `bab` a verb form (its model verb), `branch` a kind a class divides into (مجرد / مزيد; جامد /
 * مصدر / مشتق), `decl` a declension class, `sign` its sign in one state.
 */
export type GraphNodeKind =
  | 'cx'
  | 'role'
  | 'cat'
  | 'class'
  | 'any'
  | 'ref'
  | 'family'
  | 'bab'
  | 'branch'
  | 'decl'
  | 'sign';
export type GraphLine = 'solid' | 'dashed' | 'dotted';

export interface GNode {
  id: string;
  /** The same term in another view has the same key (a slot `slot:role/x` is `role/x`). */
  key: string;
  kind: GraphNodeKind;
  ar: string;
  en?: string;
  /** Small extra line under the English (cardinality, kind…). */
  sub?: string;
  colour: Case;
  /** The view a click opens: a construction's own diagram. */
  to?: GraphView;
  title: string;
  head?: boolean;
  dashed?: boolean;
  /**
   * What a click opens or closes in place: a folded family, a word class's subtree or (the focus
   * view) a category's fillers.
   */
  toggle?: { kind: 'family' | 'class' | 'cat'; id: string; open: boolean };
  /** Focus view only: the column the node is in (used in · the picked term · filled by). */
  side?: 'used' | 'centre' | 'fills';
  /**
   * Focus view only: the registry term the node stands for, where a click walks. Set on every
   * node that stands for a term (a duplicate or a "via" node too, whose key is not the term id);
   * absent on families, `any` and placeholders.
   */
  term?: string;
  /** Focus view only: the dashed stand-in for an empty side ("Takes nothing"); not clickable. */
  placeholder?: boolean;
  /**
   * Ṣarf view only: the verb form (a `bab/` id) whose principal parts a click opens, in a side
   * panel (a sheet on a phone).
   */
  bab?: string;
}

export interface GEdge {
  source: string;
  target: string;
  line: GraphLine;
  colour: string;
  label?: string;
  title?: string;
  /** Laid out but not drawn: it only places a focus view's placeholder in its column. */
  hidden?: boolean;
}

export interface GGroup {
  id: string;
  /**
   * `fills`: constructions that fill the same slot category; `family`: a role family; `band`: one
   * of the Ṣarf view's three bands (verb forms, kinds of noun, declension classes).
   */
  kind: 'fills' | 'family' | 'band';
  ar?: string;
  en?: string;
  members: string[];
}

export interface Graph {
  nodes: GNode[];
  edges: GEdge[];
  groups: GGroup[];
  direction: 'LEFT' | 'DOWN';
  /** Keep the given child order (per-construction slots, right to left). */
  keepOrder?: boolean;
}

/**
 * Which parts of the map (or a focus view) are drawn open. Omitted (or `'all'`) means everything,
 * as in the files: pass empty sets for the folded view.
 */
export interface MapOpen {
  /** Role families whose roles are shown; every other family folds into one node. */
  families?: ReadonlySet<string> | 'all';
  /** Word classes whose subclasses are shown; a root class is always shown. */
  classes?: ReadonlySet<string> | 'all';
  /** Focus view only: categories whose fillers are shown in place (the others are closed toggles). */
  cats?: ReadonlySet<string> | 'all';
}

export const roleCase = (r: Role): Case =>
  caseOfPosition(r.case === 'follows' || r.case === 'by_construction' ? undefined : r.case);

export const CASE_NAME: Record<Role['case'], string> = {
  rafa: 'rafʿ',
  nasb: 'naṣb',
  jarr: 'jarr',
  jazm: 'jazm',
  none: 'no case',
  follows: 'follows its head',
  by_construction: 'by construction',
};

export const KIND_EN: Record<Construction['kind'], string> = {
  clause: 'clause',
  phrase: 'phrase',
  compound: 'compound',
  wrapper: 'wrapper',
  text: 'text',
};
export const ORIGIN_EN = { T: 'traditional', P: 'tarkīb (pedagogical)', E: 'engineering' } as const;
const ORIGIN_SHORT = { T: 'traditional', P: 'tarkīb', E: 'engineering' } as const;

/** A term's Arabic label in the tarkīb school's wording. */
export const arLabel = (t: { ar: string; alt?: { ar: string; school?: string }[] } | undefined) =>
  labelOf(t, TARKIB);

const cxView = (id: string): GraphView => ({ kind: 'construction', id });

/** Slots a construction's content model names, as role IDs, in canonical order. */
export function slotsOf(cx: Construction): string[] {
  const cm = contentModel(cx.content);
  return cm ? cmOrder(cm).map((s) => `role/${s}`) : [];
}

/** Roles that name the construction in `parents` without being in its content model. */
export function extraParentsOf(cx: Construction): Role[] {
  const slots = new Set(slotsOf(cx));
  return registry.roles.filter((r) => r.parents.includes(cx.id) && !slots.has(r.id));
}

/** Roles allowed in any construction (or any clause) through `parents: [any | any_clause]`. */
function anywhereRoles(cx: Construction): Role[] {
  return registry.roles.filter(
    (r) => r.parents.includes('any') || (cx.kind === 'clause' && r.parents.includes('any_clause')),
  );
}

/** The roles any clause (or any construction) may take that the construction's own view omits. */
export function alsoAllowedIn(cx: Construction): Role[] {
  const shown = new Set([...slotsOf(cx), ...extraParentsOf(cx).map((r) => r.id)]);
  return anywhereRoles(cx).filter((r) => !shown.has(r.id));
}

/** Each acceptance's targets: categories, constructions, word classes. */
export function targetsOf(a: Acceptance): string[] {
  const out: string[] = [];
  if (a.cat) out.push(a.cat);
  if (a.cx) out.push(a.cx);
  if (a.class) out.push(...(Array.isArray(a.class) ? a.class : [a.class]));
  return out;
}

/** An acceptance that holds only under conditions (or for some schools): drawn dashed. */
export const conditional = (a: Acceptance) => Boolean(a.requires?.length || a.schools?.length);

function describeAcceptance(a: Acceptance): string {
  const parts: string[] = [];
  if (a.schools?.length) parts.push(`only for ${a.schools.map(slugOf).join(', ')}`);
  for (const c of a.requires ?? []) parts.push(conditionText(c));
  if (a.note) parts.push(a.note);
  return parts.join('; ');
}

function conditionText(c: Record<string, unknown>): string {
  const args = Object.entries(c)
    .filter(([k]) => k !== 'pred' && k !== 'note')
    .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`);
  return `${slugOf(String(c.pred))}(${args.join(', ')})`;
}

/** Role → filler edges, one per target; solid when any acceptance of it is unconditional. */
function acceptEdges(r: Role): { target: string; line: GraphLine; title: string }[] {
  const byTarget = new Map<string, { unconditional: boolean; notes: string[] }>();
  for (const a of r.accepts ?? []) {
    for (const t of targetsOf(a)) {
      const e = byTarget.get(t) ?? { unconditional: false, notes: [] };
      if (!conditional(a)) e.unconditional = true;
      const d = describeAcceptance(a);
      if (d) e.notes.push(d);
      byTarget.set(t, e);
    }
  }
  return [...byTarget].map(([target, e]) => ({
    target,
    line: e.unconditional ? 'solid' : 'dashed',
    title: `${r.id} accepts ${target}${e.notes.length ? ` — ${e.notes.join(' | ')}` : ''}`,
  }));
}

export function cxNode(cx: Construction, sub?: string): GNode {
  return {
    id: cx.id,
    key: cx.id,
    kind: 'cx',
    ar: arLabel(cx),
    en: cx.en,
    sub: sub ?? `${KIND_EN[cx.kind]} · ${ORIGIN_SHORT[cx.origin]}`,
    colour: 'none',
    to: cxView(cx.id),
    title: [cx.id, cx.en, cx.content && `content: ${cx.content}`, cx.note]
      .filter(Boolean)
      .join('\n'),
  };
}

export function roleNode(r: Role, id = r.id, sub?: string): GNode {
  return {
    id,
    key: r.id,
    kind: 'role',
    ar: arLabel(r),
    en: r.en,
    sub,
    colour: roleCase(r),
    title: [
      r.id,
      r.en,
      `case: ${CASE_NAME[r.case]}`,
      `family: ${familyOf(r.family)?.en ?? r.family}`,
      r.defn,
      r.note,
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

/** A role as a node of its own (the legend, the footer's chips, the app's lists). */
export const roleNodeOf = (r: Role): GNode => roleNode(r);

export function fillerNode(id: string): GNode | undefined {
  const cx = constructionOf(id);
  if (cx) return cxNode(cx);
  const cat = categoryOf(id);
  if (cat)
    return {
      id,
      key: id,
      kind: 'cat',
      ar: cat.ar,
      en: cat.en,
      colour: 'none',
      title: [id, cat.en, cat.note].filter(Boolean).join('\n'),
    };
  const cls = classOf(id);
  if (cls)
    return {
      id,
      key: id,
      kind: 'class',
      ar: arLabel(cls),
      en: cls.en,
      colour: 'none',
      dashed: cls.implicit_only,
      title: [id, cls.en, cls.note].filter(Boolean).join('\n'),
    };
  return undefined;
}

export const ANY: Record<'any' | 'any_clause', GNode> = {
  any: {
    id: 'any',
    key: 'any',
    kind: 'any',
    ar: 'أي تركيب',
    en: 'any construction',
    colour: 'none',
    dashed: true,
    title: 'Roles whose parents include `any`',
  },
  any_clause: {
    id: 'any_clause',
    key: 'any_clause',
    kind: 'any',
    ar: 'أي جملة',
    en: 'any clause',
    colour: 'none',
    dashed: true,
    title: 'Roles whose parents include `any_clause` (every construction of kind clause)',
  },
};

/** Edge colour of a link with no single case (accepts, overview edges of mixed cases). */
export const NEUTRAL = semantic.linkNeutral;
/** Edge colour of the word-class tree (and of a category's fillers in the focus view). */
export const STRUCT = gold[600];

/** A construction a role accepts, drawn next to the categories (the real node is on the right). */
function refNode(id: string): GNode | undefined {
  const cx = constructionOf(id);
  if (!cx) return undefined;
  return {
    id: `ref:${id}`,
    key: `ref:${id}`,
    kind: 'ref',
    ar: arLabel(cx),
    en: 'this construction',
    colour: 'none',
    dashed: true,
    to: cxView(cx.id),
    title: `${cx.id} (${cx.en}): accepted directly by a role; its own node is in the constructions column`,
  };
}

/** The short English of a category: `nominal (single word…)` → `nominal`. */
export const catShort = (id: string) => (categoryOf(id)?.en ?? slugOf(id)).replace(/\s*\(.*$/, '');

/**
 * Constructions grouped by the slot category they fill (`cx.category`). The groups carry the
 * recursion: a role that accepts `جملة` takes any construction in the `جملة` group.
 */
function fillsGroups(): GGroup[] {
  const order: (string | null)[] = [
    ...registry.categories
      .map((c) => c.id)
      .filter((id) => registry.constructions.some((cx) => cx.category === id)),
    'by_children',
    null,
  ];
  return order.map((cat) => {
    const members = registry.constructions.filter((cx) => cx.category === cat).map((cx) => cx.id);
    const id = `fills:${cat ?? 'root'}`;
    if (cat === 'by_children')
      return { id, kind: 'fills', en: 'fills: whatever its parts fill', members };
    if (cat === null) return { id, kind: 'fills', en: 'the text root', members };
    return { id, kind: 'fills', ar: categoryOf(cat)?.ar, en: `fills: ${catShort(cat)}`, members };
  });
}

// ---------------------------------------------------------------------------------------------
// The three views
// ---------------------------------------------------------------------------------------------

/**
 * (1) The whole structure, right to left: constructions (grouped by what they fill) → role
 * slots (grouped by family) → what each role accepts (categories, constructions, word classes) →
 * the word-class tree. Kept acyclic so the layers read as columns. `open` folds families and
 * class subtrees (the app's map); without it everything is drawn, as in the files.
 */
export function grammarGraph(open: MapOpen = {}): Graph {
  const nodes = new Map<string, GNode>();
  const edges: GEdge[] = [];
  for (const cx of registry.constructions) {
    const n = cxNode(cx);
    if (cx.derived_from) n.sub = `${n.sub} · from ${slugOf(cx.derived_from.cx)}`;
    nodes.set(cx.id, n);
  }
  for (const r of registry.roles) nodes.set(r.id, roleNode(r));
  for (const c of registry.categories) {
    const n = fillerNode(c.id) as GNode;
    if (c.parent) n.sub = `a kind of ${catShort(c.parent)}`;
    nodes.set(c.id, n);
  }
  for (const c of registry.classes) nodes.set(c.id, fillerNode(c.id) as GNode);

  for (const cx of registry.constructions) {
    for (const s of slotsOf(cx)) {
      const r = roleOf(s);
      if (r)
        edges.push({
          source: cx.id,
          target: s,
          line: 'solid',
          colour: caseColours[roleCase(r)].edge,
        });
    }
    for (const r of extraParentsOf(cx))
      edges.push({
        source: cx.id,
        target: r.id,
        line: 'dashed',
        colour: caseColours[roleCase(r)].edge,
        title: `${r.id} lists ${cx.id} as a parent; the content model does not name it`,
      });
  }
  for (const r of registry.roles) {
    for (const p of r.parents) {
      if (p !== 'any' && p !== 'any_clause') continue;
      nodes.set(p, ANY[p]);
      edges.push({ source: p, target: r.id, line: 'solid', colour: caseColours[roleCase(r)].edge });
    }
    for (const e of acceptEdges(r)) {
      let target = e.target;
      if (target.startsWith('cx/')) {
        const ref = refNode(target);
        if (!ref) continue;
        nodes.set(ref.id, ref);
        target = ref.id;
      }
      if (nodes.has(target)) edges.push({ source: r.id, colour: NEUTRAL, ...e, target });
    }
  }
  for (const [cls, cats] of Object.entries(registry.classDefaults))
    for (const cat of cats)
      edges.push({ source: cat, target: cls, line: 'dotted', colour: STRUCT });
  for (const c of registry.classes)
    if (c.parent) edges.push({ source: c.parent, target: c.id, line: 'solid', colour: STRUCT });

  const families: GGroup[] = registry.families.map((f) => ({
    id: f.id,
    kind: 'family',
    ar: f.ar,
    en: f.en,
    members: registry.roles.filter((r) => r.family === f.id).map((r) => r.id),
  }));
  const g: Graph = {
    nodes: [...nodes.values()],
    edges,
    groups: [...fillsGroups(), ...families],
    direction: 'LEFT',
  };
  return open.families === undefined && open.classes === undefined ? g : fold(g, open);
}

export const isOpen = (set: ReadonlySet<string> | 'all' | undefined, id: string) =>
  set === undefined || set === 'all' || set.has(id);

/** A role family folded into one node, with its role count; a click opens it in place. */
export function familyNode(fam: { id: string; ar?: string; en?: string }, roles: Role[]): GNode {
  const cases = new Set(roles.map(roleCase));
  return {
    id: fam.id,
    key: fam.id,
    kind: 'family',
    ar: fam.ar ?? '',
    en: fam.en,
    sub: `${roles.length} ${roles.length === 1 ? 'role' : 'roles'}`,
    colour: cases.size === 1 ? ([...cases][0] as Case) : 'none',
    title: [fam.id, fam.en, roles.map((r) => arLabel(r)).join('، ')].filter(Boolean).join('\n'),
    toggle: { kind: 'family', id: fam.id, open: false },
  };
}

/**
 * Folds the map: each closed family becomes one node in place of its roles, and the subclasses of
 * a closed word class disappear into it. Edges to what was folded go to what stands for it, merged
 * so that each pair is drawn once (solid if any of them was; one case colour only if all agree).
 */
function fold(g: Graph, open: MapOpen): Graph {
  const into = new Map<string, string>();
  const replacements = new Map<string, GNode>();

  for (const fam of g.groups) {
    if (fam.kind !== 'family' || isOpen(open.families, fam.id) || !fam.members.length) continue;
    const roles = fam.members.map((id) => roleOf(id)).filter((r): r is Role => Boolean(r));
    for (const id of fam.members) into.set(id, fam.id);
    replacements.set(fam.members[0] as string, familyNode(fam, roles));
  }

  // A class is shown when every class above it is open; otherwise it folds into the highest
  // closed one (the one still drawn).
  const hiddenUnder = new Map<string, number>();
  for (const c of registry.classes) {
    const above = classAncestry(c.id).slice(1).reverse(); // root first
    const closed = above.find((a) => !isOpen(open.classes, a));
    if (!closed) continue;
    into.set(c.id, closed);
    hiddenUnder.set(closed, (hiddenUnder.get(closed) ?? 0) + 1);
  }
  const hasChildren = new Set(registry.classes.map((c) => c.parent).filter(Boolean) as string[]);

  const nodes: GNode[] = [];
  for (const n of g.nodes) {
    const r = replacements.get(n.id);
    if (r) nodes.push(r);
    if (into.has(n.id)) continue;
    if (n.kind === 'class' && hasChildren.has(n.id)) {
      const hidden = hiddenUnder.get(n.id) ?? 0;
      const shown: GNode = {
        ...n,
        toggle: { kind: 'class', id: n.id, open: hidden === 0 },
      };
      if (hidden) shown.sub = `+${hidden} ${hidden === 1 ? 'subclass' : 'subclasses'}`;
      nodes.push(shown);
    } else nodes.push(n);
  }

  const to = (id: string) => into.get(id) ?? id;
  const merged = new Map<string, GEdge & { via: Set<string>; colours: Set<string> }>();
  const LINE_RANK: Record<GraphLine, number> = { solid: 0, dashed: 1, dotted: 2 };
  for (const e of g.edges) {
    const source = to(e.source);
    const target = to(e.target);
    if (source === target) continue;
    const k = `${source}\u0000${target}`;
    const m = merged.get(k);
    const via = [e.source, e.target].filter((id) => into.has(id));
    if (!m) {
      merged.set(k, {
        ...e,
        source,
        target,
        via: new Set(via),
        colours: new Set([e.colour]),
      });
      continue;
    }
    if (LINE_RANK[e.line] < LINE_RANK[m.line]) m.line = e.line;
    m.colours.add(e.colour);
    for (const id of via) m.via.add(id);
    if (e.title) m.title = m.title ? `${m.title}\n${e.title}` : e.title;
  }
  const edges: GEdge[] = [...merged.values()].map(({ via, colours, ...e }) => {
    const out: GEdge = { ...e, colour: colours.size === 1 ? e.colour : NEUTRAL };
    if (!out.title && via.size) out.title = `through ${[...via].join(', ')}`;
    return out;
  });

  const shown = new Set(nodes.map((n) => n.id));
  const groups = g.groups
    .filter((gr) => gr.kind === 'fills' || isOpen(open.families, gr.id))
    .map((gr) => ({ ...gr, members: gr.members.filter((id) => shown.has(id)) }))
    .filter((gr) => gr.members.length);
  return { ...g, nodes, edges, groups };
}

/** The category a filler stands for in the overview: classes fold into their default category. */
function overviewTarget(id: string): string | undefined {
  if (id.startsWith('cat/')) return id;
  if (id.startsWith('cx/')) return `ref:${id}`;
  for (const c of classAncestry(id)) {
    const cats = registry.classDefaults[c];
    if (cats?.[0]) return cats[0];
  }
  return undefined;
}

/**
 * (3a) Constructions (grouped by what they fill) → the categories their slots take, one arrow per
 * construction and category, labelled with the roles that take it.
 */
export function overviewGraph(): Graph {
  const nodes = new Map<string, GNode>();
  for (const cx of registry.constructions) nodes.set(cx.id, cxNode(cx));
  for (const c of registry.categories) {
    const n = fillerNode(c.id) as GNode;
    if (c.parent) n.sub = `a kind of ${catShort(c.parent)}`;
    nodes.set(c.id, n);
  }
  const edges: GEdge[] = [];
  for (const cx of registry.constructions) {
    const byTarget = new Map<string, { roles: Role[]; conditionalOnly: boolean }>();
    for (const s of slotsOf(cx)) {
      const r = roleOf(s);
      if (!r) continue;
      for (const a of r.accepts ?? []) {
        for (const t0 of targetsOf(a)) {
          const t = overviewTarget(t0);
          if (!t) continue;
          if (t.startsWith('ref:') && !nodes.has(t)) nodes.set(t, refNode(t0) as GNode);
          const e = byTarget.get(t) ?? { roles: [], conditionalOnly: true };
          if (!e.roles.includes(r)) e.roles.push(r);
          if (!conditional(a)) e.conditionalOnly = false;
          byTarget.set(t, e);
        }
      }
    }
    for (const [t, e] of byTarget) {
      const cases = new Set(e.roles.map(roleCase));
      const only = cases.size === 1 ? [...cases][0] : undefined;
      edges.push({
        source: cx.id,
        target: t,
        line: e.conditionalOnly ? 'dashed' : 'solid',
        colour: only && only !== 'none' ? caseColours[only].edge : NEUTRAL,
        label: e.roles.map(arLabel).join('، '),
        title: `${cx.id} → ${t.replace('ref:', '')} through ${e.roles.map((r) => r.id).join(', ')}`,
      });
    }
  }
  return { nodes: [...nodes.values()], edges, groups: fillsGroups(), direction: 'LEFT' };
}

function cardinality(required: boolean, max: number): string {
  if (max === Number.POSITIVE_INFINITY) return required ? 'one or more' : 'any number';
  if (max > 1) return required ? `1 to ${max}` : `up to ${max}`;
  return required ? 'required' : 'optional';
}

/** A slot of a construction taking that same construction again (its node is the one on top). */
function selfRef(cx: Construction): GNode | undefined {
  const n = refNode(cx.id);
  if (n) n.title = `${cx.id} (${cx.en}): this construction again, nested inside itself`;
  return n;
}

/** (3b) One construction: slots right to left, each with what may fill it. */
export function constructionGraph(cx: Construction): Graph {
  const cm = contentModel(cx.content);
  const required = cm ? cmRequired(cm) : new Set<string>();
  const max = cm ? cmMax(cm) : new Map<string, number>();
  const nodes: GNode[] = [cxNode(cx, `${KIND_EN[cx.kind]} · ${ORIGIN_EN[cx.origin]}`)];
  const edges: GEdge[] = [];
  const fillers = new Map<string, GNode>();
  const slotNodes: GNode[] = [];
  const add = (r: Role, sub: string, line: GraphLine, title?: string) => {
    const n = roleNode(r, `slot:${r.id}`, sub);
    n.head = cx.head === r.id;
    if (n.head) n.sub = `head · ${sub}`;
    slotNodes.push(n);
    edges.push({ source: cx.id, target: n.id, line, colour: caseColours[roleCase(r)].edge, title });
    for (const e of acceptEdges(r)) {
      // A slot that takes its own construction (fiil_murakkab) points to a stand-in, so the
      // construction is not drawn twice under one id.
      const self = e.target === cx.id;
      const id = self ? `ref:${e.target}` : e.target;
      const f = fillers.get(id) ?? (self ? selfRef(cx) : fillerNode(e.target));
      if (!f) continue;
      fillers.set(id, f);
      edges.push({ source: n.id, target: id, line: e.line, colour: NEUTRAL, title: e.title });
    }
  };
  // cmMax visits every slug in first-mention order, just like cmOrder.
  for (const [slug, limit] of max) {
    const r = roleOf(`role/${slug}`);
    if (r) add(r, cardinality(required.has(slug), limit), 'solid');
  }
  for (const r of extraParentsOf(cx))
    add(
      r,
      'listed by the role',
      'dashed',
      `${r.id} lists ${cx.id} as a parent, outside the content model`,
    );
  // Right to left: the first slot is drawn rightmost.
  nodes.push(...slotNodes.reverse(), ...[...fillers.values()].reverse());
  edges.reverse();
  return { nodes, edges, groups: [], direction: 'DOWN', keepOrder: true };
}
