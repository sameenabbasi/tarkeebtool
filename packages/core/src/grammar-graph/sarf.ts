/**
 * The Ṣarf view of the Grammar map (docs/HANDOFF-sarf.md §7): word forms, a graph of its own
 * beside the map (decided 2026-11-30), drawn from the registry only. Three bands, top to bottom,
 * each read right to left:
 *
 *   1. فعل → مجرد / مزيد → the fifteen verb forms (patterns.yaml), each its model verb with its
 *      letter or numeral;
 *   2. اسم → جامد / مصدر / مشتق (word classes' `derivation`) → the classes of each kind;
 *   3. each declension class (declensions.yaml) → its sign in each state, in the state's case
 *      colour; an attached class (ملحق) joins the class whose signs it takes by a dashed edge.
 *
 * A word class keeps its map key (it glides between the views) and opens its focus view; a verb
 * form opens its principal parts (`GNode.bab`).
 */

import { caseColours, caseOfPosition } from '../colour/tokens.ts';
import {
  abwab,
  attributeOf,
  type Bab,
  classAncestry,
  classOf,
  type Declension,
  type DeclState,
  declOf,
  findValue,
  labelOf,
  registry,
  subclassesOf,
  TARKIB,
  type WordClass,
} from '../registry/index.ts';
import { babLabel } from '../sarf/bab.ts';
import { signsOf } from '../sarf/declension.ts';
import {
  CASE_NAME,
  fillerNode,
  type GEdge,
  type GGroup,
  type GNode,
  type Graph,
  NEUTRAL,
  STRUCT,
} from './model.ts';

/** The states a declension class gives a sign in, in the books' order. */
export const SARF_STATES: readonly DeclState[] = ['rafa', 'nasb', 'jarr', 'jazm'];

const VERB = 'class/fiil';
const NOUN = 'class/ism';

/** The band groups' ids, top to bottom. */
export const SARF_BANDS = ['band:verbs', 'band:nouns', 'band:declensions'] as const;

/** The kind of noun a class is, its own or the nearest class above it that says (جامد…). */
export function derivationOf(id: string): WordClass['derivation'] {
  for (const c of classAncestry(id)) {
    const d = classOf(c)?.derivation;
    if (d) return d;
  }
  return undefined;
}

/** The three kinds of noun, as attributes.yaml lists them (`attr/derivation`). */
const derivations = () => attributeOf('attr/derivation')?.values ?? [];

/** The word classes of one kind of noun drawn under it: those whose parent is of another kind. */
function classesOfKind(kind: string): WordClass[] {
  return registry.classes.filter(
    (c) => derivationOf(c.id) === kind && (!c.parent || derivationOf(c.parent) !== kind),
  );
}

/** A sign's name (attr/irab_sign: الألف، ثبوت النون …), or its id where the registry has none. */
export function signLabel(sign: string): string {
  return findValue(attributeOf('attr/irab_sign')?.values, sign)?.ar ?? sign;
}

/** A word class's node, as on the map, opening its focus view. */
function classNode(id: string): GNode {
  const n = fillerNode(id) as GNode;
  return { ...n, to: { kind: 'focus', id } };
}

