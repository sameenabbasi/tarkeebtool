import { type Id, type Op, partOf, partsInOrder, type View } from '@tarkeeb/core';
import { nextAround } from '../nav.ts';
import {
  clearOp,
  passWords,
  pickOp,
  type RowKey,
  recorded,
  recordedCount,
  rowKeys,
  rowName,
} from './passModel.ts';

/**
 * The ṣarf pass (docs/HANDOFF-sarf.md §2): a second walk through the sentence that asks each word
 * for its form and goes on by itself. Separate from the labelling flow (`label/labelFlow.ts`),
 * built the same way: a pure reducer over the current view whose effects (ops to commit, the
 * advance timer, the cursor, announcements) are carried out by `passRuntime.ts`. Rule numbers
 * (P1…) refer to the state table in docs/HANDOFF-sarf.md §2c "As built"; sarfPass.test.ts has one
 * test per row.
 *
 * off → START → asking (word w, row r) → PICK / CLEAR / rows / NEXT_WORD / SKIP_WORD → advancing →
 * (timer) asking the next word, or closing → off. The pass never counts toward progress, and a
 * skip is never stored.
 */

export type PassPhase = 'off' | 'asking' | 'advancing' | 'closing';

/** How the card came to its word: popped in (START), glided to it (‹ previous word, a click,
 * nothing else moves), or after the advance (its rows fade in). */
export type Arrival = 'start' | 'glide' | 'advance';

export interface SarfPassState {
  phase: PassPhase;
  /** The word asked (asking), left (advancing) or last shown (closing). */
  partId: Id | null;
  /** The focused row. */
  row: RowKey | null;
  /** The word's rows when last computed: a row that goes is followed by the next one in order. */
  rows: RowKey[];
  /** The words the pass visits, in reading order, when last computed. */
  list: Id[];
  /** Words the pass has been on: the advance goes to the next one it has not. */
  visited: Id[];
  arrival: Arrival;
  /** A pick waiting for its commit: once the document has it, focus goes to the next row. */
  picked: RowKey | null;
  /** The pass went through every word (the hint line says so until it starts again). */
  done: boolean;
}

export const initialPass: SarfPassState = {
  phase: 'off',
  partId: null,
  row: null,
  rows: [],
  list: [],
  visited: [],
  arrival: 'start',
  picked: null,
  done: false,
};

export type PassEvent =
  /** `t`, the toolbar's toggle, ⋯ › Word forms: from the cursor's word. */
  | { type: 'START'; cursor: Id | null }
  /** A chip, a cell or a digit: the value of a row (the chosen one again clears it). */
  | { type: 'PICK'; row: RowKey; value: string }
  /** Delete or Backspace, or the grid's clear: the row's value goes. */
  | { type: 'CLEAR'; row?: RowKey }
  | { type: 'NEXT_ROW' }
  | { type: 'PREV_ROW' }
  /** Focus went to a row by itself (Tab, a click). */
  | { type: 'FOCUS_ROW'; row: RowKey }
  /** Enter on a chosen chip, Next ›. */
  | { type: 'NEXT_WORD' }
  /** Space, Skip: nothing is committed. */
  | { type: 'SKIP_WORD' }
  /** Shift+Enter, PageUp, ‹. */
  | { type: 'PREV_WORD' }
  /** A word clicked or tapped in the diagram. */
  | { type: 'CLICK_PART'; id: Id }
  /** Esc, ×, the toggle, a drag down, the phone's Back. */
  | { type: 'END' }
  /** The advance's timer, or a key typed ahead for the next word. */
  | { type: 'ADVANCE' }
  /** Esc during the advance: only the advance stops. */
  | { type: 'CANCEL_ADVANCE' }
  /** The card or sheet has played its exit. */
  | { type: 'CLOSED' }
  /** The document changed (a pick's commit, the Inspector): the rows are computed again.
   * `committed: false`: the pick was refused, nothing changed. */
  | { type: 'SYNC'; committed?: boolean }
  /** Undo or redo inside the pass: it stays on its word. */
  | { type: 'UNDO' };

export type PassEffect =
  | { kind: 'commit'; op: (v: View) => Op | null }
  | { kind: 'announce'; text: string }
  /** The cursor follows the pass (the diagram scrolls to it; the card anchors there). */
  | { kind: 'select'; id: Id }
  /** Starting the pass closes any open label menu (§2c). */
  | { kind: 'closeMenus' }
  | { kind: 'startAdvance' }
  | { kind: 'cancelAdvance' }
  /** The card or sheet leaves; CLOSED follows once it has. */
  | { kind: 'startClose' }
  /** Focus back on the cursor's tile. */
  | { kind: 'focusTile'; id: Id };

export interface PassResult {
  state: SarfPassState;
  effects: PassEffect[];
}

/** Said when the pass has been through every word. */
export const PASS_DONE = 'Word forms: done.';
/** Said when START finds nothing to ask. */
export const PASS_NONE = 'No word here has a form to record.';

export const passRunning = (s: Pick<SarfPassState, 'phase'>) =>
  s.phase === 'asking' || s.phase === 'advancing';

