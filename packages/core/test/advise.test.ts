import { describe, expect, it } from 'vitest';
import { type Advisory, advisories, openAdvisories } from '../src/advise/advisories.ts';
import { evaluate } from '../src/advise/compat.ts';
import { newDoc } from '../src/model/create.ts';
import type { AnalysisDoc, AttrValue, Id } from '../src/model/doc.ts';
import { integrityErrors } from '../src/model/integrity.ts';
import { allSelections, makeView } from '../src/model/view.ts';
import { groupOp, partsInOrder, setRoleOp } from '../src/ops/edit.ts';
import { applyOp, type Op } from '../src/ops/ops.ts';
import { exampleNames, loadExample } from './examples.ts';
import { pair } from './model-fixtures.ts';

/** A small analysis built through ops, as the editor builds one (integrity after every step). */
function analysis(text: string) {
  let i = 0;
  const newId = () => `t${i++}`;
  let doc: AnalysisDoc = newDoc(text, newId);
  const words = partsInOrder(makeView(doc)).map((p) => p.id);
  const view = () => makeView(doc);
  const run = (op: Op | null) => {
    if (!op) throw new Error('no op');
    doc = applyOp(doc, op).doc;
    expect(integrityErrors(doc)).toEqual([]);
  };
  const e = {
    words,
    get doc() {
      return doc;
    },
    view,
    run,
    /** Word `k` gets a class and recorded facts. */
    word(k: number, cls: string, attrs: Record<string, AttrValue> = {}) {
      const id = words[k] as Id;
      run({ op: 'class.set', nodeId: id, wordClass: cls });
      for (const [attr, value] of Object.entries(attrs))
        run({ op: 'attr.set', target: { node: id }, attr, value });
      return id;
    },
    set(id: Id, attr: string, value?: AttrValue) {
      run({ op: 'attr.set', target: { node: id }, attr, value });
    },
    /** Groups the nodes under a construction and gives each its role, in order. */
    group(ids: Id[], cx: string, roles: string[]) {
      run(groupOp(view(), ids, cx, newId));
      for (const [k, id] of ids.entries()) run(setRoleOp(view(), id, roles[k] ?? null));
      return view().parentOf.get(ids[0] as Id)?.parent.id as Id;
    },
    edgeOf: (id: Id) => view().parentOf.get(id)?.child.edge.id as Id,
    /** The advisories whose rule starts with `prefix`. */
    advise: (prefix = '') => advisories(doc, view()).filter((a) => a.rule.startsWith(prefix)),
    /** Overrides the advisory, as "I mean this" does. */
    override(a: Advisory) {
      run({ op: 'override.add', target: a.target, override: { rule: a.rule, reason: 'mine' } });
    },
  };
  return e;
}

/** An advisory can be overridden on its target; it stays listed, muted, and leaves the count. */
function expectOverridable(e: ReturnType<typeof analysis>, a: Advisory) {
  e.override(a);
  const again = e.advise(a.rule).find((x) => JSON.stringify(x.target) === JSON.stringify(a.target));
  expect(again?.overridden).toMatchObject({ rule: a.rule, reason: 'mine' });
  expect(openAdvisories(e.advise(a.rule))).toEqual([]);
}

describe('one word: the sign against its declension class', () => {
  const noun = (attrs: Record<string, AttrValue>) => {
    const e = analysis('مُسْلِمَاتٍ');
    const id = e.word(0, 'class/ism', attrs);
    return { e, id };
  };

  it('notes a sign the class does not take, and says what it takes', () => {
    const { e, id } = noun({
      'attr/number': 'jam_muannath_salim',
      'attr/inflection_state': 'nasb',
      'attr/irab_sign': 'fatha',
    });
    const [a] = e.advise('attr/irab_sign#declension');
    expect(a).toMatchObject({ severity: 'warn', target: { node: id } });
    expect(a?.message).toBe('جمع المؤنث السالم takes الكسرة in نصب, not الفتحة.');
    expectOverridable(e, a as Advisory);
  });

  it('is silent while the state or the sign is not recorded', () => {
    expect(
      noun({ 'attr/number': 'jam_muannath_salim', 'attr/irab_sign': 'fatha' }).e.advise(
        'attr/irab_sign',
      ),
    ).toEqual([]);
    expect(
      noun({ 'attr/number': 'jam_muannath_salim', 'attr/inflection_state': 'nasb' }).e.advise(
        'attr/irab_sign',
      ),
    ).toEqual([]);
  });

  it('is silent when an unrecorded fact could make the sign right (a diptote in jarr)', () => {
    const facts = {
      'attr/number': 'mufrad',
      'attr/inflection_state': 'jarr',
      'attr/irab_sign': 'fatha',
    };
    const { e, id } = noun(facts);
    expect(e.advise('attr/irab_sign')).toEqual([]);
    e.set(id, 'attr/sarf', 'munsarif');
    expect(e.advise('attr/irab_sign#declension')[0]?.message).toBe(
      'الاسم المفرد takes الكسرة in جر, not الفتحة.',
    );
    e.set(id, 'attr/sarf', 'mamnu');
    expect(e.advise('attr/irab_sign')).toEqual([]);
  });

  it('allows the other signs a class lists (the five nouns with a vowel)', () => {
    const { e } = noun({
      'attr/number': 'mufrad',
      'attr/lexgroup': 'lex/asma_khamsa',
      'attr/inflection_state': 'rafa',
      'attr/irab_sign': 'damma',
    });
    expect(e.advise('attr/irab_sign')).toEqual([]);
  });

  it('is silent for a built word', () => {
    const { e } = noun({
      'attr/irab_status': 'mabni',
      'attr/number': 'jam_muannath_salim',
      'attr/inflection_state': 'nasb',
      'attr/irab_sign': 'fatha',
    });
    expect(e.advise('attr/irab_sign')).toEqual([]);
  });
});

