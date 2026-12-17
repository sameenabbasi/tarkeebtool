/**
 * The fourteen conjugations (الصيغة), as the course tables them (attributes.yaml `attr/sigha`
 * `cells`): one cell sets person, gender and number together. Never pre-selected: a cell is the
 * learner's pick, and `cellOf` only reads back what was recorded.
 */

import type { Id, ImplicitNode, TermId } from '../model/doc.ts';
import type { View } from '../model/view.ts';
import type { Op } from '../ops/ops.ts';
import {
  attributeOf,
  classAncestry,
  findValue,
  registry,
  type SighaCell,
} from '../registry/index.ts';
import type { AttrMap } from './attributes.ts';

/** The cells in the course's order (#1 He … #14 We). */
export const sighaCells = (): SighaCell[] => attributeOf('attr/sigha')?.cells ?? [];

/**
 * The cells a word of class `cls` cannot take (the ṣīgha grid's disabled cells): a command verb
 * (فعل أمر) speaks to the one addressed, so it has only the cells of the course's command table
 * (patterns.yaml `amr`: #7–#12). Every other class can take any cell; nothing here is a guess
 * about the word, only what its class rules out.
 */
export function absentCells(cls: TermId | undefined): number[] {
  if (!classAncestry(cls).includes('class/fiil_amr')) return [];
  const table = registry.paradigms.find((p) => p.id === 'amr');
  if (!table) return [];
  const has = new Set(table.cells.map((c) => c.n));
  return sighaCells()
    .map((c) => c.n)
    .filter((n) => !has.has(n));
}

/** The number word of a word form for a recorded number: mufrad, muthanna or plural. */
export function numberSigha(number: string | undefined): string | undefined {
  if (!number) return undefined;
  return findValue(attributeOf('attr/number')?.values, number)?.sigha;
}

const str = (attrs: AttrMap | undefined, key: string) => {
  const v = attrs?.[key];
  return typeof v === 'string' ? v : undefined;
};

/**
 * The cell a part's recorded person, gender and number name; undefined while any of them is
 * missing. The first person needs no gender, and its dual and plural share #14 ("We").
 */
export function cellOf(attrs: AttrMap | undefined): SighaCell | undefined {
  const person = str(attrs, 'attr/person');
  const number = numberSigha(str(attrs, 'attr/number'));
  if (!person || !number) return undefined;
  const cells = sighaCells();
  if (person === 'mutakallim')
    return cells.find(
      (c) => c.person === person && (number === 'mufrad') === (numberSigha(c.number) === 'mufrad'),
    );
  const gender = str(attrs, 'attr/gender');
  if (!gender) return undefined;
  return cells.find(
    (c) => c.person === person && c.gender === gender && numberSigha(c.number) === number,
  );
}

/**
 * One undo step that records a cell (or, with null, clears it): person, number and gender
 * together. #13 and #14 clear the gender ("Irrelevant" in the course's table).
 */
export function cellOps(nodeId: Id, cell: SighaCell | null): Op {
  const set = (attr: string, value: string | undefined): Op => ({
    op: 'attr.set',
    target: { node: nodeId },
    attr,
    ...(value ? { value } : {}),
  });
  return {
    op: 'batch',
    label: 'sigha',
    ops: [
      set('attr/person', cell?.person),
      set('attr/number', cell?.number),
      set('attr/gender', cell?.gender),
    ],
  };
}

/** The attribute that ties an implied pronoun to the verb whose ṣīgha added it (attributes.yaml). */
export const SIGHA_OF = 'attr/sigha_of';

/** The implied pronoun a verb's ṣīgha added, if any (never one added by hand). */
export function sighaPronoun(view: View, verbId: Id): ImplicitNode | undefined {
  return Object.values(view.doc.nodes).find(
    (n): n is ImplicitNode => n.kind === 'implicit' && n.attrs?.[SIGHA_OF] === verbId,
  );
}

/**
 * A verb's ṣīgha, with its pronoun (user, 2026-12-17): recording a cell on a verb also adds the
 * cell's pronoun as an implied word after it «(هو)», a ضمير مستتر in the verb's group, in the same
 * undo step; another cell renames it; clearing the cell removes it. Only the pronoun the ṣīgha
 * added is ever touched (marked `attr/sigha_of`); one added by hand, or a verb that already has an
 * implied pronoun after it, is left alone. Its role is the learner's to give.
 */
export function sighaCellOps(view: View, verbId: Id, cell: SighaCell | null, newId: () => Id): Op {
  const base = cellOps(verbId, cell);
  const n = view.doc.nodes[verbId];
  const isVerb = !!n && n.kind === 'leaf' && classAncestry(n.wordClass).includes('class/fiil');
  if (!isVerb || base.op !== 'batch') return base;
  const mine = sighaPronoun(view, verbId);
  const ops: Op[] = [...base.ops];
  if (!cell) {
    if (mine) ops.push({ op: 'node.delete', nodeId: mine.id, mode: 'cascade' });
  } else if (mine) {
    if (mine.text !== cell.pronoun) ops.push(renameOp(mine, cell.pronoun));
  } else if (!handPronounAfter(view, verbId)) {
    const segmentId = (n as { segmentId: Id }).segmentId;
    const holder = view.parentOf.get(verbId);
    const id = newId();
    ops.push(
      {
        op: 'implicit.create',
        nodeId: id,
        implicitKind: 'mustatir',
        text: cell.pronoun,
        wordClass: 'class/damir_mustatir',
        anchor: { segmentId, side: 'after' },
      },
      { op: 'attr.set', target: { node: id }, attr: SIGHA_OF, value: verbId },
    );
    if (holder) {
      const index = holder.parent.children.findIndex((e) => e.id === holder.child.edge.id);
      ops.push({
        op: 'reparent',
        nodeId: id,
        newParentId: holder.parent.id,
        edgeId: newId(),
        role: null,
        index: index + 1,
      });
    }
  }
  return { op: 'batch', label: 'sigha', ops };
}

/** An implied pronoun anchored right after the verb that the learner added by hand. */
function handPronounAfter(view: View, verbId: Id): boolean {
  const v = view.doc.nodes[verbId];
  if (v?.kind !== 'leaf') return false;
  return Object.values(view.doc.nodes).some(
    (n) =>
      n.kind === 'implicit' &&
      n.anchor?.segmentId === v.segmentId &&
      (n.implicitKind === 'mustatir' || n.implicitKind === 'contained') &&
      n.attrs?.[SIGHA_OF] === undefined,
  );
}

/** The implied word's text changed: written as a `put` of the whole node (undone the same way). */
function renameOp(n: ImplicitNode, text: string): Op {
  return { op: 'put', nodes: { [n.id]: { ...n, text } } };
}
