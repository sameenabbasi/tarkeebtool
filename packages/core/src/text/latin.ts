/**
 * Latin-keyboard search (docs/latin-search.md). A query typed in Latin letters is also read as
 * Arabic, by an ejtaal-style scheme (b → ب, 3 → ع, sh → ش, D → ض …), and matched against Arabic
 * text: one more way to match, beside the query's own spelling, which every caller still matches
 * as it always did. This file is the one place the scheme lives. Pure: no React, DOM or Node.
 *
 * How a query is read:
 *  - Each key of the scheme types one Arabic letter. d/D, z/Z, s/S, t/T and h/H differ by case;
 *    every other letter ignores it. th kh dh gh sh are one letter each, but may also be two
 *    (ت+ه …): both are tried. `sH` is never a digraph (the shift says ح).
 *  - A label's letters are matched forgivingly, so a key finds what the scheme has no key for:
 *    a finds ا (أ إ آ ٱ are folded into it), the hamza carriers ء ؤ ئ and ى; t and h find ة;
 *    w finds ؤ; y finds ئ and ى. Tashkeel and tatweel are ignored, and a doubled letter counts once
 *    (shadda is unwritten), except that a doubled key of several letters (aa, yy, ww) may be two of
 *    them side by side: the ا and ئ of نائب, the ا and ء of جزاء.
 *  - i, o and u are not keys. At the start of a word they are a hamza-alif (ibn → ابن); elsewhere
 *    they are a short vowel, which Arabic leaves unwritten, or a long و/ي, or the hamza that sits on
 *    it (ئ, ؤ): they find any of those or nothing (nur → نور and نر, naib → نائب). A word-final `a`
 *    may likewise be left out, being as often a short vowel as a written ا (huwa → هو, anta → أنت).
 *    That second reading may be a whole label freely; but, being optional, it is no evidence for the
 *    floors below (`ila` is not ال with a spare a), and the first reading, with the a written, is
 *    kept, so nothing that matched stops matching.
 *  - Anything else that is not a separator (c, p, the digits but 3 and 7, accented letters) means
 *    this is not a transliteration: no reading. A query with no Latin letter has none either.
 *
 * How it matches: the same ladder as the registry's search, exact > prefix > word-prefix >
 * substring > close, but a short reading is held to the stricter tiers (it carries less evidence):
 * one or two letters may only match a whole label, three may reach the start of a label or word,
 * four may match anywhere. Close forgives vowels: the consonants of a reading (three or more) must
 * open the label in order, with ا و ي and hamza carriers free between them, and inside a split
 * digraph or a doubled consonant (mf3l → مفعول, kataba → كتب, dh in أداة, ll in الأول).
 */

import { stripMarks } from './arabic.ts';

// ---------------------------------------------------------------- the scheme

/**
 * One row per key of the scheme: its keys, the Arabic letter it types, and the letters of a label
 * it finds (the typed letter alone, unless given). Case-insensitive keys list both cases.
 */
const SCHEME: readonly (readonly [keys: string, typed: string, finds?: string])[] = [
  ['aA', 'ا', 'اءؤئى'],
  ['bB', 'ب'],
  ['t', 'ت', 'تة'],
  ['T', 'ط'],
  ['vV', 'ث'],
  ['jJ', 'ج'],
  ['7H', 'ح'],
  ['xX', 'خ'],
  ['d', 'د'],
  ['D', 'ض'],
  ['*', 'ذ'],
  ['rR', 'ر'],
  ['z', 'ز'],
  ['Z', 'ظ'],
  ['s', 'س'],
  ['S', 'ص'],
  ['$', 'ش'],
  ['eE3', 'ع'],
  ['gG', 'غ'],
  ['fF', 'ف'],
  ['qQ', 'ق'],
  ['kK', 'ك'],
  ['lL', 'ل'],
  ['mM', 'م'],
  ['nN', 'ن'],
  ['h', 'ه', 'هة'],
  ['wW', 'و', 'وؤ'],
  ['yY', 'ي', 'يئى'],
];

/**
 * The emphatic letter of each case pair, by its lowercase key. Case is strict for the exact tiers,
 * but most learners type in lower case and spell موصوف `mawsoof`, not `mawSoof`: so in the close
 * tier only, a lowercase d z s t h also finds its capital's letter. The right case still ranks
 * above it (a close match is the lowest tier), and a capital never finds the plain letter.
 */