describe('one word: a hidden or visible vowel against the ending', () => {
  const word = (cls: string, attrs: Record<string, AttrValue>, text = 'مُوسَى') => {
    const e = analysis(text);
    const id = e.word(0, cls, attrs);
    return { e, id };
  };
  const maqsur = { 'attr/number': 'mufrad', 'attr/sarf': 'munsarif', 'attr/ending': 'maqsur' };

  it('notes a visible vowel where the ending hides it', () => {
    const { e, id } = word('class/ism', {
      ...maqsur,
      'attr/inflection_state': 'rafa',
      'attr/inflection_kind': 'zahir',
    });
    const [a] = e.advise('attr/inflection_kind#ending');
    expect(a).toMatchObject({ severity: 'warn', target: { node: id } });
    expect(a?.message).toBe('اسم مقصور: in رفع its vowel is مقدر, not ظاهر.');
    expectOverridable(e, a as Advisory);
  });

  it('notes the wrong reason and place for a hidden vowel', () => {
    const { e } = word('class/ism', {
      ...maqsur,
      'attr/inflection_state': 'jarr',
      'attr/inflection_kind': 'muqaddar',
      'attr/taqdir_reason': 'thiqal',
      'attr/sign_place': 'ya',
    });
    expect(e.advise('attr/inflection_kind')).toEqual([]);
    expect(e.advise('attr/taqdir_reason#ending')[0]?.message).toBe(
      'اسم مقصور: its vowel in جر is hidden for التعذر, not الثقل.',
    );
    expect(e.advise('attr/sign_place#ending')[0]?.message).toBe(
      'اسم مقصور: its hidden vowel is said على الألف, على الألف المحذوفة or على آخره, not على الياء.',
    );
  });

  it('notes an estimated vowel where the ending shows it (المنقوص in نصب, a sound ending)', () => {
    const manqus = word(
      'class/ism',
      {
        'attr/number': 'mufrad',
        'attr/sarf': 'munsarif',
        'attr/ending': 'manqus',
        'attr/inflection_state': 'nasb',
        'attr/inflection_kind': 'muqaddar',
      },
      'القَاضِيَ',
    );
    expect(manqus.e.advise('attr/inflection_kind#ending')[0]?.message).toBe(
      'اسم منقوص: in نصب its vowel is ظاهر, not مقدر.',
    );
    const sound = word(
      'class/fiil_mudari',
      {
        'attr/person': 'ghaib',
        'attr/gender': 'mudhakkar',
        'attr/number': 'mufrad',
        'attr/ending': 'sahih',
        'attr/inflection_state': 'rafa',
        'attr/inflection_kind': 'muqaddar',
      },
      'يَكْتُبُ',
    );
    expect(sound.e.advise('attr/inflection_kind#ending')).toHaveLength(1);
  });

  it('reads the reason for ياء المتكلم when no ending row applies', () => {
    const { e } = word(
      'class/ism',
      {
        'attr/number': 'mufrad',
        'attr/sarf': 'munsarif',
        'attr/taqdir_reason': 'munasaba',
        'attr/inflection_state': 'nasb',
        'attr/inflection_kind': 'zahir',
        'attr/sign_place': 'akhir',
      },
      'كِتَابِي',
    );
    expect(e.advise('attr/inflection_kind#ending')).toHaveLength(1);
    expect(e.advise('attr/sign_place#ending')).toHaveLength(1);
  });

  it('is silent where a fact is missing or the table does not decide', () => {
    // No ending and no reason.
    const bare = { 'attr/number': 'mufrad', 'attr/sarf': 'munsarif' };
    expect(
      word('class/ism', {
        ...bare,
        'attr/inflection_state': 'rafa',
        'attr/inflection_kind': 'muqaddar',
      }).e.advise('attr/inflection_kind'),
    ).toEqual([]);
    // No state.
    expect(
      word('class/ism', { ...maqsur, 'attr/inflection_kind': 'zahir' }).e.advise('attr/'),
    ).toEqual([]);
    // Not known whether the sign is a vowel: no sign, no number.
    expect(
      word('class/ism', {
        'attr/ending': 'maqsur',
        'attr/inflection_state': 'rafa',
        'attr/inflection_kind': 'zahir',
      }).e.advise('attr/inflection_kind'),
    ).toEqual([]);
    // A letter sign is never hidden: the five verbs keep their nun whatever the ending.
    expect(
      word(
        'class/fiil_mudari',
        {
          'attr/person': 'ghaib',
          'attr/gender': 'mudhakkar',
          'attr/number': 'jam',
          'attr/ending': 'mutall_waw',
          'attr/inflection_state': 'rafa',
          'attr/inflection_kind': 'zahir',
        },
        'يَدْعُونَ',
      ).e.advise('attr/inflection_kind'),
    ).toEqual([]);
    // Hidden by context (an extra حرف جر), not by the ending.
    expect(
      word('class/ism', {
        ...bare,
        'attr/ending': 'sahih',
        'attr/taqdir_reason': 'harf_jarr_zaid',
        'attr/inflection_state': 'rafa',
        'attr/inflection_kind': 'muqaddar',
      }).e.advise('attr/'),
    ).toEqual([]);
    // ياء المتكلم on a منقوص in نصب: the two rows disagree, and the books word it either way.
    expect(
      word('class/ism', {
        ...bare,
        'attr/ending': 'manqus',
        'attr/taqdir_reason': 'munasaba',
        'attr/inflection_state': 'nasb',
        'attr/inflection_kind': 'muqaddar',
      }).e.advise('attr/'),
    ).toEqual([]);
  });
});

