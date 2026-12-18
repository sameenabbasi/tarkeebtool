import {
  type AttrMap,
  attributeOf,
  cellOf,
  findValue,
  numberSigha,
  type SighaCell,
  sighaCells,
} from '@tarkeeb/core';
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { DIGIT_WAIT } from '../../ui/motion.ts';
import styles from './SighaGrid.module.css';

/**
 * The ṣīgha grid (docs/HANDOFF-sarf.md §3): the course's fourteen conjugations as its tables lay
 * them out (persons down, Singular · Dual (2) · Plural (3+) across, right to left). Choosing a
 * cell records person, gender and number in one step (the caller turns `onPick` into core's
 * `cellOps`); the grid never chooses for the learner: focus moves, only a click, a tap, Enter,
 * Space or a digit chooses. Shared by the Inspector's «الصرف» section and the ṣarf pass, so it
 * holds no editor state: what is recorded comes in as `value`, what is chosen goes out.
 *
 * Keys (the ARIA layout grid, one Tab stop): ← → in reading order (RTL), ↑ ↓ between persons,
 * Home End to a row's ends, Enter or Space chooses, Delete (or Backspace) clears, digits choose
 * by course number (#1–#9 at once; #10–#14 as `1` then `0`–`4`).
 */
export interface SighaGridProps {
  /** The recorded cell's course number (core `cellOf(attrs)?.n`); none: nothing is chosen. */
  value?: number;
  /** Cells the word cannot take (core `absentCells(cls)`); all fourteen: a read-only grid. */
  disabled?: readonly number[];
  /** A cell was chosen (never the one already chosen: that clears). */
  onPick: (n: number) => void;
  /** The choice was cleared (Delete, or the chosen cell chosen again). */
  onClear: () => void;
  /** The grid's accessible name (the row's or the field's). */
  label: string;
  /** The phone's sizes: the cells share the sheet's width. */
  compact?: boolean;
  /** A line under the grid, e.g. `partialNote(attrs)` for a partial record. */
  note?: string;
}

interface Placed {
  cell: SighaCell;
  /** First column (0 = Singular). */
  col: number;
  span: number;
}

/** A place in the grid: row (person) and column (number). */
interface Place {
  r: number;
  c: number;
}

interface Row {
  key: string;
  /** "3rd person, Masculine" (the header's accessible text). */
  full: string;
  /** "3rd M" (what the header shows). */
  short: string;
  cells: Placed[];
}

const numberValue = (id: string) => findValue(attributeOf('attr/number')?.values, id);
const personValue = (id: string) => findValue(attributeOf('attr/person')?.values, id);
const genderValue = (id: string) => findValue(attributeOf('attr/gender')?.values, id);

/**
 * Rows and columns from the registry's cells (attr/sigha `cells`): a row per person and gender, a
 * column per word-form number. A column a row lacks (the first person's dual) is taken by the
 * row's next cell, so #14 "We" spans Dual (2) and Plural (3+).
 */
export function gridLayout(cells: readonly SighaCell[] = sighaCells()) {
  const colKeys: string[] = [];
  const colLabels: string[] = [];
  for (const c of cells) {
    const k = numberSigha(c.number) ?? c.number;
    if (!colKeys.includes(k)) {
      colKeys.push(k);
      colLabels.push(numberValue(c.number)?.en ?? k);
    }
  }
  const rows: Row[] = [];
  for (const c of cells) {
    const key = `${c.person}|${c.gender ?? ''}`;
    let row = rows.find((r) => r.key === key);
    if (!row) {
      const person = personValue(c.person)?.en ?? c.person;
      const gender = c.gender ? (genderValue(c.gender)?.en ?? c.gender) : undefined;
      row = {
        key,
        full: gender ? `${person}, ${gender}` : person,
        short: `${person.split(' ')[0]}${gender ? ` ${gender[0]}` : ''}`,
        cells: [],
      };
      rows.push(row);
    }
    row.cells.push({ cell: c, col: colKeys.indexOf(numberSigha(c.number) ?? c.number), span: 1 });
  }
  // A missing column goes to the next cell in reading order (or, at the row's end, the last).
  for (const row of rows) {
    row.cells.sort((a, b) => a.col - b.col);
    const placed: Placed[] = [];
    let col = 0;
    for (const [i, p] of row.cells.entries()) {
      const last = i === row.cells.length - 1;
      placed.push({ ...p, col, span: (last ? colKeys.length : p.col + 1) - col });
      col = last ? colKeys.length : p.col + 1;
    }
    row.cells = placed;
  }
  return { cols: colLabels, rows };
}