const EMPHATIC: Readonly<Record<string, string>> = { d: 'ض', z: 'ظ', s: 'ص', t: 'ط', h: 'ح' };

/** The digraphs, by their first letter: th kh dh gh sh. The second is always h. */
const DIGRAPH: Readonly<Record<string, string>> = { t: 'ث', k: 'خ', d: 'ذ', g: 'غ', s: 'ش' };

const KEYS = new Map<string, readonly [typed: string, finds: string]>();
for (const [keys, typed, finds = typed] of SCHEME)
  for (const k of keys) KEYS.set(k, [typed, finds]);

/**
 * The digits that are keys of the scheme (3 → ع, 7 → ح). A search field that gives digits another
 * job (a menu that picks option N) must let these through once the learner is typing.
 */
export const LATIN_DIGITS: ReadonlySet<string> = new Set(
  [...KEYS.keys()].filter((k) => /\d/.test(k)),
);

// ---------------------------------------------------------------- reading a query

/**
 * One typed letter. `letter`: required, in both passes. `a`: the scheme's ا, required in the exact
 * passes and free in the close one. `init`: i, o or u opening a word, a hamza-alif. `opt`: i, o or u
 * inside a word, a vowel that may or may not be written.
 */
interface Atom {
  kind: 'letter' | 'a' | 'init' | 'opt';
  /** The letters of a label it finds (one of them). */
  set: string;
  /** A lowercase d z s t h: its emphatic letter, found only in the close tier (`EMPHATIC`). */
  loose?: string;
  /** The letter the reading shows (none for a vowel that may be unwritten). */
  ar: string;
  /** A digraph (th, sh …): it finds this one letter, or else `set` then `follow`, two keys in a row. */
  one?: string;
  follow?: string;
  /** A doubled key whose class holds several letters (aa, yy): it finds one letter of it, or two. */
  twice?: boolean;
}

const same = (a: Atom, b: Atom) =>
  a.kind === b.kind && a.set === b.set && a.one === b.one && a.follow === b.follow;

const keyAtom = (ch: string): Atom => {
  const [typed, finds] = KEYS.get(ch) as readonly [string, string];
  const loose = EMPHATIC[ch];
  return {
    kind: ch === 'a' || ch === 'A' ? 'a' : 'letter',
    set: finds,
    ar: typed,
    ...(loose ? { loose } : {}),
  };
};

/** th, Sh, KH … : the digraph's letter, or the two keys typed one after the other. */
function digraphAtom(first: string, second: string): Atom {
  const one = DIGRAPH[first.toLowerCase()] as string;
  return { kind: 'letter', set: keyAtom(first).set, follow: keyAtom(second).set, one, ar: one };
}

/**
 * A vowel key: a hamza-alif opening a word, else a letter that may be left out, or written as the
 * long vowel (ي, و) or as the hamza that sits on it (ئ, ؤ): `naib` is نائب and `sual` is سؤال.
 */
const vowelAtom = (ch: string, opens: boolean): Atom =>
  opens
    ? { kind: 'init', set: 'اءؤئى', ar: 'ا' }
    : { kind: 'opt', set: /[iI]/.test(ch) ? 'يئ' : 'وؤ', ar: '' };

/** A letter typed in Arabic (a mixed query): as the registry's Arabic fold sees it, so ة finds ه. */
function arabicAtom(ch: string): Atom {
  const set =
    ch === 'ة' || ch === 'ه'
      ? 'هة'
      : ch === 'ى' || ch === 'ي'
        ? 'يى'
        : ch === 'ؤ'
          ? 'ؤو'
          : ch === 'ئ'
            ? 'ئي'
            : 'أإآٱ'.includes(ch)
              ? 'ا'
              : ch;
  return { kind: 'letter', set, ar: ch };
}