describe('one word: attributes and values against the registry', () => {
  it('notes an attribute the class does not take, as info', () => {
    const e = analysis('كِتَابٌ');
    const id = e.word(0, 'class/ism', { 'attr/voice': 'majhul', 'attr/gender': 'mudhakkar' });
    const [a, ...rest] = e.advise('attr/');
    expect(rest).toEqual([]);
    expect(a).toMatchObject({ rule: 'attr/voice#applies', severity: 'info', target: { node: id } });
    expect(a?.message).toBe('المعروف والمجهول does not apply to a اسم.');
    expectOverridable(e, a as Advisory);
  });

  it('names a frozen verb, and says nothing while the part has no class', () => {
    const e = analysis('نِعْمَ');
    e.word(0, 'class/fiil_madi', { 'attr/conjugability': 'jamid', 'attr/verb_form': 'bab/a_i' });
    expect(e.advise('attr/verb_form#applies')[0]?.message).toBe(
      'وزن الفعل does not apply to a فعل ماض جامد.',
    );
    const untyped = analysis('كِتَابٌ');
    untyped.set(untyped.words[0] as Id, 'attr/irab_sign', 'damma');
    expect(untyped.advise()).toEqual([]);
  });

  it('notes a value the class is not offered, a heading, and a value of no attribute', () => {
    const e = analysis('عُمَرُ');
    const id = e.word(0, 'class/alam', { 'attr/number': 'jam' });
    expect(e.advise('attr/number#value')[0]).toMatchObject({
      severity: 'info',
      target: { node: id },
    });
    expect(e.advise('attr/number#value')[0]?.message).toBe('العدد: جمع is not for a علم.');
    e.set(id, 'attr/number', 'mufrad');
    e.set(id, 'attr/sarf', 'mamnu');
    e.set(id, 'attr/mani_sarf', 'alamiyya');
    expect(e.advise('attr/mani_sarf#value')[0]?.message).toBe(
      'أسباب منع الصرف: العلمية مع is a heading; choose one of the values under it.',
    );
    e.set(id, 'attr/mani_sarf', 'alamiyya_adl');
    e.set(id, 'attr/gender', 'both');
    expect(e.advise('attr/gender#value')[0]?.message).toBe(
      '«both» is not one of the values of الجنس.',
    );
    expect(e.advise('attr/').map((a) => a.rule)).toEqual(['attr/gender#value']);
    expectOverridable(e, e.advise('attr/gender#value')[0] as Advisory);
  });

  it('checks ids from another kind, but not the learner’s own or an open list', () => {
    const e = analysis('كَتَبَ');
    const id = e.word(0, 'class/fiil_madi', { 'attr/verb_form': 'bab/nope' });
    expect(e.advise('attr/verb_form#value')[0]?.message).toBe(
      '«bab/nope» is not a وزن الفعل the registry knows.',
    );
    e.set(id, 'attr/verb_form', 'user/bab/mine');
    e.set(id, 'attr/lexgroup', 'lex/kana');
    e.set(id, 'attr/ilal', 'anything at all');
    expect(e.advise()).toEqual([]);
  });

  it('checks a part with no class against every value, and gives a custom class none', () => {
    const e = analysis('كُتُبٌ');
    e.set(e.words[0] as Id, 'attr/number', 'jam_taksir');
    expect(e.advise()).toEqual([]);
    e.set(e.words[0] as Id, 'attr/number', 'lots');
    expect(e.advise('attr/number#value')).toHaveLength(1);
    e.word(0, 'user/class/mine');
    expect(e.advise('attr/')).toEqual([]);
  });
});