/**
 * The note under the grid for a partial record ("Recorded: 3rd person, plural (3+); the gender is
 * not."): what is recorded of person, gender and number while no cell is whole. Undefined when a
 * cell is recorded, or nothing is.
 */
export function partialNote(attrs: AttrMap | undefined): string | undefined {
  if (cellOf(attrs)) return undefined;
  const str = (k: string) => {
    const v = attrs?.[k];
    return typeof v === 'string' ? v : undefined;
  };
  const person = str('attr/person');
  const gender = str('attr/gender');
  const number = str('attr/number');
  const have = [
    person && (personValue(person)?.en ?? person),
    gender && (genderValue(gender)?.en ?? gender),
    number && (numberValue(number)?.en ?? number),
  ].filter((x): x is string => !!x);
  if (!have.length) return undefined;
  const missing = [
    !person && 'person',
    !gender && person !== 'mutakallim' && 'gender',
    !number && 'number',
  ].filter((x): x is string => !!x);
  const said = have.map((x, i) => (i === 0 ? x : x.toLowerCase())).join(', ');
  if (!missing.length) return `Recorded: ${said}.`;
  return `Recorded: ${said}; the ${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} not.`;
}

/** A digit key, by its place on the keyboard (an Arabic layout types ١ on the same key). */
function digitOf(e: KeyboardEvent): number | undefined {
  const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
  if (m) return Number(m[1]);
  return /^\d$/.test(e.key) ? Number(e.key) : undefined;
}

