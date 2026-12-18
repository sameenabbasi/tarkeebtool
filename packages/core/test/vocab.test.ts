import { describe, expect, it } from 'vitest';
import { newDoc } from '../src/model/create.ts';
import { applyOp } from '../src/ops/ops.ts';
import { abwab } from '../src/registry/index.ts';
import { IsmEntry, ParticleEntry, VerbEntry } from '../src/schema/vocab.ts';
import {
  blankEntry,
  entryFacts,
  entryUse,
  factName,
  factNameAr,
  factOptions,
  factOrder,
  factPhrase,
  factValueLabel,
  hasArabic,
  phraseText,
  recordedFacts,
  wordFactFields,
} from '../src/vocab/index.ts';

const issues = (r: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) => (r.error?.issues ?? []).map((i) => `${i.path.join('.')}: ${i.message}`);

describe('blank entries', () => {
  it('fill in only the word as written, and record no fact (no verb form either)', () => {
    expect(blankEntry('ism', 'المَسْجِدِ')).toEqual({
      singular: 'المَسْجِدِ',
      soundPlurals: [],
      brokenPlurals: [],
      english: '',
      root: [],
      facts: {},
    });
    const verb = blankEntry('fil', 'ذَهَبْتُ');
    expect(verb).toEqual({
      past: 'ذَهَبْتُ',
      present: '',
      masdars: [],
      english: '',
      root: [],
      facts: {},
    });
    expect(verb).not.toHaveProperty('formKind');
    expect(blankEntry('harf', 'إِلَى')).toEqual({ particle: 'إِلَى', meaning: '', facts: {} });
  });
});

describe('entry schemas', () => {
  const ism = { singular: 'مَسْجِد' };
  const verb = { past: 'ذَهَبَ', present: 'يَذْهَبُ' };

  it('take a noun root of up to five letters and a verb root of three or four', () => {
    expect(IsmEntry.safeParse({ ...ism, root: ['ع', 'ن', 'ك', 'ب', 'و'] }).success).toBe(true);
    expect(issues(IsmEntry.safeParse({ ...ism, root: ['ع', 'ن', 'ك', 'ب', 'و', 'ت'] }))).toEqual([
      'root: A root has 3 to 5 letters',
    ]);
    expect(issues(IsmEntry.safeParse({ ...ism, root: ['ع', 'ن'] }))).toEqual([
      'root: A root has 3 to 5 letters',
    ]);
    expect(VerbEntry.safeParse({ ...verb, root: ['د', 'ح', 'ر', 'ج'] }).success).toBe(true);
    expect(issues(VerbEntry.safeParse({ ...verb, root: ['ع', 'ن', 'ك', 'ب', 'و'] }))).toEqual([
      'root: A root has 3 to 4 letters',
    ]);
  });

  it('have an optional facts map, and no verb-form fields of their own', () => {
    expect(VerbEntry.parse(verb)).toEqual({
      ...verb,
      masdars: [],
      english: '',
      root: [],
    });
    const withForm = VerbEntry.parse({ ...verb, facts: { 'attr/verb_form': 'bab/a_a' } });
    expect(withForm.facts).toEqual({ 'attr/verb_form': 'bab/a_a' });
    // The old discriminated fields are not part of an entry any more.
    expect(VerbEntry.parse({ ...verb, formKind: 'simple', simplePattern: 3 })).not.toHaveProperty(
      'formKind',
    );
  });

  it('check the facts against the registry, one readable line each', () => {
    expect(
      IsmEntry.safeParse({
        ...ism,
        facts: {
          'attr/gender': 'muannath',
          'attr/mani_sarf': 'alamiyya_ujma',
          'attr/wazn': 'مَفْعِل',
        },
      }).success,
    ).toBe(true);
    expect(issues(IsmEntry.safeParse({ ...ism, facts: { 'attr/voice': 'majhul' } }))).toEqual([
      'facts: attr/voice: not a fact a ism entry holds',
    ]);
    expect(issues(IsmEntry.safeParse({ ...ism, facts: { 'attr/gender': 'nope' } }))).toEqual([
      'facts: attr/gender: nope is not one of its values',
    ]);
    // A noun entry holds no verb form; a verb's must be a bāb id.
    expect(IsmEntry.safeParse({ ...ism, facts: { 'attr/verb_form': 'bab/a_u' } }).success).toBe(
      false,
    );
    expect(issues(VerbEntry.safeParse({ ...verb, facts: { 'attr/verb_form': 'bab/7' } }))).toEqual([
      'facts: attr/verb_form: unknown verb form bab/7',
    ]);
    // The root has its own field.
    expect(issues(IsmEntry.safeParse({ ...ism, facts: { 'attr/root': ['س', 'ج', 'د'] } }))).toEqual(
      ['facts: attr/root: kept in the entry’s root letters, not in its facts'],
    );
    expect(
      ParticleEntry.safeParse({
        particle: 'إِنَّ',
        meaning: 'indeed',
        facts: { 'attr/lexgroup': 'lex/inna' },
      }).success,
    ).toBe(true);
  });
});

