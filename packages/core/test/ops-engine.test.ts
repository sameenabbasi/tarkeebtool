import { describe, expect, it } from 'vitest';
import { newDoc } from '../src/model/create.ts';
import type { AnalysisDoc } from '../src/model/doc.ts';
import { makeView } from '../src/model/view.ts';
import { partsInOrder } from '../src/ops/edit.ts';
import { applyOp, type Op, OpError } from '../src/ops/ops.ts';

// Each case starts with the same untouched, unlabelled sentence.
let id = 0;
const doc = newDoc('كَتَبَ زَيْدٌ', () => `w${id++}`);
const [verb, subject] = partsInOrder(makeView(doc));
if (
  verb?.node.kind !== 'leaf' ||
  !verb.edge ||
  !verb.parentId ||
  subject?.node.kind !== 'leaf' ||
  !subject.edge ||
  !doc.roots[0]
)
  throw new Error('expected two words under a sentence');
const subjectEdge = subject.edge.id;
const subjectSegment = subject.node.segmentId;
const word = verb.id;
const edgeId = verb.edge.id;
const segmentId = verb.node.segmentId;
const sentence = verb.parentId;
const root = doc.roots[0];
const split = {
  op: 'segment.split',
  segmentId,
  cuts: [2],
  newIds: ['left', 'right'],
} as const satisfies Op;
const group = {
  op: 'group',
  nodeId: 'group',
  childIds: [word],
  edgeIds: ['inside'],
} as const satisfies Op;
const role = 'role/fiil';

function edit(start: AnalysisDoc, op: Op) {
  const result = applyOp(start, op);
  expect(applyOp(result.doc, result.inverse).doc).toEqual(start);
  return result.doc;
}

function refused(start: AnalysisDoc, op: Op, why: string) {
  expect(() => applyOp(start, op)).toThrowError(new OpError(`${op.op}: ${why}`, op));
}

describe('op preconditions', () => {
  const invalid: [Op, string][] = [
    [{ ...split, segmentId: 'gone' }, 'no such segment'],
    [{ ...split, newIds: ['one'] }, 'need one new id per piece'],
    [{ ...split, cuts: [1] }, 'cuts must fall between letters inside the segment'],
    [{ ...split, newIds: ['left', word] }, `id ${word} is taken`],
    [{ op: 'segment.merge', segmentIds: [segmentId, 'gone'], newId: 'merged' }, 'no segment gone'],
    [
      { op: 'segment.merge', segmentIds: [segmentId, subjectSegment], newId: 'merged' },
      'segments are not adjacent',
    ],
    [{ op: 'segment.setRestored', segmentId: 'gone' }, 'no such segment'],
    [{ op: 'leaf.create', nodeId: word, segmentId }, 'id is taken'],
    [{ op: 'leaf.create', nodeId: 'new', segmentId: 'gone' }, 'no such segment'],
    [{ op: 'class.set', nodeId: sentence, wordClass: 'class/ism' }, 'not a leaf or implicit node'],
    [{ op: 'implicit.create', nodeId: segmentId, implicitKind: 'mustatir' }, 'id is taken'],
    [{ ...group, nodeId: word }, 'id is taken'],
    [{ ...group, childIds: [], edgeIds: [] }, 'nothing to group'],
    [{ ...group, edgeIds: [] }, 'need one edge id per child'],
    [{ ...group, childIds: ['gone'] }, 'no node gone'],
    [{ ...group, parentEdgeId: subjectEdge }, `edge id ${subjectEdge} is taken`],
    [{ op: 'ungroup', nodeId: word }, 'not a group'],
    [{ op: 'construction.set', nodeId: word, construction: null }, 'not a group'],
    [{ op: 'facet.set', nodeId: word, facet: 'facet/modality' }, 'not a group'],
    [{ op: 'role.set', edgeId: 'gone', role }, 'no such edge'],
    [{ op: 'qualifiers.set', edgeId: 'gone', qualifiers: [] }, 'no such edge'],
    [{ op: 'position.set', edgeId: 'gone' }, 'no such edge'],
    [{ op: 'slot.add', parentId: word, role, edgeId: 'new' }, 'not a group'],
    [{ op: 'slot.add', parentId: sentence, role, edgeId }, 'edge id is taken'],
    [{ op: 'slot.fill', edgeId: 'gone', childId: word }, 'no such edge'],
    [{ op: 'slot.fill', edgeId, childId: 'gone' }, 'no such node'],
    [{ op: 'slot.remove', edgeId: 'gone' }, 'no such edge'],
    [{ op: 'reparent', nodeId: 'gone', newParentId: sentence }, 'no such node'],
    [{ op: 'reparent', nodeId: subject.id, newParentId: word }, 'the new parent is not a group'],
    [{ op: 'node.delete', nodeId: 'gone', mode: 'cascade' }, 'no such node'],
    [{ op: 'attr.set', target: { node: 'gone' }, attr: 'attr/voice' }, 'no node gone'],
    [{ op: 'attr.set', target: { edge: 'gone' }, attr: 'attr/position' }, 'no edge gone'],
    [
      { op: 'attr.set', target: { edge: edgeId }, attr: 'attr/voice' },
      'edges carry no attributes but the position',
    ],
    [
      {
        op: 'relation.add',
        relation: { id: word, type: 'rel/amil', from: { node: word }, to: { node: subject.id } },
      },
      'id is taken',
    ],
    [{ op: 'relation.remove', relationId: 'gone' }, 'no such relation'],
    [{ op: 'choice.wrap', nodeId: 'gone', choiceId: 'choice', alternativeId: 'a' }, 'no such node'],
    [{ op: 'choice.wrap', nodeId: word, choiceId: word, alternativeId: 'a' }, 'id is taken'],
    [
      { op: 'choice.addAlternative', choiceId: word, alternative: { id: 'a', nodeId: word } },
      'not a choice',
    ],
    [{ op: 'choice.removeAlternative', choiceId: word, alternativeId: 'a' }, 'not a choice'],
  ];
  it.each(invalid)('refuses %o: %s', (op, why) => refused(doc, op, why));
});

