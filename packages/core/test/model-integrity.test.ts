import { describe, expect, it } from 'vitest';
import { newDoc } from '../src/model/create.ts';
import {
  implicitText,
  leafPositions,
  readingOrder,
  segmentsInOrder,
  terminals,
} from '../src/model/derive.ts';
import { type ChoiceNode, DOC_SCHEMA, parseDoc, type Segment } from '../src/model/doc.ts';
import { checkIntegrity, integrityErrors } from '../src/model/integrity.ts';
import { docStatus, progress } from '../src/model/status.ts';
import { makeView } from '../src/model/view.ts';
import { graph, group, pair } from './model-fixtures.ts';

describe('loading an analysis', () => {
  it('keeps the original object and reports at most three schema problems on bad input', () => {
    const doc = newDoc('زيد');
    expect(parseDoc(doc)).toBe(doc);
    expect(() => parseDoc({})).toThrow(
      new RegExp(`^Not a ${DOC_SCHEMA} document: schema: [^;]+; id: [^;]+; registry: [^;]+$`),
    );
  });

  it('I1: checks record keys, source, registry kinds, duplicate ids and roots', () => {
    const { doc, first, firstEdge, secondEdge } = pair('قام زيد');
    const s = doc.segments[first.segmentId] as Segment;
    s.id = 'other';
    s.sourceId = 'another-source';
    const key = first.id;
    first.id = 'renamed';
    first.wordClass = 'role/fiil';
    secondEdge.id = firstEdge.id;
    doc.roots.push('missing');
    const issues = integrityErrors(doc);
    expect(issues.map((i) => i.code)).toEqual(Array(7).fill('I1'));
    expect(issues.map((i) => i.message)).toEqual(
      expect.arrayContaining([
        `segment key ${first.segmentId} ≠ id other`,
        `segment ${first.segmentId} points at another source`,
        `node key ${key} ≠ id renamed`,
        `${key}: role/fiil is a role, expected class`,
        `duplicate edge ${firstEdge.id}`,
        `duplicate id ${firstEdge.id} (edge)`,
        'root missing is missing',
      ]),
    );
  });

  it('I4: rejects endpoints on either side of a detached mark and spans past the text', () => {
    const doc = newDoc('بَ');
    const segment = (start: number, end: number) => ({
      id: 's',
      sourceId: doc.source.id,
      wordIndex: 0,
      span: { start, end },
      quote: { exact: doc.source.text.slice(start, end) },
    });
    // Keep the leaf attached so no other invariant fails.
    const [leaf] = Object.values(doc.nodes).filter((n) => n.kind === 'leaf');
    if (!leaf) throw new Error('missing leaf');
    leaf.segmentId = 's';
    for (const [s, reason] of [
      [segment(0, 1), 'ends before a combining mark'],
      [segment(1, 2), 'starts on a combining mark'],
      [segment(0, 3), 'span is outside the text'],
    ] as const) {
      doc.segments = { s };
      expect(integrityErrors(doc)).toEqual([
        { code: 'I4', severity: 'error', message: `segment s ${reason}` },
      ]);
    }
  });

  it('I4: allows restored overlap and orders coincident starts shortest first', () => {
    const doc = newDoc('عمّ');
    const [whole] = segmentsInOrder(doc);
    if (!whole) throw new Error('missing segment');
    doc.segments.part = {
      ...whole,
      id: 'part',
      span: { start: 0, end: 1 },
      quote: { exact: 'ع' },
      restored: 'عن',
    };
    expect(segmentsInOrder(doc).map((s) => s.id)).toEqual(['part', whole.id]);
    expect(checkIntegrity(doc)).toEqual([]);
  });

  it('I4/I5: a quote mismatch blocks saving until marked stale, then warns on segment and leaf', () => {
    const { doc, first } = pair('قام زيد');
    const s = doc.segments[first.segmentId] as Segment;
    s.quote.exact = 'جاء';
    expect(integrityErrors(doc)).toEqual([
      { code: 'I4', severity: 'error', message: `segment ${s.id} quote does not match the text` },
    ]);
    s.stale = true;
    expect(integrityErrors(doc)).toEqual([]);
    expect(checkIntegrity(doc)).toEqual([
      { code: 'I5', severity: 'warning', message: `segment ${s.id} is stale` },
      { code: 'I5', severity: 'warning', message: `leaf ${first.id}: stale segment` },
    ]);
  });

  it('distinguishes a lost leaf segment from a missing implicit anchor', () => {
    const { doc, sentence, first, second } = pair('قام زيد');
    doc.nodes.hidden = {
      id: 'hidden',
      kind: 'implicit',
      implicitKind: 'mustatir',
      anchor: { segmentId: second.segmentId, side: 'inside' },
    };
    doc.roots.unshift('hidden');
    delete doc.segments[second.segmentId];
    expect(integrityErrors(doc)).toMatchObject([
      { code: 'I5', message: `leaf ${second.id} points at a missing segment` },
      { code: 'I1', message: 'implicit hidden anchor is missing' },
    ]);
    const view = makeView(doc);
    expect(leafPositions(view, sentence)).toEqual([0]);
    expect(readingOrder(view).map((n) => n.id)).toEqual([first.id, second.id, 'hidden']);
    expect(implicitText(first)).toBe('');
  });

  it('I7: checks relation identity and both node and edge references', () => {
    const doc = newDoc('زيد');
    doc.relations.r = {
      id: 'renamed',
      type: 'rel/amil',
      from: { node: 'verb' },
      to: { edge: 'object' },
    };
    expect(integrityErrors(doc)).toMatchObject([
      { code: 'I1', message: 'relation key r ≠ id renamed' },
      { code: 'I7', message: 'relation r endpoint verb is missing' },
      { code: 'I7', message: 'relation r endpoint edge object is missing' },
    ]);
  });
});

