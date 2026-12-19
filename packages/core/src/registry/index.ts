/**
 * The compiled grammar registry (spec §12). Every label, menu and advisory in the app comes from
 * here; nothing grammatical is hard-coded. Source: docs/tarkib-spec/registry/*.yaml, compiled by
 * scripts/build-registry.ts. Types follow docs/tarkib-spec/schema/registry.ts.
 */

import type { TermId } from '../model/doc.ts';
import { stripMarks } from '../text/arabic.ts';
import { latinQuery } from '../text/latin.ts';
import compiled from './registry.json';

export interface Label {
  ar: string;
  en?: string;
  school?: TermId;
  note?: string;
  verify?: boolean;
}

export interface TermBase {
  id: TermId;
  ar: string;
  en?: string;
  alt?: Label[];
  note?: string;
  sources?: TermId[];
  status?: 'core' | 'extended' | 'draft';
  verify?: boolean;
  /** No longer offered; still read (an id never leaves the registry: I1 would lock old work). */
  deprecated?: boolean;
  /** What records the fact now. */
  replacedBy?: TermId | TermId[];
}

export type CaseSpec = 'rafa' | 'nasb' | 'jarr' | 'jazm' | 'none' | 'follows' | 'by_construction';

/**
 * facet/clause_function of a clause filling the role: a fixed value; `follows` (a follower:
 * decided by what it follows); or a value per case position of the edge (جواب الشرط).
 */
export type ClauseFunctionSpec = string | { by_position: Partial<Record<string, string>> };

export interface Condition {
  pred: TermId;
  [arg: string]: unknown;
}

export interface Acceptance {
  cat?: TermId;
  cx?: TermId;
  class?: TermId | TermId[];
  requires?: Condition[];
  schools?: TermId[];
  note?: string;
  verify?: boolean;
}

export interface Role extends TermBase {
  family: TermId;
  defn?: string;
  case: CaseSpec;
  parents: TermId[];
  accepts?: Acceptance[];
  requires?: Condition[];
  implicit?: string[];
  clause_function?: ClauseFunctionSpec | null;
  expects_relation?: TermId;
  /** Sibling roles this role is said to be "of" in generated text (wording, not a governor). */
  of?: TermId[];
  governor?: Record<string, string>;
  qac?: string | null;
  /** The label is a feminine word (صفة): a qualifier after it takes its `fem` form. */
  fem?: boolean;
}

export interface Construction extends TermBase {
  kind: 'clause' | 'phrase' | 'compound' | 'wrapper' | 'text';
  category: TermId | 'by_children' | null;
  head: TermId | null;
  content: string;
  order: 'canonical' | 'free' | 'fixed';
  discontinuous?: 'allowed';
  facets?: Record<TermId, string>;
  label?: string;
  tarkib?: string;
  origin: 'T' | 'P' | 'E';
  derived_from?: { cx: TermId; map: Record<string, string> };
}

export interface Preset {
  id: TermId;
  ar: string;
  expands_to: string;
  note?: string;
}

export interface WordClass extends TermBase {
  parent?: TermId;
  qac?: string;
  lexgroup?: TermId;
  implicit_only?: boolean;
  /**
   * Every word of the class (and its subclasses) is built (مبني): pronouns, particles, the past
   * and the imperative. The iʿrāb then says «في محل …» without the learner recording it.
   */
  mabni?: boolean;
  /** Registry 0.3: which of the course's three kinds of noun (جامد / مصدر / مشتق). */
  derivation?: 'jamid' | 'masdar' | 'mushtaqq';
  /** Governs like its verb (Qaṭr pp. 255–256). */
  acts?: boolean;
  /** A governing particle (الحروف العاملة, Tasheel al-Nahw p. 110); without it, غير العامل. */
  amil?: boolean;
}