describe('the bank forms', () => {
  it('ask each bank for its Word facts (HANDOFF-sarf §8a), from the registry', () => {
    expect(wordFactFields('ism').map((a) => a.id)).toEqual([
      'attr/gender',
      'attr/gender_kind',
      'attr/aql',
      'attr/sarf',
      'attr/mani_sarf',
      'attr/ending',
      'attr/wazn',
    ]);
    expect(wordFactFields('fil').map((a) => a.id)).toEqual([
      'attr/transitivity',
      'attr/conjugability',
      'attr/lexgroup',
    ]);
    expect(wordFactFields('harf')).toEqual([]);
  });

  it('offer a closed list as the course pairs, its headings as groups', () => {
    const [cause] = wordFactFields('ism').filter((a) => a.id === 'attr/mani_sarf');
    const options = factOptions('ism', cause as NonNullable<typeof cause>);
    expect(options.map((o) => ('options' in o ? o.options.length : 0))).toEqual([3, 6, 3]);
    expect(options[1]).toMatchObject({
      label: 'العلمية مع · a name, with',
      options: expect.arrayContaining([
        { value: 'alamiyya_ujma', label: 'العلمية والعجمة · name + foreign (إبراهيم)' },
      ]),
    });
    const [transitivity] = wordFactFields('fil');
    expect(factOptions('fil', transitivity as NonNullable<typeof transitivity>)[1]).toEqual({
      value: 'mutaaddi_1',
      label: 'متعد لمفعول · Transitive',
    });
  });

  it('read a recorded fact Arabic first, a verb form by the course’s letter', () => {
    expect(factValueLabel('attr/verb_form', 'bab/a_i')).toBe('(ض)');
    expect(factValueLabel('attr/verb_form', 'bab/form_10')).toBe('(X)');
    expect(factValueLabel('attr/gender', 'muannath')).toBe('مؤنث · Feminine');
    expect(factValueLabel('attr/lexgroup', 'lex/kana')).toBe('الأفعال الناقصة');
    expect(factValueLabel('attr/wazn', 'فَاعِل')).toBe('فَاعِل');
    expect(
      recordedFacts(
        { 'attr/transitivity': 'lazim', 'attr/verb_form': 'bab/a_u', 'attr/lexgroup': 'lex/kana' },
        { except: ['attr/verb_form'] },
      ).map((f) => [f.name, f.value]),
    ).toEqual([
      ['transitivity', 'لازم · Intransitive'],
      ['lexical group', 'الأفعال الناقصة'],
    ]);
    // Arabic alone where room is short (the table), the English apart for setting it as such.
    expect(recordedFacts({ 'attr/sarf_cause_test': 'x', 'attr/aql': 'aqil' })).toEqual([
      {
        attr: 'attr/aql',
        name: 'human or non-human',
        nameAr: 'العقل',
        value: 'عاقل · human',
        ar: 'عاقل',
        en: 'human',
      },
    ]);
    expect(factValueLabel('attr/mani_sarf', 'alamiyya_ujma', 'ar')).toBe('العلمية والعجمة');
  });

  it('list the six simple forms in the course’s order, then II–X', () => {
    expect(abwab().map((b) => factValueLabel('attr/verb_form', b.id))).toEqual([
      '(ن)',
      '(ض)',
      '(س)',
      '(ف)',
      '(ك)',
      '(ح)',
      '(II)',
      '(III)',
      '(IV)',
      '(V)',
      '(VI)',
      '(VII)',
      '(VIII)',
      '(IX)',
      '(X)',
    ]);
  });
});

