import { describe, expect, it } from 'vitest';
import type { EntryTypes } from '../app/api.ts';
import { arabicFields, entryMatches } from './filter.ts';

// The vocab banks' search box ("Word, root or English"): what it always matched, and now a query
// typed in Latin letters, read as Arabic (docs/latin-search.md).
const kitab: EntryTypes['isms'] = {
  singular: 'كِتَاب',
  soundPlurals: [],
  brokenPlurals: ['كُتُب'],
  english: 'book',
  root: ['ك', 'ت', 'ب'],
};
const muslim: EntryTypes['isms'] = {
  singular: 'مُسْلِم',
  soundPlurals: ['مُسْلِمُونَ'],
  brokenPlurals: [],
  english: 'Muslim',
  root: ['س', 'ل', 'م'],
};
const madrasa: EntryTypes['isms'] = {
  singular: 'مَدْرَسَة',
  soundPlurals: ['مَدْرَسَات'],
  brokenPlurals: ['مَدَارِس'],
  english: 'school',
  root: ['د', 'ر', 'س'],
};
const kataba: EntryTypes['verbs'] = {
  past: 'كَتَبَ',
  present: 'يَكْتُبُ',
  masdars: ['كِتَابَة'],
  english: 'to write',
  root: ['ك', 'ت', 'ب'],
};
const min: EntryTypes['particles'] = { particle: 'مِنْ', meaning: 'from' };

const isms = [kitab, muslim, madrasa];
const found = (bank: 'isms', q: string) =>
  isms.filter((e) => entryMatches(bank, e, q)).map((e) => e.singular);

describe('vocab search: as typed (unchanged)', () => {
  it('an empty query shows every entry', () => {
    expect(found('isms', '')).toHaveLength(3);
    expect(found('isms', '   ')).toHaveLength(3);
  });

  it('Arabic: a form, the root or a plural; tashkeel is ignored on both sides', () => {
    expect(found('isms', 'كتاب')).toEqual(['كِتَاب']);
    expect(found('isms', 'كِتَاب')).toEqual(['كِتَاب']);
    expect(found('isms', 'كتب')).toEqual(['كِتَاب']); // the root, and a broken plural
    expect(found('isms', 'مدارس')).toEqual(['مَدْرَسَة']);
    expect(found('isms', 'مسلمون')).toEqual(['مُسْلِم']);
  });

  it('English, any case, anywhere in the meaning', () => {
    expect(found('isms', 'book')).toEqual(['كِتَاب']);
    expect(found('isms', 'BOO')).toEqual(['كِتَاب']);
    expect(found('isms', 'school')).toEqual(['مَدْرَسَة']);
    expect(entryMatches('verbs', kataba, 'write')).toBe(true);
    expect(entryMatches('particles', min, 'from')).toBe(true);
    expect(entryMatches('particles', min, 'FRO')).toBe(true);
  });

  it('a verb: its forms, masdar and root', () => {
    for (const q of ['كتب', 'يكتب', 'كتابة', 'to write'])
      expect(entryMatches('verbs', kataba, q), q).toBe(true);
    expect(entryMatches('verbs', kataba, 'مدرسة')).toBe(false);
  });

  it('a particle: the particle and its meaning', () => {
    expect(entryMatches('particles', min, 'من')).toBe(true);
    expect(entryMatches('particles', min, 'في')).toBe(false);
  });

  it('finds nothing for what is not there', () => {
    expect(found('isms', 'zzzz')).toEqual([]);
    expect(found('isms', 'قفز')).toEqual([]);
  });
});

describe('vocab search: from a Latin keyboard', () => {
  it('the root as consonants: ktb finds كتب, in the noun and the verb', () => {
    expect(found('isms', 'ktb')).toEqual(['كِتَاب']);
    expect(entryMatches('verbs', kataba, 'ktb')).toBe(true);
    expect(found('isms', 'drs')).toEqual(['مَدْرَسَة']);
    expect(found('isms', 'slm')).toEqual(['مُسْلِم']);
  });

  it('the word as it is said, vowels and all: kitab, muslim, madrasa, kataba', () => {
    expect(found('isms', 'kitab')).toEqual(['كِتَاب']);
    expect(found('isms', 'kutub')).toEqual(['كِتَاب']);
    expect(found('isms', 'muslim')).toEqual(['مُسْلِم']);
    expect(found('isms', 'madrasa')).toEqual(['مَدْرَسَة']);
    expect(entryMatches('verbs', kataba, 'kataba')).toBe(true);
    expect(entryMatches('verbs', kataba, 'yaktubu')).toBe(true);
  });

  it('with the scheme’s own letters: ة is h or t, a plural is found by its own letters', () => {
    expect(found('isms', 'mdrsh')).toEqual(['مَدْرَسَة']);
    expect(found('isms', 'mdrst')).toEqual(['مَدْرَسَة']);
    expect(found('isms', 'mdars')).toEqual(['مَدْرَسَة']);
    expect(found('isms', 'mslmwn')).toEqual(['مُسْلِم']);
  });

  it('a particle, whole: mn is من', () => {
    expect(entryMatches('particles', min, 'mn')).toBe(true);
    expect(entryMatches('particles', min, 'fy')).toBe(false);
  });

  it('English stays English: a word that reads as Arabic does not drag in Arabic entries', () => {
    expect(found('isms', 'book')).toEqual(['كِتَاب']);
    expect(found('isms', 'noun')).toEqual([]);
    expect(found('isms', 'al')).toEqual([]);
    expect(found('isms', 'is')).toEqual([]);
    expect(found('isms', 'school')).toEqual(['مَدْرَسَة']);
  });

  it('case counts in the scheme, though not in English: s is س, S is ص', () => {
    expect(found('isms', 'drs')).toEqual(['مَدْرَسَة']);
    expect(found('isms', 'drS')).toEqual([]);
    expect(found('isms', 'School')).toEqual(['مَدْرَسَة']); // the English, any case
  });

  it('is read against the Arabic only: an English word never matches by its letters', () => {
    const e: EntryTypes['isms'] = { ...kitab, english: 'fa3l' };
    expect(entryMatches('isms', e, 'fa3l')).toBe(true); // as typed, in its English, as before
    expect(entryMatches('isms', { ...kitab, english: 'x' }, 'fa3l')).toBe(false);
  });
});

describe('what a Latin query is read against', () => {
  it('the Arabic forms and the root, one word each; never the English', () => {
    expect(arabicFields('isms', kitab)).toEqual(['كِتَاب', 'كُتُب', 'كتب']);
    expect(arabicFields('isms', muslim)).toEqual(['مُسْلِم', 'مُسْلِمُونَ', 'سلم']);
    expect(arabicFields('verbs', kataba)).toEqual(['كَتَبَ', 'يَكْتُبُ', 'كِتَابَة', 'كتب']);
    expect(arabicFields('particles', min)).toEqual(['مِنْ']);
  });
});
