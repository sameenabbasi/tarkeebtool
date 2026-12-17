import { describe, expect, it } from 'vitest';
import { chapterMatches } from './chapterFilter.ts';

// The Contents panel's filter ("Arabic, English or number"), and now Latin letters for the Arabic
// title (docs/latin-search.md).
const ibrahim = { num: '1', title: 'Ibrahim', titleAr: 'إبراهيم' };
const yusuf = { num: '2', title: null, titleAr: 'يوسف' };
const musa = { num: '12', title: 'The Prophet Musa', titleAr: 'موسى' };
const isa = { num: '5', title: null, titleAr: 'عيسى' };
const bare = { num: null, title: 'Preface', titleAr: null };
const all = [ibrahim, yusuf, musa, isa, bare];
const names = (q: string) =>
  all.filter((c) => chapterMatches(c, q)).map((c) => c.titleAr ?? c.title);

describe('Contents filter: as typed (unchanged)', () => {
  it('an empty filter matches every chapter', () => {
    expect(names('')).toHaveLength(5);
    expect(names('  ')).toHaveLength(5);
  });

  it('Arabic title', () => {
    expect(names('إبراهيم')).toEqual(['إبراهيم']);
    expect(names('يوس')).toEqual(['يوسف']);
  });

  it('English title, any case', () => {
    expect(names('ibrahim')).toEqual(['إبراهيم']);
    expect(names('PROPHET')).toEqual(['موسى']);
    expect(names('preface')).toEqual(['Preface']);
  });

  it('number, as a substring: 1 is chapter 1 and chapter 12', () => {
    expect(names('1')).toEqual(['إبراهيم', 'موسى']);
    expect(names('12')).toEqual(['موسى']);
    expect(names('5')).toEqual(['عيسى']);
  });

  it('nothing for what is not there', () => {
    expect(names('zzzz')).toEqual([]);
    expect(names('قفز')).toEqual([]);
  });
});

describe('Contents filter: from a Latin keyboard', () => {
  it('reads Latin letters as the Arabic title: ysf and yusuf are يوسف', () => {
    expect(names('ysf')).toEqual(['يوسف']);
    expect(names('yusuf')).toEqual(['يوسف']);
    expect(names('mwsa')).toEqual(['موسى']);
    expect(names('musa')).toEqual(['موسى']);
  });

  it('the scheme’s letters: 3 is ع', () => {
    expect(names('3ysa')).toEqual(['عيسى']);
    expect(names('Ea')).toEqual([]); // two letters: only a whole title
  });

  it('a spelling that is not the Arabic’s own is forgiven when it is long enough: ibrahim', () => {
    // إبراهيم: the ي is not typed, the ه is: close, found as the English is
    expect(names('abrahim')).toEqual(['إبراهيم']);
    // the opening ا is a vowel's letter, free before the first consonant
    expect(names('brhm')).toEqual(['إبراهيم']);
    // ... but the consonants must open the title: no skipping a consonant
    expect(names('rhm')).toEqual([]);
  });

  it('a number alone is a number, never a letter: 3 does not find عيسى', () => {
    expect(names('3')).toEqual([]);
    expect(names('7')).toEqual([]);
  });

  it('a chapter with no Arabic title is only found by its English or number', () => {
    expect(chapterMatches(bare, 'prf')).toBe(false);
    expect(chapterMatches(bare, 'pref')).toBe(true);
  });
});
