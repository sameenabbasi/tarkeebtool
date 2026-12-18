/**
 * What uses a grammar term and what can fill it (handoff "Grammar map search" §4, §10), the search
 * over those terms and the answer to "Can X be a Y?". A lookup over the registry, never analysis:
 * conditions the registry lets us check without a sentence (an excluded word class, a required
 * construction) are checked; the others are spelled out. The reverse index the registry lacks
 * (schema/registry.ts `RegistryIndexes`) is built lazily, once, and again after an overlay.
 */

import type { Case } from '../colour/tokens.ts';
import {
  type Acceptance,
  attributeOf,
  type Condition,
  type Construction,
  categoryOf,
  classAncestry,
  classOf,
  constructionOf,
  facetOf,
  familyOf,
  findValue,
  type Label,
  type Role,
  rankTerms,
  registry,
  registryVersion,
  relationTypeOf,
  roleOf,
  type SearchHit,
  schoolOf,
  slugOf,
  subclassesOf,
  type TermBase,
  type Value,
} from '../registry/index.ts';
import {
  arLabel,
  CASE_NAME,
  conditional,
  extraParentsOf,
  type GraphLine,
  KIND_EN,
  roleCase,
  slotsOf,
  targetsOf,
} from './model.ts';

// ---------------------------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------------------------

export type GraphTermKind = 'role' | 'cx' | 'cat' | 'class';

/**
 * A term the grammar map can be searched for. `ar` is the label the map shows (the tarkīb
 * school's); `alt` holds every other Arabic label, the registry's own first, so search finds both.
 */
export interface GraphTerm extends TermBase {
  kind: GraphTermKind;
  /** A role's case colour; 'none' otherwise. */
  colour: Case;
  /** A role's family id. */
  family?: string;
  /** Distinct terms on the right side: what uses it. */
  usedIn: number;
  /** Distinct terms on the left side: what fills it (a word class's parent is not counted). */
  takes: number;
  /** A role's definition (registry `defn`). */
  definition?: string;
}

export interface UseLink {
  /** A term id, or `any` / `any_clause` (a role's parents), or `by_children` (a construction). */
  id: string;
  /** Solid, or dashed (conditional, or outside the content model); dotted: a class's category. */
  line: GraphLine;
  /** The condition, in words. */
  note?: string;
  /** Reached through this term (a category, or an ancestor word class). */
  via?: string;
  /** A category: how many fillers it holds (what its toggle opens). */
  count?: number;
  /** A word class's parent, shown "a kind of" on its left side; not counted in `takes`. */
  parent?: boolean;
}

export interface Uses {
  usedIn: UseLink[];
  filledBy: UseLink[];
}

export type FillVerdict = 'yes' | 'only' | 'some' | 'no' | 'n/a';

export interface FillAnswer {
  verdict: FillVerdict;
  role: string;
  filler: string;
  /** Term ids, role first; shortest first. Empty for no and n/a. */
  paths: string[][];
  /** "Yes. مفعول به takes جملة (any of 20 clause constructions)." */
  head: string;
  /** The condition, the exception, or "مجرور is filled by …". */
  body: string;
  /** "Registry note: …" or ''. */
  note: string;
}

// ---------------------------------------------------------------------------------------------
// Registry helpers
// ---------------------------------------------------------------------------------------------

/** What kind of searchable term an id is, if any. */
function termKind(id: string): GraphTermKind | undefined {
  if (roleOf(id)) return 'role';
  if (constructionOf(id)) return 'cx';
  if (categoryOf(id)) return 'cat';
  if (classOf(id)) return 'class';
  return undefined;
}

/** A category and the categories above it, nearest first. */
function catChain(id: string): string[] {
  const out: string[] = [];
  let c = categoryOf(id);
  while (c && !out.includes(c.id)) {
    out.push(c.id);
    c = c.parent ? categoryOf(c.parent) : undefined;
  }
  return out;
}