export interface Value {
  id: string;
  ar: string;
  /** The course's English where the course gives one. */
  en?: string;
  note?: string;
  children?: Value[];
  authorities?: TermId[];
  mahall?: boolean;
  /** `school/arab1`: the course's own Arabic where it differs. */
  alt?: Label[];
  /** A title that groups its children and is not itself chosen. */
  heading?: boolean;
  /** The classes the value is for (as an attribute's `applies_to`). */
  applies_to?: TermId[];
  /** attr/number: the number word of a word form (mufrad, muthanna, plural). */
  sigha?: string;
  /** attr/irab_sign: a vowel, a letter or a deletion («نيابة عن» only for a vowel). */
  form?: 'vowel' | 'letter' | 'deletion';
  /** attr/transitivity: how many مفعول به the verb takes. */
  objects?: number;
  sources?: TermId[];
  verify?: boolean;
}

/** attr/sigha: one of the course's fourteen cells (person, gender and number together). */
export interface SighaCell {
  n: number;
  person: string;
  /** Absent for the first person ("Irrelevant" in the course's table). */
  gender?: string;
  number: string;
  /** The course's English ("They (M3+)"). */
  en: string;
  pronoun: string;
}

/** An Inspector section (attributes.yaml `groups`): الإعراب، الصرف، المعجم. */
export interface AttributeGroup {
  id: string;
  ar: string;
  en?: string;
  note?: string;
}

export interface Attribute extends TermBase {
  on: 'leaf' | 'edge' | 'node';
  values?: Value[];
  open?: boolean;
  /** `attr/sigha`: the tarkīb words for a verb's number, gender and person. */
  label_parts?: Record<string, Record<string, string>>;
  /** Registry 0.3 (the header of attributes.yaml says each field). */
  group?: string;
  applies_to?: TermId[];
  mutamakkin?: boolean;
  when?: Condition;
  pass?: { order: number; for?: TermId[] };
  lexical?: boolean;
  list?: boolean;
  values_from?: 'bab' | 'lexgroup';
  derived_from?: TermId[];
  cells?: SighaCell[];
}

export type DeclState = 'rafa' | 'nasb' | 'jarr' | 'jazm';

/** A declension class (declensions.yaml): the sign of each state, from facts the learner recorded. */
export interface Declension extends TermBase {
  when?: Condition;
  /** Membership must be recorded (an unrecorded word is not taken to belong). */
  closed?: boolean;
  /** A verb's class covers these ṣīgha cells only. */
  cells?: number[];
  signs?: Partial<Record<DeclState, string>>;
  also?: Partial<Record<DeclState, string[]>>;
  /** An attached class that takes another class's signs. */
  like?: TermId;
  members?: string[];
}

/** When a vowel is hidden (declensions.yaml `estimates`), by the kind of last letter. */
export interface Estimate {
  ending?: string;
  reason: string;
  muqaddar: string[];
  /** attr/sign_place values; the first is the usual wording. */
  places: string[];
  note?: string;
}

/** A verb form (patterns.yaml): a simple form by its vowel pair, or an enhanced form II–X. */
export interface Bab extends TermBase {
  kind: 'mujarrad' | 'mazid';
  /** A simple form's letter, as the dictionaries and the course write it (ن). */
  letter?: string;
  /** A simple form's group: the present's vowel, as the course writes it (u). */
  symbol?: string;
  /** An enhanced form's numeral (IV). */
  numeral?: string;
  past: string;
  present: string;
  masdar?: string;
  past_passive?: string;
  present_passive?: string;
  /** The command's base (#7), for the course's command tables. */
  amr?: string;
  /** The model verb's gloss in the course ("To Help"). */
  english?: string;
  order: number;
}

/** One cell of a paradigm: how a form's base becomes this conjugation. */
export interface ParadigmCell {
  n: number;
  /** Replaces the present's prefix letter, keeping its vowel. */
  prefix?: string;
  /** Replaces the base's last vowel. */
  ending?: string;
  /** Written before the form (لِـ، لا). */
  before?: string;
  verify?: boolean;
}

