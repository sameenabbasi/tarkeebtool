import { describe, expect, it } from 'vitest';
import { newDoc } from '../src/model/create.ts';
import type { AnalysisDoc, CompositionNode, LeafNode, RoleEdge } from '../src/model/doc.ts';
import { makeView } from '../src/model/view.ts';
import { analysisFacts } from '../src/project/facts.ts';
import { irab } from '../src/project/irab.ts';
import { narrative } from '../src/project/narrative.ts';
import { sarf } from '../src/project/sarf.ts';

// Start mid-edit and address words and their edges by surface order.
function draft(text: string) {
  let next = 0;
  const doc = newDoc(text, () => `n${next++}`);
  const nodes = Object.values(doc.nodes);
  const sentence = nodes.find((n) => n.kind === 'composition' && !n.construction);
  if (sentence?.kind !== 'composition') throw new Error('no sentence');
  const leaves = nodes.filter((n) => n.kind === 'leaf');
  const word = (i: number): LeafNode => {
    const leaf = leaves[i];
    if (!leaf) throw new Error(`no word ${i}`);
    return leaf;
  };
  const edge = (i: number): RoleEdge => {
    const child = sentence.children[i];
    if (!child) throw new Error(`no edge ${i}`);
    return child;
  };
  return { doc, sentence, word, edge };
}

function group(
  doc: AnalysisDoc,
  id: string,
  construction: string,
  children: RoleEdge[],
): CompositionNode {
  const node: CompositionNode = { kind: 'composition', id, construction, children };
  doc.nodes[id] = node;
  return node;
}

describe('projection of drawn relations', () => {
  it('quotes a governor by its word, group or implied text; a governor outside the view is not named', () => {
    const { doc, word, edge, sentence } = draft('قرأ زيد كتابه');
    word(0).wordClass = 'class/fiil_madi';
    edge(0).role = 'role/fiil';
    edge(1).role = 'role/fail';
    edge(2).role = 'role/maful_bih';
    word(2).attrs = { 'attr/inflection_state': 'nasb' };
    const to = { node: word(2).id };
    const governor = { id: 'governor', type: 'rel/amil', from: { node: word(0).id }, to };
    doc.relations = {
      external: { id: 'external', type: 'rel/amil', from: { context: 'speaker' }, to },
      governor,
      context: { id: 'context', type: 'rel/xref', from: { external: { doc: 'other' } }, to },
    };
    expect(irab(doc)[2]?.text).toBe('كتابه: مفعول به منصوب بـ«قرأ».');
    group(doc, 'clause', 'cx/jumla_fiiliyya', sentence.children.splice(0, 2));
    sentence.children.unshift({ id: 'clause-edge', role: null, childId: 'clause' });
    governor.from = { node: 'clause' };
    expect(irab(doc)[2]?.text).toBe('كتابه: مفعول به منصوب بـ«قرأ زيد».');
    doc.nodes.omitted = { kind: 'implicit', id: 'omitted', implicitKind: 'mahdhuf', text: 'أعني' };
    governor.from = { node: 'omitted' };
    expect(irab(doc)[2]?.text).toBe('كتابه: مفعول به منصوب.');
    doc.roots.push('omitted');
    expect(irab(doc)[2]?.text).toBe('كتابه: مفعول به منصوب بـ«أعني».');
  });

  it('says a drawn attachment once, whether or not the role already says it', () => {
    const { doc, word, edge } = draft('جلس هنا');
    const from = { node: word(1).id };
    const to = { node: word(0).id };
    doc.relations = { link: { id: 'link', type: 'rel/taalluq', from, to } };
    expect(irab(doc)[1]?.text).toBe('هنا: متعلق بـ«جلس».');
    edge(1).role = 'role/mutaalliq';
    expect(irab(doc)[1]?.text).toBe('هنا: متعلق بـ«جلس».');
    doc.roots = [word(1).id];
    expect(irab(doc)[0]?.body).toBe('.');
  });

  it('quotes a relation without its own formula and keeps unfamiliar labels readable', () => {
    const { doc, word, edge } = draft('زيد هو');
    const from = { node: word(1).id };
    const to = { node: word(0).id };
    doc.relations = {
      same: { id: 'same', type: 'rel/coref', from, to },
      old: { id: 'old', type: 'rel/old', from, to },
    };
    edge(1).role = 'role/mubtada';
    edge(1).qualifiers = ['qual/old'];
    expect(irab(doc)[1]?.body).toBe('مبتدأ qual/old، والإحالة «زيد»، وrel/old «زيد».');
    expect(narrative(doc)[0]?.text).toBe('هو = مبتدأ (Subject).');
  });
});

