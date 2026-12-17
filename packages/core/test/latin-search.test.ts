import { describe, expect, it } from 'vitest';
import {
  graphTerms,
  hiddenPresets,
  latinQuery,
  presets,
  rankTerms,
  registry,
  searchGraph,
  searchTerms,
  type TermBase,
} from '../src/index.ts';

// Latin-keyboard search through the shared search (docs/latin-search.md): a query typed in Latin
// letters is also read as Arabic and matched against the Arabic and alternative labels. These
// cover every list the app's search boxes search, and the rules that merge the two ways to match.

const ids = (terms: readonly TermBase[], q: string, n = 5) =>
  searchTerms(terms, q)
    .slice(0, n)
    .map((t) => t.id);
const first = (terms: readonly TermBase[], q: string) => ids(terms, q, 1)[0];

describe('every search box finds Arabic by Latin letters', () => {
  it('roles (the role menu): fa3l, mbtda, khbr, mf3wl, mDaf ilyh', () => {
    expect(first(registry.roles, 'fa3l')).toBe('role/fail');
    expect(first(registry.roles, 'mbtda')).toBe('role/mubtada');
    expect(first(registry.roles, 'khbr')).toBe('role/khabar');
    expect(ids(registry.roles, 'mf3wl')).toContain('role/maful_bih');
    expect(first(registry.roles, 'mDaf ilyh')).toBe('role/mudaf_ilayh');
    expect(first(registry.roles, '7rf jr')).toBe('role/harf_jarr');
  });

  it('the exact tier is the reading’s own: fa3l puts فاعل first, exact', () => {
    expect(rankTerms(registry.roles, 'fa3l')[0]).toMatchObject({
      term: { id: 'role/fail' },
      tier: 'exact',
    });
    expect(rankTerms(registry.roles, 'mbtd')[0]).toMatchObject({
      term: { id: 'role/mubtada' },
      tier: 'prefix',
    });
  });

  it('leaving a letter out is forgiven: f3l is the verb, and finds فاعل among the close ones', () => {
    expect(rankTerms(registry.roles, 'f3l')[0]).toMatchObject({
      term: { id: 'role/fiil' },
      tier: 'exact',
    });
    expect(rankTerms(registry.roles, 'na3t')[0]).toMatchObject({
      term: { id: 'role/naat' },
      tier: 'close',
    });
  });

  it('alternative labels (school synonyms) are found too: msnd ilyh is مسند إليه, the mubtada’s', () => {
    expect(first(registry.roles, 'msnd ilyh')).toBe('role/mubtada');
  });

  it('constructions (the group menu)', () => {
    expect(first(registry.constructions, 'jmlt f3lyt')).toBe('cx/jumla_fiiliyya');
    expect(first(registry.constructions, 'jmlh asmyh')).toBe('cx/jumla_ismiyya');
    expect(first(registry.constructions, 'jar wmjrwr')).toBe('cx/jar_majrur');
  });

  it('word classes (Other kinds…, the type menus)', () => {
    expect(first(registry.classes, '3lm')).toBe('class/alam');
    expect(first(registry.classes, 'Dmyr')).toBe('class/damir');
    expect(first(registry.classes, 'Dmyr mtSl')).toBe('class/damir_muttasil');
  });

  it('relations (the relation menu)', () => {
    expect(first(registry.relations, 'alrabT')).toBe('rel/raabit');
    expect(first(registry.relations, 'alt3lq')).toBe('rel/taalluq');
  });

  it('presets (the preset menu)', () => {
    const found = ids(presets(), 'khbr shbh jmlh');
    expect(found).toContain('preset/khabar_shibh_jumla_ism');
    expect(found).toContain('preset/khabar_shibh_jumla_fiil');
  });

  it('implicit pronouns, whose only label is Arabic (the implicit menu)', () => {
    const pronouns = hiddenPresets.map((h) => ({ id: h.ar, ar: h.ar, en: h.en }));
    expect(first(pronouns, 'hw')).toBe('هُوَ');
    expect(first(pronouns, 'hy')).toBe('هِيَ');
    expect(first(pronouns, 'ant')).toBe('أَنْتَ');
    expect(first(pronouns, 'ana')).toBe('أَنَا');
    expect(first(pronouns, 'n7n')).toBe('نَحْنُ');
    // and as they are said, the short final a left out
    expect(first(pronouns, 'huwa')).toBe('هُوَ');
    expect(first(pronouns, 'hiya')).toBe('هِيَ');
    expect(first(pronouns, 'anta')).toBe('أَنْتَ');
  });

  it('the Grammar map’s search (roles, constructions, categories, word classes)', () => {
    expect(searchGraph('mjrwr')[0]?.term.id).toBe('role/majrur');
    expect(searchGraph('Dmyr')[0]?.term.id).toBe('class/damir');
    expect(searchGraph('mf3wl bh')[0]?.term.id).toBe('role/maful_bih');
    expect(searchGraph('jmlh')[0]?.term.id).toBe('cat/jumla');
  });

  it('a learner’s own term, which has an Arabic label and an English slug (My terms)', () => {
    const mine = [
      { id: 'user/role/sworn_by', ar: 'مقسم به', en: 'sworn-by noun' },
      { id: 'user/cx/other', ar: 'تأكيد لفظي' },
    ];
    expect(first(mine, 'mqsm bh')).toBe('user/role/sworn_by');
    expect(first(mine, 'takyd lfZy')).toBe('user/cx/other'); // ظ is Z
  });
});