/** One of the course's conjugation tables (patterns.yaml `paradigms`), built on a form's base. */
export interface Paradigm extends TermBase {
  base: 'past' | 'present' | 'past_passive' | 'present_passive' | 'amr';
  cells: ParadigmCell[];
  /** Forms whose cells marked `verify` are left out until checked. */
  verify_for?: TermId[];
}

export interface Facet extends TermBase {
  source: 'user' | 'default' | 'derived';
  values: Value[];
}

export interface RelationType extends TermBase {
  from: string[];
  to: string[];
  attrs?: Record<string, unknown>;
}

export interface Qualifier extends TermBase {
  applies_to: TermId[];
  /** The form said after a role whose label is feminine: «صفة أولى». */
  fem?: string;
}

export interface Family {
  id: TermId;
  ar: string;
  en?: string;
}

/** A table of connecting words, looked up by a value's ID; it may nest one level. */
export type WordTable = Record<string, string | Record<string, string>>;

/** A projection (analysis → text) and its wording: registry `projections.yaml`. */
export interface Projection {
  id: TermId;
  ar?: string;
  en?: string;
  status?: string;
  note?: string;
  /** The school whose labels this projection prefers (the narrative: `school/tarkib`). */
  prefer?: TermId;
  /** Roles labelled on their word but left out of join sentences. */
  silent?: { prefixes: string[]; except?: TermId[] };
  /** Slot templates by key, filled by `project/fill.ts`. */
  templates?: Record<string, string>;
  words?: Record<string, WordTable>;
  /**
   * Per-projection labels, by term ID or `attr|facet ID:value`: `ar` replaces the label (null:
   * not said), `en` glosses it; other keys are forms a renderer asks for (`join`, `adj`…).
   */
  terms?: Record<string, Record<string, string | null>>;
}

/**
 * A particle the generated iʿrāb can name in full (registry `particles.yaml`). It words a choice
 * the learner made; it never classifies a word.
 */
export interface Particle {
  /** The particle without diacritics. */
  form: string;
  /** Its citation form («مِنْ»). */
  cite: string;
  /** A one-letter particle's name («الباء»): «مجرور بالباء». */
  name?: string;
  class?: TermId;
  role?: TermId;
  /** The books' formula for it («حرف نفي وقلب وجزم»). */
  irab?: string;
  source?: TermId;
}

interface Compiled {
  name: string;
  version: string;
  defaults: { school: TermId };
  schools: TermBase[];
  authorities: TermBase[];
  sources: TermBase[];
  families: Family[];
  roles: Role[];
  constructions: Construction[];
  presets: Preset[];
  categories: (TermBase & { parent?: TermId })[];
  classDefaults: Record<TermId, TermId[]>;
  classes: WordClass[];
  lexgroups: (TermBase & { members?: string[] })[];
  attributeGroups: AttributeGroup[];
  attributes: Attribute[];
  relations: RelationType[];
  abstractGovernors: TermBase[];
  facets: Facet[];
  qualifiers: Qualifier[];
  predicates: TermBase[];
  projections: Projection[];
  particles: Particle[];
  declensionOriginal: Partial<Record<DeclState, string>>;
  declensions: Declension[];
  estimates: Estimate[];
  babKinds: TermBase[];
  abwab: Bab[];
  paradigms: Paradigm[];
}

export const registry = compiled as unknown as Compiled;
export const REGISTRY_NAME = 'tarkib-registry';
export const REGISTRY_VERSION = registry.version;

const byId = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
const roleMap = byId(registry.roles);
const cxMap = byId(registry.constructions);
const classMap = byId(registry.classes);
const facetMap = byId(registry.facets);
const attrMap = byId(registry.attributes);
const relMap = byId(registry.relations);
const qualMap = byId(registry.qualifiers);
const presetMap = byId(registry.presets);
const familyMap = byId(registry.families);
const abstractMap = byId(registry.abstractGovernors);
const schoolMap = byId([...registry.schools, ...registry.authorities]);
const catMap = byId(registry.categories);
const declMap = byId(registry.declensions);
const babMap = byId(registry.abwab);
const lexMap = byId(registry.lexgroups);