describe('partially labelled words', () => {
  it('reads legacy tense for an enhanced verb and names a distinct role', () => {
    const { doc, word, edge } = draft('أصبح');
    word(0).wordClass = 'class/fiil';
    word(0).attrs = { 'attr/tense': 'madi', 'attr/verb_form': 'bab/form_4' };
    edge(0).role = 'role/fiil_naqis';
    expect(sarf(doc, makeView(doc))[0]?.text).toBe('أصبح: فعل ماض، على وزن أَفْعَلَ.');
    expect(narrative(doc).map((l) => l.text)).toEqual([
      'أصبح = فعل ماض (Past-tense verb) on باب الإفعال, and is the فعل ناقص (Imperfect Verb).',
    ]);
    word(0).wordClass = 'class/fiil_madi';
    expect(irab(doc)[0]?.text).toBe('أصبح: فعل ماض، فعل ناقص.');
  });

  it('does not supply a missing governor, including for a verb with no parent', () => {
    const { doc, word } = draft('يكتب');
    word(0).wordClass = 'class/fiil_mudari';
    word(0).attrs = { 'attr/inflection_state': 'jazm' };
    expect(irab(doc)[0]?.text).toBe('يكتب: فعل مضارع مجزوم.');
    doc.roots = [word(0).id];
    expect(irab(doc)[0]?.text).toBe('يكتب: فعل مضارع مجزوم.');
    expect(narrative(doc)).toEqual([]);
  });

  it('preserves the recorded bināʾ even when the role is silent', () => {
    const { doc, word, edge } = draft('هذا');
    edge(0).role = 'role/manut';
    word(0).attrs = { 'attr/irab_status': 'mabni', 'attr/bina_marker': 'sukun' };
    expect(irab(doc)[0]?.body).toBe('مبني على السكون.');
    delete word(0).attrs;
    expect(irab(doc)[0]?.body).toBe('.');
  });

  it('never explains a sign by an obsolete reason that conflicts with a settled number', () => {
    const { doc, word, edge } = draft('طالبين');
    word(0).wordClass = 'class/ism';
    edge(0).role = 'role/majrur';
    word(0).attrs = {
      'attr/number': 'muthanna',
      'attr/inflection_state': 'jarr',
      'attr/irab_sign': 'fatha',
      'attr/niyaba': 'mamnu_min_sarf',
    };
    expect(irab(doc)[0]?.body).toBe('مجرور وعلامة جره الفتحة نيابة عن الكسرة.');
  });

  it('leaves implicit words in reading order and distinguishes omitted text from an omitted role', () => {
    const { doc, sentence } = draft('زيد');
    doc.nodes.particle = {
      kind: 'implicit',
      id: 'particle',
      implicitKind: 'mahdhuf',
      wordClass: 'class/harf',
      attrs: { 'attr/lemma': 'في' },
    };
    doc.nodes.pronoun = {
      kind: 'implicit',
      id: 'pronoun',
      implicitKind: 'mustatir',
      text: 'هو',
      attrs: { 'attr/lemma': 'هو' },
    };
    sentence.children.push({ id: 'p', childId: 'particle', role: 'role/harf_jarr' });
    doc.roots.push('pronoun');
    expect(irab(doc)[1]?.text).toBe('(∅): حرف محذوف، حرف جر.');
    doc.nodes.particle.wordClass = 'class/harf_jarr';
    expect(irab(doc)[1]?.text).toBe('(∅): حرف جر محذوف.');
    expect(sarf(doc).map((l) => l.text)).toEqual(['(∅): من في.', '(هو): من هو.']);
    expect(analysisFacts(makeView(doc)).get('pronoun')).toMatchObject({ inside: undefined });
  });

  it('places a hidden pronoun and says its inner role on its host', () => {
    const { doc, sentence, edge, word } = draft('كتب');
    word(0).wordClass = 'class/fiil_madi';
    edge(0).role = 'role/fiil';
    doc.nodes.hidden = { kind: 'implicit', id: 'hidden', implicitKind: 'contained', text: 'هو' };
    group(doc, 'possessed', 'cx/murakkab_idafi', [
      { id: 'h', childId: 'hidden', role: 'role/mudaf' },
    ]);
    sentence.children.push({ id: 'object', role: 'role/maful_bih', childId: 'possessed' });
    expect(irab(doc).map((l) => l.text)).toEqual([
      'كتب: فعل ماض، وفيه ضمير مستتر تقديره «هو» في محل نصب مفعول به، وهو مضاف.',
    ]);
  });
});