/** Events that stop a pending advance before they act (P17, as rules 16 and 16b of the label
 * flow): a click, Esc, ×, undo. The advance's own timer and a SYNC (which waits for it) don't; a
 * key typed ahead for the next word finishes the advance first (ADVANCE, as rule 16c). */
const CANCELS = new Set<PassEvent['type']>(['CANCEL_ADVANCE', 'CLICK_PART', 'END', 'UNDO']);

/** "3 of 7": the word's place among the words the pass visits. */
export const placeOf = (list: readonly Id[], id: Id | null) => {
  const i = id ? list.indexOf(id) : -1;
  return { n: i + 1, m: list.length };
};

/** The focused row when arriving, moving, or recovering after an edit removed rows. */
const rowAt = (rows: readonly RowKey[], index: number) => rows.at(index) ?? null;

export function reduce(state: SarfPassState, ev: PassEvent, view: View): PassResult {
  const effects: PassEffect[] = [];
  const say = (text: string) => effects.push({ kind: 'announce', text });
  const done = (next: SarfPassState): PassResult => ({ state: next, effects });
  const list = passWords(view);
  const text = (id: Id) => partOf(view, id)?.text ?? '';
  const order = () => partsInOrder(view).map((p) => p.id);
  const place = (id: Id) => {
    const { n, m } = placeOf(list, id);
    return `${n} of ${m}`;
  };

  let s = state;
  if (s.phase === 'advancing' && CANCELS.has(ev.type)) {
    effects.push({ kind: 'cancelAdvance' });
    s = { ...s, phase: 'asking' };
  }

  /** The next word the pass has not been on: after `from` in reading order, wrapping. `from` may
   * be gone (a split undone, an erase): the walk goes on from where it stood. */
  const successor = (from: Id, visited: readonly Id[]): Id | null => {
    const ok = (k: Id) => list.includes(k) && !visited.includes(k);
    const all = order();
    if (all.includes(from)) return nextAround(all, from, ok);
    return nextAround(s.list.includes(from) ? s.list : all, from, ok);
  };

  /** On word `id`: its first row, the cursor with it. */
  const arrive = (from: SarfPassState, id: Id, arrival: Arrival): SarfPassState => {
    const rows = rowKeys(view, id);
    const row = rowAt(rows, 0);
    effects.push({ kind: 'select', id });
    if (arrival === 'glide') say(`${text(id)}, ${place(id)}. ${rowName(view, id, row)}.`);
    return {
      ...from,
      phase: 'asking',
      partId: id,
      row,
      rows,
      list,
      visited: from.visited.includes(id) ? from.visited : [...from.visited, id],
      arrival,
      picked: null,
    };
  };

  /** Off to the next word after a pause (P11, P12, P8): what was recorded, and what is next. */
  const leave = (from: SarfPassState, why: 'next' | 'skip' | 'none'): SarfPassState => {
    const w = from.partId as Id;
    const next = successor(w, from.visited);
    const then = next ? ` Next: ${text(next)}.` : '';
    if (why === 'next') say(`${text(w)}: ${recordedCount(view, w)} recorded.${then}`);
    else if (why === 'skip') say(`Skipped.${then}`);
    else say(`${text(w)}: no form to record.${then}`);
    effects.push({ kind: 'startAdvance' });
    return { ...from, phase: 'advancing', picked: null, list };
  };

  /** Nothing left (P16, P7): the card goes, focus back on the cursor's tile. */
  const finish = (from: SarfPassState): SarfPassState => {
    say(PASS_DONE);
    if (from.partId && view.doc.nodes[from.partId]) {
      effects.push({ kind: 'focusTile', id: from.partId });
    }
    effects.push({ kind: 'startClose' });
    return { ...from, phase: 'closing', picked: null, done: true, list };
  };

  /** The document changed under the pass (P5–P9, P19): the rows again, from the document. */
  const resync = (from: SarfPassState, picked: RowKey | null): SarfPassState => {
    const w = from.partId as Id;
    if (!view.doc.nodes[w]) {
      // P7: the word is gone: on to the next one with rows, or the end.
      const next = successor(w, from.visited);
      return next ? arrive({ ...from, list }, next, 'glide') : finish(from);
    }
    if (from.phase === 'advancing') return { ...from, list };
    const rows = rowKeys(view, w);
    // P8: its type changed and it has nothing to ask any more: on as after a skip.
    if (!rows.length) return leave({ ...from, list, rows }, 'none');
    if (picked && rows.includes(picked)) {
      // P5, P6: the row after the one just picked (rows the pick brought come right after it).
      const after = rows[rows.indexOf(picked) + 1];
      if (after) return { ...from, list, rows, row: after, picked: null };
      return leave({ ...from, list, rows, row: picked }, 'next');
    }
    // P9: the focused row stays if it is still there, else the next one in the old order.
    const row =
      from.row && rows.includes(from.row)
        ? from.row
        : (from.rows.slice(from.rows.indexOf(from.row ?? '') + 1).find((r) => rows.includes(r)) ??
          rowAt(rows, -1));
    return { ...from, list, rows, row, picked: null };
  };

  switch (ev.type) {
    case 'START': {
      // P1, P2. A pass already running keeps going (the toggle and `t` end it with END).
      if (passRunning(s)) return done(s);
      const all = order();
      const cursor = ev.cursor;
      const start =
        cursor && list.includes(cursor)
          ? cursor
          : cursor && all.includes(cursor)
            ? nextAround(all, cursor, (k) => list.includes(k))
            : (list[0] ?? null);
      if (!start) {
        say(PASS_NONE);
        return done({ ...initialPass });
      }
      const rows = rowKeys(view, start);
      const row = rowAt(rows, 0);
      effects.push({ kind: 'closeMenus' }, { kind: 'select', id: start });
      say(`Word forms: ${text(start)}, ${place(start)}. ${rowName(view, start, row)}.`);
      return done({
        ...initialPass,
        phase: 'asking',
        partId: start,
        row,
        rows,
        list,
        visited: [start],
        arrival: 'start',
      });
    }

    case 'PICK': {
      // P3; P4 when the chosen value is chosen again.
      if (s.phase !== 'asking' || !s.partId) return done(s);
      const id = s.partId;
      const row = ev.row;
      if (recorded(view, id, row) === ev.value) {
        effects.push({ kind: 'commit', op: (v) => clearOp(v, id, row) });
        return done({ ...s, row, picked: null });
      }
      effects.push({ kind: 'commit', op: (v) => pickOp(v, id, row, ev.value) });
      return done({ ...s, row, picked: row });
    }

    case 'CLEAR': {
      // P4: nothing recorded, nothing to clear.
      if (s.phase !== 'asking' || !s.partId) return done(s);
      const id = s.partId;
      const row = ev.row ?? s.row;
      if (!row || recorded(view, id, row) === undefined) return done(s);
      effects.push({ kind: 'commit', op: (v) => clearOp(v, id, row) });
      return done({ ...s, row, picked: null });
    }

    case 'NEXT_ROW':
    case 'PREV_ROW': {
      // P10: no wrap; the footer is a Tab away.
      if (s.phase !== 'asking' || !s.partId) return done(s);
      const rows = rowKeys(view, s.partId);
      const i = Math.max(0, rows.indexOf(s.row ?? ''));
      const j = ev.type === 'NEXT_ROW' ? Math.min(rows.length - 1, i + 1) : Math.max(0, i - 1);
      return done({ ...s, rows, row: rowAt(rows, j) });
    }

    case 'FOCUS_ROW': {
      if (s.phase !== 'asking' || !s.partId) return done(s);
      return done(rowKeys(view, s.partId).includes(ev.row) ? { ...s, row: ev.row } : s);
    }

    case 'NEXT_WORD':
    case 'SKIP_WORD':
      // P11, P12.
      if (s.phase !== 'asking' || !s.partId) return done(s);
      return done(leave(s, ev.type === 'NEXT_WORD' ? 'next' : 'skip'));

    case 'PREV_WORD': {
      // P13: the previous word with rows, wrapping; no animation but the glide.
      if (s.phase !== 'asking' || !s.partId) return done(s);
      const prev = nextAround(order(), s.partId, (k) => list.includes(k), -1);
      return done(prev ? arrive(s, prev, 'glide') : s);
    }

    case 'CLICK_PART': {
      // P14 (an advance was cancelled above).
      if (!passRunning(s) || !s.partId || ev.id === s.partId) return done(s);
      if (!list.includes(ev.id)) {
        // P14b: a particle, a built noun, an implied word or an untyped part: the pass stays.
        if (view.doc.nodes[ev.id]) say(`${text(ev.id)}: no form to record.`);
        return done(s);
      }
      return done(arrive(s, ev.id, 'glide'));
    }

    case 'ADVANCE': {
      // P15 (the next word the pass has not been on), P16 (none left).
      if (s.phase !== 'advancing' || !s.partId) return done(s);
      const next = successor(s.partId, s.visited);
      return done(next ? arrive(s, next, 'advance') : finish(s));
    }

    case 'CANCEL_ADVANCE':
      // P17: already back to asking above; nothing else changes.
      return done(s);

    case 'END': {
      // P18 (an advance was cancelled above).
      if (!passRunning(s)) return done(s);
      if (s.partId && view.doc.nodes[s.partId]) effects.push({ kind: 'focusTile', id: s.partId });
      effects.push({ kind: 'startClose' });
      return done({ ...s, phase: 'closing', picked: null });
    }

    case 'CLOSED':
      // P20.
      return done(s.phase === 'closing' ? { ...initialPass, done: s.done } : s);

    case 'SYNC':
      // P5–P9: after every change of the document.
      if (!passRunning(s) || !s.partId) return done(s);
      return done(resync(s, ev.committed === false ? null : s.picked));

    case 'UNDO':
      // P19: the advance stopped above; the pass stays on its word, its rows computed again.
      if (!passRunning(s) || !s.partId) return done(s);
      return done(resync(s, null));
  }
}