describe('segments and their dependents', () => {
  it('moves both the written word and hidden pronoun to the first piece, then the merged segment', () => {
    const anchored = edit(doc, {
      op: 'implicit.create',
      nodeId: 'pronoun',
      implicitKind: 'mustatir',
      anchor: { segmentId, side: 'inside' },
    });
    const cut = edit(anchored, split);
    expect(cut.nodes[word]).toMatchObject({ segmentId: 'left' });
    expect(cut.nodes.pronoun).toMatchObject({ anchor: { segmentId: 'left', side: 'inside' } });
    const merge: Op = { op: 'segment.merge', segmentIds: ['right', 'left'], newId: 'merged' };
    refused(cut, { ...merge, newId: word }, `id ${word} is taken`);
    const twoLeaves = edit(cut, {
      op: 'leaf.create',
      nodeId: 'second',
      segmentId: 'right',
      wordClass: 'class/fiil',
    });
    expect(twoLeaves.nodes.second).toMatchObject({ wordClass: 'class/fiil' });
    refused(twoLeaves, merge, 'delete the other parts’ leaves first');
    const merged = edit(cut, merge);
    expect(merged.nodes[word]).toMatchObject({ segmentId: 'merged' });
    expect(merged.nodes.pronoun).toMatchObject({ anchor: { segmentId: 'merged', side: 'inside' } });
    expect(merged.segments.merged?.quote.exact).toBe('كَتَبَ');
  });

  it('can clear a restored form without rewriting the quote', () => {
    const restored = edit(doc, { op: 'segment.setRestored', segmentId, restored: 'كتب' });
    expect(restored.segments[segmentId]?.restored).toBe('كتب');
    expect(edit(restored, { op: 'segment.setRestored', segmentId })).toEqual(doc);
  });
});

describe('groups, roots and slots', () => {
  it('leaves an earlier hole in place on grouping and skips it during cascade deletion', () => {
    const withHole = edit(doc, {
      op: 'slot.add',
      parentId: sentence,
      edgeId: 'hole',
      role,
      index: 0,
    });
    const grouped = edit(withHole, group);
    expect(grouped.nodes[sentence]).toMatchObject({
      children: [
        { id: 'hole', childId: null },
        { id: 'group:e', childId: 'group' },
        { childId: subject.id },
      ],
    });
    const deleted = edit(grouped, { op: 'node.delete', nodeId: sentence, mode: 'cascade' });
    expect(Object.keys(deleted.nodes)).toEqual([root]);
  });

  it('re-filling a slot with its own child keeps the child attached', () => {
    const hole = edit(doc, { op: 'slot.add', parentId: sentence, edgeId: 'hole', role });
    const fill: Op = { op: 'slot.fill', edgeId: 'hole', childId: word };
    const filled = edit(hole, fill);
    expect(makeView(filled).parentOf.get(word)?.child.role).toBe(role);
    expect(edit(filled, fill)).toEqual(filled);
  });

  it('groups roots in order; ungrouping and promoting children both restore the forest', () => {
    const forest = edit(doc, { op: 'reparent', nodeId: word, newParentId: null });
    expect(forest.roots).toEqual([root, word]);
    refused(forest, { op: 'reparent', nodeId: word, newParentId: sentence }, 'need an edge id');
    const grouped = edit(forest, { ...group, childIds: [root, word], edgeIds: ['a', 'b'] });
    expect(grouped.roots).toEqual(['group']);
    expect(edit(grouped, { op: 'ungroup', nodeId: 'group' })).toEqual(forest);
    expect(edit(grouped, { op: 'node.delete', nodeId: 'group', mode: 'promoteChildren' })).toEqual(
      forest,
    );
  });

  it('can prepare a group of implied words before attaching it to the tree', () => {
    const implied = edit(doc, {
      op: 'implicit.create',
      nodeId: 'hidden',
      implicitKind: 'mustatir',
    });
    const grouped = edit(implied, { ...group, childIds: ['hidden'] });
    expect(grouped.roots).toEqual(doc.roots);
    expect(grouped.nodes.group).toMatchObject({ children: [{ childId: 'hidden', role: null }] });
    expect(edit(grouped, { op: 'ungroup', nodeId: 'group' })).toEqual(implied);
  });
});

