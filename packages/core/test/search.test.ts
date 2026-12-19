import { describe, expect, it } from 'vitest';
import {
  rankTerms,
  registry,
  type SearchTier,
  searchKey,
  searchTerms,
} from '../src/registry/index.ts';

const TIER_ORDER: Record<SearchTier, number> = {
  exact: 0,
  prefix: 1,
  word: 2,
  substring: 3,
  close: 4,
};

// The shared search algorithm (labelling flow v2 contract): §12.4 folding plus transliteration
// folding and ranked tiers.
const roles = (q: string) => searchTerms(registry.roles, q).map((r) => r.id);
const cxs = (q: string) => searchTerms(registry.constructions, q).map((c) => c.id);

describe('registry search', () => {
  it.each(["fa'il", "faa'il", 'fail', 'فاعل', 'فَاعِل', 'subject', 'faʿil', 'FAIL'])(
    '%s puts فاعل first',
    (q) => {
      expect(roles(q)[0]).toBe('role/fail');
    },
  );

  it.each(['mafool', "maf'ul", 'maful', 'مفعول'])('%s finds مفعول به in the first results', (q) => {
    expect(roles(q).slice(0, 5)).toContain('role/maful_bih');
  });

  it.each(['jarr', 'jar'])('%s finds حرف جر and جار ومجرور', (q) => {
    expect(roles(q)).toContain('role/harf_jarr');
    expect(cxs(q)).toContain('cx/jar_majrur');
  });

  it('indexes a single lexical group on an acceptance, ignoring unspecified groups', () => {
    const pred = 'pred/filler_lexgroup';
    const limited = {
      id: 'role/limited',
      ar: 'فعل',
      accepts: [{ requires: [{ pred, lexgroup: 'lex/zanna' }] }],
    };
    const plain = { id: 'role/plain', ar: 'فعل', accepts: [{ requires: [{ pred }] }] };
    expect(searchTerms([plain, limited], 'ظن وأخواتها')).toEqual([limited]);
    expect(searchTerms([plain], 'فعل')).toEqual([plain]);
  });

  it('finds the emphatic particle by the English query “emphasis”', () => {
    expect(rankTerms(registry.classes, 'emphasis')[0]).toMatchObject({
      term: { id: 'class/harf_tawkid' },
      tier: 'exact',
    });
  });

  it('mudaf ilayh finds مضاف إليه first', () => {
    expect(roles('mudaf ilayh')[0]).toBe('role/mudaf_ilayh');
    expect(roles('mudaf_ilayh')[0]).toBe('role/mudaf_ilayh');
    expect(roles('مضاف اليه')[0]).toBe('role/mudaf_ilayh');
  });

  it('ranks exact > prefix > word-prefix > substring', () => {
    const tiers = (q: string) =>
      Object.fromEntries(rankTerms(registry.roles, q).map((h) => [h.term.id, h.tier]));
    const fail = tiers('fail');
    expect(fail['role/fail']).toBe('exact');
    expect(fail['role/naib_fail']).toBe('word');
    expect(tiers('maf')['role/maful_bih']).toBe('prefix');
    expect(tiers('ilayh')['role/mudaf_ilayh']).toBe('word');
    expect(tiers('ayh')['role/mudaf_ilayh']).toBe('substring');
  });

  it('keeps the caller order within a tier, and returns everything for an empty query', () => {
    const reversed = [...registry.roles].reverse();
    expect(searchTerms(reversed, '')).toEqual(reversed);
    expect(searchTerms(reversed, '   ')).toEqual(reversed);
    // Two exact matches of the same length keep the order they were given in.
    const a = { id: 'x/a', ar: 'سين', en: 'same' };
    const b = { id: 'x/b', ar: 'شين', en: 'same' };
    expect(searchTerms([b, a], 'same')).toEqual([b, a]);
    expect(searchTerms([a, b], 'same')).toEqual([a, b]);
  });

  it('English glosses match within words, never across a space', () => {
    // "subject of a verb" must not match "fa" (o-f a).
    const fa = rankTerms(registry.roles, 'fa').map((h) => h.term.id);
    expect(fa[0]).toBe('role/fail');
    expect(fa).not.toContain('role/mubtada');
    expect(roles('preposition')).toContain('role/harf_jarr');
    expect(roles('reposit')).toContain('role/harf_jarr');
  });

  it('close: a Latin query matches on its consonant skeleton, after every other tier', () => {
    const tiers = (q: string) => rankTerms(registry.roles, q).map((h) => h.tier);
    // majoor → majur → mjr, the skeleton of majrur; mafool bihi → mflbh, that of maful_bih.
    expect(rankTerms(registry.roles, 'majoor')[0]).toMatchObject({
      term: { id: 'role/majrur' },
      tier: 'close',
    });
    expect(roles('mafool bihi')[0]).toBe('role/maful_bih');
    // Never above a substring hit: a close match sorts after it, even with a shorter label.
    const close = { id: 'x/majrur', ar: 'سين' };
    const sub = { id: 'x/zmajurzzz', ar: 'شين' };
    expect(rankTerms([close, sub], 'majoor').map((h) => [h.term.id, h.tier])).toEqual([
      ['x/zmajurzzz', 'substring'],
      ['x/majrur', 'close'],
    ]);
    for (const q of ['majoor', 'mafool', 'khabr', 'mubtda', 'naat', 'jumla'])
      expect(tiers(q)).toEqual([...tiers(q)].sort((a, b) => TIER_ORDER[a] - TIER_ORDER[b]));
    // Fewer than 3 consonants, or not Latin: no close tier.
    expect(tiers('maj')).not.toContain('close');
    expect(tiers('مجرر')).not.toContain('close');
  });

  it('finds nothing for nonsense, and keeps the §12.4 Arabic folding', () => {
    expect(roles('zzqx')).toEqual([]);
    expect(searchKey('إِلَى')).toBe('الي');
    expect(searchKey('جملة')).toBe('جمله');
  });
});