describe('unfinished groups and readings', () => {
  it('names a connection without inventing a target', () => {
    const { doc, sentence, edge } = draft('في الدار');
    edge(0).role = 'role/harf_jarr';
    edge(1).role = 'role/majrur';
    group(doc, 'pp', 'cx/jar_majrur', sentence.children);
    sentence.children = [{ id: 'link', childId: 'pp', role: 'role/mutaalliq' }];
    expect(narrative(doc).at(-1)?.text).toBe(
      'The جر (Preposition) along with its مجرور (Genitive) join up to become متعلِّق (Connected).',
    );
  });

  it('quotes a governing word by itself when its head role has no spoken label', () => {
    const { doc, sentence, edge } = draft('قارئ كتاب الطالب');
    sentence.construction = 'cx/ism_amil';
    edge(0).role = 'role/amil_wasf';
    edge(1).role = 'role/mudaf';
    edge(2).role = 'role/mudaf_ilayh';
    group(doc, 'object', 'cx/murakkab_idafi', sentence.children.splice(1));
    sentence.children.push({ id: 'obj', role: 'role/maful_bih', childId: 'object' });
    expect(narrative(doc).find((l) => l.nodeId === 'object')?.text).toContain(
      'مفعول به (Object) of “قارئ”.',
    );
  });

  it('uses the category lead or the generic group lead, even for an unregistered construction', () => {
    const { doc, sentence } = draft('أن يقوم');
    const phrase = group(doc, 'phrase', 'cx/masdar_muawwal', sentence.children);
    sentence.children = [{ id: 'object', childId: 'phrase', role: 'role/maful_bih' }];
    expect(irab(doc).at(-1)?.text).toBe('والمصدر المؤول «أن يقوم» في محل نصب مفعول به.');
    phrase.construction = 'cx/hikaya';
    expect(irab(doc).at(-1)?.text).toBe('والمركب «أن يقوم» في محل نصب مفعول به.');
    phrase.construction = 'cx/unknown';
    expect(irab(doc).at(-1)?.text).toBe('والمركب «أن يقوم» في محل نصب مفعول به.');
  });

  it('puts the enclosing clause first when both start at the same word', () => {
    const { doc, sentence } = draft('كتب زيد');
    sentence.construction = 'cx/jumla_shartiyya';
    sentence.facets = { 'facet/structure': 'fiiliyya' };
    group(doc, 'clause', 'cx/jumla_fiiliyya', sentence.children);
    sentence.children = [{ id: 'condition', childId: 'clause', role: 'role/khabar' }];
    expect(
      irab(doc)
        .filter((l) => l.kind === 'group')
        .map((l) => l.nodeId),
    ).toEqual([sentence.id, 'clause']);
  });

  it('names an alternative by role alone and omits notes for an unnamed alternative', () => {
    const { doc, word, edge } = draft('زيد');
    word(0).wordClass = 'class/ism';
    doc.nodes.choice = {
      kind: 'choice',
      id: 'choice',
      alternatives: [
        { id: 'plain', nodeId: word(0).id },
        { id: 'subject', nodeId: word(0).id, role: 'role/mubtada' },
      ],
    };
    edge(0).childId = 'choice';
    expect(irab(doc).at(-1)?.text).toBe('ويجوز: «مبتدأ».');
    expect(narrative(doc).at(-1)?.text).toBe(
      'There is another way to do the tarkeeb of «زيد»: مبتدأ.',
    );
    const other = makeView(doc, { select: { choice: 'subject' } });
    expect(irab(doc, other).map((l) => l.kind)).toEqual(['word']);
    expect(narrative(doc, other).map((l) => l.kind)).toEqual(['word']);
  });

  it('skips an unresolved choice without losing its sibling or counting the choice as a word', () => {
    const { doc, sentence, edge } = draft('كتب زيد');
    edge(0).role = 'role/fiil';
    doc.nodes.empty = { kind: 'choice', id: 'empty', alternatives: [] };
    edge(1).childId = 'empty';
    expect(analysisFacts(makeView(doc)).get(sentence.id)).toMatchObject({ first: 0, last: 0 });
    expect(narrative(doc).map((l) => l.text)).toEqual(['كتب = فعل (Verb).']);
    expect(irab(doc).map((l) => l.kind)).toEqual(['word']);
  });
});

describe('defensive projection with a stale view', () => {
  it('does not fabricate a reading-order position or an explanation for a removed selection', () => {
    const { doc, word, edge } = draft('زيد عمرو');
    const choice = {
      id: 'choice',
      kind: 'choice' as const,
      alternatives: [
        { id: 'a', nodeId: word(0).id, role: 'role/mubtada' },
        { id: 'b', nodeId: word(1).id, role: 'role/khabar' },
      ],
    };
    doc.nodes.choice = choice;
    edge(0).childId = choice.id;
    edge(1).childId = null;
    const view = makeView(doc);
    // The selection and reached list refer to the old tree; children resolve against the edited one.
    choice.alternatives.shift();
    const facts = analysisFacts(view);
    expect(facts.words).toEqual([]);
    expect(facts.get(word(1).id)).toMatchObject({ index: -1 });
    expect(irab(doc, view).map((l) => l.text)).toEqual(['ويجوز: «خبر».']);
  });

  it('never describes a written replacement as a pronoun inside its former host', () => {
    const { doc, word, edge } = draft('كتب زيد');
    word(0).wordClass = 'class/fiil_madi';
    edge(0).role = 'role/fiil';
    edge(1).role = 'role/fail';
    const subject = word(1);
    doc.nodes[subject.id] = {
      id: subject.id,
      kind: 'implicit',
      implicitKind: 'mustatir',
      text: 'هو',
    };
    const view = makeView(doc);
    expect(irab(doc, view)[0]?.text).toContain('مستتر');
    doc.nodes[subject.id] = subject;
    expect(irab(doc, view)[0]?.text).toBe('كتب: فعل ماض.');
    expect(irab(doc)[1]?.text).toBe('زيد: فاعل.');
  });
});