describe('merging the two ways to match', () => {
  it('Latin keeps its own labels, as before: English glosses and transliterations rank as they did', () => {
    expect(first(registry.roles, 'subject')).toBe('role/fail');
    expect(first(registry.roles, 'fail')).toBe('role/fail');
    expect(first(registry.roles, 'mubtada')).toBe('role/mubtada');
    expect(ids(registry.roles, 'preposition')).toContain('role/harf_jarr');
    expect(first(registry.classes, 'noun')).toBe('class/ism');
  });

  it('the Latin spelling never matches Arabic text, and the reading never matches Latin text', () => {
    // a label that only looks like the reading in Latin letters
    const latinOnly = [{ id: 'x/a', ar: 'سين', en: 'fa3l' }];
    expect(searchTerms(latinOnly, 'fa3l')).toHaveLength(1); // by its English label, as before
    expect(searchTerms([{ id: 'x/b', ar: 'fa3l' }], 'فاعل')).toEqual([]);
    expect(searchTerms([{ id: 'x/b', ar: 'abc' }], 'abc')).toHaveLength(1); // the Latin way, unchanged
  });

  it('at one tier, the Latin spelling comes first; the reading’s labels are shorter and must not win on that', () => {
    // mak: a prefix of the slug makhsus, and (a finds ؤ) a prefix of مؤكد, a shorter label
    const latin = { id: 'x/makhsus', ar: 'سين' };
    const reading = { id: 'x/zzz', ar: 'مؤكد' };
    expect(ids([reading, latin], 'mak')).toEqual(['x/makhsus', 'x/zzz']);
    expect(ids([latin, reading], 'mak')).toEqual(['x/makhsus', 'x/zzz']);
    // and the two readings of one term count once
    expect(searchTerms([{ id: 'x/makhsus', ar: 'مؤكد' }], 'mak')).toHaveLength(1);
  });

  it('a better tier wins whichever way it came: an exact reading beats a close Latin hit', () => {
    const close = { id: 'x/khabar', ar: 'سين' }; // khbr: its skeleton, close
    const exact = { id: 'x/q', ar: 'خبر' }; // khbr: the reading, exact
    expect(rankTerms([close, exact], 'khbr').map((h) => [h.term.id, h.tier])).toEqual([
      ['x/q', 'exact'],
      ['x/khabar', 'close'],
    ]);
  });

  it('inside the reading the usual order holds: exact, then the tighter label, then the caller’s', () => {
    const long = { id: 'x/long', ar: 'خبر كان' }; // خبركان: 6 letters
    const exact = { id: 'x/exact', ar: 'خبر' }; // the whole reading
    const short = { id: 'x/short', ar: 'خبر إن' }; // خبران: 5 letters
    const same = { id: 'x/same', ar: 'خبر هل' }; // خبرهل: 5 letters, as short has
    expect(ids([long, exact, short], 'khbr')).toEqual(['x/exact', 'x/short', 'x/long']);
    expect(ids([short, same], 'khbr')).toEqual(['x/short', 'x/same']);
    expect(ids([same, short], 'khbr')).toEqual(['x/same', 'x/short']);
  });

  it('short readings only ever match a whole label: al, as, is, an, in, on, by, noun', () => {
    // These read as ال, اس, ان, بي, نن: the openings of many labels, and nothing a learner who
    // typed an English word meant. A label that is the whole reading is not an accident.
    for (const q of ['al', 'as', 'is', 'an', 'in', 'on', 'by', 'noun']) {
      const reading = latinQuery(q);
      expect(reading?.letters, q).toBeLessThan(3);
      for (const t of graphTerms()) {
        for (const label of [t.ar, ...(t.alt ?? []).map((a) => a.ar)]) {
          const m = reading?.match(label);
          if (m) expect(m.tier, `${q} ~ ${label}`).toBe(0);
        }
      }
    }
  });

  it('an empty or blank query still returns everything', () => {
    expect(searchTerms(registry.roles, '')).toHaveLength(registry.roles.length);
    expect(searchTerms(registry.roles, '   ')).toHaveLength(registry.roles.length);
  });

  it('Arabic queries are matched exactly as before (the reading adds nothing to them)', () => {
    expect(first(registry.roles, 'فاعل')).toBe('role/fail');
    expect(first(registry.roles, 'فَاعِل')).toBe('role/fail');
    expect(first(registry.roles, 'مضاف اليه')).toBe('role/mudaf_ilayh');
  });
});

