/**
 * The ṣarf pass's rows for a part (docs/HANDOFF-sarf.md): the subclass, then the attributes
 * attributes.yaml marks with `pass`, in their order. All from the registry; particles and nouns
 * of a built class have nothing to ask (Jāmiʿ 1/8), so the pass goes past them.
 */

import { evaluate } from '../advise/compat.ts';
import type { Id } from '../model/doc.ts';
import type { View } from '../model/view.ts';
import {
  type Attribute,
  classAncestry,
  classOf,
  registry,
  rootClass,
  type SighaCell,
  type Value,
  type WordClass,
} from '../registry/index.ts';
import { appliesTo, coversClass, isMutamakkin, valuesFor } from './attributes.ts';
import { sighaCells } from './sigha.ts';

export type PassRow =
  /** The part's subclass (فعل ماض / مضارع / أمر; اسم فاعل, مصدر …). */
  | { kind: 'class'; root: WordClass; options: WordClass[] }
  /** One of the fourteen cells (person, gender and number together). */
  | { kind: 'sigha'; attr: Attribute; cells: SighaCell[] }
  | { kind: 'attr'; attr: Attribute; values: Value[] };

/** The classes under a root that a learner can pick for a visible word, in registry order. */
function subclassOptions(rootId: string): WordClass[] {
  return registry.classes.filter(
    (c) => c.id !== rootId && !c.implicit_only && classAncestry(c.id).includes(rootId),
  );
}

/** The rows the ṣarf pass asks of a part, in order; empty when there is nothing to ask. */
export function passRows(view: View, id: Id): PassRow[] {
  const n = view.doc.nodes[id];
  if (!n || (n.kind !== 'leaf' && n.kind !== 'implicit')) return [];
  const cls = n.wordClass;
  const root = rootClass(cls);
  if (!root || root === 'harf') return [];
  if (!isMutamakkin(cls, n.attrs) && root === 'ism') return [];
  const rootId = classAncestry(cls).at(-1) as string;
  const rootClassOf = classOf(rootId);
  const rows: { order: number; row: PassRow }[] = [];
  if (n.kind === 'leaf' && rootClassOf)
    rows.push({
      order: 10,
      row: { kind: 'class', root: rootClassOf, options: subclassOptions(rootId) },
    });
  const ctx = { view, filler: n, parentId: view.parentOf.get(id)?.parent.id };
  for (const a of registry.attributes) {
    if (!a.pass || a.deprecated || !coversClass(a.pass.for, cls)) continue;
    if (!appliesTo(a, cls, n.attrs)) continue;
    if (a.when && evaluate(a.when, ctx) !== true) continue;
    rows.push({
      order: a.pass.order,
      row:
        a.id === 'attr/sigha'
          ? { kind: 'sigha', attr: a, cells: sighaCells() }
          : { kind: 'attr', attr: a, values: valuesFor(a, cls) },
    });
  }
  return rows.sort((x, y) => x.order - y.order).map((r) => r.row);
}