function readings() {
  const choice: ChoiceNode = {
    kind: 'choice',
    id: 'c',
    alternatives: [
      { id: 'a', nodeId: 'one' },
      { id: 'b', nodeId: 'two', role: 'role/khabar', qualifiers: ['qual/muqaddam'] },
    ],
  };
  const root = group('phrase', 'cx/jumla_ismiyya', ['c', 'role/mubtada']);
  const doc = graph(
    root,
    choice,
    { id: 'one', kind: 'implicit', implicitKind: 'mahdhuf' },
    { id: 'two', kind: 'implicit', implicitKind: 'muqaddar' },
  );
  doc.readings = { other: { id: 'other', label: 'Other', select: { c: 'b' } } };
  return { doc, root, choice };
}

describe('choices and integrity across views', () => {
  it('applies alternative qualifiers and role without changing the original edge', () => {
    const { doc, root } = readings();
    expect(makeView(doc, { readingId: 'other' }).children(root)).toMatchObject([
      { node: { id: 'two' }, role: 'role/khabar', qualifiers: ['qual/muqaddam'] },
    ]);
    const view = makeView(doc, { readingId: 'other', select: { c: 'a' } });
    expect(view.children(root)).toMatchObject([
      { node: { id: 'one' }, role: 'role/mubtada', qualifiers: [] },
    ]);
    expect(readingOrder(view).map((n) => n.id)).toEqual(['one']);
  });

  it('I6: reports empty choices and invalid readings; an unresolved choice has no parts', () => {
    const { doc, root, choice } = readings();
    choice.alternatives = [];
    expect(integrityErrors(doc)).toMatchObject([
      { code: 'I6', message: 'choice c has no alternative' },
      { code: 'I6', message: 'reading other selects a missing alternative' },
    ]);
    const view = makeView(doc);
    expect(view.resolve('c')).toBe(choice);
    expect(terminals(view, root)).toEqual([]);
    expect(progress(doc).parts).toBe(0);
  });

  it('I1: a dangling alternative is skipped in the view but its missing references are reported', () => {
    const { doc, root, choice } = readings();
    choice.alternatives = [{ id: 'b', nodeId: 'lost', relationIds: ['r'] }];
    expect(makeView(doc).children(root)).toEqual([]);
    expect(integrityErrors(doc)).toMatchObject([
      { code: 'I1', message: 'alternative b points at a missing node' },
      { code: 'I1', message: 'alternative b: missing relation r' },
    ]);
  });

  it('I7: a relation cannot connect mutually exclusive alternatives', () => {
    const { doc } = readings();
    doc.relations.r = { id: 'r', type: 'rel/coref', from: { node: 'one' }, to: { node: 'two' } };
    expect(integrityErrors(doc)).toMatchObject([
      { code: 'I7', message: 'relation r: its endpoints are never in one view' },
    ]);
  });

  it('I3: a shared parent violation is reported once across readings', () => {
    const { doc, root } = readings();
    doc.nodes.other = group('other', null, ['shared', null]);
    doc.roots.push('other');
    doc.nodes.shared = { id: 'shared', kind: 'implicit', implicitKind: 'mahdhuf' };
    root.children.push({ id: 'second', childId: 'shared', role: null });
    expect(integrityErrors(doc)).toMatchObject([
      { code: 'I3', message: 'node shared has two parents in one view' },
    ]);
  });
});

describe('card status before any part has a class or role', () => {
  it('starts untouched; a relation alone is progress', () => {
    const { doc, first, second } = pair('قام زيد');
    expect(docStatus(doc)).toBe('not_started');
    doc.relations.r = {
      id: 'r',
      type: 'rel/amil',
      from: { node: first.id },
      to: { node: second.id },
    };
    expect(docStatus(doc)).toBe('in_progress');
  });

  it('counts a named empty slot as work but not as a filled edge', () => {
    const { doc, sentence } = pair('قام زيد');
    sentence.children.push({ id: 'slot', role: 'role/maful_bih', childId: null });
    expect(docStatus(doc)).toBe('in_progress');
    expect(progress(doc)).toEqual({ parts: 2, labelled: 0, openEdges: 2, untypedGroups: 1 });
  });
});