export const roleOf = (id: TermId | null | undefined): Role | undefined =>
  id ? roleMap.get(id) : undefined;
export const constructionOf = (id: TermId | null | undefined): Construction | undefined =>
  id ? cxMap.get(id) : undefined;
export const classOf = (id: TermId | null | undefined): WordClass | undefined =>
  id ? classMap.get(id) : undefined;
export const facetOf = (id: TermId) => facetMap.get(id);
export const attributeOf = (id: TermId) => attrMap.get(id);
export const relationTypeOf = (id: TermId | null | undefined) => (id ? relMap.get(id) : undefined);
export const qualifierOf = (id: TermId) => qualMap.get(id);
/** A qualifier as said after `role`: its feminine form after a feminine label (صفة أولى). */
export function qualifierLabel(id: TermId, role?: TermId | null): string | undefined {
  const q = qualMap.get(id);
  if (!q) return undefined;
  return (role && roleMap.get(role)?.fem && q.fem) || q.ar;
}
export const presetOf = (id: TermId) => presetMap.get(id);
export const familyOf = (id: TermId) => familyMap.get(id);
export const abstractGovernorOf = (id: TermId) => abstractMap.get(id);
export const schoolOf = (id: TermId) => schoolMap.get(id);
export const categoryOf = (id: TermId) => catMap.get(id);
export const projectionOf = (id: TermId) => registry.projections.find((p) => p.id === id);
export const declOf = (id: TermId | null | undefined) => (id ? declMap.get(id) : undefined);
export const babOf = (id: TermId | null | undefined) => (id ? babMap.get(id) : undefined);
export const lexgroupOf = (id: TermId | null | undefined) => (id ? lexMap.get(id) : undefined);
/** The verb forms, in the course's order (ن ض س ف ك ح, then II–X); or only one kind. */
export const abwab = (kind?: Bab['kind']) =>
  registry.abwab
    .filter((b) => !kind || b.kind === kind)
    .slice()
    .sort((a, b) => a.order - b.order);

const particleMap = new Map<string, Particle[]>();
for (const p of registry.particles) {
  const list = particleMap.get(p.form);
  if (list) list.push(p);
  else particleMap.set(p.form, [p]);
}
/**
 * The listed particle for a word, by its letters without marks and by the class or role the
 * learner gave it. Undefined when the learner has not made that choice.
 */
export const particleOf = (
  form: string,
  wordClass: TermId | null | undefined,
  role: TermId | null | undefined,
): Particle | undefined =>
  particleMap
    .get(form)
    ?.find((p) => (!!wordClass && p.class === wordClass) || (!!role && p.role === role));

/** Every registry ID with its kind, for integrity check I1. */
export const termKinds: ReadonlyMap<TermId, string> = new Map([
  ...registry.roles.map((x) => [x.id, 'role'] as const),
  ...registry.constructions.map((x) => [x.id, 'construction'] as const),
  ...registry.classes.map((x) => [x.id, 'class'] as const),
  ...registry.qualifiers.map((x) => [x.id, 'qualifier'] as const),
  ...registry.relations.map((x) => [x.id, 'relation'] as const),
  ...registry.abstractGovernors.map((x) => [x.id, 'abstract'] as const),
  ...registry.facets.map((x) => [x.id, 'facet'] as const),
  ...registry.attributes.map((x) => [x.id, 'attribute'] as const),
  ...registry.schools.map((x) => [x.id, 'school'] as const),
  ...registry.authorities.map((x) => [x.id, 'authority'] as const),
  ...registry.sources.map((x) => [x.id, 'source'] as const),
  ...registry.declensions.map((x) => [x.id, 'declension'] as const),
  ...registry.abwab.map((x) => [x.id, 'bab'] as const),
  ...registry.lexgroups.map((x) => [x.id, 'lexgroup'] as const),
]);

