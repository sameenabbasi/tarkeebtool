import { describe, expect, it } from 'vitest';
import { FATHA, finalMark, SUKUN, withFinalMark } from '../src/text/arabic.ts';

describe('final Arabic marks', () => {
  it('reads vowels, tanween and sukun on the last letter, looking past a dagger alif', () => {
    expect(finalMark('كَتَبَ')).toBe(FATHA);
    expect(finalMark('كِتَابٌ')).toBe('ٌ');
    expect(finalMark('لَمْ')).toBe(SUKUN);
    expect(finalMark('هَٰ')).toBe(FATHA);
  });

  it('never borrows a previous vowel when the ending is bare, shadda alone or empty', () => {
    expect(finalMark('كَتَب')).toBeNull();
    expect(finalMark('حَقّ')).toBeNull();
    expect(finalMark('')).toBeNull();
  });

  it('replaces the trailing marks or appends to a bare ending without changing earlier letters', () => {
    expect(withFinalMark('كِتَابٌ', FATHA)).toBe('كِتَابَ');
    expect(withFinalMark('يَكْتُب', SUKUN)).toBe('يَكْتُبْ');
  });
});
