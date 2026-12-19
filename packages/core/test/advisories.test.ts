import { describe, expect, it } from 'vitest';
import { advisories, describeCondition } from '../src/advise/advisories.ts';
import { valueLabel } from '../src/advise/advisory.ts';
import type { Condition } from '../src/registry/index.ts';
import { graph, group, pair } from './model-fixtures.ts';

describe('explaining role conditions', () => {
  const cases: [Condition, string][] = [
    [{ pred: 'pred/filler_class', class: 'class/ism' }, 'expects a اسم'],
    [{ pred: 'pred/filler_head_class', class: ['class/ism', 'class/fiil'] }, 'expects a اسم / فعل'],
    [{ pred: 'pred/filler_lexgroup', lexgroup: 'lex/kana' }, 'expects a word of الأفعال الناقصة'],
    [
      { pred: 'pred/filler_attr', attr: 'attr/gender', value: 'muannath' },
      'expects الجنس = muannath',
    ],
    [
      { pred: 'pred/sibling_attr', role: 'role/fiil', attr: 'attr/voice', value: 'majhul' },
      'expects المعروف والمجهول = majhul on its فعل',
    ],
    [
      { pred: 'pred/filler_facet', facet: 'facet/complexity', value: 'kubra' },
      'expects الكبرى والصغرى = kubra',
    ],
    [{ pred: 'pred/filler_has_child_role', role: 'role/khabar' }, 'expects a خبر inside it'],
    [
      { pred: 'pred/sibling_class', role: 'role/fiil', class: 'class/fiil_madi' },
      'expects its فعل to be a فعل ماض',
    ],
    [
      { pred: 'pred/governor_attr', attr: 'attr/voice', value: ['maalum', 'majhul'] },
      "expects its governor's المعروف والمجهول to be معروف / مجهول",
    ],
    [
      { pred: 'pred/not', of: { pred: 'pred/filler_class', class: 'class/ism' } },
      'not: expects a اسم',
    ],
    [{ pred: 'pred/order' }, 'pred/order'],
  ];
  it.each(cases)('describes %j', (condition, message) => {
    expect(describeCondition(condition)).toBe(message);
  });

  it('looks up registry-valued attributes outside the attribute value tree', () => {
    expect(valueLabel('attr/lexgroup', 'lex/kana')).toBe('الأفعال الناقصة');
  });
});

describe('construction and role fit', () => {
  it('marks custom constructions and roles once, allowing independent overrides', () => {
    const { doc, sentence, firstEdge, secondEdge } = pair('زيد قائم');
    sentence.construction = 'user/cx/my_group';
    firstEdge.role = 'user/role/my_role';
    const override = { rule: 'user/role/my_role#custom', reason: 'my own term' };
    firstEdge.overrides = [override];
    secondEdge.role = 'role/unknown';
    expect(advisories(doc)).toEqual([
      {
        rule: 'user/cx/my_group#custom',
        target: { node: sentence.id },
        severity: 'info',
        message: 'my group is a custom construction, outside the registry.',
      },
      {
        rule: 'user/role/my_role#custom',
        target: { edge: firstEdge.id },
        severity: 'info',
        message: 'my role is a custom role, outside the registry.',
        overridden: override,
      },
    ]);
  });

  it('warns about too many subjects and a missing predicate on the nominal sentence', () => {
    const { doc, sentence, firstEdge, secondEdge } = pair('زيد قائم');
    sentence.construction = 'cx/jumla_ismiyya';
    firstEdge.role = secondEdge.role = 'role/mubtada';
    expect(advisories(doc)).toMatchObject([
      { rule: 'cx/jumla_ismiyya#missing:khabar', severity: 'warn', target: { node: sentence.id } },
      {
        rule: 'cx/jumla_ismiyya#max:mubtada',
        severity: 'warn',
        target: { node: sentence.id },
        message: 'جملة اسمية lists at most 1 مبتدأ; this one has 2.',
      },
    ]);
  });

  it('reports an incompatible group by name only after it has a construction', () => {
    const clause = group('clause', 'cx/jumla_fiiliyya', ['filler', 'role/fiil']);
    const filler = group('filler', null);
    const doc = graph(clause, filler);
    const fitAdvice = () => advisories(doc).filter((a) => a.rule === 'role/fiil#accepts');
    expect(fitAdvice()).toEqual([]);
    filler.construction = 'cx/jumla_ismiyya';
    expect(fitAdvice()).toMatchObject([
      { target: { edge: 'clause:0' }, message: 'The registry does not list جملة اسمية as a فعل.' },
    ]);
  });

  it('leaves an unresolved subject or headless phrase out of agreement checks', () => {
    const clause = group(
      'clause',
      'cx/jumla_fiiliyya',
      ['verb', 'role/fiil'],
      ['subject', 'role/fail'],
    );
    const doc = graph(
      clause,
      {
        id: 'verb',
        kind: 'implicit',
        implicitKind: 'mahdhuf',
        wordClass: 'class/fiil_madi',
        attrs: { 'attr/number': 'jam' },
      },
      { id: 'subject', kind: 'choice', alternatives: [] },
    );
    expect(advisories(doc)).toEqual([]);
    doc.nodes.subject = group('subject', 'cx/murakkab_idafi');
    expect(advisories(doc).map((a) => a.rule)).toEqual([
      'cx/murakkab_idafi#missing:mudaf',
      'cx/murakkab_idafi#missing:mudaf_ilayh',
    ]);
  });
});