/** A custom term (spec §12.5): any ID in the `user/` namespace. */
export const isUserTerm = (id: TermId) => id.startsWith('user/');

/** The term's last ID segment: `role/fail` → `fail` (content models use slugs). */
export const slugOf = (id: TermId) => id.slice(id.lastIndexOf('/') + 1);

/**
 * Display label for a term. `school/tarkib` labels are preferred when asked for (the tarkīb
 * narrative and diagram, spec §10.6); otherwise a label tagged with the analysis's school.
 */
export function labelOf(
  term: { ar: string; alt?: Label[]; id?: string } | undefined,
  prefer?: TermId,
): string {
  if (!term) return '';
  const alt = prefer ? term.alt?.find((a) => a.school === prefer) : undefined;
  return alt?.ar ?? term.ar;
}

/**
 * The terms still offered for new work: a deprecated one is read (an id never leaves the
 * registry) but no menu or search lists it.
 */
export const stillOffered = <T extends { deprecated?: boolean }>(terms: readonly T[]): T[] =>
  terms.filter((t) => !t.deprecated);

export const TARKIB = 'school/tarkib';
/**
 * The ARAB1 course's labels. No longer preferred on screen: since registry 0.4 a term's own `ar`
 * is the word of Tasheel al-Nahw, and that is what is shown (docs/decisions.md, 2026-12-17).
 */
export const ARAB1 = 'school/arab1';

/** Label for any term ID (role, construction, class, relation, qualifier…). */
export function termLabel(id: TermId | null | undefined, prefer?: TermId): string {
  if (!id) return '';
  const t =
    roleMap.get(id) ??
    cxMap.get(id) ??
    classMap.get(id) ??
    relMap.get(id) ??
    qualMap.get(id) ??
    facetMap.get(id) ??
    attrMap.get(id) ??
    abstractMap.get(id) ??
    schoolMap.get(id) ??
    declMap.get(id) ??
    babMap.get(id) ??
    lexMap.get(id);
  return t ? labelOf(t, prefer) : isUserTerm(id) ? slugOf(id).replace(/_/g, ' ') : id;
}

/**
 * A label as running text says it: without the explanation in brackets that menus show after it
 * («حرف توكيد (لام التوكيد، نون التوكيد)» → «حرف توكيد») and without a second name after a slash
 * («فعل الشرط / جملة الشرط» → «فعل الشرط»).
 */
export const proseLabel = (label: string) =>
  label
    .replace(/\s+\/\s.*$/, '')
    .replace(/\s*\([^()]*\)\s*$/, '')
    .trim();

/** The values from the top of a value tree down to `id` (empty when it is not there). */
export function valuePath(values: Value[] | undefined, id: string): Value[] {
  for (const v of values ?? []) {
    if (v.id === id) return [v];
    const below = valuePath(v.children, id);
    if (below.length) return [v, ...below];
  }
  return [];
}

/** Finds a value (at any depth) in a facet's or attribute's value tree. */
export function findValue(values: Value[] | undefined, id: string): Value | undefined {
  for (const v of values ?? []) {
    if (v.id === id) return v;
    const hit = findValue(v.children, id);
    if (hit) return hit;
  }
  return undefined;
}

/** Class ancestry, nearest first: class/fiil_madi → [fiil_madi, fiil]. */
export function classAncestry(id: TermId | undefined): TermId[] {
  const out: TermId[] = [];
  let cur = classOf(id);
  while (cur && !out.includes(cur.id)) {
    out.push(cur.id);
    cur = classOf(cur.parent);
  }
  return out;
}

/** The tripartite root of a class: ism, fiil or harf. */
export function rootClass(id: TermId | undefined): 'ism' | 'fiil' | 'harf' | undefined {
  const top = classAncestry(id).at(-1);
  return top === 'class/ism'
    ? 'ism'
    : top === 'class/fiil'
      ? 'fiil'
      : top === 'class/harf'
        ? 'harf'
        : undefined;
}

