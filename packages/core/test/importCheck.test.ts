import { describe, expect, it } from 'vitest';
import { checkImportText } from '../src/text/importCheck.ts';
import { exampleNames, loadExample } from './examples.ts';

const codes = (t: string) => checkImportText(t).map((i) => i.code);

describe('import check (gap G31)', () => {
  it('accepts clean vowelled text, including every spec example', () => {
    expect(codes('وكان آزر يَبيع الأَصْنام.')).toEqual([]);
    expect(codes('قال إبراهيم: ﴿مَا لَكُمْ لَا تَنْطِقُونَ﴾')).toEqual([]);
    for (const n of exampleNames) expect(codes(loadExample(n).source.text), n).toEqual([]);
  });
  it.each([
    ['َقال', 0],
    ['تت َكلم', 3],
    ['قال،ِ', 4],
  ] as const)('points at the stray mark, not its separator: %s', (text, at) => {
    expect(checkImportText(text)).toMatchObject([{ code: 'stray-mark', at }]);
  });
  it('flags what PDF extraction breaks', () => {
    expect(codes('ﻻ')).toContain('presentation-form');
    expect(codes('قال ')).toContain('private-use');
    expect(codes('تت َكلم')).toContain('stray-mark');
    expect(codes('وكان آزر يبيع الصنام.')).toContain('known-corruption');
    expect(codes('abc')).toContain('no-arabic');
    expect(codes('أ'.normalize('NFD'))).toContain('not-nfc');
  });
});
