import {
  type AttrMap,
  absentCells,
  attributeOf,
  babLabel,
  babOf,
  cellOf,
  choosableValues,
  classAncestry,
  classOf,
  courseLabel,
  findValue,
  type Id,
  isMutamakkin,
  type Node,
  newId,
  type Op,
  type PassRow,
  partsInOrder,
  passRows,
  registry,
  setClassOp,
  sighaCellOps,
  sighaCells,
  type Value,
  type View,
  valuesFor,
  type WordClass,
} from '@tarkeeb/core';
import { attrOp } from './sections.ts';

/**
 * The ṣarf pass's rows as the card draws them (docs/HANDOFF-sarf.md §2b): core `passRows` turned
 * into chips (the course's pairs, Arabic over English), with what is recorded, and the op a pick
 * or a clear commits. Pure: the reducer (`sarfPass.ts`) and the card (`SarfPassCard.tsx`) share it.
 * Every word comes from the registry; the English row names are the card's own chrome.
 */

/** A row's key: `class` for the subclass row, else its attribute's id. */
export type RowKey = string;
export const CLASS_ROW: RowKey = 'class';

export const rowKey = (r: PassRow): RowKey => (r.kind === 'class' ? CLASS_ROW : r.attr.id);

/** The rows' names on the card (§2b), by root class for the subclass row, else by attribute.
 * A row the table does not name (a new `pass` attribute) shows its attribute's `en`. */
const NAMES: Record<string, string> = {
  'class/fiil': 'Tense',
  'class/ism': 'Kind',
  'attr/sigha': 'Ṣīgha',
  'attr/voice': 'Voice',
  'attr/ending': 'Ending',
  'attr/verb_form': 'Form',
  'attr/number': 'Number',
  'attr/sarf': 'Ṣarf',
  'attr/mani_sarf': 'Cause',
};

/** The attribute whose Arabic names the subclass row: the verb's tense (the class replaced
 * `attr/tense`), the course's three kinds of noun for a noun. */
const CLASS_ROW_ATTR: Record<string, string> = {
  'class/fiil': 'attr/tense',
  'class/ism': 'attr/derivation',
};

/** A row's derivation groups, in the course's order (ARAB1 Pt.1 p. 35). */
const KINDS = ['jamid', 'masdar', 'mushtaqq'] as const;

/** A flat row longer than this shows its first `COMMON` chips and keeps the rest behind More… */
export const COMMON = 5;

export interface Chip {
  value: string;
  /** The course's Arabic (Amiri 20/28·700). */
  ar: string;
  /** Its English (12/16, muted), where the registry has one. */
  en?: string;
}

export interface ChipGroup {
  id: string;
  /** A heading over the chips («جامد · underived», the twelve causes' three headings). */
  head?: { ar: string; en?: string };
  chips: Chip[];
}

interface RowBase {
  key: RowKey;
  /** "Tense", "Number" … */
  name: string;
  /** The course's Arabic name of the row. */
  ar: string;
}

export interface ChipRow extends RowBase {
  kind: 'chips';
  groups: ChipGroup[];
  /** Kept one tap away (Hick, Miller): More… shows them in place; Other kinds… as a search. */
  more?: { kind: 'more' | 'search'; label: string; groups: ChipGroup[] };
  /** The recorded value; none is ever chosen for the learner. */
  value?: string;
}

export interface GridRow extends RowBase {
  kind: 'sigha';
  /** The recorded cell (core `cellOf`). */
  value?: number;
  /** Cells the word cannot take (core `absentCells`). */
  disabled: number[];
}

export type RowModel = ChipRow | GridRow;

type Leaf = Extract<Node, { kind: 'leaf' }>;

const leafOf = (view: View, id: Id): Leaf | undefined => {
  const n = view.doc.nodes[id];
  return n?.kind === 'leaf' ? n : undefined;
};

const rootOf = (cls: string | undefined) => classAncestry(cls).at(-1);

/**
 * Does the pass stop on this part (§2a)? A written word with rows: never an implied one (it has
 * no form of its own), a particle, a noun of a built class or a verb recorded as جامد (ṣarf's
 * scope, `isMutamakkin`), nor a part with no type yet.
 */