/**
 * The categories a word class fills: the defaults of the first class up its tree that has any
 * (`from`), and those categories' ancestors (`cats`).
 */
function classDefaults(id: string): { from?: string; defaults: string[]; cats: string[] } {
  for (const c of classAncestry(id)) {
    const d = registry.classDefaults[c];
    if (d) return { from: c, defaults: d, cats: [...new Set(d.flatMap(catChain))] };
  }
  return { defaults: [], cats: [] };
}

/** Every word class below a class, at any depth. */
const descendantsOf = (id: string): string[] =>
  subclassesOf(id).flatMap((c) => [c.id, ...descendantsOf(c.id)]);

/** A term's Arabic name for conditions and answers (any registry term), else its slug. */
function nameOf(id: string): string {
  const t = roleOf(id) ?? constructionOf(id) ?? classOf(id);
  if (t) return arLabel(t);
  const cat = categoryOf(id);
  if (cat) return cat.ar;
  const rel = relationTypeOf(id);
  if (rel) return rel.ar;
  const lex = registry.lexgroups.find((l) => l.id === id);
  if (lex) return lex.ar.replace(/\s*\(.*$/, '');
  return slugOf(id);
}

const asList = (x: unknown): string[] => (Array.isArray(x) ? x.map(String) : x ? [String(x)] : []);
const names = (x: unknown) => asList(x).map(nameOf).join(' or ');
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function valueName(values: Value[] | undefined, v: string): string {
  const f = findValue(values, v);
  return f ? `${f.ar}${f.en ? ` (${f.en})` : ''}` : v;
}

/** One condition in plain words: Arabic names, English glue ("it links back to the مبتدأ (رابط)"). */
function conditionWords(c: Condition): string {
  const p = slugOf(String(c.pred));
  const to = (t: unknown) => {
    const s = String(t ?? '');
    if (s.startsWith('sibling:')) return `the ${nameOf(s.slice('sibling:'.length))}`;
    if (s.startsWith('relation:')) return nameOf(s.slice('relation:'.length));
    return nameOf(s);
  };
  switch (p) {
    case 'not': {
      const inner = conditionWords(c.of as Condition);
      if (inner.startsWith('it is ')) return `it is not ${inner.slice('it is '.length)}`;
      return inner.startsWith('it ') ? `not: ${inner}` : `not ${inner}`;
    }
    case 'any':
      return `either ${(c.of as Condition[]).map(conditionWords).join(', or ')}`;
    case 'all':
      return (c.of as Condition[]).map(conditionWords).join(', and ');
    case 'filler_class':
      return `a ${names(c.class)}`;
    case 'filler_cx':
      return `a ${names(c.cx)}`;
    case 'filler_head_class':
      return `its head is a ${names(c.class)}`;
    case 'filler_has_child_role':
      return `it has a ${names(c.role)}`;
    case 'filler_contains_relation':
      return `it links back to ${to(c.to)} (${nameOf(String(c.rel))})`;
    case 'filler_facet':
      return `it is ${valueName(facetOf(String(c.facet))?.values, String(c.value))}`;
    case 'filler_attr':
      return `it is ${valueName(attributeOf(String(c.attr))?.values, String(c.value))}`;
    case 'filler_lexgroup':
      return `the verb is one of ${names(c.lexgroup)}`;
    case 'sibling_attr':
      return `the ${nameOf(String(c.role))} is ${valueName(attributeOf(String(c.attr))?.values, String(c.value))}`;
    case 'sibling_class':
      return `the ${nameOf(String(c.role))} is a ${names(c.class)}`;
    case 'parent_cx':
      return `inside a ${names(c.cx)}`;
    default:
      return p.replace(/_/g, ' ');
  }
}

/**
 * An acceptance's conditions as the answer treats them: an excluded word class and a required
 * construction can be checked against the filler; anything else needs a sentence, so it is said.
 */
type Check =
  | { type: 'exclude'; classes: string[]; note?: string }
  | { type: 'only-cx'; cxs: string[]; note?: string }
  | { type: 'text'; text: string; note?: string };

const checkCache = new WeakMap<Acceptance, Check[]>();
function checksOf(a: Acceptance): Check[] {
  const cached = checkCache.get(a);
  if (cached) return cached;
  const out: Check[] = [];
  if (a.schools?.length)
    out.push({
      type: 'text',
      text: `the analysis follows ${a.schools.map((s) => schoolOf(s)?.en ?? nameOf(s)).join(' or ')}`,
    });
  for (const c of a.requires ?? []) {
    const note = c.note ? String(c.note).trim() : undefined;
    const of = c.of as Condition | undefined;
    if (c.pred === 'pred/not' && of?.pred === 'pred/filler_class')
      out.push({ type: 'exclude', classes: asList(of.class), note });
    else if (c.pred === 'pred/filler_cx') out.push({ type: 'only-cx', cxs: asList(c.cx), note });
    else out.push({ type: 'text', text: conditionWords(c), note });
  }
  checkCache.set(a, out);
  return out;
}

/** An acceptance's conditions and note in one line, for a link's title. */
function acceptNote(a: Acceptance): string {
  const conds = checksOf(a)
    .map((c) =>
      c.type === 'exclude'
        ? `not a ${names(c.classes)}`
        : c.type === 'only-cx'
          ? `only a ${names(c.cxs)}`
          : c.text,
    )
    .join('; ');
  return [conds, a.note?.trim()].filter(Boolean).join(' — ');
}

/** Why an acceptance cannot take this filler, from the conditions that can be checked. */
function failsOf(a: Acceptance, filler: string): string[] {
  const chain = classOf(filler) ? classAncestry(filler) : undefined;
  const out: string[] = [];
  for (const c of checksOf(a)) {
    if (c.type === 'exclude' && chain && c.classes.some((x) => chain.includes(x)))
      out.push(c.note || `not a ${names(c.classes)}`);
    if (c.type === 'only-cx' && constructionOf(filler) && !c.cxs.includes(filler))
      out.push(c.note || `only a ${names(c.cxs)}`);
  }
  return out;
}

function link(id: string, accs: Acceptance[], extra?: Partial<UseLink>): UseLink {
  const note = accs.map(acceptNote).filter(Boolean).join(' | ');
  return {
    id,
    line: accs.some((a) => !conditional(a)) ? 'solid' : 'dashed',
    ...(note ? { note } : {}),
    ...extra,
  };
}

// ---------------------------------------------------------------------------------------------
// The index
// ---------------------------------------------------------------------------------------------

interface Index {
  version: number;
  /** Target (category, construction, word class) → the roles whose acceptances name it. */
  acceptedBy: Map<string, { role: Role; accs: Acceptance[] }[]>;
  /** Construction → the roles its content model names. */
  constructions: Map<string, { cx: Construction; slots: string[] }>;
  uses: Map<string, Uses>;
  terms?: GraphTerm[];
  byId?: Map<string, GraphTerm>;
  /** Category → every term its toggle can show once opened, at any depth. */
  holds: Map<string, Set<string>>;
}

let index: Index | undefined;

function idx(): Index {
  if (index && index.version === registryVersion()) return index;
  const acceptedBy: Index['acceptedBy'] = new Map();
  for (const role of registry.roles)
    for (const a of role.accepts ?? [])
      for (const t of targetsOf(a)) {
        const list = acceptedBy.get(t) ?? [];
        const e = list.find((x) => x.role === role);
        if (e) e.accs.push(a);
        else list.push({ role, accs: [a] });
        acceptedBy.set(t, list);
      }
  const constructions = new Map(
    registry.constructions.map((cx) => [cx.id, { cx, slots: slotsOf(cx) }]),
  );
  index = {
    version: registryVersion(),
    acceptedBy,
    constructions,
    uses: new Map(),
    holds: new Map(),
  };
  return index;
}

/** Roles that take `target` for this filler: their acceptances of it that the filler can meet. */
function takers(target: string, filler: string): { role: Role; accs: Acceptance[] }[] {
  return (idx().acceptedBy.get(target) ?? []).flatMap(({ role, accs }) => {
    const ok = accs.filter((a) => !failsOf(a, filler).length);
    return ok.length ? [{ role, accs: ok }] : [];
  });
}

/** Adds the roles that take `target` for `filler`, unless already listed. */
function addTakers(out: UseLink[], target: string, filler: string, via?: string) {
  for (const { role, accs } of takers(target, filler))
    if (!out.some((l) => l.id === role.id))
      out.push(link(role.id, accs, via ? { via } : undefined));
}

/** A category's own fillers: its constructions, its subcategories, the classes that default to it. */
function catFillers(id: string): UseLink[] {
  return [
    ...registry.constructions
      .filter((c) => c.category === id)
      .map((c): UseLink => ({ id: c.id, line: 'solid' })),
    ...registry.categories
      .filter((c) => c.parent === id)
      .map((c): UseLink => ({ id: c.id, line: 'solid', count: catFillers(c.id).length })),
    ...Object.entries(registry.classDefaults)
      .filter(([cls, cats]) => cats.includes(id) && classOf(cls))
      .map(([cls]): UseLink => ({ id: cls, line: 'dotted' })),
  ];
}

export const BY_CHILDREN_NOTE = 'fills whatever its parts fill';

function computeUses(id: string): Uses {
  const role = roleOf(id);
  if (role) {
    const usedIn: UseLink[] = [];
    for (const { cx, slots } of idx().constructions.values())
      if (slots.includes(id)) usedIn.push({ id: cx.id, line: 'solid' });
    for (const p of role.parents) {
      if (p === 'any' || p === 'any_clause') usedIn.push({ id: p, line: 'solid' });
      else if (constructionOf(p) && !usedIn.some((l) => l.id === p))
        usedIn.push({
          id: p,
          line: 'dashed',
          note: `${id} lists ${p} as a parent; the content model does not name it`,
        });
    }
    const byTarget = new Map<string, Acceptance[]>();
    for (const a of role.accepts ?? [])
      for (const t of targetsOf(a))
        if (termKind(t)) byTarget.set(t, [...(byTarget.get(t) ?? []), a]);
    const filledBy = [...byTarget].map(([t, accs]) =>
      link(t, accs, categoryOf(t) ? { count: catFillers(t).length } : undefined),
    );
    return { usedIn, filledBy };
  }
  const construction = idx().constructions.get(id);
  if (construction) {
    const { cx, slots } = construction;
    const usedIn: UseLink[] = [];
    addTakers(usedIn, id, id);
    if (cx.category === 'by_children')
      usedIn.push({ id: 'by_children', line: 'dashed', note: BY_CHILDREN_NOTE });
    else if (cx.category) for (const c of catChain(cx.category)) addTakers(usedIn, c, id, c);
    const filledBy: UseLink[] = [
      ...slots.filter((s) => roleOf(s)).map((s): UseLink => ({ id: s, line: 'solid' })),
      ...extraParentsOf(cx).map(
        (r): UseLink => ({
          id: r.id,
          line: 'dashed',
          note: `${r.id} lists ${id} as a parent, outside the content model`,
        }),
      ),
    ];
    return { usedIn, filledBy };
  }
  if (categoryOf(id)) {
    const usedIn: UseLink[] = [];
    addTakers(usedIn, id, id);
    for (const anc of catChain(id).slice(1)) addTakers(usedIn, anc, id, anc);
    return { usedIn, filledBy: catFillers(id) };
  }
  const cls = classOf(id);
  if (cls) {
    const usedIn: UseLink[] = [];
    for (const c of classAncestry(id)) addTakers(usedIn, c, id, c === id ? undefined : c);
    for (const cat of classDefaults(id).cats) addTakers(usedIn, cat, id, cat);
    const filledBy: UseLink[] = subclassesOf(id).map((c) => ({ id: c.id, line: 'solid' }));
    if (cls.parent && classOf(cls.parent))
      filledBy.push({ id: cls.parent, line: 'solid', parent: true });
    return { usedIn, filledBy };
  }
  return { usedIn: [], filledBy: [] };
}

/**
 * What uses a term (right side: constructions, roles, `any`) and what fills it (left side), by the
 * rules of handoff §4. Unknown ids have no links.
 */
export function usesOf(id: string): Uses {
  const i = idx();
  let u = i.uses.get(id);
  if (!u) {
    u = computeUses(id);
    i.uses.set(id, u);
  }
  return u;
}

/** Every term a category's toggle can show once opened (its fillers, theirs, class subtrees). */
export function categoryHolds(id: string): ReadonlySet<string> {
  const i = idx();
  let h = i.holds.get(id);
  if (!h) {
    h = new Set();
    for (const l of catFillers(id)) {
      h.add(l.id);
      if (categoryOf(l.id)) for (const x of categoryHolds(l.id)) h.add(x);
      if (classOf(l.id)) for (const x of descendantsOf(l.id)) h.add(x);
    }
    i.holds.set(id, h);
  }
  return h;
}

const usedCount = (u: Uses) =>
  new Set(u.usedIn.filter((l) => l.id !== 'by_children').map((l) => l.id)).size;
const takesCount = (u: Uses) => new Set(u.filledBy.filter((l) => !l.parent).map((l) => l.id)).size;

function graphTerm(t: TermBase, kind: GraphTermKind, extra: Partial<GraphTerm> = {}): GraphTerm {
  const ar = kind === 'cat' ? t.ar : arLabel(t);
  const alt: Label[] = [];
  if (t.ar !== ar) alt.push({ ar: t.ar });
  for (const a of t.alt ?? []) if (a.ar !== ar && !alt.some((x) => x.ar === a.ar)) alt.push(a);
  const u = usesOf(t.id);
  return {
    id: t.id,
    ar,
    ...(alt.length ? { alt } : {}),
    ...(t.en ? { en: t.en } : {}),
    kind,
    colour: 'none',
    usedIn: usedCount(u),
    takes: takesCount(u),
    ...extra,
  };
}

/** Every searchable term: roles, constructions, categories, word classes, in registry order. */
export function graphTerms(): readonly GraphTerm[] {
  const i = idx();
  if (!i.terms) {
    i.terms = [
      ...registry.roles.map((r) =>
        graphTerm(r, 'role', {
          colour: roleCase(r),
          family: r.family,
          ...(r.defn ? { definition: r.defn.trim() } : {}),
        }),
      ),
      ...registry.constructions.map((c) => graphTerm(c, 'cx')),
      ...registry.categories.map((c) => graphTerm(c, 'cat')),
      ...registry.classes.map((c) => graphTerm(c, 'class')),
    ];
    i.byId = new Map(i.terms.map((t) => [t.id, t]));
  }
  return i.terms;
}

export function graphTermOf(id: string): GraphTerm | undefined {
  graphTerms();
  return idx().byId?.get(id);
}

/**
 * `rankTerms` over `graphTerms()` (exact > prefix > word > substring > close), optionally only
 * some kinds (the question field). An empty query finds nothing: a search field shows its own
 * suggestions then.
 */
export function searchGraph(
  query: string,
  kinds?: readonly GraphTermKind[],
): SearchHit<GraphTerm>[] {
  if (!query.trim()) return [];
  // A retired term is still drawn where old work uses it, but search does not offer it.
  const all = graphTerms().filter(
    (t) => !(roleOf(t.id) ?? constructionOf(t.id) ?? classOf(t.id))?.deprecated,
  );
  return rankTerms(kinds ? all.filter((t) => kinds.includes(t.kind)) : all, query);
}

// ---------------------------------------------------------------------------------------------
// "Can X be a Y?"
// ---------------------------------------------------------------------------------------------

interface Rec {
  path: string[];
  /** Only some kinds of the filler fit (a subclass, or a construction's parts). */
  partial: boolean;
  note?: string;
  fails: string[];
  unknown: string[];
  except: { names: string[]; note?: string }[];
}

/** The path from an acceptance to the filler, if the acceptance describes it (conditions aside). */
function pathTo(
  role: string,
  a: Acceptance,
  filler: string,
): { path: string[]; partial: boolean } | undefined {
  const fillerClasses = classAncestry(filler);
  if (a.cx && filler === a.cx) return { path: [role, a.cx], partial: false };
  const classes = asList(a.class);
  if (classes.length && fillerClasses.length) {
    const hit = classes.find((c) => fillerClasses.includes(c));
    if (hit)
      return {
        path: [role, ...fillerClasses.slice(0, fillerClasses.indexOf(hit) + 1).reverse()],
        partial: false,
      };
    const sub = classes.find((c) => classAncestry(c).includes(filler));
    if (sub) return { path: [role, sub], partial: true };
  }
  if (!a.cat) return undefined;
  /** The categories from the accepted one down to `cat`. */
  const down = (cat: string) => {
    const chain = catChain(cat);
    const at = chain.indexOf(a.cat as string);
    return at < 0 ? undefined : chain.slice(0, at + 1).reverse();
  };
  if (categoryOf(filler)) {
    const cats = down(filler);
    return cats ? { path: [role, ...cats], partial: false } : undefined;
  }
  const cx = constructionOf(filler);
  if (cx) {
    if (cx.category === 'by_children') return { path: [role, a.cat, filler], partial: true };
    const cats = cx.category ? down(cx.category) : undefined;
    return cats ? { path: [role, ...cats, filler], partial: false } : undefined;
  }
  // Through the class's default category: down to that category, then down the class tree.
  const d = classDefaults(filler);
  for (const dc of d.defaults) {
    const cats = down(dc);
    if (cats && d.from)
      return {
        path: [
          role,
          ...cats,
          ...fillerClasses.slice(0, fillerClasses.indexOf(d.from) + 1).reverse(),
        ],
        partial: false,
      };
  }
  return undefined;
}

function ask(role: string, filler: string) {
  const fillerClasses = classOf(filler) ? classAncestry(filler) : undefined;
  const recs: Rec[] = [];
  for (const a of roleOf(role)?.accepts ?? []) {
    const p = pathTo(role, a, filler);
    if (!p) continue;
    const rec: Rec = { ...p, note: a.note?.trim(), fails: [], unknown: [], except: [] };
    for (const c of checksOf(a)) {
      if (c.type === 'exclude') {
        if (fillerClasses) {
          if (c.classes.some((x) => fillerClasses.includes(x)))
            rec.fails.push(c.note || `not a ${names(c.classes)}`);
          else {
            // A word class some of whose subclasses are excluded fits, but not as those.
            const below = c.classes.filter((x) => classAncestry(x).includes(filler));
            if (below.length) rec.except.push({ names: below.map(nameOf), note: c.note });
          }
        } else rec.except.push({ names: c.classes.map(nameOf), note: c.note });
      } else if (c.type === 'only-cx') {
        if (constructionOf(filler)) {
          if (!c.cxs.includes(filler)) rec.fails.push(c.note || `only a ${names(c.cxs)}`);
        } else rec.unknown.push(`it is a ${names(c.cxs)}`);
      } else rec.unknown.push(c.text);
    }
    recs.push(rec);
  }
  const byLen = (x: Rec, y: Rec) => x.path.length - y.path.length;
  const ok = recs.filter((r) => !r.fails.length && !r.partial);
  const yes = ok.filter((r) => !r.unknown.length).sort(byLen);
  const only = ok.filter((r) => r.unknown.length).sort(byLen);
  const some = recs.filter((r) => !r.fails.length && r.partial).sort(byLen);
  const failed = recs.filter((r) => r.fails.length);
  const pick = yes.length ? yes : only.length ? only : some.length ? some : failed;
  const verdict: FillVerdict = yes.length
    ? 'yes'
    : only.length
      ? 'only'
      : some.length
        ? 'some'
        : 'no';
  return {
    verdict,
    paths: verdict === 'no' ? [] : pick.map((r) => r.path),
    notes: [...new Set(pick.map((r) => r.note).filter((n): n is string => Boolean(n)))],
    conds: yes.length ? [] : (only[0]?.unknown ?? []),
    except: yes[0]?.except ?? [],
    why: verdict === 'no' ? [...new Set(failed.flatMap((r) => r.fails))] : [],
  };
}

/** What a role takes, as one list of Arabic names: "مفرد / اسم، ضمير متصل، مصدر مؤول or محكي". */
function takesList(role: string): string {
  const out: string[] = [];
  for (const a of roleOf(role)?.accepts ?? [])
    for (const t of targetsOf(a)) if (!out.includes(nameOf(t))) out.push(nameOf(t));
  if (out.length < 2) return out.join('');
  return `${out.slice(0, -1).join('، ')} or ${out[out.length - 1]}`;
}

/** A category made only of clauses ("(any of 20 clause constructions)"): how many. */
function clauseCount(cat: string): number {
  const cxs = registry.constructions.filter((c) => c.category === cat);
  return cxs.length && cxs.every((c) => c.kind === 'clause') ? cxs.length : 0;
}

/**
 * The answer to "Can <filler> be a <role>?", in either order:
 * `canFill('cat/jumla', 'role/maful_bih')` = `canFill('role/maful_bih', 'cat/jumla')`. Yes; Only
 * when (conditions a sentence would decide); Some kinds (a subclass, or a construction whose parts
 * decide); No (with the reason, or what the role is filled by); n/a when one side is not a role or
 * the other not a filler.
 */
export function canFill(a: string, b: string): FillAnswer {
  const [role, filler] = !roleOf(a) && roleOf(b) ? [b, a] : [a, b];
  const fillerKind = termKind(filler);
  if (!roleOf(role) || !fillerKind || fillerKind === 'role')
    return {
      verdict: 'n/a',
      role,
      filler,
      paths: [],
      head: 'Ask about a role and something that could fill it.',
      body: '',
      note: '',
    };
  const r = ask(role, filler);
  const R = nameOf(role);
  const F = nameOf(filler);
  const base = { role, filler, paths: r.paths };
  const note = r.notes.length ? `Registry note: ${r.notes.join(' · ')}` : '';
  if (r.verdict === 'yes') {
    const n = categoryOf(filler) ? clauseCount(filler) : 0;
    const many = n ? ` (any of ${n} clause constructions)` : '';
    const ex = r.except[0];
    return {
      ...base,
      verdict: 'yes',
      head: `Yes. ${R} takes ${F}${many}.`,
      body: ex ? `But not a ${ex.names.join(' or ')}${ex.note ? `: ${ex.note}` : ''}.` : '',
      note,
    };
  }
  if (r.verdict === 'only')
    return {
      ...base,
      verdict: 'only',
      head: `Only when ${r.conds.join(', and ')}.`,
      body: `Then ${R} takes ${F}.`,
      note,
    };
  if (r.verdict === 'some') {
    const kinds = [...new Set(r.paths.map((p) => nameOf(p[p.length - 1] as string)))];
    return {
      ...base,
      verdict: 'some',
      head:
        fillerKind === 'cx'
          ? `When its parts can: ${F} fills whatever its parts fill.`
          : `Some kinds of ${F} can: ${kinds.join('، ')}.`,
      body: '',
      note: '',
    };
  }
  const takes = takesList(role);
  return {
    ...base,
    verdict: 'no',
    head: `No. ${F} can't be a ${R}.`,
    body: r.why.length
      ? `${r.why.map(capital).join(' · ')}.`
      : takes
        ? `${R} is filled by ${takes}.`
        : `Nothing fills a ${R} in the registry.`,
    note: '',
  };
}

// ---------------------------------------------------------------------------------------------
// The summary line
// ---------------------------------------------------------------------------------------------

/** What a category holds, in words: "20 clauses", "10 constructions", "1 subcategory"… */
export function holdsWords(cat: string): string[] {
  const f = catFillers(cat);
  const cxs = f.filter((l) => constructionOf(l.id)).length;
  const cats = f.filter((l) => categoryOf(l.id)).length;
  const classes = f.filter((l) => classOf(l.id)).length;
  const out: string[] = [];
  if (cxs) out.push(clauseCount(cat) ? plural(cxs, 'clause') : plural(cxs, 'construction'));
  if (cats) out.push(plural(cats, 'subcategory', 'subcategories'));
  if (classes) out.push(plural(classes, 'word class', 'word classes'));
  return out;
}

const andList = (xs: string[]) =>
  xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

/**
 * One line about a term for the focus heading, leaving out what doesn't apply: "Used in 1
 * construction · filled by 4 kinds of filler · case jarr · family أجزاء المركبات".
 */
export function focusSummary(id: string): string {
  const t = graphTermOf(id);
  if (!t) return '';
  const u = usesOf(id);
  const cx = constructionOf(id);
  const parts: string[] = [];
  const takenBy = t.usedIn ? `Taken by ${plural(t.usedIn, 'role')}` : 'Taken by no role';
  if (t.kind === 'role') {
    const r = roleOf(id) as Role;
    const cxs = new Set(u.usedIn.filter((l) => constructionOf(l.id)).map((l) => l.id)).size;
    const anywhere = u.usedIn.some((l) => l.id === 'any')
      ? 'any construction'
      : u.usedIn.some((l) => l.id === 'any_clause')
        ? 'any clause'
        : '';
    const where = [cxs ? plural(cxs, 'construction') : '', anywhere].filter(Boolean);
    parts.push(where.length ? `Used in ${where.join(' and ')}` : 'Used in no construction');
    parts.push(t.takes ? `filled by ${plural(t.takes, 'kind')} of filler` : 'takes nothing');
    parts.push(r.case === 'none' ? 'no case' : `case ${CASE_NAME[r.case]}`);
    const fam = familyOf(r.family);
    if (fam) parts.push(`family ${fam.ar}`);
  } else if (cx) {
    // A construction that fills whatever its parts fill is taken through them, not by name.
    if (t.usedIn || cx.category !== 'by_children') parts.push(takenBy);
    if (cx.category === 'by_children') parts.push(BY_CHILDREN_NOTE);
    else if (cx.category) parts.push(`fills ${nameOf(cx.category)}`);
    parts.push(t.takes ? `made of ${plural(t.takes, 'role')}` : 'takes nothing');
    parts.push(KIND_EN[cx.kind]);
  } else if (t.kind === 'cat') {
    parts.push(takenBy);
    const holds = holdsWords(id);
    parts.push(holds.length ? `filled by ${andList(holds)}` : 'takes nothing');
    const parent = categoryOf(id)?.parent;
    if (parent) parts.push(`a kind of ${nameOf(parent)}`);
  } else {
    parts.push(takenBy);
    if (t.takes) parts.push(plural(t.takes, 'subclass', 'subclasses'));
    const cats = classDefaults(id).defaults;
    if (cats.length) parts.push(`fills ${cats.map(nameOf).join(' and ')}`);
    const parent = classOf(id)?.parent;
    if (parent) parts.push(`a kind of ${nameOf(parent)}`);
  }
  return parts.join(' · ');
}