/** Direct subclasses of a class, in registry order. */
export const subclassesOf = (id: TermId) => registry.classes.filter((c) => c.parent === id);

// ---------------------------------------------------------------- search (spec §12.4)

/** Normalised search key: no harakat, alif/yāʾ/tāʾ marbūṭa variants folded, lower case. */
export function searchKey(s: string): string {
  return stripMarks(s)
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ـ/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Folds Latin spellings so ids and transliterations match however they are typed: diacritics
 * (ā, ḍ) dropped, long-vowel spellings mapped (oo → u, ee → i, aa → a), doubled letters collapsed
 * (jarr → jar). Arabic letters are left to `searchKey`.
 */
function latinFold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/oo/g, 'u')
    .replace(/ee/g, 'i')
    .replace(/aa/g, 'a')
    .replace(/([a-z])\1+/g, '$1');
}

/** Separators dropped when matching ids and transliterations (fa'il, faʿil, mudaf_ilayh). */
const SEPARATORS = /['’‘ʿʾ`_\-/]/g;

/** A label as search sees it: its words (folded), the words joined with no spaces, and with
 * single spaces. `prose`: an English gloss, whose substring matches never span a space (else "fa"
 * would match "subject of a"). `skeleton`: the consonants of a Latin label (the close tier). */
interface Key {
  words: string[];
  tight: string;
  spaced: string;
  prose: boolean;
  skeleton: string;
}

/**
 * The consonant skeleton of a folded Latin key: a e i o u dropped, then doubled letters collapsed
 * again (majrur → mjr, majoor → majur → mjr). Empty for anything not wholly Latin letters, so
 * Arabic labels and queries never match on it.
 */
const skeletonOf = (tight: string) =>
  /^[a-z]+$/.test(tight) ? tight.replace(/[aeiou]/g, '').replace(/([a-z])\1+/g, '$1') : '';

/** A query's skeleton is used only from this many consonants on (fewer match too much). */
const CLOSE_MIN = 3;

function keyOf(s: string, prose = false): Key {
  const folded = latinFold(searchKey(s));
  const words = folded
    .replace(SEPARATORS, ' ')
    .split(/[\s,;:()]+/)
    .filter(Boolean);
  const tight = words.join('');
  return { words, tight, spaced: words.join(' '), prose, skeleton: skeletonOf(tight) };
}

/** One English gloss per alternative: "agent / subject of a verb" is two glosses. */
const glosses = (en: string | undefined) => (en ? en.split(/\s+\/\s+|;\s*/) : []);

/**
 * The Arabic a term is also known by: its own and alternative labels, and, for a word class tied
 * to a lexical group, the group's (class/harf_nasikh «الحرف المشبه بالفعل» is found by its group's
 * plural «الحروف المشبهة بالفعل» and «إن وأخواتها», as the books head the chapter).
 */
function arabicLabels(t: TermBase): string[] {
  const own = [t.ar, ...(t.alt ?? []).map((a) => a.ar)];
  const groups = lexgroupsOfTerm(t)
    .map((id) => lexMap.get(id))
    .filter((g): g is NonNullable<typeof g> => !!g);
  return [...own, ...groups.flatMap((g) => [g.ar, ...(g.alt ?? []).map((a) => a.ar)])];
}

/**
 * The lexical groups a term stands for: a class's own `lexgroup`, and the groups a role accepts
 * only from (`pred/filler_lexgroup` in its acceptances: فعل ناقص is كان وأخواتها and كاد
 * وأخواتها). Search reads their names; nothing else does.
 */
function lexgroupsOfTerm(t: TermBase): TermId[] {
  const out = new Set<TermId>();
  const own = (t as { lexgroup?: TermId }).lexgroup;
  if (own) out.add(own);
  const walk = (x: unknown): void => {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) {
      for (const y of x) walk(y);
      return;
    }
    const o = x as Record<string, unknown>;
    if (o.pred === 'pred/filler_lexgroup') {
      const g = o.lexgroup;
      for (const id of Array.isArray(g) ? g : g ? [g] : []) out.add(id as TermId);
    }
    for (const v of Object.values(o)) walk(v);
  };
  walk((t as { accepts?: unknown }).accepts);
  return [...out];
}