export function visits(view: View, id: Id): boolean {
  const n = leafOf(view, id);
  if (!n || !isMutamakkin(n.wordClass, n.attrs as AttrMap)) return false;
  return passRows(view, id).length > 0;
}

/** The words the pass visits, in reading order. */
export const passWords = (view: View): Id[] =>
  partsInOrder(view)
    .filter((p) => visits(view, p.id))
    .map((p) => p.id);

/** A word's row keys, in order. */
export const rowKeys = (view: View, id: Id): RowKey[] =>
  visits(view, id) ? passRows(view, id).map(rowKey) : [];

const headOf = (t: { ar: string; alt?: Value['alt']; en?: string }) => ({
  ar: courseLabel(t),
  ...(t.en ? { en: t.en } : {}),
});

const chipOfValue = (v: Value): Chip => ({
  value: v.id,
  ar: courseLabel(v),
  ...(v.en ? { en: v.en } : {}),
});

const chipOfClass = (c: WordClass): Chip => ({
  value: c.id,
  ar: courseLabel(c),
  ...(c.en ? { en: c.en } : {}),
});

/** جامد / مصدر / مشتق of a class, through its ancestors (word_classes.yaml `derivation`). */
const derivationOf = (id: string) =>
  classAncestry(id)
    .map((c) => classOf(c)?.derivation)
    .find(Boolean);

/** A flat list: the first `COMMON` shown, the rest behind More… (only when there are two or more
 * to hide: one extra chip costs less than the tap to show it). */
function split(chips: Chip[]): Pick<ChipRow, 'groups' | 'more'> {
  if (chips.length <= COMMON + 1) return { groups: [{ id: 'all', chips }] };
  return {
    groups: [{ id: 'all', chips: chips.slice(0, COMMON) }],
    more: { kind: 'more', label: 'More…', groups: [{ id: 'more', chips: chips.slice(COMMON) }] },
  };
}

function classRow(row: Extract<PassRow, { kind: 'class' }>): Omit<ChipRow, keyof RowBase | 'kind'> {
  const chips = row.options.map(chipOfClass);
  if (row.root.id !== 'class/ism') return { groups: [{ id: 'all', chips }] };
  // A noun's kind, as the course teaches the three kinds; the rest (علم، ظرف …) one tap away.
  const derivation = attributeOf('attr/derivation');
  const groups: ChipGroup[] = KINDS.flatMap((k) => {
    const of = row.options.filter((c) => derivationOf(c.id) === k).map(chipOfClass);
    const v = findValue(derivation?.values, k);
    return of.length ? [{ id: k, ...(v ? { head: headOf(v) } : {}), chips: of }] : [];
  });
  const rest = row.options.filter((c) => !derivationOf(c.id)).map(chipOfClass);
  return {
    groups,
    ...(rest.length
      ? {
          more: {
            kind: 'search' as const,
            label: 'Other kinds…',
            groups: [{ id: 'other', chips: rest }],
          },
        }
      : {}),
  };
}

function attrRow(
  row: Extract<PassRow, { kind: 'attr' }>,
  cls: string | undefined,
): Omit<ChipRow, keyof RowBase | 'kind'> {
  const a = row.attr;
  if (a.values_from === 'bab') {
    // The verb forms in their two kinds (§8b): the model verb over the course's letter or numeral.
    return {
      groups: registry.babKinds.flatMap((k) => {
        const chips = valuesFor(a, cls)
          .filter((v) => babOf(v.id)?.kind === k.id)
          .map((v) => ({ value: v.id, ar: v.ar, en: babLabel(v.id, 'course') }));
        return chips.length ? [{ id: k.id, head: headOf(k), chips }] : [];
      }),
    };
  }
  if (row.values.some((v) => v.heading)) {
    // Headings group the chips and are never chosen themselves (the twelve causes).
    return {
      groups: row.values.map((v) => ({
        id: v.id,
        ...(v.heading ? { head: headOf(v) } : {}),
        chips: choosableValues(v.heading ? (v.children ?? []) : [v]).map(chipOfValue),
      })),
    };
  }
  return split(choosableValues(row.values).map(chipOfValue));
}