describe('pred/governor_attr: the governor where the analysis shows it', () => {
  /** ضُرِبَ اللِّصُّ: a verb and its نائب فاعل. */
  const passive = (voice?: string) => {
    const e = analysis('ضُرِبَ اللِّصُّ');
    const verb = e.word(0, 'class/fiil_madi', voice ? { 'attr/voice': voice } : {});
    const subj = e.word(1, 'class/ism');
    e.group([verb, subj], 'cx/jumla_fiiliyya', ['role/fiil', 'role/naib_fail']);
    return { e, verb, subj };
  };

  it('reads the sibling the role names (sibling:role/fiil) and words the condition', () => {
    const { e, subj } = passive('maalum');
    const [a] = e.advise('role/naib_fail#requires');
    expect(a).toMatchObject({ severity: 'warn', target: { edge: e.edgeOf(subj) } });
    expect(a?.message).toBe("نائب الفاعل: expects its governor's المعروف والمجهول to be مجهول.");
    expectOverridable(e, a as Advisory);
    expect(passive('majhul').e.advise('role/naib_fail')).toEqual([]);
    expect(passive().e.advise('role/naib_fail')).toEqual([]);
  });

  it('a drawn governor wins; an abstract or cancelled one has nothing to read', () => {
    const { e, verb, subj } = passive('maalum');
    e.run({
      op: 'relation.add',
      relation: {
        id: 'r1',
        type: 'rel/amil',
        from: { abstract: 'abstract/ibtida' },
        to: { node: subj },
      },
    });
    expect(e.advise('role/naib_fail')).toEqual([]);
    e.run({ op: 'relation.remove', relationId: 'r1' });
    e.run({
      op: 'relation.add',
      relation: {
        id: 'r2',
        type: 'rel/amil',
        from: { node: verb },
        to: { node: subj },
        attrs: { status: 'ilgha' },
      },
    });
    expect(e.advise('role/naib_fail')).toEqual([]);
    e.run({ op: 'relation.remove', relationId: 'r2' });
    e.run({
      op: 'relation.add',
      relation: { id: 'r3', type: 'rel/amil', from: { node: verb }, to: { node: subj } },
    });
    expect(e.advise('role/naib_fail#requires')).toHaveLength(1);
  });

  it('skips without a role to name a default (no default governor is computed)', () => {
    const { e, subj } = passive('maalum');
    const view = e.view();
    const ctx = { view, filler: view.doc.nodes[subj] as never, parentId: undefined };
    const cond = { pred: 'pred/governor_attr', attr: 'attr/voice', value: 'majhul' };
    expect(evaluate(cond, ctx)).toBe('skip');
  });
});

