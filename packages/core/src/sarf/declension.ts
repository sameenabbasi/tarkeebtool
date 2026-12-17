/**
 * Declension classes (declensions.yaml): which sign a declinable word takes in each state, from
 * the facts the learner recorded on it. A lookup in the particles.yaml manner: it never
 * classifies a word, and it is silent where a fact is missing (spec §14, "unknown is not wrong").
 * The iʿrāb words «لأنه …» from it; advisories check a recorded sign against it; with
 * Suggestions on, the Inspector offers its sign.
 */

import { evaluate } from '../advise/compat.ts';
import type { Id, Node } from '../model/doc.ts';
import type { View } from '../model/view.ts';
import {
  classAncestry,
  classOf,
  type Declension,
  declOf,
  type Estimate,
  registry,
} from '../registry/index.ts';
import { cellOf } from './sigha.ts';

export type State = 'rafa' | 'nasb' | 'jarr' | 'jazm';

/** The original sign of a state (علامات الأصول): damma, fatha, kasra, sukun. */
export const originalSign = (state: State): string | undefined =>
  registry.declensionOriginal[state];

/** Is `sign` a substitute (علامة فرعية) in `state`? Then the iʿrāb says why. */
export const isSubstitute = (state: State, sign: string) => {
  const o = originalSign(state);
  return !!o && sign !== o;
};

/** A row's signs, through `like` (an attached class takes another class's signs). */
export function signsOf(d: Declension): {
  signs: NonNullable<Declension['signs']>;
  also?: Declension['also'];
} {
  if (d.signs) return { signs: d.signs, also: d.also };
  const base = d.like ? declOf(d.like) : undefined;
  return base ? signsOf(base) : { signs: {} };
}

const str = (n: Node, key: string) => {
  const v = n.attrs?.[key];
  return typeof v === 'string' ? v : undefined;
};

/**
 * Is the word settled as built? Built words have no declension: marked so, in a mahall, built on
 * something, or of a class that always is (the iʿrāb's own rule, irab.ts `declension`).
 */
export function isBuilt(n: Node): boolean {
  if (n.kind !== 'leaf' && n.kind !== 'implicit') return true;
  if (str(n, 'attr/irab_status') === 'mabni' || str(n, 'attr/inflection_kind') === 'mahalli')
    return true;
  if (str(n, 'attr/bina_marker')) return true;
  if (str(n, 'attr/irab_status') === 'murab') return false;
  return classAncestry(n.wordClass).some((c) => classOf(c)?.mabni);
}

export interface DeclensionHit {
  decl: Declension;
  /**
   * False when a more specific row was left unknown and would give a different sign (in
   * `state`, or in any state when none is asked): the answer may be wrong, so checks stay silent.
   */
  certain: boolean;
}

type Truth = boolean | 'skip';

/** The word's declension class, first row that holds; undefined for a built word or none. */
export function declensionOf(view: View, id: Id, state?: State): DeclensionHit | undefined {
  const n = view.doc.nodes[id];
  if (!n || isBuilt(n)) return undefined;
  const ctx = { view, filler: n, parentId: view.parentOf.get(id)?.parent.id };
  const unknown: Declension[] = [];
  for (const d of registry.declensions) {
    let t: Truth = d.when ? evaluate(d.when, ctx) : true;
    if (t !== false && d.cells) {
      const cell = cellOf(n.attrs);
      t = !cell ? 'skip' : d.cells.includes(cell.n) ? t : false;
    }
    if (t === 'skip' && d.closed) t = false;
    if (t === true) {
      const differs = (u: Declension) =>
        state
          ? signsOf(u).signs[state] !== signsOf(d).signs[state]
          : JSON.stringify(signsOf(u).signs) !== JSON.stringify(signsOf(d).signs);
      return { decl: d, certain: !unknown.some(differs) };
    }
    if (t === 'skip') unknown.push(d);
  }
  return undefined;
}

/** Do the word's recorded facts rule out this class (its condition, or its ṣīgha cells)? */
export function ruledOut(view: View, id: Id, d: Declension): boolean {
  const n = view.doc.nodes[id];
  if (!n) return true;
  const ctx = { view, filler: n, parentId: view.parentOf.get(id)?.parent.id };
  if (d.when && evaluate(d.when, ctx) === false) return true;
  if (d.cells) {
    const cell = cellOf(n.attrs);
    if (cell && !d.cells.includes(cell.n)) return true;
  }
  return false;
}

/** The sign a class takes in a state, and the others it allows; undefined if it has none there. */
export function expectedSign(
  d: Declension,
  state: State,
): { sign: string; also: string[] } | undefined {
  const { signs, also } = signsOf(d);
  const sign = signs[state];
  return sign ? { sign, also: also?.[state] ?? [] } : undefined;
}

/** Does a class allow `sign` in `state`? Undefined when it says nothing for that state. */
export function allowsSign(d: Declension, state: State, sign: string): boolean | undefined {
  const e = expectedSign(d, state);
  return e ? e.sign === sign || e.also.includes(sign) : undefined;
}

/**
 * When the vowel is hidden (declensions.yaml `estimates`): by the word's ending, or by a
 * recorded reason (the ياء المتكلم row).
 */
export function estimateFor(
  key: { ending?: string; reason?: string },
  state: State,
): (Estimate & { hidden: boolean }) | undefined {
  const row =
    (key.ending ? registry.estimates.find((e) => e.ending === key.ending) : undefined) ??
    (key.reason ? registry.estimates.find((e) => !e.ending && e.reason === key.reason) : undefined);
  return row ? { ...row, hidden: row.muqaddar.includes(state) } : undefined;
}

export interface SignSuggestion {
  sign: string;
  /** For a hidden vowel: estimated, why, and the usual place. */
  kind?: 'muqaddar';
  reason?: string;
  place?: string;
}

/**
 * The sign the recorded facts lead to, for a word whose state is recorded and whose declension
 * is certain. A suggestion (spec §10.2): offered behind the Suggestions switch, never applied.
 */
export function signSuggestion(view: View, id: Id): SignSuggestion | undefined {
  const n = view.doc.nodes[id];
  if (!n) return undefined;
  const state = str(n, 'attr/inflection_state') as State | undefined;
  if (!state) return undefined;
  const hit = declensionOf(view, id, state);
  if (!hit?.certain) return undefined;
  const e = expectedSign(hit.decl, state);
  if (!e) return undefined;
  const est = estimateFor({ ending: str(n, 'attr/ending') }, state);
  return est?.hidden
    ? { sign: e.sign, kind: 'muqaddar', reason: est.reason, place: est.places[0] }
    : { sign: e.sign };
}