const ARABIC_LETTER = /[ء-غف-يٱ]/;
/** Marks inside a word that are not letters: harakat, tatweel, and the apostrophes of ʿayn and hamza. */
const SKIPPED = /[\p{M}ـ'’‘ʿʾ`]/u;
/** What ends a word: spaces, punctuation and symbols (`$` and `*` are keys and are tried first). */
const BREAK = /[\s\p{P}\p{S}]/u;
const MAX_QUERY = 64;
const MAX_ATOMS = 40;

/** The query as words of atoms, or null when it is not a transliteration (see the file header). */
function read(query: string): Atom[][] | null {
  if (query.length > MAX_QUERY) return null;
  const chars = [...query.normalize('NFC')];
  const words: Atom[][] = [[]];
  let latin = false;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i] as string;
    const word = words[words.length - 1] as Atom[];
    const lower = ch.toLowerCase();
    if (/[a-z]/i.test(ch)) {
      latin = true;
      const next = chars[i + 1];
      // A digraph unless the shift says otherwise: sh Sh SH, never sH.
      if (lower in DIGRAPH && (next === 'h' || (next === 'H' && ch !== lower))) {
        word.push(digraphAtom(ch, next));
        i++;
      } else if (KEYS.has(ch)) word.push(keyAtom(ch));
      else if ('iou'.includes(lower)) word.push(vowelAtom(ch, word.length === 0));
      else return null; // c, p: not in the scheme
    } else if (KEYS.has(ch)) word.push(keyAtom(ch));
    else if (ARABIC_LETTER.test(ch)) word.push(arabicAtom(ch));
    else if (SKIPPED.test(ch)) continue;
    else if (BREAK.test(ch)) {
      if (word.length) words.push([]);
    } else return null; // another digit, an accented letter …
  }
  const out = words.filter((w) => w.length);
  return latin && out.length ? out : null;
}

/**
 * A doubled key counts once (shadda is not written), in the query as in a label, per word. It is
 * marked `twice`, because it may also be two letters: of a class of several (aa, yy) the ا and ء of
 * جزاء or the ا and ئ of نائب, side by side; and in a close match, any letter again after the
 * vowels left out between (`ll` for الأول).
 */
function once(atoms: readonly Atom[]): Atom[] {
  const out: Atom[] = [];
  for (const a of atoms) {
    const last = out[out.length - 1];
    if (!last || !same(last, a)) out.push(a);
    else if (a.follow === undefined) out[out.length - 1] = { ...last, twice: true };
  }
  return out;
}

// ---------------------------------------------------------------- reading a label

/** A label's letters as matching sees them: its words, and the words from each word on. */
interface Label {
  /** The words, joined: what exact, prefix and close match. */
  tight: string;
  words: string[];
  /** What is left from the second word on, from each word: the word-prefix tier starts there. */
  rest: string[];
}

const doubled = /(\p{L})\1+/gu;
const LABELS = new Map<string, Label>();
const LABELS_MAX = 4000;
const MAX_LABEL = 300;