describe('agreement: نعت and منعوت', () => {
  /** Two nouns as منعوت and نعت. */
  const phrase = (
    manut: Record<string, AttrValue>,
    naat: Record<string, AttrValue>,
    naatClass = 'class/sifa_mushabbaha',
  ) => {
    const e = analysis('رِجَالٌ كِرَامٌ');
    const m = e.word(0, 'class/ism_jins', manut);
    const n = e.word(1, naatClass, naat);
    e.group([m, n], 'cx/murakkab_tawsifi', ['role/manut', 'role/naat']);
    return { e, m, n };
  };
  const rules = (e: ReturnType<typeof analysis>) => e.advise('role/naat#agree').map((a) => a.rule);

  it('notes case and definiteness, on the نعت’s edge', () => {
    const { e, n } = phrase(
      { 'attr/inflection_state': 'rafa', 'attr/definiteness': 'bi_al' },
      { 'attr/inflection_state': 'nasb', 'attr/definiteness': 'nakira' },
    );
    const [c, d] = e.advise('role/naat#agree');
    expect(c).toMatchObject({
      rule: 'role/naat#agree:case',
      severity: 'warn',
      target: { edge: e.edgeOf(n) },
    });
    expect(c?.message).toBe(
      'صفة: agrees with its موصوف in الإعراب; the موصوف is رفع, this one نصب.',
    );
    expect(d?.message).toBe(
      'صفة: agrees with its موصوف in التعريف والتنكير; the موصوف is معرفة, this one نكرة.',
    );
    expectOverridable(e, c as Advisory);
  });

  it('counts every kind of معرفة as معرفة, and is silent where one side is unrecorded', () => {
    const { e } = phrase({ 'attr/definiteness': 'alam' }, { 'attr/definiteness': 'bi_al' });
    expect(rules(e)).toEqual([]);
    expect(rules(phrase({ 'attr/inflection_state': 'rafa' }, {}).e)).toEqual([]);
  });

  it('is silent on case where the نعت is recorded as taking its neighbour’s vowel', () => {
    const { e } = phrase(
      { 'attr/inflection_state': 'rafa' },
      { 'attr/inflection_state': 'jarr', 'attr/taqdir_reason': 'jiwar' },
    );
    expect(rules(e)).toEqual([]);
  });

  it('notes number and gender, for a singular and a rational plural', () => {
    const one = phrase(
      { 'attr/number': 'mufrad', 'attr/gender': 'mudhakkar' },
      { 'attr/number': 'mufrad', 'attr/gender': 'muannath' },
    );
    expect(one.e.advise('role/naat#agree')[0]?.message).toBe(
      'صفة: agrees with its موصوف in الجنس; the موصوف is مذكر, this one مؤنث.',
    );
    const sound = phrase(
      { 'attr/number': 'jam_mudhakkar_salim', 'attr/gender': 'mudhakkar', 'attr/aql': 'aqil' },
      { 'attr/number': 'mufrad', 'attr/gender': 'muannath' },
    );
    expect(rules(sound.e)).toEqual(['role/naat#agree:number', 'role/naat#agree:gender']);
  });

  it('needs both numbers, and attr/aql on a plural', () => {
    expect(
      rules(
        phrase(
          { 'attr/gender': 'mudhakkar' },
          { 'attr/number': 'mufrad', 'attr/gender': 'muannath' },
        ).e,
      ),
    ).toEqual([]);
    const plural = { 'attr/number': 'jam_taksir', 'attr/gender': 'mudhakkar' };
    expect(
      rules(phrase(plural, { 'attr/number': 'mufrad', 'attr/gender': 'mudhakkar' }).e),
    ).toEqual([]);
  });

  it('allows a non-human plural a plural or a feminine singular (جائز)', () => {
    const plural = {
      'attr/number': 'jam_taksir',
      'attr/gender': 'mudhakkar',
      'attr/aql': 'ghayr_aqil',
    };
    expect(rules(phrase(plural, { 'attr/number': 'mufrad', 'attr/gender': 'muannath' }).e)).toEqual(
      [],
    );
    expect(
      rules(phrase(plural, { 'attr/number': 'jam_muannath_salim', 'attr/gender': 'muannath' }).e),
    ).toEqual([]);
    const masc = phrase(plural, { 'attr/number': 'mufrad', 'attr/gender': 'mudhakkar' });
    expect(masc.e.advise('role/naat#agree').map((a) => a.message)).toEqual([
      'صفة: its موصوف is a plural غير عاقل, which takes a plural or a واحد مؤنث; this one is واحد مذكر.',
    ]);
    expect(
      rules(phrase(plural, { 'attr/number': 'muthanna', 'attr/gender': 'muannath' }).e),
    ).toEqual(['role/naat#agree:number']);
  });

  it('allows a rational broken plural a feminine singular (الأمم الغابرة), not a sound masculine one', () => {
    const umam = { 'attr/number': 'jam_taksir', 'attr/gender': 'muannath', 'attr/aql': 'aqil' };
    expect(rules(phrase(umam, { 'attr/number': 'mufrad', 'attr/gender': 'muannath' }).e)).toEqual(
      [],
    );
  });

  it('a collective, a مصدر نعت and a نعت سببي are not checked in number and gender', () => {
    const qawm = { 'attr/number': 'ism_jam', 'attr/gender': 'mudhakkar' };
    expect(rules(phrase(qawm, { 'attr/number': 'mufrad', 'attr/gender': 'muannath' }).e)).toEqual(
      [],
    );
    const man = { 'attr/number': 'jam_taksir', 'attr/gender': 'mudhakkar', 'attr/aql': 'aqil' };
    const adl = { 'attr/number': 'mufrad', 'attr/gender': 'mudhakkar' };
    expect(rules(phrase(man, adl, 'class/masdar').e)).toEqual([]);
    const { e, n } = phrase(
      { ...man, 'attr/definiteness': 'nakira' },
      { ...adl, 'attr/definiteness': 'bi_al' },
    );
    e.run({ op: 'qualifiers.set', edgeId: e.edgeOf(n), qualifiers: ['qual/naat_sababi'] });
    expect(rules(e)).toEqual(['role/naat#agree:definiteness']);
  });

  it('an اسم تفضيل agrees only with أل', () => {
    const plural = { 'attr/number': 'jam_taksir', 'attr/gender': 'mudhakkar', 'attr/aql': 'aqil' };
    const bare = { 'attr/number': 'mufrad', 'attr/gender': 'mudhakkar' };
    expect(rules(phrase(plural, bare, 'class/ism_tafdil').e)).toEqual([]);
    const withAl = phrase(plural, { ...bare, 'attr/definiteness': 'bi_al' }, 'class/ism_tafdil');
    expect(rules(withAl.e)).toEqual(['role/naat#agree:number']);
  });
});

