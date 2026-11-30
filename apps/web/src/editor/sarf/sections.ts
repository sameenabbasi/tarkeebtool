import {
  type Attribute,
  type AttributeGroup,
  type AttrMap,
  attributeGroups,
  attributeOf,
  attributesFor,
  babLabel,
  babOf,
  courseLabel,
  declensionOf,
  evaluate,
  findValue,
  type Id,
  type Node,
  type Op,
  registry,
  signSuggestion,
  staleAttrs,
  type Value,
  type View,
  valuesFor,
} from '@tarkeeb/core';

type State = NonNullable<Parameters<typeof declensionOf>[2]>;

/**
 * The Inspector's sections for a part (docs/HANDOFF-sarf.md §4): the registry's groups
 * (attributes.yaml `groups`), each listing the fields its class takes (`attributesFor`, through
 * `applies_to`, `mutamakkin` and `when`). Pure: the components in `Sections.tsx` draw it.
 */

export type Field =
  /** A closed list (values, or registry ids: verb forms, lexical groups): a native select. */
  | { kind: 'select'; attr: Attribute }
  /** An open attribute without values (lemma, wazn, sound change, its original form). */
  | { kind: 'text'; attr: Attribute }
  /** The root's letters, one box each. */
  | { kind: 'root'; attr: Attribute }
  /** The fourteen cells, in place of the person, gender and number it records. */
  | { kind: 'sigha'; attr: Attribute }
  /** No longer asked; shown only because it is recorded, with Clear. */
  | { kind: 'deprecated'; attr: Attribute };

export interface SectionModel {
  group: AttributeGroup;
  fields: Field[];
  /** Recorded facts this class does not take ("Not for this class", with Clear). */
  stale: Attribute[];
  /** Something in it is recorded (the dictionary then opens by itself). */
  hasValue: boolean;
}

type Part = Extract<Node, { kind: 'leaf' | 'implicit' }>;

const recorded = (attrs: AttrMap | undefined, id: string) => attrs?.[id] !== undefined;

/** The sections of a part, in the registry's order. */
export function sectionsFor(view: View, node: Part): SectionModel[] {
  const attrs = node.attrs as AttrMap | undefined;
  const cls = node.wordClass;
  const ctx = { view, filler: node as Node, parentId: view.parentOf.get(node.id)?.parent.id };
  const all = attributesFor(cls, { deprecated: 'ifSet', attrs }).filter(
    // `when` (mani_sarf after a diptote): offered while it holds; kept while it is recorded.
    (a) => !a.when || evaluate(a.when, ctx) === true || recorded(attrs, a.id),
  );
  // The ṣīgha grid records the facts it is derived from; it stands where the first of them stood.
  const grid = all.find((a) => a.cells?.length);
  const covered = new Set([...(grid?.derived_from ?? []), ...(grid ? [grid.id] : [])]);
  const stale = staleAttrs({ wordClass: cls, attrs }).flatMap((id) => attributeOf(id) ?? []);
  let gridPlaced = false;
  return attributeGroups().map((group) => {
    const fields: Field[] = [];
    for (const a of all) {
      if (a.group !== group.id) continue;
      if (grid && covered.has(a.id)) {
        if (!gridPlaced && grid.group === group.id) {
          fields.push({ kind: 'sigha', attr: grid });
          gridPlaced = true;
        }
        continue;
      }
      fields.push({ kind: fieldKind(a), attr: a } as Field);
    }
    const mine = stale.filter((a) => (a.group ?? attributeGroups()[0]?.id) === group.id);
    const hasValue =
      mine.length > 0 ||
      fields.some((f) =>
        f.kind === 'sigha'
          ? [...covered].some((id) => recorded(attrs, id))
          : recorded(attrs, f.attr.id),
      );
    return { group, fields, stale: mine, hasValue };
  });
}

function fieldKind(a: Attribute): Field['kind'] {
  if (a.deprecated) return 'deprecated';
  if (a.list) return 'root';
  if (a.values?.length || a.values_from) return 'select';
  return 'text';
}

/** "الصرف · triptote or diptote": the course's Arabic, then its English where it has one. */
export const pairLabel = (t: { ar: string; alt?: Value['alt']; en?: string }) =>
  `${courseLabel(t)}${t.en ? ` · ${t.en}` : ''}`;

/** A section's title: «الإعراب · I'rab». */
export const groupTitle = (g: AttributeGroup) => `${g.ar}${g.en ? ` · ${g.en}` : ''}`;

export interface Option {
  value: string;
  label: string;
}
export type OptionItem = Option | { group: string; options: Option[] };

/**
 * A select's options: the course's pairs ("غير منصرف · Diptote"); headings as option groups (the
 * twelve causes); the verb forms in their two kinds (Simple / Enhanced); a value nested under a
 * value that can itself be chosen indented by two spaces a level, as the Class select is.
 */
