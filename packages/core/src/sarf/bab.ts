/**
 * Verb forms (الأبواب, patterns.yaml): the six simple forms keyed by their vowel pair and the
 * enhanced forms II–X, and the course's tables of each form's model verb. A table is built only
 * on the form's own model verb as the slides give it (نَصَرَ يَنْصُرُ for (ن); فَعَّلَ يُفَعِّلُ for
 * II), never on the learner's word: it is a reference table, not an analysis (SPEC §1).
 */

import { abwab, babOf, labelOf, type Paradigm, registry } from '../registry/index.ts';

export { abwab, babOf };

/**
 * A form's label. `course`: the course's own name, the letter for a simple form ("(ن)") and the
 * numeral for an enhanced one ("(IV)"); a school id (school/tarkib: «باب نصر»): its tagged label;
 * otherwise the model verb («نَصَرَ يَنْصُرُ»).
 */
export function babLabel(id: string, prefer?: 'course' | string): string {
  const b = babOf(id);
  if (!b) return id;
  if (prefer === 'course') return b.letter ? `(${b.letter})` : b.numeral ? `(${b.numeral})` : b.ar;
  return labelOf(b, prefer);
}

/** The marks the course writes on a letter: tanwīn, the short vowels, shadda, sukūn. */
const MARK = /[\u064B-\u0652]/;
const SHADDA = '\u0651';
const SUKUN = '\u0652';
const FATHA = '\u064E';

/** The word split at its last letter: what comes before, the letter, and the letter's marks. */
function lastLetter(word: string): { head: string; letter: string; marks: string } {
  const chars = [...word.normalize('NFD')];
  let i = chars.length - 1;
  while (i > 0 && MARK.test(chars[i] as string)) i--;
  return {
    head: chars.slice(0, i).join(''),
    letter: chars[i] as string, // conjugateForms requires a nonempty base
    marks: chars.slice(i + 1).join(''),
  };
}

/**
 * Joins a form's base and a cell's ending: the base's last vowel goes, a shadda stays
 * (اِفْعَلَّ + ـُوْا → اِفْعَلُّوْا), and a doubled last letter comes apart before an ending that
 * silences it (اِفْعَلَّ + ـْتُ → اِفْعَلَلْتُ), as the books write it.
 */
function join(base: string, ending: string): string {
  const { head, letter, marks } = lastLetter(base);
  const doubled = marks.includes(SHADDA);
  const tail = ending.normalize('NFD');
  if (doubled && tail.startsWith(SUKUN))
    return `${head}${letter}${FATHA}${letter}${tail}`.normalize('NFC');
  return `${head}${letter}${doubled ? SHADDA : ''}${tail}`.normalize('NFC');
}

/** Replaces the present's prefix letter (ي) and keeps its vowel: يَنْصُرُ → تَنْصُرُ. */
const withPrefix = (present: string, letter: string) => letter + [...present].slice(1).join('');

export interface Conjugated {
  /** The cell's course number (attr/sigha `cells`). */
  n: number;
  form: string;
}

/** The bases a table can be built on: a form's past, present, passives and command. */
export type ParadigmBases = Partial<Record<Paradigm['base'], string>>;

/**
 * A table's forms from the bases it is built on, in cell order. `babId` drops the cells a table
 * marks `verify` for that form (Form IX before an ending that silences its doubled letter).
 */
export function conjugateForms(bases: ParadigmBases, p: Paradigm, babId?: string): Conjugated[] {
  const base = bases[p.base];
  if (!base) return [];
  const unchecked = !!babId && !!p.verify_for?.includes(babId);
  return p.cells.flatMap((c) => {
    if (unchecked && c.verify) return [];
    const from = c.prefix ? withPrefix(base, c.prefix) : base;
    return [{ n: c.n, form: `${c.before ?? ''}${join(from, c.ending ?? '')}`.normalize('NFC') }];
  });
}

/** A course table on a verb form's own model verb; empty when the form has no base for it. */
export function conjugate(babId: string, paradigmId: string): Conjugated[] {
  const b = babOf(babId);
  const p = paradigmOf(paradigmId);
  return b && p ? conjugateForms(b, p, b.id) : [];
}

/** The course's tables (patterns.yaml `paradigms`), in order. */
export const paradigms = () => registry.paradigms;
export const paradigmOf = (id: string) => registry.paradigms.find((x) => x.id === id);
