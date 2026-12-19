import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluate } from '../src/advise/compat.ts';
import { newDoc } from '../src/model/create.ts';
import type { AnalysisDoc, AttrValue } from '../src/model/doc.ts';
import { integrityErrors } from '../src/model/integrity.ts';
import { makeView } from '../src/model/view.ts';
import { addImplicitOps, partsInOrder, setTypeOp } from '../src/ops/edit.ts';
import { applyOp, type Op } from '../src/ops/ops.ts';
import { attributeOf, type Paradigm } from '../src/registry/index.ts';
import {
  absentCells,
  allowsSign,
  appliesTo,
  attributeGroups,
  attributesFor,
  babLabel,
  cellOf,
  cellOps,
  conjugate,
  conjugateForms,
  declensionOf,
  entryDifferences,
  entryFactsErrors,
  entryOps,
  estimateFor,
  expectedSign,
  factLabel,
  isMutamakkin,
  isSubstitute,
  type ParadigmBases,
  paradigmOf,
  paradigms,
  passRows,
  ruledOut,
  SIGHA_OF,
  sighaCellOps,
  sighaCells,
  sighaPronoun,
  signSuggestion,
  signsOf,
  staleAttrs,
  valuesFor,
} from '../src/sarf/index.ts';

const ids = () => {
  let i = 0;
  return () => `t${i++}`;
};

/** A one-word analysis whose word has a class and recorded attributes. */
function word(cls: string, attrs: Record<string, AttrValue> = {}, text = 'كَلِمَةٌ') {
  const newId = ids();
  let doc: AnalysisDoc = newDoc(text, newId);
  const id = partsInOrder(makeView(doc))[0]?.id as string;
  const run = (op: Op | null) => {
    if (!op) throw new Error('no op');
    doc = applyOp(doc, op).doc;
    expect(integrityErrors(doc)).toEqual([]);
  };
  run({ op: 'class.set', nodeId: id, wordClass: cls });
  for (const [attr, value] of Object.entries(attrs))
    run({ op: 'attr.set', target: { node: id }, attr, value });
  return {
    id,
    get doc() {
      return doc;
    },
    view: () => makeView(doc),
    run,
  };
}

const ids_ = (xs: { id: string }[]) => xs.map((x) => x.id);

describe('which fields a part shows', () => {
  it('a noun shows the noun’s ṣarf, not a verb’s; a subclass shows its own fields', () => {
    const noun = ids_(attributesFor('class/ism', { group: 'sarf' }));
    expect(noun).toEqual(expect.arrayContaining(['attr/number', 'attr/sarf', 'attr/ending']));
    expect(noun).not.toContain('attr/sigha');
    expect(noun).not.toContain('attr/voice');
    expect(noun).not.toContain('attr/verb_form');
    expect(ids_(attributesFor('class/ism_fail', { group: 'sarf' }))).toContain('attr/verb_form');
    const verb = ids_(attributesFor('class/fiil_mudari'));
    expect(verb).toEqual(
      expect.arrayContaining(['attr/sigha', 'attr/voice', 'attr/irab_sign', 'attr/ending']),
    );
    // A past verb is built: no state or sign of its own.
    expect(ids_(attributesFor('class/fiil_madi'))).not.toContain('attr/irab_sign');
  });

  it('ṣarf stays out of particles, built nouns and frozen verbs', () => {
    const sarf = attributeOf('attr/sarf');
    expect(sarf && appliesTo(sarf, 'class/harf_jarr')).toBe(false);
    expect(sarf && appliesTo(sarf, 'class/damir_muttasil')).toBe(false);
    const vf = attributeOf('attr/verb_form');
    expect(vf && appliesTo(vf, 'class/fiil_madi', { 'attr/conjugability': 'jamid' })).toBe(false);
    expect(vf && appliesTo(vf, 'class/fiil_madi')).toBe(true);
  });

  it('deprecated fields show only where already recorded; an untyped part only universal ones', () => {
    expect(ids_(attributesFor('class/ism'))).not.toContain('attr/niyaba');
    const attrs = { 'attr/niyaba': 'muthanna' };
    expect(ids_(attributesFor('class/ism', { deprecated: 'ifSet', attrs }))).toContain(
      'attr/niyaba',
    );
    const untyped = ids_(attributesFor(undefined));
    expect(untyped).toContain('attr/irab_status');
    expect(untyped).not.toContain('attr/irab_sign');
  });

  it('values are kept to the class, and a heading is never a choice', () => {
    const number = attributeOf('attr/number');
    expect(number && ids_(valuesFor(number, 'class/ism'))).not.toContain('jam');
    expect(number && ids_(valuesFor(number, 'class/fiil'))).toContain('jam');
    const vf = attributeOf('attr/verb_form');
    expect(vf && ids_(valuesFor(vf, 'class/fiil'))).toContain('bab/a_u');
  });

  it('lists the recorded facts a class does not take', () => {
    expect(
      staleAttrs({
        wordClass: 'class/ism',
        attrs: { 'attr/voice': 'majhul', 'attr/gender': 'mudhakkar' },
      }),
    ).toEqual(['attr/voice']);
  });
});

