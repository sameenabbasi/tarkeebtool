import { describe, expect, it } from 'vitest';
import {
  acceptanceMatches,
  attrValue,
  evaluate,
  fillerCategories,
  headClass,
  orderSuggestion,
  roleFit,
  rolesOfferedBy,
  roleUsage,
} from '../src/advise/compat.ts';
import { makeView } from '../src/model/view.ts';
import type { Role } from '../src/registry/index.ts';
import { graph, group, pair } from './model-fixtures.ts';

describe('conditions on the filler and its surroundings', () => {
  it('a quotation yields both its own category and the ancestor nominal category', () => {
    const filler = group('quote', 'cx/hikaya');
    const ctx = { view: makeView(graph(filler)), filler, parentId: undefined };
    expect(fillerCategories(ctx.view, filler)).toEqual(new Set(['cat/mahki', 'cat/ism']));
    expect(evaluate({ pred: 'pred/filler_cat', cat: 'cat/ism' }, ctx)).toBe(true);
    expect(evaluate({ pred: 'pred/filler_cat', cat: 'cat/jumla' }, ctx)).toBe(false);
    expect(evaluate({ pred: 'pred/filler_cat', cat: undefined }, ctx)).toBe(false);
    expect(evaluate({ pred: 'pred/filler_head_class', class: 'class/ism' }, ctx)).toBe('skip');
  });

  it('does not infer a class or category from an unresolved choice', () => {
    const choice = { kind: 'choice' as const, id: 'choice', alternatives: [] };
    const doc = graph(choice);
    const view = makeView(doc);
    expect(headClass(view, view.resolve('choice'))).toBeUndefined();
    expect(fillerCategories(view, view.resolve('choice'))).toEqual(new Set());
  });

  it('checks only the recorded construction, child roles and head attributes', () => {
    const { doc, sentence, first, firstEdge } = pair('كتاب النحو');
    const view = makeView(doc);
    const ctx = { view, filler: sentence, parentId: undefined };
    expect(fillerCategories(view, sentence)).toEqual(new Set());
    expect(evaluate({ pred: 'pred/filler_cx', cx: 'cx/murakkab_idafi' }, ctx)).toBe(false);
    expect(evaluate({ pred: 'pred/filler_has_child_role', role: 'role/mudaf' }, ctx)).toBe(false);
    first.attrs = { 'attr/gender': 'mudhakkar' };
    expect(attrValue(view, sentence, 'attr/gender')).toBeUndefined();
    sentence.construction = 'cx/murakkab_idafi';
    firstEdge.role = 'role/mudaf';
    expect(attrValue(makeView(doc), sentence, 'attr/gender')).toBe('mudhakkar');
  });

  it('matches sibling subclasses and multi-valued attributes, skipping absent siblings or values', () => {
    const { doc, sentence, first, firstEdge, second } = pair('ضرب زيد');
    firstEdge.role = 'role/fiil';
    const ctx = { view: makeView(doc), filler: second, parentId: sentence.id };
    const cls = { pred: 'pred/sibling_class', role: 'role/fiil', class: 'class/fiil' };
    const attr = { pred: 'pred/sibling_attr', role: 'role/fiil', attr: 'attr/root', value: 'ر' };
    expect(evaluate(cls, ctx)).toBe('skip');
    first.wordClass = 'class/fiil_madi';
    first.attrs = { 'attr/root': ['ض', 'ر', 'ب'] };
    expect(evaluate(cls, ctx)).toBe(true);
    expect(evaluate({ ...cls, class: 'class/ism' }, ctx)).toBe(false);
    expect(evaluate(attr, ctx)).toBe(true);
    expect(evaluate({ ...attr, value: 'ك' }, ctx)).toBe(false);
    expect(evaluate(attr, { ...ctx, filler: first })).toBe('skip');
    expect(evaluate(cls, { ...ctx, parentId: undefined })).toBe('skip');
    expect(
      evaluate({ pred: 'pred/filler_facet', facet: 'facet/complexity', value: 'kubra' }, ctx),
    ).toBe('skip');
  });

  it('distinguishes known and unknown parent constructions from unsupported conditions', () => {
    const { doc, sentence, first } = pair('قام زيد');
    const ctx = { view: makeView(doc), filler: first, parentId: sentence.id };
    const parent = { pred: 'pred/parent_cx', cx: 'cx/jumla_fiiliyya' };
    const school = { pred: 'pred/school', in: ['school/tarkib'] };
    expect(evaluate(parent, { ...ctx, parentId: undefined })).toBe(false);
    expect(evaluate(parent, ctx)).toBe(false);
    expect(evaluate({ pred: 'pred/any', of: [parent, school] }, ctx)).toBe('skip');
    sentence.construction = 'cx/jumla_fiiliyya';
    expect(evaluate(parent, ctx)).toBe(true);
    expect(evaluate({ pred: 'pred/any', of: [parent, school] }, ctx)).toBe(true);
  });

  it('an unconstrained role fits even though an acceptance without a selector does not match', () => {
    const { doc, sentence, first } = pair('قام زيد');
    const view = makeView(doc);
    const role: Role = {
      id: 'user/role/free',
      ar: 'حر',
      family: 'user/family/mine',
      case: 'none',
      parents: ['any'],
    };
    expect(acceptanceMatches(view, {}, first)).toBe(false);
    expect(roleFit(view, role, first, sentence.id)).toEqual({ fit: 'fits', failed: [] });
  });
});

