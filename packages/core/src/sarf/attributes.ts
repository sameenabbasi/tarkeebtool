/**
 * Which attributes a part may carry, and with which values (registry 0.3, docs/sarf-research.md
 * §3). Read from attributes.yaml (`applies_to`, `group`, `mutamakkin`, `values_from`): the
 * Inspector's sections, the ṣarf pass and `setTypeOp` all ask here, so nothing grammatical is
 * hard-coded in the app.
 */

import type { AttrValue, TermId } from '../model/doc.ts';
import {
  type Attribute,
  abwab,
  attributeOf,
  classAncestry,
  classOf,
  registry,
  rootClass,
  type Value,
} from '../registry/index.ts';

export type AttrMap = Partial<Record<TermId, AttrValue>>;

const str = (attrs: AttrMap | undefined, key: string) => {
  const v = attrs?.[key];
  return typeof v === 'string' ? v : undefined;
};

/**
 * Ṣarf's own scope (Jāmiʿ 1/8: «وموضوعه الاسم المتمكن والفعل المتصرف»): not a particle, not a noun
 * of a built class (ضمير), not a verb recorded as جامد. A part with no class is in scope (nothing
 * says otherwise).
 */
export function isMutamakkin(cls: TermId | undefined, attrs?: AttrMap): boolean {
  if (!cls) return true;
  const root = rootClass(cls);
  if (root === 'harf') return false;
  if (root === 'ism') return !classAncestry(cls).some((c) => classOf(c)?.mabni);
  if (root === 'fiil') return str(attrs, 'attr/conjugability') !== 'jamid';
  return true;
}

/**
 * Do `classes` cover `cls`? A part is covered by its own class and its ancestors: a field for
 * فعل مضارع shows once the part is a مضارع, not while it is a plain فعل (choosing the subclass
 * shows its fields). No list covers every class; a part with no class yet is covered only by no
 * list, so it shows just the fields every class takes.
 */
export function coversClass(
  classes: readonly TermId[] | undefined,
  cls: TermId | undefined,
): boolean {
  if (!classes?.length) return true;
  if (!cls) return false;
  const anc = classAncestry(cls);
  return classes.some((c) => anc.includes(c));
}

/** May a part of class `cls` (with its recorded `attrs`) carry `attr`? */
export function appliesTo(attr: Attribute, cls: TermId | undefined, attrs?: AttrMap): boolean {
  if (attr.mutamakkin && !isMutamakkin(cls, attrs)) return false;
  return coversClass(attr.applies_to, cls);
}

export interface AttributeQuery {
  /** Only this Inspector section (attributes.yaml `groups`). */
  group?: string;
  /** Where the attribute lives; default leaf and node (what a part can carry). */
  on?: Attribute['on'][];
  /** Deprecated attributes: left out (default), or shown only where already recorded. */
  deprecated?: 'hide' | 'ifSet';
  /** The part's recorded attributes (for `mutamakkin` and `deprecated: 'ifSet'`). */
  attrs?: AttrMap;
}

/** The attributes a part of class `cls` may carry, in registry order. */
export function attributesFor(cls: TermId | undefined, q: AttributeQuery = {}): Attribute[] {
  const on = q.on ?? ['leaf', 'node'];
  return registry.attributes.filter(
    (a) =>
      on.includes(a.on) &&
      (q.group === undefined || a.group === q.group) &&
      (!a.deprecated || (q.deprecated === 'ifSet' && q.attrs?.[a.id] !== undefined)) &&
      appliesTo(a, cls, q.attrs),
  );
}

/** The registry's Inspector sections, in order. */
export const attributeGroups = () => registry.attributeGroups;

const asValue = (id: string, ar: string, extra: Partial<Value> = {}): Value => ({
  id,
  ar,
  ...extra,
});

/**
 * An attribute's values for a part of class `cls`: value-level `applies_to` kept to the class,
 * and `values_from` expanded into the registry ids it names (bāb ids, lexical groups). A heading
 * keeps only the children that apply, and goes when none does.
 */
export function valuesFor(attr: Attribute, cls?: TermId): Value[] {
  if (attr.values_from === 'bab')
    return abwab().map((b) => asValue(b.id, b.ar, { en: b.en, alt: b.alt }));
  if (attr.values_from === 'lexgroup')
    return registry.lexgroups.map((l) => asValue(l.id, l.ar, l.en ? { en: l.en } : {}));
  const keep = (vs: Value[] | undefined): Value[] =>
    (vs ?? []).flatMap((v) => {
      if (!coversClass(v.applies_to, cls)) return [];
      if (!v.children) return [v];
      const children = keep(v.children);
      return children.length || !v.heading ? [{ ...v, children }] : [];
    });
  return keep(attr.values);
}

/** Every value of a tree that can be chosen (a heading cannot), depth-first. */
export function choosableValues(values: Value[]): Value[] {
  return values.flatMap((v) => [
    ...(v.heading ? [] : [v]),
    ...(v.children ? choosableValues(v.children) : []),
  ]);
}

/**
 * The attributes recorded on a part that its class does not take: what `setTypeOp` clears when
 * the type changes, and what the Inspector lists under "Not for this class".
 */
export function staleAttrs(n: { wordClass?: TermId; attrs?: AttrMap }): TermId[] {
  return Object.keys(n.attrs ?? {}).filter((k) => {
    const a = attributeOf(k);
    return !!a && (a.on === 'leaf' || a.on === 'node') && !appliesTo(a, n.wordClass, n.attrs);
  });
}

/**
 * The label shown for an attribute, a value or a class: the registry's own, which is the word of
 * Tasheel al-Nahw (registry 0.4). Other names, the ARAB1 course's among them, are `alt`: search
 * finds them, the screen does not show them.
 */
export const courseLabel = (v: { ar: string; alt?: Value['alt'] }) => v.ar;