describe('recorded facts and overrides', () => {
  it('both position edits address the same field on an edge', () => {
    const attr = { op: 'attr.set', target: { edge: edgeId }, attr: 'attr/position' } as const;
    const direct = { op: 'position.set', edgeId } as const;
    const placed = edit(doc, { ...direct, position: 'rafa' });
    expect(makeView(placed).parentOf.get(word)?.child.edge.position).toBe('rafa');
    expect(edit(doc, { ...attr, value: 'rafa' })).toEqual(placed);
    expect(edit(placed, direct)).toEqual(doc);
    expect(edit(placed, attr)).toEqual(doc);
  });

  it('construction defaults follow the new construction unless edited, and facets clear independently', () => {
    const set = { op: 'construction.set', nodeId: sentence } as const;
    const modality = { op: 'facet.set', nodeId: sentence, facet: 'facet/modality' } as const;
    const nominal = edit(doc, { ...set, construction: 'cx/jumla_ismiyya' });
    const edited = edit(nominal, { ...modality, value: 'inshaiyya' });
    const verbal = edit(edited, { ...set, construction: 'cx/jumla_fiiliyya' });
    expect(verbal.nodes[sentence]).toMatchObject({
      facets: { 'facet/structure': 'fiiliyya', 'facet/modality': 'inshaiyya' },
    });
    const cleared = edit(verbal, modality);
    expect(cleared.nodes[sentence]).toMatchObject({ facets: { 'facet/structure': 'fiiliyya' } });
    const bare = edit(cleared, { ...modality, facet: 'facet/structure' });
    expect(bare.nodes[sentence]).not.toHaveProperty('facets');
    expect(edit(bare, modality)).toEqual(bare);
  });

  it('replaces only the override for the same rule and removes the last one cleanly', () => {
    const target = { node: word };
    const add = (rule: string, reason: string): Op => ({
      op: 'override.add',
      target,
      override: { rule, reason },
    });
    const first = edit(doc, add('fit', 'first'));
    const both = edit(first, add('order', 'second'));
    const changed = edit(both, add('fit', 'revised'));
    const one = edit(changed, { op: 'override.remove', target, rule: 'order' });
    expect(one.nodes[word]?.overrides).toEqual([{ rule: 'fit', reason: 'revised' }]);
    const remove: Op = { op: 'override.remove', target, rule: 'fit' };
    expect(edit(one, remove)).toEqual(doc);
    expect(edit(doc, remove)).toEqual(doc);
  });
});

describe('choice and reading lifetimes', () => {
  const wrap = () =>
    edit(doc, {
      op: 'choice.wrap',
      nodeId: root,
      choiceId: 'choice',
      alternativeId: 'first',
      label: 'sentence',
    });
  const add = {
    op: 'choice.addAlternative',
    choiceId: 'choice',
    alternative: { id: 'second', nodeId: root },
  } as const;
  const remove = {
    op: 'choice.removeAlternative',
    choiceId: 'choice',
    alternativeId: 'second',
  } as const;

  it('wraps a root and requires at least one existing alternative', () => {
    const wrapped = wrap();
    expect(wrapped.roots).toEqual(['choice']);
    expect(wrapped.nodes.choice).toMatchObject({ label: 'sentence' });
    refused(wrapped, { ...add, alternative: { id: 'second', nodeId: 'gone' } }, 'no such node');
    refused(
      wrapped,
      { ...remove, alternativeId: 'first' },
      'a choice keeps at least one alternative',
    );
    expect(edit(edit(wrapped, add), remove)).toEqual(wrapped);
  });

  it('removing an alternative clears only readings that used it; removing the last reading is reversible', () => {
    const wrapped = wrap();
    const choices = edit(wrapped, add);
    const read = (id: string, choice: string): Op => ({
      op: 'reading.set',
      reading: { id, label: id, select: { choice } },
    });
    const first = edit(choices, read('a', 'first'));
    const both = edit(first, read('b', 'second'));
    const after = edit(both, remove);
    expect(after.readings?.a).toEqual(first.readings?.a);
    expect(after.readings?.b?.select).toEqual({});
    const only = edit(after, { op: 'reading.remove', readingId: 'b' });
    expect(only.readings).toEqual(first.readings);
    const last: Op = { op: 'reading.remove', readingId: 'a' };
    expect(edit(only, last)).toEqual(wrapped);
    expect(edit(wrapped, last)).toEqual(wrapped);
  });

  it('refuses to ungroup a sentence shared by two structural alternatives', () => {
    const shared = edit(wrap(), {
      op: 'batch',
      label: 'another text',
      ops: [
        {
          op: 'put',
          nodes: {
            other: {
              id: 'other',
              kind: 'composition',
              construction: null,
              children: [{ id: 'link', childId: sentence, role: null }],
            },
          },
        },
        { ...add, alternative: { id: 'second', nodeId: 'other' } },
      ],
    });
    refused(shared, { op: 'ungroup', nodeId: sentence }, 'the group is shared by alternatives');
  });
});