/** Every label of a term: its id's slug, its Arabic labels and its English glosses. */
const keysFor = (t: TermBase): Key[] => [
  keyOf(t.id.slice(t.id.indexOf('/') + 1)),
  ...arabicLabels(t).map((ar) => keyOf(ar)),
  ...[...glosses(t.en), ...(t.alt ?? []).flatMap((a) => glosses(a.en))].map((g) => keyOf(g, true)),
];

const keyCache = new WeakMap<TermBase, Key[]>();
const keysOf = (t: TermBase) => {
  let k = keyCache.get(t);
  if (!k) {
    k = keysFor(t);
    keyCache.set(t, k);
  }
  return k;
};

/** Match tiers, best first. */
export type SearchTier = 'exact' | 'prefix' | 'word' | 'substring' | 'close';
const TIERS: SearchTier[] = ['exact', 'prefix', 'word', 'substring', 'close'];

/** How one label matches the query: tier index (0 best) or -1. */
function tierOf(k: Key, q: Key): number {
  if (k.tight === q.tight) return 0;
  if (k.tight.startsWith(q.tight)) return 1;
  for (let i = 1; i < k.words.length; i++) {
    if (k.words.slice(i).join('').startsWith(q.tight)) return 2;
  }
  if (k.prose ? k.spaced.includes(q.spaced) : k.tight.includes(q.tight)) return 3;
  // Close: only Latin labels (the id's slug, English glosses) have a skeleton.
  return q.skeleton.length >= CLOSE_MIN && k.skeleton.startsWith(q.skeleton) ? 4 : -1;
}

export interface SearchHit<T> {
  term: T;
  tier: SearchTier;
}

/**
 * Ranked search over registry terms (spec §12.4, §13.3 "accepts فاعل, fa'il or subject"). Every
 * label is folded the same way as the query (harakat stripped, alif/yāʾ/tāʾ marbūṭa folded,
 * separators and spaces dropped, long vowels and doubled letters collapsed), then ranked: exact >
 * prefix > word-prefix > substring > close, across the id, Arabic, alternative and English labels.
 * Close forgives vowels: for a Latin query of at least 3 consonants, a Latin label (the id's slug,
 * an English gloss) matches when its consonant skeleton starts with the query's (majoor → majrur,
 * mafool bihi → maful_bih). Within a tier the tighter match (the shorter matched label) comes
 * first, then the caller's order (fit, then the learner's use), which a stable sort keeps.
 *
 * A query typed in Latin letters is also read as Arabic (text/latin.ts: fa3l → فاعل, mbtda →
 * مبتدأ) and that reading is matched against the Arabic and alternative labels, on the same
 * ladder: one more way to match, so the best tier over all of a term's labels wins. The Latin
 * spelling still meets only Latin labels, and the reading only Arabic ones, so neither can
 * produce the other's accidents; a reading short on letters is held to the stricter tiers.
 */
