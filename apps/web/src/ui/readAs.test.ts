import { describe, expect, it } from 'vitest';
import { readAs } from './readAs.ts';

describe('readAs: the sentence a miss ends with', () => {
  it('says how a Latin query was read as Arabic', () => {
    expect(readAs('mbtda')).toBe(' Read as مبتدا.');
    expect(readAs('Dmyr mtSl')).toBe(' Read as ضمير متصل.');
    expect(readAs('7rf')).toBe(' Read as حرف.');
  });

  it('says nothing for anything else', () => {
    expect(readAs('')).toBe('');
    expect(readAs('subject')).toBe(''); // a letter outside the scheme
    expect(readAs('مبتدأ')).toBe(''); // already Arabic
    expect(readAs('noun')).toBe(''); // two letters: no more than a whole label
    expect(readAs('12')).toBe(''); // a number
  });
});
