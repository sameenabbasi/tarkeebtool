/**
 * Role-to-structure compatibility (spec §7): a lookup over the registry, never analysis. It ranks
 * menu options and raises advisories; it never filters or blocks. Unknown attributes skip a
 * condition rather than failing it (predicates.yaml `unknown_is: skip`).
 */

import { headChild, terminals } from '../model/derive.ts';
import type { Id, Node, Relation } from '../model/doc.ts';
import type { View } from '../model/view.ts';
import {
  type Acceptance,
  type Condition,
  type Construction,
  categoryOf,
  classAncestry,
  classOf,
  constructionOf,
  type Role,
  registry,
  roleOf,
} from '../registry/index.ts';
import {
  cmOrder as cmOrderOf,
  cmRequired as cmRequiredOf,
  cmRoles as cmRolesOf,
  contentModel as contentModelOf,
} from './contentModel.ts';

/** The filler's word class (a leaf or implicit node), following construction heads. */
export function headClass(view: View, n: Node): string | undefined {
  if (n.kind === 'leaf' || n.kind === 'implicit') return n.wordClass;
  if (n.kind === 'composition') {
    const h = headChild(view, n);
    return h ? headClass(view, h.node) : undefined;
  }
  return undefined;
}

/** External categories a filler yields (with their ancestors): categories.yaml. */
export function fillerCategories(view: View, n: Node): Set<string> {
  const out = new Set<string>();
  const add = (cat: string | undefined) => {
    let c = cat ? categoryOf(cat) : undefined;
    while (c && !out.has(c.id)) {
      out.add(c.id);
      c = c.parent ? categoryOf(c.parent) : undefined;
    }
  };
  if (n.kind === 'leaf' || n.kind === 'implicit') {
    for (const cls of classAncestry(n.wordClass)) {
      const d = registry.classDefaults[cls];
      if (d) {
        for (const c of d) add(c);
        break;
      }
    }
  } else if (n.kind === 'composition') {
    const cx = constructionOf(n.construction);
    if (cx?.category === 'by_children') {
      for (const c of view.children(n)) {
        if (c.role === cx.head || !cx.head)
          for (const x of fillerCategories(view, c.node)) out.add(x);
      }
    } else if (cx?.category) add(cx.category);
  }
  return out;
}

const asList = (x: unknown): string[] => (Array.isArray(x) ? x : x ? [String(x)] : []);

/** Does an acceptance entry describe this filler (ignoring its conditions)? */
export function acceptanceMatches(view: View, a: Acceptance, n: Node): boolean {
  if (a.cx) return n.kind === 'composition' && n.construction === a.cx;
  if (a.class) {
    const cls = headClass(view, n);
    const anc = classAncestry(cls);
    // A filler whose subclass is not known yet (حرف, not yet حرف جر) is not wrong for a role
    // that wants a subclass of it: unknown is skipped, never failed (predicates.yaml).
    return asList(a.class).some(
      (c) => anc.includes(c) || (!!cls && classAncestry(c).includes(cls)),
    );
  }
  if (a.cat) return fillerCategories(view, n).has(a.cat);
  return false;
}

type Truth = boolean | 'skip';

/** What a condition is evaluated against: the filler, where it stands, and in which role. */
export interface ConditionContext {
  view: View;
  filler: Node;
  parentId: Id | undefined;
  /** The role the filler stands in: its declared `governor` (roles.yaml) names a selector. */
  role?: Role;
}
type Ctx = ConditionContext;

const subtree = (view: View, n: Node): Node[] => {
  const out: Node[] = [n];
  if (n.kind === 'composition')
    for (const c of view.children(n)) out.push(...subtree(view, c.node));
  return out;
};

function siblingWithRole(ctx: Ctx, role: string): Node | undefined {
  const p = ctx.parentId ? ctx.view.doc.nodes[ctx.parentId] : undefined;
  if (p?.kind !== 'composition') return undefined;
  return ctx.view.children(p).find((c) => c.role === role && c.node.id !== ctx.filler.id)?.node;
}