export function rankTerms<T extends TermBase>(terms: readonly T[], query: string): SearchHit<T>[] {
  const q = keyOf(query);
  if (!q.tight) return terms.map((term) => ({ term, tier: 'exact' as const }));
  const reading = latinQuery(query);
  const hits: { term: T; tier: number; len: number; via: number; i: number }[] = [];
  terms.forEach((term, i) => {
    let best = -1;
    let len = Number.POSITIVE_INFINITY;
    for (const k of keysOf(term)) {
      const t = tierOf(k, q);
      if (t < 0) continue;
      if (best < 0 || t < best || (t === best && k.tight.length < len)) {
        best = t;
        len = k.tight.length;
      }
    }
    // `via` 1: only the Arabic reading matched this well. At a tier, those come after the Latin
    // spelling's hits (Arabic labels are shorter, so length alone would put them first).
    let via = 0;
    if (reading) {
      for (const label of arabicLabels(term)) {
        const m = reading.match(label);
        if (m && (best < 0 || m.tier < best || (m.tier === best && via === 1 && m.len < len))) {
          best = m.tier;
          len = m.len;
          via = 1;
        }
      }
    }
    if (best >= 0) hits.push({ term, tier: best, len, via, i });
  });
  hits.sort((a, b) => a.tier - b.tier || a.via - b.via || a.len - b.len || a.i - b.i);
  return hits.map((h) => ({ term: h.term, tier: TIERS[h.tier] as SearchTier }));
}

/** Terms that match the query, best match first (see `rankTerms`); all terms for an empty query. */
export function searchTerms<T extends TermBase>(terms: readonly T[], query: string): T[] {
  return rankTerms(terms, query).map((h) => h.term);
}

/**
 * A custom term the learner defined (spec §12 "user overlays"): a role, construction or word
 * class in the `user/` namespace, with only what menus and labels need. Stored per user (the
 * `user_terms` table), merged into the registry at runtime by `applyOverlay`.
 */
export interface UserTerm {
  id: TermId;
  kind: 'role' | 'cx' | 'class';
  ar: string;
  en?: string | null;
  /** Role: its family (a registry family id) and case; the constructions it is a slot of. */
  family?: TermId | null;
  case?: CaseSpec | null;
  parents?: TermId[];
  /** Class: its parent class (e.g. class/ism), which puts it under that type. */
  parent?: TermId | null;
}

/** The slug part of a custom term id is lower-case Latin, digits and underscores. */
export const USER_TERM_ID = /^user\/(role|cx|class)\/[a-z0-9_]+$/;

const termOf = (t: UserTerm) => ({
  id: t.id,
  ar: t.ar,
  ...(t.en ? { en: t.en } : {}),
  status: 'core' as const,
});

/**
 * Replaces the custom terms in the registry with `terms` (spec §12: overlays load after the core
 * registry). Built-in terms are never touched; an id that clashes with one is ignored. Menus,
 * labels, search and fit read the merged registry from then on.
 */
export function applyOverlay(terms: readonly UserTerm[]): void {
  const keep = <T extends { id: string }>(xs: T[]) => {
    const own = xs.filter((x) => !isUserTerm(x.id));
    xs.length = 0;
    xs.push(...own);
  };
  keep(registry.roles);
  keep(registry.constructions);
  keep(registry.classes);
  for (const map of [roleMap, cxMap, classMap] as Map<string, unknown>[])
    for (const id of [...map.keys()]) if (isUserTerm(id)) map.delete(id);
  for (const t of terms) {
    if (!USER_TERM_ID.test(t.id)) continue;
    if (t.kind === 'role') {
      const r: Role = {
        ...termOf(t),
        family: t.family ?? 'fam/umda',
        case: t.case ?? 'none',
        parents: t.parents ?? [],
      };
      registry.roles.push(r);
      roleMap.set(r.id, r);
    } else if (t.kind === 'cx') {
      const c: Construction = {
        ...termOf(t),
        kind: 'phrase',
        category: null,
        head: null,
        content: '',
        order: 'free',
        origin: 'E',
      };
      registry.constructions.push(c);
      cxMap.set(c.id, c);
    } else {
      const c: WordClass = { ...termOf(t), ...(t.parent ? { parent: t.parent } : {}) };
      registry.classes.push(c);
      classMap.set(c.id, c);
    }
  }
  overlayVersion++;
}

let overlayVersion = 0;
/** Bumped by every `applyOverlay`, so memoised menus can recompute. */
export const registryVersion = () => overlayVersion;