describe('agreement: خبر مفرد and its مبتدأ', () => {
  const sentence = (
    mubtada: Record<string, AttrValue>,
    khabar: Record<string, AttrValue>,
    khabarClass = 'class/ism_fail',
  ) => {
    const e = analysis('الطَّالِبَانِ مُجْتَهِدٌ');
    const m = e.word(0, 'class/ism_jins', mubtada);
    const k = e.word(1, khabarClass, khabar);
    e.group([m, k], 'cx/jumla_ismiyya', ['role/mubtada', 'role/khabar']);
    return { e, m, k };
  };
  const rules = (e: ReturnType<typeof analysis>) => e.advise('role/khabar').map((a) => a.rule);

  it('notes number and gender, on the خبر’s edge', () => {
    const { e, k } = sentence(
      { 'attr/number': 'muthanna', 'attr/gender': 'mudhakkar' },
      { 'attr/number': 'mufrad', 'attr/gender': 'mudhakkar' },
    );
    const [a] = e.advise('role/khabar#agree');
    expect(a).toMatchObject({ rule: 'role/khabar#agree:number', target: { edge: e.edgeOf(k) } });
    expect(a?.message).toBe(
      'خبر: agrees with its مبتدأ in العدد; the مبتدأ is تثنية, this one واحد.',
    );
    expectOverridable(e, a as Advisory);
  });

  it('allows a non-human plural a feminine singular خبر, but not a rational one', () => {
    const books = {
      'attr/number': 'jam_taksir',
      'attr/gender': 'mudhakkar',
      'attr/aql': 'ghayr_aqil',
    };
    const fem = { 'attr/number': 'mufrad', 'attr/gender': 'muannath' };
    expect(rules(sentence(books, fem).e)).toEqual([]);
    expect(rules(sentence({ ...books, 'attr/aql': 'aqil' }, fem).e)).toEqual([
      'role/khabar#agree:number',
      'role/khabar#agree:gender',
    ]);
    expect(rules(sentence({ ...books, 'attr/aql': undefined as never }, fem).e)).toEqual([]);
  });

  it('is silent for a جامد خبر, a شبه جملة, or a fact recorded on one side only', () => {
    const two = { 'attr/number': 'muthanna', 'attr/gender': 'mudhakkar' };
    const one = { 'attr/number': 'mufrad', 'attr/gender': 'muannath' };
    expect(rules(sentence(two, one, 'class/ism_jins').e)).toEqual([]);
    expect(rules(sentence(two, one, 'class/zarf').e)).toEqual([]);
    expect(rules(sentence(two, { 'attr/gender': 'muannath' }).e)).toEqual([]);
  });

  it('reaches the نواسخ through the construction they derive from', () => {
    const e = analysis('كَانَ الطَّالِبَانِ مُجْتَهِدًا');
    const v = e.word(0, 'class/fiil_madi', { 'attr/lexgroup': 'lex/kana' });
    const m = e.word(1, 'class/ism_jins', { 'attr/number': 'muthanna' });
    const k = e.word(2, 'class/ism_fail', { 'attr/number': 'mufrad' });
    e.group([v, m, k], 'cx/jumla_kana', ['role/fiil_naqis', 'role/ism_kana', 'role/khabar_kana']);
    expect(e.advise('role/khabar_kana#agree').map((a) => a.message)).toEqual([
      'خبر كان: agrees with its اسم كان in العدد; the اسم كان is تثنية, this one واحد.',
    ]);
  });
});