function labelOf(whole: string): Label {
  // Only the first MAX_LABEL letters count, so only they are kept: a long text is not held in memory.
  const text = whole.length > MAX_LABEL ? whole.slice(0, MAX_LABEL) : whole;
  let k = LABELS.get(text);
  if (!k) {
    const words = stripMarks(text)
      .replace(/ـ/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
    // A doubled letter is a shadda, which lives inside a word: never merged across the space.
    const single = words.map((w) => w.replace(doubled, '$1'));
    const suffixes = single.map((_, i) => single.slice(i).join(''));
    k = { tight: suffixes[0] ?? '', words: single, rest: suffixes.slice(1) };
    if (LABELS.size >= LABELS_MAX) LABELS.clear();
    LABELS.set(text, k);
  }
  return k;
}

// ---------------------------------------------------------------- the query

/** How a label matched: a tier of the registry's ladder (0 exact … 4 close) and the label's length. */
export interface LatinMatch {
  /** 0 exact, 1 prefix, 2 word-prefix, 3 substring, 4 close. */
  tier: number;
  /** Letters in the label (the tighter match ranks first within a tier). */
  len: number;
}

/** A Latin query, read as Arabic. */
export interface LatinQuery {
  /** The reading, as the learner would write it: digraphs as one letter, vowels left out. */
  reading: string;
  /** How many letters the reading holds that must be found (short vowels are not counted). */
  letters: number;
  /** How the Arabic `text` matches the reading, or null. */
  match(text: string): LatinMatch | null;
  /** Does any of `texts` match? For the filter boxes, which keep no ranking. */
  some(texts: Iterable<string>): boolean;
}

/** Between the consonants of a close match: any letter that may only be a vowel's. */
const FREE = 'اءؤئىوي';

/**
 * How many letters a reading needs before it may claim a tier: a reading is evidence only as far
 * as it is long. Measured on the registry's own English glosses (docs/latin-search.md): two letters
 * read from `al`, `as` or `is` are ال and اس, the openings of dozens of labels; three letters from
 * `hal` or `time` still land across the join of two words. Exact matching has no floor: a label
 * that is the whole reading is not an accident.
 */
const PREFIX_FROM = 3;
const ANYWHERE_FROM = 4;
/** The close tier counts consonants, as the Latin one does (the registry's CLOSE_MIN). */
const CLOSE_FROM = 3;

// Matching runs the atoms over a label as an automaton: the set of positions the atoms so far can
// have reached, one flag per position. Never backtracks, so a crafted query or label costs at most
// atoms × label length (a regular expression with a vowel gap between letters did not: it hung).

/** Skips the letters of `t` that may only be a vowel's, from every position flagged. */
function skipFree(at: Uint8Array, t: string): void {
  for (let p = 0; p < t.length; p++) if (at[p] && FREE.includes(t[p] as string)) at[p + 1] = 1;
}

/**
 * The positions of `t` reached by one atom from those flagged in `at`. `free` (a close match): the
 * letters of a vowel may lie inside the atom too, between the two keys of a split digraph and
 * between the two letters of a doubled key.
 */
function step(a: Atom, t: string, at: Uint8Array, free: boolean): Uint8Array {
  const to = new Uint8Array(t.length + 1);
  for (let p = 0; p < t.length + 1; p++) {
    if (!at[p]) continue;
    if (a.kind === 'opt') to[p] = 1;
    const c = t[p];
    if (c === undefined) continue;
    if (a.follow !== undefined) {
      if (c === a.one) to[p + 1] = 1;
      if (!a.set.includes(c)) continue;
      // The split: the first key's letter, then the second's.
      for (let q = p + 1; q < t.length; q++) {
        const d = t[q] as string;
        if (a.follow.includes(d)) to[q + 1] = 1;
        if (!free || !FREE.includes(d)) break;
      }
      continue;
    }
    if (!a.set.includes(c)) continue;
    to[p + 1] = 1;
    if (!a.twice) continue;
    // A doubled key: two different letters of its class side by side; or, free, the letter again.
    for (let q = p + 1; q < t.length; q++) {
      const d = t[q] as string;
      if (a.set.includes(d) && (a.set.length > 1 || free)) to[q + 1] = 1;
      if (!free || !FREE.includes(d)) break;
    }
  }
  return to;
}

/** Runs `atoms` over `t` from the positions flagged in `from`; `free`: a vowel's letters may lie between. */
function run(atoms: readonly Atom[], t: string, from: Uint8Array, free = false): Uint8Array {
  let at = from;
  if (free) skipFree(at, t);
  for (const a of atoms) {
    at = step(a, t, at, free);
    if (free) skipFree(at, t);
  }
  return at;
}

const from0 = (t: string) => new Uint8Array(t.length + 1).fill(0, 1).fill(1, 0, 1);
const fromAnywhere = (t: string) => new Uint8Array(t.length + 1).fill(1);
const reached = (at: Uint8Array) => at.includes(1);

/**
 * The atoms with a word-final `a` made optional: as often a short vowel as the written ا, and as
 * often again the ة of a feminine noun (sifa → صفة, jumla → جملة): the optional atom finds nothing,
 * its own letters, or a ة.
 */
function leaveOutFinalA(word: Atom[]): Atom[] {
  const last = word[word.length - 1];
  return last?.kind === 'a'
    ? [...word.slice(0, -1), { ...last, kind: 'opt', set: `${last.set}ة` }]
    : word;
}

/** A way of reading the typed letters: the atoms, and how many of them are evidence for the floors. */
interface Reading {
  atoms: Atom[];
  letters: number;
}

const evidence = (atoms: Atom[]): Reading => ({
  atoms,
  letters: atoms.filter((a) => a.kind !== 'opt').length,
});

function compile(query: string): LatinQuery | null {
  const words = read(query);
  if (!words) return null;
  const written = words.flatMap(once);
  if (written.length > MAX_ATOMS) return null;
  // A word-final `a` may also be left out (huwa → هو, anta → أنت, kataba → كتب). That reading may
  // be a whole label freely, but, being optional, it is no evidence for the floors: `ila` is not
  // ال with a spare a. So it adds matches and takes none away.
  const optional = words.some((w) => once(w).at(-1)?.kind === 'a');
  const leftOut = optional ? words.flatMap((w) => leaveOutFinalA(once(w))) : written;
  const readings = optional ? [evidence(written), evidence(leftOut)] : [evidence(written)];
  const letters = (readings[0] as Reading).letters;
  // One typed word stays inside one word of a label (else `taalluq` finds ة + ال + ق across
  // «جملة القسم»); a query of several words may span them, as it spans them itself.
  const inside = words.length === 1;
  // A doubled consonant keeps its mark: with the vowels between left out it may be two letters.
  // The reading with every lowercase d z s t h also finding its emphatic letter (`EMPHATIC`), the
  // final a left out or a ة: for a whole label too short for the close tier.
  const loosen = (a: Atom): Atom =>
    a.loose && a.follow === undefined ? { ...a, set: a.set + a.loose } : a;
  const loose = written.some((a) => a.loose) ? leftOut.map(loosen) : null;
  const looseLetters = loose ? evidence(written).letters : 0;
  // The close tier also forgives a lowercase key for its emphatic letter (`EMPHATIC`).
  const consonants = written
    .filter((a) => a.kind === 'letter')
    .map((a) => (a.loose && a.follow === undefined ? { ...a, set: a.set + a.loose } : a));
  const reading = words
    .map((w) =>
      once(w)
        .map((a) => a.ar)
        .join(''),
    )
    .join(' ');

  /** The best tier among the readings that earn it, for a tier that needs `floor` letters. */
  const earns = (floor: number, matches: (atoms: Atom[]) => boolean) =>
    readings.some((r) => r.letters >= floor && matches(r.atoms));

  const match = (text: string): LatinMatch | null => {
    const k = labelOf(text);
    if (!k.tight) return null;
    const len = k.tight.length;
    const reaches = (atoms: Atom[], t: string) => reached(run(atoms, t, from0(t)));
    const head = run(leftOut, k.tight, from0(k.tight)); // the final a may be left out: the widest
    if (head[len]) return { tier: 0, len };
    if (
      earns(PREFIX_FROM, (atoms) => (atoms === leftOut ? reached(head) : reaches(atoms, k.tight)))
    )
      return { tier: 1, len };
    if (earns(PREFIX_FROM, (atoms) => k.rest.some((r) => reaches(atoms, r))))
      return { tier: 2, len };
    const found = inside ? k.words : [k.tight];
    if (earns(ANYWHERE_FROM, (atoms) => found.some((w) => reached(run(atoms, w, fromAnywhere(w))))))
      return { tier: 3, len };
    if (consonants.length >= CLOSE_FROM && reached(run(consonants, k.tight, from0(k.tight), true)))
      return { tier: 4, len };
    // Too short for the close tier (sifa: two consonants): a lowercase d z s t h may still be its
    // emphatic letter when the reading is then the whole label, which is never an accident.
    if (loose && run(loose, k.tight, from0(k.tight))[len]) return { tier: 4, len };
    // And a label's word that opens with it, from three letters (huruf → «الحروف المشبهة بالفعل»):
    // the same floor as the prefix tiers, ranked as a close match.
    if (
      loose &&
      looseLetters >= PREFIX_FROM &&
      k.words.some((w) => {
        // The article is no part of the word as a learner spells it: «الحروف» opens with حروف.
        const bare = w.startsWith('ال') && w.length > 3 ? w.slice(2) : w;
        return reached(run(loose, w, from0(w))) || reached(run(loose, bare, from0(bare)));
      })
    )
      return { tier: 4, len };
    return null;
  };
  return {
    reading,
    letters,
    match,
    some: (texts) => {
      for (const t of texts) if (match(t)) return true;
      return false;
    },
  };
}

const QUERIES = new Map<string, LatinQuery | null>();
const QUERIES_MAX = 16;

/**
 * The query read as Arabic, or null when it is not a transliteration (no Latin letter, or a
 * letter outside the scheme). Cached: a menu asks again for the same query on every render.
 */
export function latinQuery(query: string): LatinQuery | null {
  if (query.length > MAX_QUERY) return null; // not worth a cache entry
  const cached = QUERIES.get(query);
  if (cached !== undefined) return cached;
  const q = compile(query);
  if (QUERIES.size >= QUERIES_MAX) QUERIES.delete(QUERIES.keys().next().value as string);
  QUERIES.set(query, q);
  return q;
}

/**
 * The Arabic a query was read as, to show a learner whose search found nothing ("read as مبتدأ"),
 * or null when there is nothing worth showing: not a transliteration, or too short a reading to
 * match anything but a whole label (`noun` reads as نن, which says nothing about what was meant).
 */
export function arabicReading(query: string): string | null {
  const q = latinQuery(query);
  return q && q.letters >= PREFIX_FROM ? q.reading : null;
}