const str = (attrs: AttrMap | undefined, k: string) => {
  const v = attrs?.[k];
  return typeof v === 'string' ? v : undefined;
};

/** What a row has recorded on the word, as a chip's value (a cell's number for the ṣīgha). */
export function recorded(view: View, id: Id, key: RowKey): string | undefined {
  const n = leafOf(view, id);
  if (!n) return undefined;
  const attrs = n.attrs as AttrMap | undefined;
  if (key === CLASS_ROW)
    return n.wordClass && n.wordClass !== rootOf(n.wordClass) ? n.wordClass : undefined;
  if (attributeOf(key)?.cells?.length) {
    const c = cellOf(attrs);
    return c ? String(c.n) : undefined;
  }
  return str(attrs, key);
}

/** The rows of a word, ready to draw. */
export function rowModels(view: View, id: Id): RowModel[] {
  const n = leafOf(view, id);
  if (!n || !visits(view, id)) return [];
  const cls = n.wordClass;
  return passRows(view, id).map((r): RowModel => {
    const key = rowKey(r);
    if (r.kind === 'class') {
      const a = attributeOf(CLASS_ROW_ATTR[r.root.id] ?? '');
      return {
        kind: 'chips',
        key,
        name: NAMES[r.root.id] ?? r.root.en ?? courseLabel(r.root),
        ar: a ? courseLabel(a) : courseLabel(r.root),
        ...classRow(r),
        ...(recorded(view, id, key) ? { value: recorded(view, id, key) } : {}),
      };
    }
    const base = { key, name: NAMES[r.attr.id] ?? r.attr.en ?? r.attr.id, ar: courseLabel(r.attr) };
    if (r.kind === 'sigha') {
      const c = cellOf(n.attrs as AttrMap | undefined);
      return { kind: 'sigha', ...base, ...(c ? { value: c.n } : {}), disabled: absentCells(cls) };
    }
    const value = recorded(view, id, key);
    return { kind: 'chips', ...base, ...attrRow(r, cls), ...(value ? { value } : {}) };
  });
}

/** The row's name as the card's caption and the live region say it: "Tense". */
export function rowName(view: View, id: Id, key: RowKey | null): string {
  if (!key) return '';
  return rowModels(view, id).find((r) => r.key === key)?.name ?? '';
}

/** The chips a row shows now, in reading order (what 1–9 count): More… / Other kinds… open or not. */
export function visibleChips(row: ChipRow, moreOpen: boolean): Chip[] {
  const shown = row.groups.flatMap((g) => g.chips);
  if (!row.more) return shown;
  if (moreOpen) return [...shown, ...row.more.groups.flatMap((g) => g.chips)];
  // A recorded value kept behind More… still shows, so the choice is never hidden.
  const kept = row.more.groups.flatMap((g) => g.chips).find((c) => c.value === row.value);
  return kept ? [...shown, kept] : shown;
}

/** How many of a word's rows hold a value ("3 recorded"). */
export const recordedCount = (view: View, id: Id): number =>
  rowModels(view, id).filter((r) => r.value !== undefined).length;

/** The op a pick commits: the subclass, one cell (person, gender and number in one batch), or the
 * attribute. One undo step each. */
export function pickOp(view: View, id: Id, key: RowKey, value: string): Op | null {
  const n = leafOf(view, id);
  if (!n) return null;
  if (key === CLASS_ROW) return setClassOp(id, value);
  if (attributeOf(key)?.cells?.length) {
    const cell = sighaCells().find((c) => String(c.n) === value);
    // A verb's ṣīgha brings its pronoun as an implied word (core `sighaCellOps`).
    return cell ? sighaCellOps(view, id, cell, newId) : null;
  }
  return attrOp(id, key, value) as Op;
}

/** The op a clear commits: the subclass goes back to its root (the word keeps its type). */
export function clearOp(view: View, id: Id, key: RowKey): Op | null {
  const n = leafOf(view, id);
  if (!n) return null;
  if (key === CLASS_ROW) {
    const root = rootOf(n.wordClass);
    return root && root !== n.wordClass ? setClassOp(id, root) : null;
  }
  if (attributeOf(key)?.cells?.length) return sighaCellOps(view, id, null, newId);
  return attrOp(id, key) as Op;
}