/** A recorded attribute on the node, or on its head (following construction heads). */
export function attrValue(view: View, n: Node, attr: string): string | string[] | undefined {
  const own = n.attrs?.[attr];
  if (own !== undefined) return own;
  if (n.kind === 'composition') {
    const h = headChild(view, n);
    return h ? attrValue(view, h.node, attr) : undefined;
  }
  return undefined;
}

/** Resolves a selector (predicates.yaml `selectors`) to the nodes it names. */
function select(ctx: Ctx, sel: string): Node[] {
  if (sel.startsWith('sibling:')) {
    const s = siblingWithRole(ctx, sel.slice('sibling:'.length));
    return s ? [s] : [];
  }
  if (sel.startsWith('relation:')) {
    const type = sel.slice('relation:'.length);
    const ids = ctx.view.relations
      .filter((r) => r.type === type && 'node' in r.from && r.from.node === ctx.filler.id)
      .flatMap((r) => ('node' in r.to ? [r.to.node] : []));
    return ids.flatMap((id) => (ctx.view.doc.nodes[id] ? [ctx.view.doc.nodes[id] as Node] : []));
  }
  if (sel === 'parent' && ctx.parentId) return [ctx.view.doc.nodes[ctx.parentId] as Node];
  if (sel === 'governor') {
    const g = governorOf(ctx);
    return g ? [g] : [];
  }
  return [];
}

/**
 * The filler's governor, only where the analysis shows it: a drawn rel/amil to the filler, else
 * the role's own `governor.default` when it is a selector (`sibling:role/fiil` for a نائب فاعل).
 * Nothing else is computed (gap G5): a school's governor (الابتداء for the Basrans) is not
 * followed, and a drawn abstract governor, or one marked cancelled or suspended, has no
 * attributes to read. Undefined then, and conditions on it are skipped.
 */
export function governorOf(ctx: ConditionContext): Node | undefined {
  const { view, filler } = ctx;
  const drawn = view.relations.filter(
    (r) => r.type === 'rel/amil' && 'node' in r.to && r.to.node === filler.id,
  );
  if (drawn.length) {
    const active = drawn.find((r) => !r.attrs?.status || r.attrs.status === 'active');
    const from = active ? fromNode(active) : undefined;
    return from && view.doc.nodes[from] ? view.resolve(from) : undefined;
  }
  const sel = ctx.role?.governor?.default;
  if (!sel || sel === 'governor' || !/^(sibling:|relation:|parent$)/.test(sel)) return undefined;
  return select(ctx, sel)[0];
}

const fromNode = (r: Relation) => ('node' in r.from ? r.from.node : undefined);
const toNode = (r: Relation) => ('node' in r.to ? r.to.node : undefined);