describe('agreement: a verb before its فاعل', () => {
  const clause = (
    verbAttrs: Record<string, AttrValue>,
    subjAttrs: Record<string, AttrValue>,
    subjClass = 'class/ism_jins',
  ) => {
    const e = analysis('قَامُوا الرِّجَالُ');
    const v = e.word(0, 'class/fiil_madi', verbAttrs);
    const s = e.word(1, subjClass, subjAttrs);
    e.group([v, s], 'cx/jumla_fiiliyya', ['role/fiil', 'role/fail']);
    return { e, v, s };
  };

  it('notes a plural verb before a plural noun, on the verb’s edge', () => {
    const { e, v } = clause({ 'attr/number': 'jam' }, { 'attr/number': 'jam_taksir' });
    const [a] = e.advise('role/fiil#agree');
    expect(a).toMatchObject({
      rule: 'role/fiil#agree:number',
      severity: 'warn',
      target: { edge: e.edgeOf(v) },
    });
    expect(a?.message).toBe(
      'فعل: before its فاعل it stays واحد, even when the فاعل is الجمع المكسر; this one is جمع.',
    );
    expectOverridable(e, a as Advisory);
  });

  it('is silent for a singular verb, a pronoun subject, a subject before it, or an unrecorded number', () => {
    expect(
      clause({ 'attr/number': 'mufrad' }, { 'attr/number': 'jam_taksir' }).e.advise('role/fiil'),
    ).toEqual([]);
    expect(
      clause({ 'attr/number': 'jam' }, { 'attr/number': 'jam' }, 'class/damir_muttasil').e.advise(
        'role/fiil',
      ),
    ).toEqual([]);
    expect(clause({}, { 'attr/number': 'jam_taksir' }).e.advise('role/fiil')).toEqual([]);
    expect(clause({ 'attr/number': 'jam' }, {}).e.advise('role/fiil')).toEqual([]);
    const e = analysis('الرِّجَالُ قَامُوا');
    const s = e.word(0, 'class/ism_jins', { 'attr/number': 'jam_taksir' });
    const v = e.word(1, 'class/fiil_madi', { 'attr/number': 'jam' });
    e.group([s, v], 'cx/jumla_fiiliyya', ['role/fail', 'role/fiil']);
    expect(e.advise('role/fiil#agree')).toEqual([]);
  });
});

describe('objects against the verb’s transitivity', () => {
  const clause = (transitivity: string | undefined, objects: number) => {
    const e = analysis('أَعْطَى زَيْدٌ عَمْرًا كِتَابًا');
    const v = e.word(
      0,
      'class/fiil_madi',
      transitivity ? { 'attr/transitivity': transitivity } : {},
    );
    const ids = [v, e.word(1, 'class/alam')];
    const roles = ['role/fiil', 'role/fail'];
    for (let k = 0; k < objects; k++) {
      ids.push(e.word(2 + k, 'class/ism'));
      roles.push('role/maful_bih');
    }
    e.group(ids, 'cx/jumla_fiiliyya', roles);
    return { e, v };
  };

  it('notes more objects than the verb takes, on the verb', () => {
    const { e, v } = clause('mutaaddi_1', 2);
    const [a] = e.advise('attr/transitivity#objects');
    expect(a).toMatchObject({ severity: 'warn', target: { node: v } });
    expect(a?.message).toBe(
      'فعل recorded متعد لمفعول takes at most 1 مفعول به; this clause has 2.',
    );
    expectOverridable(e, a as Advisory);
    expect(clause('mutaaddi_2', 2).e.advise('attr/transitivity')).toEqual([]);
  });

  it('expects none for لازم and for a verb completed by a حرف جر', () => {
    expect(clause('lazim', 1).e.advise('attr/transitivity')[0]?.message).toBe(
      'فعل recorded لازم takes no مفعول به; this clause has 1.',
    );
    expect(clause('mutaaddi_bi_harf', 1).e.advise('attr/transitivity')).toHaveLength(1);
    expect(clause('lazim', 0).e.advise('attr/transitivity')).toEqual([]);
  });

  it('is silent when transitivity is not recorded', () => {
    expect(clause(undefined, 2).e.advise('attr/transitivity')).toEqual([]);
  });
});

describe('the eight spec examples', () => {
  it('raise none of the ṣarf, agreement or governor advisories in any view', () => {
    const fresh = /#(applies|value|declension|ending|objects|agree:)|^role\/naib_fail#requires/;
    for (const name of exampleNames) {
      const doc = loadExample(name);
      for (const select of allSelections(doc))
        expect(advisories(doc, { select }).filter((a) => fresh.test(a.rule))).toEqual([]);
    }
  });
});

