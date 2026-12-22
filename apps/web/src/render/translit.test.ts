import { registry } from '@tarkeeb/core';
import { describe, expect, it } from 'vitest';
import { transliterate, translitWord } from './translit.ts';

type Labelled = {
  ar?: string;
  alt?: { ar: string; school?: string }[];
  label?: string;
  deprecated?: boolean;
};
type Valued = { ar?: string; children?: Valued[] };

/** Every Arabic word a diagram label can be built from: roles, constructions (and their label
 * templates), word classes, qualifiers, relations and facet values. */
function labelWords(): Set<string> {
  const words = new Set<string>();
  const add = (s?: string) => {
    for (const w of (s ?? '')
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/[()«»/،,:]/g, ' ')
      .split(/\s+/))
      if (/[\u0600-\u06FF]/.test(w)) words.add(w);
  };
  const r = registry as unknown as Record<string, Labelled[] | undefined>;
  for (const kind of ['roles', 'constructions', 'classes', 'qualifiers', 'relations'])
    for (const t of r[kind] ?? []) {
      if (t.deprecated) continue;
      add(t.ar);
      add(t.label);
      for (const a of t.alt ?? []) if (a.school === 'school/tarkib') add(a.ar);
    }
  const walk = (vs: Valued[] | undefined) => {
    for (const v of vs ?? []) {
      add(v.ar);
      walk(v.children);
    }
  };
  for (const f of (registry as unknown as { facets: { values?: Valued[] }[] }).facets)
    walk(f.values);
  return words;
}

describe('transliterate', () => {
  it('reads the common labels', () => {
    expect(transliterate('مبتدأ')).toBe('mubtadaʾ');
    expect(transliterate('مفعول به')).toBe('mafʿūl bih');
    expect(transliterate('مضاف إليه')).toBe('muḍāf ilayh');
    expect(transliterate('جملة فعلية خبرية')).toBe('jumla fiʿliyya khabariyya');
    expect(transliterate('حرف جر')).toBe('ḥarf jarr');
    expect(transliterate('فعل ماض')).toBe('fiʿl māḍin');
  });

  it('keeps a vowelled spelling apart from the bare word', () => {
    expect(translitWord('مبيَّن')).toBe('mubayyan');
    expect(translitWord('مبين')).toBe('mubayyin');
    // Unknown vowelled words fall back to the bare spelling.
    expect(translitWord('فَاعِل')).toBe('fāʿil');
  });

  it('turns the placeholder question mark around and drops brackets', () => {
    expect(transliterate('التركيب؟')).toBe('at-tarkīb?');
    expect(transliterate('حرف توكيد (لام)')).toBe('ḥarf tawkīd lām');
  });

  it('gives nothing rather than a wrong reading for an unknown word', () => {
    expect(transliterate('مصطلحي الخاص')).toBeNull();
    expect(transliterate('')).toBeNull();
  });

  it('has an entry for every word of every registry label', () => {
    const missing = [...labelWords()].filter((w) => !translitWord(w));
    expect(missing).toEqual([]);
  });
});