describe('relation selectors in a filler subtree', () => {
  const link = (to: string) => ({ pred: 'pred/filler_contains_relation', rel: 'rel/raabit', to });

  it('requires a link to the selected node, not just another node or edge', () => {
    const parent = group(
      'parent',
      'cx/jumla_ismiyya',
      ['subject', 'role/mubtada'],
      ['predicate', 'role/khabar'],
    );
    const filler = group('predicate', 'cx/jumla_fiiliyya', ['pronoun', 'role/fail']);
    const doc = graph(
      parent,
      filler,
      { id: 'subject', kind: 'implicit', implicitKind: 'mahdhuf' },
      { id: 'pronoun', kind: 'implicit', implicitKind: 'mustatir' },
    );
    const check = (to: string) =>
      evaluate(link(to), { view: makeView(doc), filler, parentId: parent.id });
    doc.relations = {
      edge: {
        id: 'edge',
        type: 'rel/coref',
        from: { node: 'predicate' },
        to: { edge: 'parent:0' },
      },
      missing: {
        id: 'missing',
        type: 'rel/coref',
        from: { node: 'predicate' },
        to: { node: 'lost' },
      },
      other: { id: 'other', type: 'rel/coref', from: { node: 'pronoun' }, to: { node: 'subject' } },
    };
    expect(check('relation:rel/coref')).toBe('skip');
    expect(check('sibling:role/fiil')).toBe('skip');
    expect(check('governor')).toBe('skip');
    expect(check('unknown')).toBe('skip');
    doc.relations['subject-link'] = {
      id: 'subject-link',
      type: 'rel/coref',
      from: { node: 'predicate' },
      to: { node: 'subject' },
    };
    expect(check('relation:rel/coref')).toBe(false);
    doc.relations.link = {
      id: 'link',
      type: 'rel/raabit',
      from: { node: 'pronoun' },
      to: { node: 'subject' },
    };
    expect(check('relation:rel/coref')).toBe(true);
    expect(check('parent')).toBe(false);
    doc.relations.governor = {
      id: 'governor',
      type: 'rel/amil',
      from: { node: 'subject' },
      to: { node: 'predicate' },
    };
    expect(check('governor')).toBe(true);
  });
});

describe('role menus and word order', () => {
  it('counts filled role edges across documents, not empty slots, unlabelled parts or non-groups', () => {
    const { doc, sentence, firstEdge } = pair('قام زيد');
    firstEdge.role = 'role/fiil';
    sentence.children.push({ id: 'hole', childId: null, role: 'role/fail' });
    const another = pair('جاء عمرو');
    another.firstEdge.role = 'role/fiil';
    another.secondEdge.role = 'role/fail';
    expect(roleUsage([doc, another.doc])).toEqual({ 'role/fiil': 2, 'role/fail': 1 });
    expect(rolesOfferedBy(null)).toEqual([]);
  });

  it('suggests only for reversed siblings with known, unfixed roles and no prior qualifier', () => {
    const { doc, first, second, sentence, firstEdge, secondEdge } = pair('زيد قام');
    const suggestion = (id: string) => orderSuggestion(makeView(doc), id);
    expect(suggestion(first.id)).toBeUndefined();
    firstEdge.role = 'role/fail';
    secondEdge.role = 'role/fiil';
    expect(suggestion(first.id)).toBeUndefined();
    sentence.construction = 'cx/jumla_fiiliyya';
    expect(suggestion(first.id)).toBe('qual/muqaddam');
    expect(suggestion(second.id)).toBe('qual/muakhkhar');
    secondEdge.qualifiers = ['qual/muakhkhar'];
    expect(suggestion(second.id)).toBeUndefined();
    sentence.construction = 'cx/murakkab_idafi';
    firstEdge.role = 'role/mudaf_ilayh';
    secondEdge.role = 'role/mudaf';
    expect(suggestion(first.id)).toBeUndefined();
  });

  it('ignores unstated parts and roles outside the construction when comparing order', () => {
    const { doc, sentence, first, second, firstEdge, secondEdge } = pair('قام زيد');
    sentence.construction = 'cx/jumla_fiiliyya';
    firstEdge.role = 'role/fiil';
    secondEdge.role = 'role/fail';
    doc.nodes.hidden = { id: 'hidden', kind: 'implicit', implicitKind: 'mahdhuf' };
    sentence.children.push({ id: 'object', childId: 'hidden', role: 'role/maful_bih' });
    expect(orderSuggestion(makeView(doc), 'hidden')).toBeUndefined();
    expect(orderSuggestion(makeView(doc), second.id)).toBeUndefined();
    secondEdge.role = 'user/role/mine';
    delete doc.segments[first.segmentId];
    expect(orderSuggestion(makeView(doc), first.id)).toBeUndefined();
  });
});