export function SighaGrid({
  value,
  disabled = [],
  onPick,
  onClear,
  label,
  compact,
  note,
}: SighaGridProps) {
  const { cols, rows } = useMemo(() => gridLayout(), []);
  const noteId = useId();
  const off = useMemo(() => new Set(disabled), [disabled]);
  const enabled = (n: number | undefined) => n !== undefined && !off.has(n);
  /** cellAt[row][col]: the course number of the cell covering that place. */
  const cellAt = useMemo(
    () =>
      rows.map((r) =>
        Array.from(
          { length: cols.length },
          (_, c) => r.cells.find((p) => c >= p.col && c < p.col + p.span)?.cell.n,
        ),
      ),
    [rows, cols.length],
  );
  const placeOf = (n: number): Place | undefined => {
    for (const [r, row] of cellAt.entries()) {
      const c = row.indexOf(n);
      if (c >= 0) return { r, c };
    }
    return undefined;
  };
  /** Where the Tab stop rests: the chosen cell, else the first one that can be chosen. */
  const home = (): Place | undefined => {
    if (enabled(value) && value !== undefined) return placeOf(value);
    for (const [r, row] of cellAt.entries())
      for (const [c, n] of row.entries()) if (enabled(n)) return { r, c };
    return undefined;
  };
  const [at, setAt] = useState(home);
  const table = useRef<HTMLTableElement>(null);
  const cells = useRef(new Map<number, HTMLElement>());
  const inside = () => !!table.current?.contains(document.activeElement);
  // Undo, or another word: the Tab stop follows the record while focus is elsewhere.
  const disabledKey = disabled.join(',');
  // biome-ignore lint/correctness/useExhaustiveDependencies: `home` reads value and disabled, named here.
  useEffect(() => {
    if (!inside()) setAt(home());
  }, [value, disabledKey]);

  const focusAt = (p: Place | undefined) => {
    const n = p && cellAt[p.r]?.[p.c];
    if (!p || n === undefined) return;
    cells.current.get(n)?.focus();
    // onFocus may have picked the start of a spanning cell. Keep the column we came from.
    setAt(p);
  };
  const choose = (n: number | undefined) => {
    if (n === undefined || !enabled(n) || !cells.current.has(n)) return;
    if (n === value) onClear();
    else onPick(n);
  };

  // `1` waits a moment for a second digit (#10–#14); then, or on any other key, it is #1.
  const one = useRef<number | null>(null);
  const settleOne = (pick: boolean) => {
    if (one.current === null) return;
    window.clearTimeout(one.current);
    one.current = null;
    if (pick) choose(1);
  };
  useEffect(
    () => () => {
      if (one.current !== null) window.clearTimeout(one.current);
    },
    [],
  );

  const step = (from: Place, dr: number, dc: number) => {
    const here = cellAt[from.r]?.[from.c];
    let { r, c } = from;
    for (;;) {
      r += dr;
      c += dc;
      const n = cellAt[r]?.[c];
      if (r < 0 || r >= rows.length || c < 0 || c >= cols.length) return;
      if (n !== here && enabled(n)) return focusAt({ r, c });
    }
  };
  const rowEnd = (from: Place, end: boolean) => {
    const order = [...cols.keys()];
    if (end) order.reverse();
    const c = order.find((i) => enabled(cellAt[from.r]?.[i]));
    if (c !== undefined) focusAt({ r: from.r, c });
  };

  const onKey = (e: KeyboardEvent<HTMLElement>, n: number, origin: Place) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    // Where the key was pressed: the focused cell (keeping the column inside a wide one).
    const from = at && cellAt[at.r]?.[at.c] === n ? at : origin;
    const d = digitOf(e);
    if (one.current !== null) {
      if (d !== undefined && d <= 4 && enabled(10 + d)) {
        e.preventDefault();
        settleOne(false);
        focusAt(placeOf(10 + d));
        choose(10 + d);
        return;
      }
      settleOne(true);
    }
    if (d !== undefined) {
      e.preventDefault();
      const more = [10, 11, 12, 13, 14].some((n) => enabled(n));
      if (d === 1 && more) {
        if (enabled(1)) focusAt(placeOf(1));
        one.current = window.setTimeout(() => {
          one.current = null;
          choose(1);
        }, DIGIT_WAIT);
        return;
      }
      if (enabled(d)) {
        focusAt(placeOf(d));
        choose(d);
      }
      return;
    }
    switch (e.key) {
      // Right to left: ← goes on in reading order (Singular → Dual → Plural).
      case 'ArrowLeft':
        step(from, 0, 1);
        break;
      case 'ArrowRight':
        step(from, 0, -1);
        break;
      case 'ArrowDown':
        step(from, 1, 0);
        break;
      case 'ArrowUp':
        step(from, -1, 0);
        break;
      case 'Home':
        rowEnd(from, false);
        break;
      case 'End':
        rowEnd(from, true);
        break;
      case 'Enter':
      case ' ':
        choose(n);
        break;
      case 'Delete':
      case 'Backspace':
        if (value !== undefined) onClear();
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  const stop = at ? cellAt[at.r]?.[at.c] : undefined;
  return (
    <div className={`${styles.wrap} ${compact ? styles.compact : ''}`}>
      <table
        ref={table}
        // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: the ARIA layout grid (APG) on a table: its headers and the wide #14 keep their layout and their association with the cells.
        role="grid"
        dir="rtl"
        aria-label={label}
        aria-describedby={note ? noteId : undefined}
        className={styles.grid}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) settleOne(true);
        }}
      >
        <thead>
          <tr>
            <th scope="col" className={styles.corner}>
              <span className="visually-hidden">Person</span>
            </th>
            {cols.map((c) => (
              <th key={c} scope="col" className={styles.colHead}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={row.key}>
              <th scope="row" className={styles.rowHead}>
                <span aria-hidden="true">{row.short}</span>
                <span className="visually-hidden">{row.full}</span>
              </th>
              {row.cells.map(({ cell, span, col }) => {
                const n = cell.n;
                const chosen = n === value;
                const dis = off.has(n);
                return (
                  <td
                    key={n}
                    ref={(el) => {
                      if (el) cells.current.set(n, el);
                      else cells.current.delete(n);
                    }}
                    // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: a cell of the layout grid above (one Tab stop, roving tabindex).
                    role="gridcell"
                    colSpan={span > 1 ? span : undefined}
                    aria-selected={chosen}
                    aria-disabled={dis || undefined}
                    aria-label={`#${n}, ${cell.en}, ${cell.pronoun}`}
                    tabIndex={n === stop ? 0 : -1}
                    data-n={n}
                    className={`${styles.cell} m-state`}
                    onKeyDown={(e) => onKey(e, n, { r, c: col })}
                    onFocus={() => {
                      // Tab back in, or a click: rest here (keeping the column inside a wide cell).
                      if (at?.r !== r || cellAt[r]?.[at.c] !== n) setAt({ r, c: col });
                    }}
                    onClick={() => {
                      if (dis) return;
                      settleOne(false);
                      focusAt({ r, c: col });
                      choose(n);
                    }}
                  >
                    <span aria-hidden="true" className={styles.body}>
                      <span className={styles.num}>#{n}</span>
                      <span lang="ar" className={styles.pronoun}>
                        {cell.pronoun}
                      </span>
                      <span className={styles.en}>{cell.en}</span>
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {note && (
        <p id={noteId} className={styles.note}>
          {note}
        </p>
      )}
    </div>
  );
}