describe('does not break on any query', () => {
  const odd = [
    '',
    ' ',
    'مضاف ilyh',
    'fa3l مرفوع',
    'FA3L',
    'fa 3l',
    "fa'il",
    'f a 3 l',
    '3',
    '7',
    '$',
    '*',
    '😀',
    '((',
    '\\',
    '[a-z]+',
    'a'.repeat(300),
    'x'.repeat(5000),
    'مبتدأ'.repeat(40),
    '\u0000',
    '\ud800',
  ];
  it.each(odd)('%j', (q) => {
    expect(() => rankTerms(registry.roles, q)).not.toThrow();
    expect(() => searchGraph(q)).not.toThrow();
  });
});

// موصوف, renamed from منعوت by Tasheel al-Nahw: its id (role/manut) and gloss give no Latin route,
// so a learner typing in lower case finds it through the Arabic reading's close tier.
describe('a renamed term found from a lowercase Latin spelling', () => {
  it('mawsoof finds موصوف; sahib finds صاحب', async () => {
    const { registry, searchTerms } = await import('../src/index.ts');
    expect(searchTerms(registry.roles, 'mawsoof')[0]?.id).toBe('role/manut');
    expect(searchTerms(registry.roles, 'mawsuf')[0]?.id).toBe('role/manut');
  });
});

describe('the role صفة from a Latin keyboard (its id is role/naat)', () => {
  it('Sifa and sifa find the role, not only the word type', async () => {
    const { registry, searchTerms } = await import('../src/index.ts');
    expect(searchTerms(registry.roles, 'Sifa')[0]?.id).toBe('role/naat');
    expect(searchTerms(registry.roles, 'sifa')[0]?.id).toBe('role/naat');
  });
});

// Everything is searchable in Arabic (user, 2026-12-17): the inna-particles by the book's chapter
// heading «الحروف المشبهة بالفعل» (a lexical group the class belongs to), with its vowels, and by
// «إن وأخواتها»; and from Latin letters in lower case.
describe('the inna-particles by every Arabic name', () => {
  it('finds the class and the role by the group’s plural heading, vowelled or not', async () => {
    const { registry, searchTerms, stillOffered } = await import('../src/index.ts');
    const top = (list: readonly { id: string; ar: string }[], q: string) =>
      searchTerms(list, q)[0]?.id;
    for (const q of [
      'الحُرُوفُ المُشَبَّهَةُ بِالفِعْلِ',
      'الحروف المشبهة بالفعل',
      'المشبهة بالفعل',
      'إن وأخواتها',
    ]) {
      expect(top(stillOffered(registry.classes), q), q).toBe('class/harf_nasikh');
      expect(top(stillOffered(registry.roles), q), q).toBe('role/harf_nasikh');
    }
  });

  it('from Latin letters, lowercase h included', async () => {
    const { registry, searchTerms } = await import('../src/index.ts');
    const ids = (q: string) => searchTerms(registry.roles, q).map((r) => r.id);
    expect(ids('huruf mushabbaha')[0]).toBe('role/harf_nasikh');
    expect(ids('huruf')).toContain('role/harf_nasikh');
    expect(ids('inna wa akhawatuha')[0]).toBe('role/harf_nasikh');
  });
});

describe('a role found by the lexical groups it takes', () => {
  it('فعل ناقص by كان وأخواتها and الأفعال الناقصة', async () => {
    const { registry, searchTerms, stillOffered } = await import('../src/index.ts');
    for (const q of ['كان وأخواتها', 'الأفعال الناقصة', 'كاد وأخواتها'])
      expect(searchTerms(stillOffered(registry.roles), q)[0]?.id, q).toBe('role/fiil_naqis');
  });
});