describe('word checks when only some facts are known', () => {
  it('reports the first invalid member of a list and leaves derived attributes alone', () => {
    const e = analysis('قَامَ');
    e.word(0, 'class/fiil_madi', {
      'attr/lexgroup': ['lex/kana', 'lex/unknown', 'lex/another'],
      'attr/sigha': '1',
    });
    expect(e.advise().map((a) => a.message)).toEqual([
      '«lex/unknown» is not a المجموعة المعجمية the registry knows.',
    ]);
  });

  it('uses the recorded sign before a declension with both letter and vowel signs', () => {
    const e = analysis('أَبُو');
    const id = e.word(0, 'class/ism', {
      'attr/number': 'mufrad',
      'attr/lexgroup': 'lex/asma_khamsa',
      'attr/inflection_state': 'rafa',
      'attr/ending': 'sahih',
      'attr/inflection_kind': 'muqaddar',
    });
    const ending = () => e.advise('attr/inflection_kind#ending');
    expect(ending()).toEqual([]);
    e.set(id, 'attr/irab_sign', 'waw');
    expect(ending()).toEqual([]);
    e.set(id, 'attr/irab_sign', 'damma');
    expect(ending()).toMatchObject([{ severity: 'warn', target: { node: id } }]);
    e.set(id, 'attr/irab_sign', 'unknown');
    expect(ending()).toEqual([]);
    expect(e.advise('attr/irab_sign#declension')[0]?.message).toContain('الواو or الضمة');
    // A noun has no jazm row. A stray state is not evidence for a conflicting sign.
    e.set(id, 'attr/inflection_state', 'jazm');
    expect(e.advise('attr/irab_sign#declension')).toEqual([]);
  });

  it('does not infer the ending from a reason shared by several endings', () => {
    const e = analysis('القَاضِي');
    e.word(0, 'class/ism', {
      'attr/inflection_state': 'rafa',
      'attr/irab_sign': 'damma',
      'attr/inflection_kind': 'muqaddar',
      'attr/taqdir_reason': 'thiqal',
    });
    expect(e.advise('attr/inflection_kind')).toEqual([]);
  });
});

describe('agreement with incomplete or overridden facts', () => {
  it('compares a built word by position, not when the position is none or unknown', () => {
    const { doc, sentence, first, second, firstEdge, secondEdge } = pair('هذا الكريم');
    sentence.construction = 'cx/murakkab_tawsifi';
    firstEdge.role = 'role/manut';
    first.wordClass = 'class/ism_ishara';
    first.attrs = { 'attr/irab_status': 'mabni' };
    secondEdge.role = 'role/naat';
    second.wordClass = 'class/sifa_mushabbaha';
    second.attrs = { 'attr/inflection_state': 'nasb' };
    const checks = () => advisories(doc).filter((a) => a.rule === 'role/naat#agree:case');
    expect(checks()).toEqual([]);
    firstEdge.position = 'none';
    expect(checks()).toEqual([]);
    firstEdge.position = 'rafa';
    expect(checks()).toMatchObject([
      { target: { edge: secondEdge.id }, message: expect.stringContaining('رفع, this one نصب') },
    ]);
  });

  it('uses recorded derivation in preference to the predicate class, and needs a subject', () => {
    const { doc, sentence, first, second, firstEdge, secondEdge } = pair('الطالبان مجتهد');
    sentence.construction = 'cx/jumla_ismiyya';
    first.wordClass = 'class/ism';
    first.attrs = { 'attr/number': 'muthanna' };
    secondEdge.role = 'role/khabar';
    second.wordClass = 'class/ism_fail';
    second.attrs = { 'attr/number': 'mufrad' };
    const checks = () => advisories(doc).filter((a) => a.rule === 'role/khabar#agree:number');
    expect(checks()).toEqual([]);
    firstEdge.role = 'role/mubtada';
    expect(checks()).toHaveLength(1);
    second.attrs['attr/derivation'] = 'jamid';
    expect(checks()).toEqual([]);
  });

  it('needs a visible verb before a locatable subject to compare their numbers', () => {
    const { doc, sentence, first, second, firstEdge, secondEdge } = pair('قاموا الرجال');
    sentence.construction = 'cx/jumla_fiiliyya';
    firstEdge.role = 'role/fiil';
    secondEdge.role = 'role/fail';
    first.wordClass = 'class/fiil_madi';
    first.attrs = { 'attr/number': 'jam' };
    second.wordClass = 'class/ism';
    second.attrs = { 'attr/number': 'jam_taksir' };
    const checks = () => advisories(doc).filter((a) => a.rule === 'role/fiil#agree:number');
    expect(checks()).toHaveLength(1);
    const subject = doc.segments[second.segmentId];
    if (!subject) throw new Error('missing subject segment');
    delete doc.segments[second.segmentId];
    expect(checks()).toEqual([]);
    doc.segments[second.segmentId] = subject;
    doc.nodes[first.id] = {
      id: first.id,
      kind: 'implicit',
      implicitKind: 'mahdhuf',
      attrs: first.attrs,
      wordClass: first.wordClass,
    };
    expect(checks()).toEqual([]);
  });
});