export function optionsFor(a: Attribute, cls: string | undefined): OptionItem[] {
  if (a.values_from === 'bab')
    return registry.babKinds.flatMap((k) => {
      const options = valuesFor(a, cls)
        .filter((v) => babOf(v.id)?.kind === k.id)
        .map((v) => ({ value: v.id, label: babOptionLabel(v.id) }));
      return options.length ? [{ group: pairLabel(k), options }] : [];
    });
  const flat = (vs: Value[], depth: number): Option[] =>
    vs.flatMap((v) => [
      ...(v.heading ? [] : [{ value: v.id, label: `${'  '.repeat(depth)}${pairLabel(v)}` }]),
      ...flat(v.children ?? [], v.heading ? depth : depth + 1),
    ]);
  return valuesFor(a, cls).flatMap((v): OptionItem[] =>
    v.heading ? [{ group: pairLabel(v), options: flat(v.children ?? [], 0) }] : flat([v], 0),
  );
}

/** "نَصَرَ يَنْصُرُ · (ن)": the model verb and the course's name for its form. */
const babOptionLabel = (id: string) => {
  const b = babOf(id);
  return b ? `${b.ar} · ${babLabel(id, 'course')}` : id;
};

/** A recorded value as the field would say it (read-only rows: deprecated, stale). */
export function valueLabel(a: Attribute, value: string | string[] | undefined): string {
  if (value === undefined) return '';
  if (Array.isArray(value)) return value.join(' ');
  if (a.values_from === 'bab') return babOptionLabel(value);
  if (a.values_from === 'lexgroup') {
    const l = registry.lexgroups.find((x) => x.id === value);
    return l ? pairLabel(l) : value;
  }
  const v = findValue(a.values, value);
  return v ? pairLabel(v) : value;
}

/** "Now recorded as العدد، الصرف …": what replaced a deprecated attribute (`replacedBy`). */
export function replacedNote(a: Attribute): string {
  const by = [a.replacedBy ?? []].flat().map((id) => {
    const t = attributeOf(id) ?? registry.classes.find((c) => c.id === id);
    return t ? courseLabel(t) : id;
  });
  return by.length ? `No longer asked: now recorded as ${by.join('، ')}.` : 'No longer asked.';
}

/** One undo step that clears or sets an attribute. */
export const attrOp = (id: Id, attr: string, value?: string | string[]) => ({
  op: 'attr.set' as const,
  target: { node: id },
  attr,
  ...(value !== undefined && value !== '' && !(Array.isArray(value) && !value.length)
    ? { value }
    : {}),
});

/** Sections that open by themselves only once something in them is recorded (§4: المعجم). */
export const OPENS_WITH_A_VALUE: ReadonlySet<string> = new Set(['mujam']);

const KEY = (group: string) => `tarkeeb.inspector.${group}`;

/** The learner's last open or shut for a section in this browser. */
export function storedOpen(group: string): boolean | undefined {
  try {
    const v = localStorage.getItem(KEY(group));
    return v === 'open' ? true : v === 'shut' ? false : undefined;
  } catch {
    return undefined;
  }
}

export function storeOpen(group: string, open: boolean) {
  try {
    localStorage.setItem(KEY(group), open ? 'open' : 'shut');
  } catch {
    // Storage can be unavailable (private mode); the choice then lasts for this visit.
  }
}

/** Open when the Inspector shows a part: the learner's choice, else the section's default. */
export function initialOpen(s: SectionModel): boolean {
  const stored = storedOpen(s.group.id);
  if (OPENS_WITH_A_VALUE.has(s.group.id)) return stored === true || s.hasValue;
  return stored ?? true;
}

export interface SignUse {
  /** The suggested facts in the registry's words: «الضمة · مقدر · على الألف · التعذر». */
  sign: string;
  /** The declension class it follows from: «جمع المذكر السالم». */
  decl?: string;
  /** Records them (and only those not recorded yet) as one undo step. */
  op: Op;
}

/**
 * The expected sign (§4; spec §10.2: a suggestion, shown only with Suggestions on): core's
 * `signSuggestion` from the recorded state and facts, with, for a hidden vowel, the kind, reason
 * and place. Undefined when there is none, or when all of it is recorded already.
 */
export function signUse(view: View, node: Part): SignUse | undefined {
  const s = signSuggestion(view, node.id);
  if (!s) return undefined;
  const attrs = (node.attrs ?? {}) as AttrMap;
  const facts: [string, string | undefined][] = [
    ['attr/irab_sign', s.sign],
    ...(s.kind
      ? ([
          ['attr/inflection_kind', s.kind],
          ['attr/sign_place', s.place],
          ['attr/taqdir_reason', s.reason],
        ] as [string, string | undefined][])
      : []),
  ];
  const todo = facts.filter(([k, v]) => v !== undefined && attrs[k] !== v);
  if (!todo.length) return undefined;
  const state = attrs['attr/inflection_state'];
  const decl = declensionOf(
    view,
    node.id,
    (typeof state === 'string' ? state : undefined) as State,
  )?.decl;
  const words = facts.flatMap(([k, v]) => {
    const value = v ? findValue(attributeOf(k)?.values, v) : undefined;
    return value ? [courseLabel(value)] : [];
  });
  return {
    sign: words.join(' · '),
    ...(decl ? { decl: courseLabel(decl) } : {}),
    op: { op: 'batch', label: 'sign', ops: todo.map(([k, v]) => attrOp(node.id, k, v)) },
  };
}