export function evaluate(c: Condition, ctx: Ctx): Truth {
  const { view, filler } = ctx;
  const vals = (k: string) => asList(c[k]);
  switch (c.pred) {
    case 'pred/all': {
      const rs = (c.of as Condition[]).map((x) => evaluate(x, ctx));
      return rs.includes(false) ? false : rs.includes('skip') ? 'skip' : true;
    }
    case 'pred/any': {
      const rs = (c.of as Condition[]).map((x) => evaluate(x, ctx));
      return rs.includes(true) ? true : rs.includes('skip') ? 'skip' : false;
    }
    case 'pred/not': {
      const r = evaluate(c.of as Condition, ctx);
      return r === 'skip' ? 'skip' : !r;
    }
    case 'pred/filler_cat':
      return vals('cat').some((x) => fillerCategories(view, filler).has(x));
    case 'pred/filler_cx':
      return filler.kind === 'composition' && vals('cx').includes(filler.construction ?? '');
    case 'pred/filler_class':
    case 'pred/filler_head_class': {
      const cls = headClass(view, filler);
      if (!cls) return 'skip';
      const anc = classAncestry(cls);
      return vals('class').some((x) => anc.includes(x));
    }
    case 'pred/filler_lexgroup': {
      // The word's own group (attr/lexgroup: لا, a كان-type verb, one of the five nouns), else
      // its class's (harf_nasikh: إن وأخواتها).
      const own = attrValue(view, filler, 'attr/lexgroup');
      const cls = classAncestry(headClass(view, filler)).map((id) => classOf(id)?.lexgroup);
      const known = [...asList(own ?? []), ...cls.filter(Boolean)];
      if (!known.length) return 'skip';
      return vals('lexgroup').some((x) => known.includes(x));
    }
    case 'pred/filler_attr': {
      const v = attrValue(view, filler, String(c.attr));
      if (v === undefined) return 'skip';
      return asList(v).some((x) => vals('value').includes(x));
    }
    case 'pred/filler_facet': {
      const v = filler.kind === 'composition' ? filler.facets?.[String(c.facet)] : undefined;
      return v === undefined ? 'skip' : vals('value').includes(v);
    }
    case 'pred/filler_has_child_role':
      return (
        filler.kind === 'composition' &&
        view.children(filler).some((k) => vals('role').includes(k.role ?? ''))
      );
    case 'pred/filler_contains_relation': {
      const inside = new Set(subtree(view, filler).map((x) => x.id));
      const targets = new Set(select(ctx, String(c.to)).map((x) => x.id));
      if (!targets.size) return 'skip';
      return view.relations.some((r) => {
        const f = fromNode(r);
        const t = toNode(r);
        return (
          r.type === c.rel && f !== undefined && inside.has(f) && t !== undefined && targets.has(t)
        );
      });
    }
    case 'pred/sibling_attr': {
      const s = siblingWithRole(ctx, String(c.role));
      const v = s ? attrValue(view, s, String(c.attr)) : undefined;
      return v === undefined ? 'skip' : asList(v).some((x) => vals('value').includes(x));
    }
    case 'pred/sibling_class': {
      const s = siblingWithRole(ctx, String(c.role));
      const cls = s ? headClass(view, s) : undefined;
      if (!cls) return 'skip';
      const anc = classAncestry(cls);
      return vals('class').some((x) => anc.includes(x));
    }
    case 'pred/parent_cx': {
      const p = ctx.parentId ? view.doc.nodes[ctx.parentId] : undefined;
      return p?.kind === 'composition' && vals('cx').includes(p.construction ?? '');
    }
    case 'pred/governor_attr': {
      const g = governorOf(ctx);
      const v = g ? attrValue(view, g, String(c.attr)) : undefined;
      return v === undefined ? 'skip' : asList(v).some((x) => vals('value').includes(x));
    }
    default:
      // Predicates that need a computed governor or a declared school are not evaluated.
      return 'skip';
  }
}

export type Fit = 'fits' | 'notes' | 'unlisted';

export interface FitResult {
  fit: Fit;
  /** Conditions that failed, for the advisory text. */
  failed: Condition[];
}

/**
 * How well a filler fits a role (spec §7: fits / fits with notes / not listed). The spec's
 * "school-specific" tier is not used: schools are neither shown nor checked (decisions.md,
 * "Open decisions review"), so an acceptance limited to some schools counts like any other.
 */
export function roleFit(view: View, role: Role, filler: Node, parentId: Id | undefined): FitResult {
  const accepts = role.accepts ?? [];
  if (!accepts.length) return { fit: 'fits', failed: [] };
  const matching = accepts.filter((a) => acceptanceMatches(view, a, filler));
  if (!matching.length) return { fit: 'unlisted', failed: [] };
  const ctx = { view, filler, parentId, role };
  let best: FitResult | undefined;
  for (const a of matching) {
    const failed = [...(a.requires ?? []), ...(role.requires ?? [])].filter(
      (c) => evaluate(c, ctx) === false,
    );
    const r: FitResult = { fit: failed.length ? 'notes' : 'fits', failed };
    if (!best || rank(r.fit) < rank(best.fit)) best = r;
  }
  return best as FitResult;
}

const rank = (f: Fit) => ({ fits: 0, notes: 1, unlisted: 2 })[f];
export const fitRank = rank;

/**
 * How often each role is used across analyses (gap G17: menus rank by the learner's own use).
 * Counts every filled edge in every composition, whatever reading it belongs to.
 */