describe('"Use this entry"', () => {
  const doc = () => {
    const d = newDoc('بَاعَ');
    const leaf = Object.values(d.nodes).find((n) => n.kind === 'leaf');
    if (leaf?.kind !== 'leaf') throw new Error('no leaf');
    leaf.wordClass = 'class/fiil_madi';
    leaf.attrs = { 'attr/transitivity': 'lazim' };
    return { doc: d, id: leaf.id };
  };
  const entry = {
    root: ['ب', 'ي', 'ع'],
    facts: { 'attr/transitivity': 'mutaaddi_1', 'attr/verb_form': 'bab/a_i' },
  };

  it('copies the entry’s facts and root, root first, whatever order jsonb kept', () => {
    expect(Object.keys(entryFacts(entry))).toEqual([
      'attr/root',
      'attr/verb_form',
      'attr/transitivity',
    ]);
    expect(entryFacts({ root: [], facts: {} })).toEqual({});
    expect(factOrder({ 'attr/lexgroup': 'lex/kana', 'attr/verb_form': 'bab/a_u' })).toEqual([
      'attr/verb_form',
      'attr/lexgroup',
    ]);
  });

  it('previews what it sets and replaces, as the handoff words it, and is one undo step', () => {
    const { doc: d, id } = doc();
    const node = d.nodes[id];
    const use = entryUse(id, 'class/fiil_madi', node?.attrs, entryFacts(entry));
    expect(use?.count).toBe(3);
    expect(use?.sets.map(phraseText)).toEqual(['root ب ي ع', 'form (ض)', 'Transitive']);
    expect(use?.replaces.map(phraseText)).toEqual(['Intransitive']);

    const done = applyOp(d, use?.op as NonNullable<typeof use>['op']);
    expect(done.doc.nodes[id]).toMatchObject({
      attrs: {
        'attr/root': ['ب', 'ي', 'ع'],
        'attr/verb_form': 'bab/a_i',
        'attr/transitivity': 'mutaaddi_1',
      },
    });
    // One inverse undoes the lot.
    expect(applyOp(done.doc, done.inverse).doc.nodes[id]).toEqual(node);
    // Once the word agrees, there is nothing left to use.
    expect(
      entryUse(id, 'class/fiil_madi', done.doc.nodes[id]?.attrs, entryFacts(entry)),
    ).toBeNull();
  });

  it('copies only what the word’s class takes', () => {
    // A particle takes no root and no verb form.
    expect(entryUse('n', 'class/harf_jarr', {}, entryFacts(entry))).toBeNull();
    const noun = entryUse('n', 'class/ism', {}, entryFacts({ root: ['ب', 'ي', 'ت'], facts: {} }));
    expect(noun?.sets.map(phraseText)).toEqual(['root ب ي ت']);
  });
});

describe('reading bank facts without assuming every field is set', () => {
  it('has nothing to preview before choosing an entry and permits facts without a root', () => {
    expect(entryFacts(undefined)).toEqual({});
    expect(recordedFacts(undefined)).toEqual([]);
    const facts = { 'attr/lexgroup': 'lex/kana' };
    expect(entryFacts({ facts })).toEqual(facts);
    expect(factPhrase('attr/lexgroup', 'lex/kana')).toEqual({ value: 'الأفعال الناقصة' });
    expect(factPhrase('attr/wazn', 'فَاعِل')).toEqual({ name: 'pattern', value: 'فَاعِل' });
    expect(factPhrase('attr/irab_sign', 'kasra')).toEqual({ value: 'الكسرة' });
  });

  it('keeps unfamiliar facts readable when there is no matching field, value or group', () => {
    expect(factName('attr/number')).toBe('العدد');
    expect(factName('attr/unknown')).toBe('attr/unknown');
    expect(factNameAr('attr/unknown')).toBe('');
    for (const [key, value] of [
      ['attr/gender', 'other'],
      ['attr/lexgroup', 'lex/unknown'],
    ] as const) {
      expect(factValueLabel(key, value)).toBe(value);
      expect(factPhrase(key, value)).toEqual({ value });
    }
  });

  it('spaces root letters and recognises Arabic in a mixed-language preview', () => {
    const root = factValueLabel('attr/root', ['ب', 'ي', 'ع']);
    expect(root).toBe('ب ي ع');
    expect(hasArabic(`root ${root}`)).toBe(true);
    expect(hasArabic('form (IV)')).toBe(false);
  });

  it('a heading without children remains an empty option group, not a choice', () => {
    expect(
      factOptions('ism', {
        id: 'attr/cause',
        ar: 'سبب',
        on: 'leaf',
        values: [{ id: 'group', ar: 'العلمية', heading: true }],
      }),
    ).toEqual([{ label: 'العلمية', options: [] }]);
  });
});
