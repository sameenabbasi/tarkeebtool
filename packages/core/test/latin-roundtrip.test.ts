import { describe, expect, it } from 'vitest';
import { graphTerms, latinQuery, rankTerms, stripMarks } from '../src/index.ts';

// Property tests over every label of the real registry (docs/latin-search.md): type each Arabic
// label back in the scheme's keys, and the term must be found. They cover every letter, hamza form,
// ة and ى the registry uses, with tashkeel, spaces and brackets, and need no particular label to
// exist: they hold for whatever the registry's labels become.

// The scheme read backwards: the key(s) that type each Arabic letter. A transcription of the
// reference table, not derived from the code under test.
const SINGLE: Record<string, string> = {
  ا: 'a',
  أ: 'a',
  إ: 'a',
  آ: 'a',
  ٱ: 'a',
  ء: 'a',
  ؤ: 'a',
  ئ: 'a',
  ب: 'b',
  ت: 't',
  ث: 'v',
  ج: 'j',
  ح: '7',
  خ: 'x',
  د: 'd',
  ذ: '*',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: '$',
  ص: 'S',
  ض: 'D',
  ط: 'T',
  ظ: 'Z',
  ع: '3',
  غ: 'g',
  ف: 'f',
  ق: 'q',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: 'h',
  ة: 'h',
  و: 'w',
  ى: 'y',
  ي: 'y',
}; // prettier-ignore
// The other keys: digraphs, the letters e and H, t for ة, a for ى, w and y for the hamza carriers.
const OTHER: Record<string, string> = {
  ...SINGLE,
  ث: 'th',
  خ: 'kh',
  ذ: 'dh',
  غ: 'gh',
  ش: 'sh',
  ع: 'e',
  ح: 'H',
  ة: 't',
  ى: 'a',
  ؤ: 'w',
  ئ: 'y',
}; // prettier-ignore
const VOWELS = new Set([...'اأإآٱءؤئىوي']);

/** A label as the keys of `table` type it, a letter at a time; words and brackets become spaces. */
function keys(label: string, table: Record<string, string>, skeleton = false): string[] {
  return [...stripMarks(label).replace(/ـ/g, '')].flatMap((c) =>
    c in table
      ? skeleton && VOWELS.has(c)
        ? []
        : [table[c] as string]
      : /[\s()/،]/.test(c)
        ? [' ']
        : [],
  );
}
const typed = (ks: readonly string[]) => ks.join('').replace(/\s+/g, ' ').trim();

const terms = graphTerms();
const labelsOf = (t: (typeof terms)[number]) => [t.ar, ...(t.alt ?? []).map((a) => a.ar)];
const everyLabel = terms.flatMap((t) => labelsOf(t).map((label) => ({ t, label })));
const tierOf = (id: string, q: string) => rankTerms(terms, q).find((h) => h.term.id === id)?.tier;

describe('typing every label of the registry in the scheme', () => {
  it('there are labels to try: roles, constructions, categories and classes, with alternatives', () => {
    expect(terms.length).toBeGreaterThan(200);
    expect(everyLabel.length).toBeGreaterThan(terms.length);
  });

  it.each([
    ['one key per letter: v x * g $ 3 7, ة as h, ى as y', SINGLE],
    ['the other keys: th kh dh gh sh, e H, ة as t, ى as a', OTHER],
  ])('finds the term, exactly: %s', (_name, table) => {
    const missed = everyLabel
      .map(({ t, label }) => ({ id: t.id, label, q: typed(keys(label, table)) }))
      .filter(({ id, q }) => tierOf(id, q) !== 'exact')
      .map(({ id, label, q }) => `${id} «${label}» typed «${q}» → ${tierOf(id, q) ?? 'not found'}`);
    expect(missed).toEqual([]);
  });

  it('finds the term from its consonants alone, whenever there are three to go on', () => {
    // The skeleton, as the keys type it with every ا و ي and hamza carrier left out (mf3l for مفعول).
    // Under three consonants the reading is held to the whole label, by design; so these are skipped.
    const tried = everyLabel
      .map(({ t, label }) => ({ id: t.id, label, q: typed(keys(label, SINGLE, true)) }))
      .filter(({ q }) => (latinQuery(q)?.letters ?? 0) >= 3);
    expect(tried.length).toBeGreaterThan(everyLabel.length * 0.9);
    const missed = tried
      .filter(({ id, q }) => tierOf(id, q) === undefined)
      .map(({ id, label, q }) => `${id} «${label}» typed «${q}»`);
    expect(missed).toEqual([]);
  });

  it('is already in the results from the third letter on, as a label is typed', () => {
    // Typing is incremental: the learner sees the list change with every key. From three letters on
    // the intended term must be there, at the start of the label or of one of its words.
    let tried = 0;
    const missed: string[] = [];
    for (const { t, label } of everyLabel) {
      const ks = keys(label, SINGLE);
      for (let n = 3; n <= ks.length; n++) {
        const q = typed(ks.slice(0, n));
        if ((latinQuery(q)?.letters ?? 0) < 3) continue;
        tried++;
        const tier = tierOf(t.id, q);
        if (tier !== 'exact' && tier !== 'prefix' && tier !== 'word')
          missed.push(`${t.id} «${label}» after «${q}» → ${tier ?? 'not found'}`);
      }
    }
    expect(tried).toBeGreaterThan(1000);
    expect(missed).toEqual([]);
  });
});

describe('the Latin spelling is untouched by the reading', () => {
  it('every term is still found, exactly, by its own id slug', () => {
    // fa'il → role/fail: the existing transliteration search, as before the reading existed.
    const missed = terms
      .map((t) => ({ id: t.id, slug: t.id.slice(t.id.indexOf('/') + 1) }))
      .filter(({ id, slug }) => tierOf(id, slug) !== 'exact')
      .map(({ id, slug }) => `${id} typed «${slug}» → ${tierOf(id, slug) ?? 'not found'}`);
    expect(missed).toEqual([]);
  });

  it('every English gloss still finds its term', () => {
    const missed = terms
      .flatMap((t) => (t.en ?? '').split(/\s+\/\s+|;\s*/).map((g) => ({ id: t.id, g: g.trim() })))
      .filter(({ g }) => g.length > 2)
      .filter(({ id, g }) => tierOf(id, g) === undefined)
      .map(({ id, g }) => `${id} «${g}»`);
    expect(missed).toEqual([]);
  });
});