export function roleUsage(
  docs: Iterable<{ nodes: Record<string, unknown> }>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of docs)
    for (const n of Object.values(d.nodes) as { kind?: string; children?: unknown }[]) {
      if (n.kind !== 'composition' || !Array.isArray(n.children)) continue;
      for (const e of n.children as { role?: string | null; childId?: string | null }[])
        if (e.role && e.childId) out[e.role] = (out[e.role] ?? 0) + 1;
    }
  return out;
}

/** Roles the registry offers as slots of a construction (its parents list or its content model). */
export function rolesOfferedBy(construction: string | null | undefined): Role[] {
  if (!construction) return [];
  return registry.roles.filter((r) => !r.deprecated && r.parents.includes(construction));
}

export { roleOf };
export const nodeTerminals = terminals;

export interface ConstructionFit {
  cx: Construction;
  /** Children whose role the construction's content model does not list. */
  unexpected: number;
  /** Required slots of the content model no child fills. */
  missing: number;
  /** Children whose role the model lists. */
  matched: number;
}

/**
 * "What can these pieces form?" (spec §7 question 2): every construction ranked by how well its
 * content model fits the children's roles, like ProseMirror's findWrapping. Ranking only.
 */
export function constructionsFor(children: { role: string | null }[]): ConstructionFit[] {
  const roles = children.map((c) => c.role).filter((r): r is string => !!r);
  const out = registry.constructions.map((cx) => {
    const cm = contentModelOf(cx.content);
    const slots = cm ? cmRolesOf(cm) : new Set<string>();
    const slugs = roles.map((r) => r.slice(r.lastIndexOf('/') + 1));
    const matched = slugs.filter((s) => slots.has(s)).length;
    const unexpected = slugs.length - matched;
    const missing = cm ? [...cmRequiredOf(cm)].filter((s) => !slugs.includes(s)).length : 0;
    return { cx, unexpected, missing, matched };
  });
  return out.sort(
    (a, b) =>
      a.unexpected - b.unexpected ||
      b.matched - a.matched ||
      a.missing - b.missing ||
      registry.constructions.indexOf(a.cx) - registry.constructions.indexOf(b.cx),
  );
}

/**
 * مقدم / مؤخر, suggested only (spec §10.2): the node's surface order against the canonical order
 * of its parent's content model, compared with its siblings. Undefined when it already carries one
 * of the two, when the construction's order is fixed, or when nothing is out of place.
 */
export function orderSuggestion(
  view: View,
  nodeId: Id,
): 'qual/muqaddam' | 'qual/muakhkhar' | undefined {
  const p = view.parentOf.get(nodeId);
  if (!p?.child.role) return undefined;
  if (p.child.qualifiers.some((q) => q === 'qual/muqaddam' || q === 'qual/muakhkhar'))
    return undefined;
  const cx = constructionOf(p.parent.construction);
  const cm = cx ? contentModelOf(cx.content) : null;
  if (!cx || !cm || cx.order === 'fixed') return undefined;
  const canon = cmOrderOf(cm);
  const slug = (r: string) => r.slice(r.lastIndexOf('/') + 1);
  const firstPos = (n: Node) => {
    const pos = nodeTerminals(view, n).flatMap((t) =>
      t.kind === 'leaf' ? [view.doc.segments[t.segmentId]?.span.start ?? 0] : [],
    );
    return pos.length ? Math.min(...pos) : undefined;
  };
  const me = canon.indexOf(slug(p.child.role));
  const myPos = firstPos(p.child.node);
  if (me < 0 || myPos === undefined) return undefined;
  let fronted = false;
  let postponed = false;
  for (const s of view.children(p.parent)) {
    if (s.node.id === nodeId || !s.role) continue;
    const other = canon.indexOf(slug(s.role));
    const pos = firstPos(s.node);
    if (other < 0 || pos === undefined || other === me) continue;
    if (me > other && myPos < pos) fronted = true;
    if (me < other && myPos > pos) postponed = true;
  }
  return fronted ? 'qual/muqaddam' : postponed ? 'qual/muakhkhar' : undefined;
}