/** A verb form: its letter or numeral and its model verb, «(ن) نَصَرَ يَنْصُرُ». */
function babNode(b: Bab): GNode {
  const tarkib = b.alt?.find((a) => a.school === TARKIB)?.ar;
  return {
    id: b.id,
    key: b.id,
    kind: 'bab',
    ar: `${babLabel(b.id, 'course')} ${labelOf(b)}`,
    en: b.english,
    colour: 'none',
    bab: b.id,
    title: [
      b.id,
      b.en,
      tarkib,
      [b.past, b.present, b.masdar].filter(Boolean).join(' · '),
      b.english && `model verb: ${b.english}`,
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

/** A kind a class divides into (ثلاثي مجرد، مزيد; جامد، مصدر، مشتق), with how many it holds. */
function branchNode(
  id: string,
  t: { ar: string; en?: string; note?: string },
  count: number,
  of: [string, string],
): GNode {
  return {
    id,
    key: id,
    kind: 'branch',
    ar: t.ar,
    en: t.en,
    sub: `${count} ${count === 1 ? of[0] : of[1]}`,
    colour: 'none',
    title: [id, t.en, t.note].filter(Boolean).join('\n'),
  };
}

function declNode(d: Declension): GNode {
  const cells = d.cells?.length ? `ṣīgha cells ${d.cells.map((n) => `#${n}`).join(', ')}` : '';
  return {
    id: d.id,
    key: d.id,
    kind: 'decl',
    ar: labelOf(d),
    en: d.en,
    colour: 'none',
    title: [
      d.id,
      d.en,
      cells,
      d.closed ? 'only a word recorded as one of them' : '',
      d.note,
      d.members?.length ? `members: ${d.members.join('، ')}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

/** One state's sign of a class: «الألف» over "rafʿ", in the state's colour. */
function signNode(d: Declension, state: DeclState, sign: string, also: string[]): GNode {
  const id = `${d.id}:${state}`;
  return {
    id,
    key: id,
    kind: 'sign',
    ar: signLabel(sign),
    en: CASE_NAME[state],
    colour: caseOfPosition(state),
    title: [
      `${d.id} · ${state}`,
      CASE_NAME[state],
      `${labelOf(d)} in ${CASE_NAME[state]}: ${signLabel(sign)}`,
      also.length ? `also: ${also.map(signLabel).join('، ')}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

/** The three bands of the Ṣarf view, from the registry. */
export function sarfGraph(): Graph {
  const nodes: GNode[] = [];
  const edges: GEdge[] = [];
  const groups: GGroup[] = [];
  const band = (id: (typeof SARF_BANDS)[number], attr: string, en: string, members: string[]) => {
    groups.push({ id, kind: 'band', ar: attributeOf(attr)?.ar, en, members });
  };
  const add = (n: GNode, into: string[]) => {
    nodes.push(n);
    into.push(n.id);
  };
  const link = (source: string, target: string) =>
    edges.push({ source, target, line: 'solid', colour: STRUCT });

  // 1. فعل → مجرد / مزيد → the verb forms, in the course's order.
  const verbs: string[] = [];
  add(classNode(VERB), verbs);
  for (const kind of registry.babKinds) {
    const forms = abwab(kind.id as Bab['kind']);
    if (!forms.length) continue;
    const bid = `branch:bab/${kind.id}`;
    add(branchNode(bid, kind, forms.length, ['form', 'forms']), verbs);
    link(VERB, bid);
    for (const b of forms) {
      add(babNode(b), verbs);
      link(bid, b.id);
    }
  }
  band('band:verbs', 'attr/verb_form', `${abwab().length} verb forms`, verbs);

  // 2. اسم → جامد / مصدر / مشتق → the word classes of each kind, their subclasses below them.
  const nouns: string[] = [];
  add(classNode(NOUN), nouns);
  const addClass = (c: WordClass, from: string) => {
    add(classNode(c.id), nouns);
    link(from, c.id);
    for (const k of subclassesOf(c.id))
      if (derivationOf(k.id) === derivationOf(c.id)) addClass(k, c.id);
  };
  for (const v of derivations()) {
    const top = classesOfKind(v.id);
    if (!top.length) continue;
    const bid = `branch:derivation/${v.id}`;
    add(branchNode(bid, v, top.length, ['class', 'classes']), nouns);
    link(NOUN, bid);
    for (const c of top) addClass(c, bid);
  }
  band('band:nouns', 'attr/derivation', 'kinds of noun', nouns);

  // 3. Each declension class → its sign in each state; an attached one → the class it is like.
  const decls: string[] = [];
  for (const d of registry.declensions) {
    add(declNode(d), decls);
    const model = d.like ? declOf(d.like) : undefined;
    if (model) {
      edges.push({
        source: d.id,
        target: model.id,
        line: 'dashed',
        colour: NEUTRAL,
        title: `${labelOf(d)} is attached to ${labelOf(model)}: it takes its signs`,
      });
      continue;
    }
    const { signs, also } = signsOf(d);
    for (const state of SARF_STATES) {
      const sign = signs[state];
      if (!sign) continue;
      const s = signNode(d, state, sign, also?.[state] ?? []);
      add(s, decls);
      edges.push({
        source: d.id,
        target: s.id,
        line: 'solid',
        colour: caseColours[s.colour].edge,
      });
    }
  }
  band(
    'band:declensions',
    'attr/irab_sign',
    `${registry.declensions.length} declension classes: the sign in each state`,
    decls,
  );

  return { nodes, edges, groups, direction: 'LEFT', keepOrder: true };
}

/** `15 verb forms (6 simple, 9 enhanced) · 3 kinds of noun in 11 word classes · 13 declension classes`. */
export function sarfCounts(): string {
  const simple = abwab('mujarrad').length;
  const enhanced = abwab('mazid').length;
  const kinds = derivations().filter((v) => classesOfKind(v.id).length);
  const classes = registry.classes.filter((c) => derivationOf(c.id)).length;
  return `${simple + enhanced} verb forms (${simple} simple, ${enhanced} enhanced) · ${kinds.length} kinds of noun in ${classes} word classes · ${registry.declensions.length} declension classes`;
}
