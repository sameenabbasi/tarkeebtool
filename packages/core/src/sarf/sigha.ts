/**
 * The fourteen conjugations (الصيغة), as the course tables them (attributes.yaml `attr/sigha`
 * `cells`): one cell sets person, gender and number together. Never pre-selected: a cell is the
 * learner's pick, and `cellOf` only reads back what was recorded.
 */

import type { Id, TermId } from '../model/doc.ts';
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