describe('the fourteen cells', () => {
  it('reads a cell back from person, gender and number, never guessing one', () => {
    expect(sighaCells().map((c) => c.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    const at = (attrs: Record<string, string>) => cellOf(attrs)?.n;
    expect(at({ 'attr/person': 'ghaib', 'attr/gender': 'mudhakkar', 'attr/number': 'jam' })).toBe(
      3,
    );
    // A verb recorded with a sound plural before registry 0.3 still reads as #3.
    expect(
      at({
        'attr/person': 'ghaib',
        'attr/gender': 'mudhakkar',
        'attr/number': 'jam_mudhakkar_salim',
      }),
    ).toBe(3);
    expect(at({ 'attr/person': 'mutakallim', 'attr/number': 'mufrad' })).toBe(13);
    expect(at({ 'attr/person': 'mutakallim', 'attr/number': 'muthanna' })).toBe(14);
    expect(at({ 'attr/person': 'ghaib', 'attr/number': 'mufrad' })).toBeUndefined();
  });

  it('records a cell in one step, and the first person without a gender', () => {
    const w = word('class/fiil_madi', { 'attr/gender': 'muannath' }, 'كَتَبْنَا');
    const we = sighaCells().find((c) => c.n === 14);
    w.run(cellOps(w.id, we ?? null));
    const attrs = w.doc.nodes[w.id]?.attrs ?? {};
    expect(attrs).toEqual({ 'attr/person': 'mutakallim', 'attr/number': 'jam' });
    w.run(cellOps(w.id, null));
    expect(w.doc.nodes[w.id]?.attrs).toBeUndefined();
  });

  it('a verb’s ṣīgha adds its pronoun as an implied word, renames it, and clears it', () => {
    const w = word('class/fiil_madi', {}, 'ذَهَبَ');
    const cell = (n: number) => sighaCells().find((c) => c.n === n) ?? null;
    const gen = (() => {
      let i = 100;
      return () => `p${i++}`;
    })();
    w.run(sighaCellOps(w.view(), w.id, cell(1), gen));
    const parts = partsInOrder(w.view());
    expect(parts.map((p) => p.text)).toEqual(['ذَهَبَ', '(هُوَ)']);
    const pron = sighaPronoun(w.view(), w.id);
    expect(pron).toMatchObject({
      implicitKind: 'mustatir',
      wordClass: 'class/damir_mustatir',
      text: 'هُوَ',
      attrs: { [SIGHA_OF]: w.id },
    });
    // In the verb's group, right after it; no role given (the learner's to give).
    expect(parts[1]?.parentId).toBe(parts[0]?.parentId);
    expect(parts[1]?.role).toBeNull();
    // Another cell renames the same pronoun; every ṣīgha gives one (#3, هُمْ).
    w.run(sighaCellOps(w.view(), w.id, cell(3), gen));
    expect(sighaPronoun(w.view(), w.id)).toMatchObject({ id: pron?.id, text: 'هُمْ' });
    expect(partsInOrder(w.view())).toHaveLength(2);
    // Clearing the cell removes it.
    w.run(sighaCellOps(w.view(), w.id, null, gen));
    expect(partsInOrder(w.view()).map((p) => p.text)).toEqual(['ذَهَبَ']);
  });

  it('a pronoun added by hand is never touched; a noun or a pronoun gets none', () => {
    const w = word('class/fiil_madi', {}, 'ذَهَبَ');
    const gen = (() => {
      let i = 100;
      return () => `p${i++}`;
    })();
    w.run(
      addImplicitOps(
        w.view(),
        w.id,
        { implicitKind: 'mustatir', text: 'هو', wordClass: 'class/damir_mustatir' },
        gen,
      ),
    );
    const one = sighaCells().find((c) => c.n === 1) ?? null;
    w.run(sighaCellOps(w.view(), w.id, one, gen));
    expect(partsInOrder(w.view()).map((p) => p.text)).toEqual(['ذَهَبَ', '(هو)']);
    w.run(sighaCellOps(w.view(), w.id, null, gen));
    expect(partsInOrder(w.view()).map((p) => p.text)).toEqual(['ذَهَبَ', '(هو)']);
    const p = word('class/damir_munfasil', {}, 'هُوَ');
    p.run(sighaCellOps(p.view(), p.id, one, gen));
    expect(partsInOrder(p.view())).toHaveLength(1);
  });

  it('a command verb has only the command table’s cells; other classes have all fourteen', () => {
    expect(absentCells('class/fiil_amr')).toEqual([1, 2, 3, 4, 5, 6, 13, 14]);
    expect(absentCells('class/fiil_mudari')).toEqual([]);
    expect(absentCells('class/damir_muttasil')).toEqual([]);
    expect(absentCells(undefined)).toEqual([]);
  });
});

describe('declension classes', () => {
  it('a sound masculine plural takes waw and ya; an attached word takes the same', () => {
    const w = word('class/ism', { 'attr/number': 'jam_mudhakkar_salim' }, 'المُسْلِمُونَ');
    const hit = declensionOf(w.view(), w.id, 'rafa');
    expect(hit?.decl.id).toBe('decl/jam_mudhakkar_salim');
    expect(hit?.certain).toBe(true);
    expect(hit && expectedSign(hit.decl, 'rafa')?.sign).toBe('waw');
    const m = word('class/ism', { 'attr/number': 'mulhaq_bi_jam_mudhakkar' }, 'العَالَمِينَ');
    const mh = declensionOf(m.view(), m.id, 'jarr');
    expect(mh?.decl.id).toBe('decl/mulhaq_bi_jam_mudhakkar');
    expect(mh && expectedSign(mh.decl, 'jarr')?.sign).toBe('ya');
  });

  it('a diptote takes the fatha in jarr, and allows the kasra back', () => {
    const w = word('class/alam', { 'attr/sarf': 'mamnu', 'attr/number': 'mufrad' }, 'إِبْرَاهِيمَ');
    const hit = declensionOf(w.view(), w.id, 'jarr');
    expect(hit?.decl.id).toBe('decl/mamnu_min_sarf');
    expect(hit && expectedSign(hit.decl, 'jarr')?.sign).toBe('fatha');
    expect(hit && allowsSign(hit.decl, 'jarr', 'kasra')).toBe(true);
    expect(isSubstitute('jarr', 'fatha')).toBe(true);
    expect(isSubstitute('rafa', 'damma')).toBe(false);
  });

  it('is uncertain only where an unrecorded fact would change the sign', () => {
    const w = word('class/ism', { 'attr/number': 'mufrad' });
    // Not recorded whether it is a diptote: the same sign in rafa, not in jarr.
    expect(declensionOf(w.view(), w.id, 'rafa')).toMatchObject({
      decl: { id: 'decl/mufrad' },
      certain: true,
    });
    expect(declensionOf(w.view(), w.id, 'jarr')?.certain).toBe(false);
  });

  it('the five nouns only when recorded as such', () => {
    const w = word(
      'class/ism',
      { 'attr/number': 'mufrad', 'attr/lexgroup': 'lex/asma_khamsa' },
      'أَبُوكَ',
    );
    const hit = declensionOf(w.view(), w.id, 'rafa');
    expect(hit?.decl.id).toBe('decl/asma_khamsa');
    expect(hit && expectedSign(hit.decl, 'rafa')).toEqual({ sign: 'waw', also: ['damma'] });
  });

  it('the five verbs from the recorded cell; nothing for an unknown cell or a built word', () => {
    const w = word(
      'class/fiil_mudari',
      { 'attr/person': 'ghaib', 'attr/gender': 'mudhakkar', 'attr/number': 'jam' },
      'يَكْتُبُونَ',
    );
    const hit = declensionOf(w.view(), w.id, 'rafa');
    expect(hit?.decl.id).toBe('decl/af_al_khamsa');
    expect(hit && expectedSign(hit.decl, 'rafa')?.sign).toBe('thubut_nun');
    const v = word('class/fiil_mudari', {}, 'يَكْتُبُ');
    expect(declensionOf(v.view(), v.id, 'rafa')).toBeUndefined();
    const past = word('class/fiil_madi', {}, 'كَتَبَ');
    expect(declensionOf(past.view(), past.id)).toBeUndefined();
  });

  it('hidden vowels follow the ending, with their reason and place', () => {
    expect(estimateFor({ ending: 'maqsur' }, 'nasb')).toMatchObject({
      hidden: true,
      reason: 'taadhdhur',
      places: ['alif', 'alif_mahdhufa', 'akhir'],
    });
    expect(estimateFor({ ending: 'manqus' }, 'nasb')?.hidden).toBe(false);
    const w = word(
      'class/alam',
      {
        'attr/number': 'mufrad',
        'attr/sarf': 'mamnu',
        'attr/ending': 'maqsur',
        'attr/inflection_state': 'rafa',
      },
      'مُوسَى',
    );
    expect(signSuggestion(w.view(), w.id)).toEqual({
      sign: 'damma',
      kind: 'muqaddar',
      reason: 'taadhdhur',
      place: 'alif',
    });
  });
});

describe('the ṣarf pass', () => {
  it('asks a verb its tense, word form, voice and form; a noun its kind, number, ṣarf and ending', () => {
    const kinds = (cls: string, attrs: Record<string, AttrValue> = {}) => {
      const w = word(cls, attrs);
      return passRows(w.view(), w.id).map((r) => (r.kind === 'class' ? 'class' : r.attr.id));
    };
    expect(kinds('class/fiil_mudari')).toEqual([
      'class',
      'attr/sigha',
      'attr/voice',
      'attr/ending',
      'attr/verb_form',
    ]);
    expect(kinds('class/ism')).toEqual(['class', 'attr/number', 'attr/sarf', 'attr/ending']);
    // The cause is asked once the word is recorded as a diptote.
    expect(kinds('class/ism', { 'attr/sarf': 'mamnu' })).toContain('attr/mani_sarf');
    expect(kinds('class/harf_jarr')).toEqual([]);
    expect(kinds('class/damir_munfasil')).toEqual([]);
  });
});

describe('vocab bank facts', () => {
  it('a bank holds the lexical facts its class takes, with known values', () => {
    expect(
      entryFactsErrors('ism', {
        'attr/gender': 'muannath',
        'attr/aql': 'aqil',
        'attr/mani_sarf': 'alamiyya_ujma',
        'attr/root': ['ف', 'ط', 'م'],
      }),
    ).toEqual([]);
    expect(entryFactsErrors('ism', { 'attr/voice': 'majhul' })).toHaveLength(1);
    expect(entryFactsErrors('ism', { 'attr/mani_sarf': 'alamiyya' })).toHaveLength(1);
    expect(entryFactsErrors('ism', { 'attr/root': 'فطم' })).toHaveLength(1);
    expect(
      entryFactsErrors('fil', { 'attr/verb_form': 'bab/a_u', 'attr/transitivity': 'mutaaddi_1' }),
    ).toEqual([]);
    expect(entryFactsErrors('fil', { 'attr/verb_form': 'bab/nope' })).toHaveLength(1);
  });

  it('"Use this entry" is one step, and nothing when the word already agrees', () => {
    const w = word('class/fiil_mudari', {}, 'يَنْصُرُ');
    const facts = { 'attr/verb_form': 'bab/a_u', 'attr/transitivity': 'mutaaddi_1' };
    const op = entryOps(w.id, 'class/fiil_mudari', {}, facts);
    expect(op).toMatchObject({ op: 'batch', label: 'entry' });
    w.run(op);
    expect(w.doc.nodes[w.id]?.attrs).toEqual(facts);
    expect(entryOps(w.id, 'class/fiil_mudari', w.doc.nodes[w.id]?.attrs, facts)).toBeNull();
  });
});

describe('fixes that came with the ṣarf layer', () => {
  it('changing the type clears the facts the new type does not take, in one undo step', () => {
    const w = word(
      'class/fiil_madi',
      { 'attr/voice': 'majhul', 'attr/gender': 'mudhakkar' },
      'كُتِبَ',
    );
    const before = w.doc;
    const op = setTypeOp(w.view(), w.id, 'ism');
    const applied = applyOp(w.doc, op as Op);
    expect(applied.doc.nodes[w.id]?.attrs).toEqual({ 'attr/gender': 'mudhakkar' });
    expect(applyOp(applied.doc, applied.inverse).doc.nodes[w.id]).toEqual(before.nodes[w.id]);
  });

  it('pred/filler_lexgroup reads the word’s own lexical group', () => {
    const w = word('class/fiil_madi', { 'attr/lexgroup': 'lex/kana' }, 'كَانَ');
    const n = w.doc.nodes[w.id];
    if (!n) throw new Error('no node');
    const ctx = { view: w.view(), filler: n, parentId: undefined };
    expect(evaluate({ pred: 'pred/filler_lexgroup', lexgroup: ['lex/kana'] }, ctx)).toBe(true);
    expect(evaluate({ pred: 'pred/filler_lexgroup', lexgroup: ['lex/zanna'] }, ctx)).toBe(false);
  });
});

describe('the course’s conjugation tables', () => {
  const slides = JSON.parse(
    readFileSync(join(import.meta.dirname, 'fixtures/sarf/slides.json'), 'utf8'),
  ) as {
    bases: ParadigmBases;
    tables: Record<string, { expected: Record<string, string> }>;
  };

  it('builds every slide table on فعل, cell for cell (slips the slides print corrected)', () => {
    for (const [id, table] of Object.entries(slides.tables)) {
      const p = paradigmOf(id);
      expect(p, id).toBeDefined();
      const got = Object.fromEntries(
        conjugateForms(slides.bases, p as Paradigm).map((c) => [String(c.n), c.form]),
      );
      expect(got, id).toEqual(table.expected);
    }
  });

  it('builds them on a form’s own model verb', () => {
    const forms = (bab: string, p: string) => conjugate(bab, p).map((c) => c.form);
    expect(forms('bab/a_u', 'past_active').slice(0, 3)).toEqual(['نَصَرَ', 'نَصَرَا', 'نَصَرُوْا']);
    expect(forms('bab/a_u', 'present_active')[13]).toBe('نَنْصُرُ');
    expect(forms('bab/a_u', 'amr')).toEqual(['اُنْصُرْ', 'اُنْصُرَا', 'اُنْصُرُوْا', 'اُنْصُرِيْ', 'اُنْصُرَا', 'اُنْصُرْنَ']);
    expect(forms('bab/form_4', 'present_active')[12]).toBe('أُفْعِلُ');
    // A form with no passive in the slides has no passive table.
    expect(forms('bab/form_4', 'past_passive')).toEqual([]);
    expect(forms('bab/u_u', 'past_passive')).toEqual([]);
  });

  it('keeps a doubled letter, and leaves out Form IX’s cells the slides do not table', () => {
    const ix = conjugate('bab/form_9', 'past_active');
    expect(ix.map((c) => c.n)).toEqual([1, 2, 3, 4, 5]);
    expect(ix[2]?.form).toBe('اِفْعَلُّوْا');
  });

  it('labels a form as the course does', () => {
    expect(babLabel('bab/a_u', 'course')).toBe('(ن)');
    expect(babLabel('bab/form_4', 'course')).toBe('(IV)');
    expect(babLabel('bab/form_4', 'school/tarkib')).toBe('باب الإفعال');
    expect(babLabel('bab/a_u')).toBe('نَصَرَ يَنْصُرُ');
  });
});

describe('class-sensitive fields', () => {
  it('lists the Inspector sections in teaching order and keeps a class of unknown ancestry in scope', () => {
    expect(attributeGroups().map((g) => g.ar)).toEqual(['الإعراب', 'الصرف', 'المعجم']);
    expect(isMutamakkin('class/unknown')).toBe(true);
  });

  it('expands lexical groups with their gloss when present, and gives no choices for free text', () => {
    const group = attributeOf('attr/lexgroup');
    const lemma = attributeOf('attr/lemma');
    if (!group || !lemma) throw new Error('missing lexical fields');
    const groups = valuesFor(group);
    expect(groups).toContainEqual({ id: 'lex/kana', ar: 'الأفعال الناقصة' });
    expect(groups).toContainEqual(
      expect.objectContaining({ id: 'lex/asma_khamsa', en: 'the six nouns' }),
    );
    expect(valuesFor(lemma)).toEqual([]);
  });

  it('losing all children to class filtering drops headings but not selectable parents', () => {
    const children = [{ id: 'jam', ar: 'جمع', applies_to: ['class/fiil'] }];
    const attr = {
      id: 'attr/number',
      ar: 'العدد',
      on: 'leaf' as const,
      values: [
        { id: 'group', ar: 'قسم', heading: true, children },
        { id: 'plural', ar: 'جمع', children },
      ],
    };
    expect(valuesFor(attr, 'class/ism')).toEqual([{ id: 'plural', ar: 'جمع', children: [] }]);
  });

  it('skips groups and does not offer subclass or conjugation-only fields on an implied frozen verb', () => {
    const doc = newDoc('نعم');
    doc.nodes.omitted = {
      id: 'omitted',
      kind: 'implicit',
      implicitKind: 'mahdhuf',
      wordClass: 'class/fiil_madi',
      attrs: { 'attr/conjugability': 'jamid' },
    };
    doc.roots.push('omitted');
    const view = makeView(doc);
    expect(passRows(view, doc.roots[0] as string)).toEqual([]);
    expect(
      passRows(view, 'omitted').map((r) => (r.kind === 'class' ? 'class' : r.attr.id)),
    ).toEqual(['attr/sigha', 'attr/voice']);
  });
});

describe('word forms and their pronouns', () => {
  it('separates a doubled letter before sukūn and takes no vowel when a cell omits its ending', () => {
    const forms = conjugateForms(
      { past: 'مَدَّ' },
      { id: 'past', ar: 'الماضي', base: 'past', cells: [{ n: 13, ending: 'ْتُ' }, { n: 1 }] },
    );
    expect(forms).toEqual([
      { n: 13, form: 'مَدَدْتُ' },
      { n: 1, form: 'مَدّ' },
    ]);
  });

  it('offers course tables in order but no table for an unknown form or paradigm', () => {
    expect(
      paradigms()
        .map((p) => p.id)
        .slice(0, 2),
    ).toEqual(['past_active', 'past_passive']);
    expect(babLabel('bab/other', 'course')).toBe('bab/other');
    expect(conjugate('bab/other', 'amr')).toEqual([]);
    expect(conjugate('bab/a_u', 'other')).toEqual([]);
    expect(
      conjugateForms({ past: '' }, { id: 'past', ar: 'الماضي', base: 'past', cells: [{ n: 1 }] }),
    ).toEqual([]);
  });

  it('an implied object does not occupy the pronoun slot; choosing the same cell twice keeps one pronoun', () => {
    const w = word('class/fiil_madi', {}, 'كتب');
    let i = 0;
    const makeId = () => `added${i++}`;
    w.run(addImplicitOps(w.view(), w.id, { implicitKind: 'mahdhuf', text: 'الدرس' }, makeId));
    const he = sighaCells()[0] ?? null;
    w.run(sighaCellOps(w.view(), w.id, he, makeId));
    const pronoun = sighaPronoun(w.view(), w.id);
    expect(pronoun?.text).toBe('هُوَ');
    w.run(sighaCellOps(w.view(), w.id, he, makeId));
    expect(sighaPronoun(w.view(), w.id)).toEqual(pronoun);
    expect(partsInOrder(w.view()).map((p) => p.text)).toEqual(['كتب', '(هُوَ)', '(الدرس)']);
  });

  it('anchors a pronoun even when the verb stands alone as a root', () => {
    const w = word('class/fiil_madi', {}, 'كتب');
    w.run({ op: 'reparent', nodeId: w.id, newParentId: null });
    w.run(sighaCellOps(w.view(), w.id, sighaCells()[0] ?? null, () => 'pronoun'));
    expect(sighaPronoun(w.view(), w.id)).toMatchObject({ text: 'هُوَ', anchor: { side: 'after' } });
    expect(w.view().parentOf.has('pronoun')).toBe(false);
  });
});

describe('sign suggestions require a supported state and a settled sign', () => {
  it('a singular of unknown ṣarf is uncertain overall but certain for رفع', () => {
    const w = word('class/ism', { 'attr/number': 'mufrad' });
    expect(declensionOf(w.view(), w.id)?.certain).toBe(false);
    expect(signSuggestion(w.view(), w.id)).toBeUndefined();
    const setState = (value: string) =>
      w.run({ op: 'attr.set', target: { node: w.id }, attr: 'attr/inflection_state', value });
    setState('jarr');
    expect(signSuggestion(w.view(), w.id)).toBeUndefined();
    setState('rafa');
    expect(signSuggestion(w.view(), w.id)).toEqual({ sign: 'damma' });
    setState('jazm');
    expect(signSuggestion(w.view(), w.id)).toBeUndefined();
  });

  it('checks recorded class constraints and ignores missing, built and non-word nodes', () => {
    const w = word('class/ism', { 'attr/number': 'muthanna' });
    const hit = declensionOf(w.view(), w.id);
    if (!hit) throw new Error('expected dual');
    expect(ruledOut(w.view(), 'missing', hit.decl)).toBe(true);
    expect(signSuggestion(w.view(), 'missing')).toBeUndefined();
    expect(declensionOf(w.view(), w.doc.roots[0] as string)).toBeUndefined();
    const single = word('class/ism', { 'attr/number': 'mufrad' });
    expect(ruledOut(single.view(), single.id, hit.decl)).toBe(true);
    const built = word('class/ism', { 'attr/bina_marker': 'sukun', 'attr/number': 'muthanna' });
    expect(declensionOf(built.view(), built.id)).toBeUndefined();
    expect(signsOf({ id: 'decl/unlisted', ar: 'غير محدد' })).toEqual({ signs: {} });
  });
});

describe('vocab entry comparison and labels', () => {
  it('lists only conflicting, applicable facts already on both sides', () => {
    const mine = {
      'attr/root': ['ق', 'ر', 'أ'],
      'attr/verb_form': 'bab/a_a',
      'attr/transitivity': 'lazim',
      'attr/voice': 'majhul',
      'attr/lexgroup': 'lex/kana',
    };
    const entry = {
      'attr/root': ['ق', 'ر', 'أ'],
      'attr/verb_form': 'bab/a_i',
      'attr/transitivity': 'mutaaddi_1',
      'attr/voice': 'malum',
      'attr/lexgroup': undefined,
      'attr/conjugability': 'jamid',
    };
    expect(entryDifferences('class/fiil', mine, entry)).toEqual([
      'attr/verb_form',
      'attr/transitivity',
    ]);
    expect(entryDifferences('class/ism', mine, entry)).toEqual([]);
  });

  it('tolerates an unset fact but reports wrong scalar shape and unknown lexical groups', () => {
    expect(
      entryFactsErrors('fil', {
        'attr/verb_form': undefined,
        'attr/transitivity': ['lazim'],
        'attr/lexgroup': 'lex/missing',
      }),
    ).toEqual([
      'attr/transitivity: one value expected',
      'attr/lexgroup: unknown lexical group lex/missing',
    ]);
  });

  it('reads registered values in Arabic, preserving unfamiliar values verbatim', () => {
    for (const [attr, value, label] of [
      ['attr/verb_form', 'bab/a_u', 'نَصَرَ يَنْصُرُ'],
      ['attr/lexgroup', 'lex/kana', 'الأفعال الناقصة'],
      ['attr/gender', 'muannath', 'مؤنث'],
    ] as const) {
      expect(factLabel(attr, value)).toBe(label);
      expect(factLabel(attr, 'other')).toBe('other');
    }
  });
});
