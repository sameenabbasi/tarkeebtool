import { describe, expect, it } from 'vitest';
import { matchingTerms } from './filter.ts';

// The My terms search ("Arabic, English or id"): the core search, so a custom term is found by Latin
// letters too (docs/latin-search.md). The page keeps its own order and kinds.
const sworn = { id: 'user/role/sworn_by', kind: 'role', ar: 'مقسم به', en: 'sworn-by noun' };
const tawkid = { id: 'user/cx/tawkid', kind: 'cx', ar: 'تأكيد لفظي', en: null };
const harf = { id: 'user/class/harf_x', kind: 'class', ar: 'حرف خاص', en: 'special particle' };
const kana = { id: 'user/role/a', kind: 'role', ar: 'خبر كان', en: undefined };
const khabar = { id: 'user/role/b', kind: 'role', ar: 'خبر', en: undefined };
const all = [sworn, tawkid, harf];
const ids = (list: typeof all, q: string) => matchingTerms(list, q).map((t) => t.id);

describe('My terms search', () => {
  it('keeps every term for an empty query', () => {
    expect(ids(all, '')).toEqual(all.map((t) => t.id));
    expect(ids(all, '  ')).toEqual(all.map((t) => t.id));
  });

  it('as before: Arabic, English, id', () => {
    expect(ids(all, 'مقسم')).toEqual(['user/role/sworn_by']);
    expect(ids(all, 'sworn')).toEqual(['user/role/sworn_by']);
    expect(ids(all, 'particle')).toEqual(['user/class/harf_x']);
    expect(ids(all, 'tawkid')).toEqual(['user/cx/tawkid']);
    expect(ids(all, 'zzzz')).toEqual([]);
  });

  it('from a Latin keyboard: the Arabic label, whose slug was made from the English', () => {
    expect(ids(all, 'mqsm bh')).toEqual(['user/role/sworn_by']);
    expect(ids(all, 'takyd lfZy')).toEqual(['user/cx/tawkid']);
    // خاص ends in ص: a lowercase s finds it as a close match (docs/latin-search.md, case).
    expect(ids(all, 'Hrf Khas')).toEqual(['user/class/harf_x']);
    expect(ids(all, 'Hrf')).toEqual(['user/class/harf_x']);
  });

  it('the list keeps its own order and its own objects, not the ranking', () => {
    // khbr ranks خبر (exact) before خبر كان (prefix); the list does not reorder
    expect(matchingTerms([kana, khabar], 'khbr')).toEqual([kana, khabar]);
    expect(matchingTerms([khabar, kana], 'khbr')[0]).toBe(khabar);
  });
});
