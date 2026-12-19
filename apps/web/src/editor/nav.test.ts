import {
  type AnalysisDoc,
  addSlotsOps,
  applyOp,
  type Measure,
  makeView,
  newDoc,
  type Op,
  partsInOrder,
  scene,
  setRoleOp,
} from '@tarkeeb/core';
import { describe, expect, it } from 'vitest';
import { examples } from '../app/examples.ts';
import {
  arcKey,
  buildNav,
  groupPickStart,
  hintLabels,
  hintStep,
  hintsFor,
  isTopGroup,
  move,
  needsWork,
  nextAround,
  nextTodo,
  nodeNeedsWork,
  rangeBetween,
  sentenceTodo,
} from './nav.ts';

const m: Measure = {
  sentence: (t) => 12 * t.length,
  typeChip: (t) => 7 * t.length,
  roleChip: (t) => 8 * t.length,
  label: (t) => 7 * t.length,
};
const graphOf = (doc: AnalysisDoc) => {
  const view = makeView(doc);
  return { view, g: buildNav(scene(doc, m, view), view) };
};

// ex01: قَرَأَ الطَّالِبُ كِتَابَ النَّحْوِ — n5 = مركب إضافي (n3 n4, head مضاف n3), n8 = the clause.
const ex01 = examples.ex01 as AnalysisDoc;
const n = (i: number) => `ex01:n${i}`;

describe('cursor navigation (A · Vim)', () => {
  const { view, g } = graphOf(ex01);

  it('reads parts right to left, then groups bottom-up', () => {
    expect(g.order).toEqual([n(1), n(2), n(3), n(4), n(5), n(8)]);
    expect(g.byKey.get(n(1))?.kind).toBe('part');
    expect(g.byKey.get(n(5))?.kind).toBe('group');
    expect(g.byKey.get(n(8))?.children).toEqual([n(1), n(2), n(5)]);
  });

  it('h/l and arrows move to the neighbour on screen (RTL: left is the next word)', () => {
    expect(move(g, view, n(1), 'left')).toBe(n(2));
    expect(move(g, view, n(2), 'right')).toBe(n(1));
    expect(move(g, view, n(1), 'right')).toBeNull();
    // Group labels sit on their own rows: no sideways neighbour for a lone bracket.
    expect(move(g, view, n(5), 'left')).toBeNull();
  });

  it('w/b follow reading order whatever the direction', () => {
    expect(move(g, view, n(4), 'next')).toBe(n(5));
    expect(move(g, view, n(5), 'prev')).toBe(n(4));
    expect(move(g, view, n(8), 'next')).toBeNull();
  });

  it('j goes down to the parent bracket; k comes back up', () => {
    expect(move(g, view, n(4), 'down')).toBe(n(5));
    expect(move(g, view, n(5), 'down')).toBe(n(8));
    expect(move(g, view, n(8), 'down')).toBeNull(); // the text root is not drawn
    // Up: the head child (مضاف), else the first child; the child you came from wins.
    expect(move(g, view, n(5), 'up')).toBe(n(3));
    expect(move(g, view, n(5), 'up', { [n(5)]: n(4) })).toBe(n(4));
    expect(move(g, view, n(8), 'up')).toBe(n(1));
    expect(move(g, view, n(1), 'up')).toBeNull();
  });

  it('0 and $ go to the first and last part; no cursor lands on the first part', () => {
    expect(move(g, view, n(5), 'first')).toBe(n(1));
    expect(move(g, view, n(5), 'last')).toBe(n(4));
    expect(move(g, view, null, 'left')).toBe(n(1));
  });

  it('n finds nothing to do in a finished analysis', () => {
    expect(nextTodo(g, view, n(1))).toBeNull();
    expect(move(g, view, n(1), 'nextTodo')).toBeNull();
  });

  it('v ranges stay within one family', () => {
    expect(rangeBetween(g, n(1), n(3))).toEqual([n(1), n(2), n(3)]);
    expect(rangeBetween(g, n(3), n(1))).toEqual([n(1), n(2), n(3)]);
    expect(rangeBetween(g, n(2), n(8))).toEqual([n(2), n(3), n(4)]);
    expect(rangeBetween(g, n(5), n(8))).toEqual([n(5), n(8)]);
  });
});

describe('navigation when the diagram changes', () => {
  it('treats a collapsed group as one part and forgets the hidden range endpoint', () => {
    const view = makeView(ex01);
    const g = buildNav(scene(ex01, m, view, { collapsed: new Set([n(5)]) }), view);
    expect(g.order).toEqual([n(1), n(2), n(5), n(8)]);
    expect(g.byKey.get(n(5))?.kind).toBe('folded');
    expect(move(g, view, null, 'last')).toBe(n(5));
    expect(groupPickStart(g, n(5))).toBe(n(5));
    expect(rangeBetween(g, n(2), n(5))).toEqual([n(2), n(5)]);
    expect(rangeBetween(g, n(2), n(3))).toEqual([n(2)]);
    expect(rangeBetween(g, n(3), n(2))).toEqual([]);
  });

  it('puts visible relations last and never extends a selection from them', () => {
    const doc = examples.ex02 as AnalysisDoc;
    const view = makeView(doc);
    const g = buildNav(scene(doc, m, view, { relations: 'all' }), view);
    const arc = arcKey('ex02:r16');
    expect(new Set(g.order.slice(-2))).toEqual(new Set([arc, 'rel:ex02:r17']));
    expect(g.byKey.get(arc)).toMatchObject({ kind: 'arc', ref: 'ex02:r16', parent: null });
    expect(rangeBetween(g, arc, 'ex02:n1')).toEqual([arc]);
    expect(needsWork(view, g.byKey.get(arc))).toBe(false);
    expect(nodeNeedsWork(view, 'ex02:c13')).toBe(false); // a choice, not a label target
    expect(sentenceTodo(g, view, arc)).toBeNull();
  });

  it('keeps a disappearing bracket navigable without its old head after ungrouping', () => {
    const oldScene = scene(ex01, m);
    const view = makeView(applyOp(ex01, { op: 'ungroup', nodeId: n(5) }).doc);
    const g = buildNav(oldScene, view);
    expect(g.byKey.get(n(5))?.head).toBeNull();
    expect(move(g, view, n(3), 'down')).toBe(n(8));
    expect(nodeNeedsWork(view, n(5))).toBe(false);
    expect(needsWork(view, undefined)).toBe(false);
    expect(isTopGroup(view, null)).toBe(false);
  });

  it('falls back to the first child when a construction has no labelled head', () => {
    const { g, view } = graphOf(
      applyOp(ex01, { op: 'role.set', edgeId: 'ex01:e6', role: null }).doc,
    );
    expect(g.byKey.get(n(5))?.head).toBeNull();
    expect(move(g, view, n(5), 'up', { [n(5)]: 'gone' })).toBe(n(3));
  });

  it('skips the hidden untyped sentence bracket until the learner labels a part', () => {
    const { g, view } = graphOf(newDoc('كتب زيد'));
    const first = g.order[0] as string;
    expect(g.order).toHaveLength(2);
    expect(view.parentOf.has(first)).toBe(true);
    expect(move(g, view, first, 'down')).toBeNull();
  });

  it('has no destinations on an empty diagram and can start on a bracket without tiles', () => {
    const { g, view } = graphOf(newDoc('…'));
    expect(move(g, view, null, 'first')).toBeNull();
    expect(move(g, view, null, 'last')).toBeNull();
    expect(move(g, view, null, 'left')).toBeNull();
    expect(nextTodo(g, view, null)).toBeNull();
    const full = makeView(ex01);
    const brackets = buildNav({ ...scene(ex01, m, full), tiles: [] }, full);
    expect(move(brackets, full, null, 'next')).toBe(n(5));
    expect(groupPickStart(brackets, n(8))).toBeNull();
  });
});

describe('returning to the word row for Group', () => {
  it('prefers the previous sibling of the labelled group, otherwise the first word under the cursor', () => {
    const { g } = graphOf(ex01);
    expect(groupPickStart(g, n(8), n(5))).toBe(n(2));
    expect(groupPickStart(g, n(5))).toBe(n(3));
    expect(groupPickStart(g, null)).toBe(n(1));
  });

  it('skips an empty slot beside the only group and returns to its first word', () => {
    const doc = newDoc('في البيت');
    const view = makeView(doc);
    const childIds = partsInOrder(view).map((p) => p.id);
    const grouped = applyOp(doc, {
      op: 'group',
      nodeId: 'phrase',
      childIds,
      edgeIds: ['preposition', 'noun'],
      construction: 'cx/jar_majrur',
    }).doc;
    const phrase = makeView(grouped);
    const parentId = phrase.parentOf.get('phrase')?.parent.id as string;
    const labelled = applyOp(grouped, setRoleOp(phrase, 'phrase', 'role/khabar') as Op).doc;
    const { g } = graphOf(
      applyOp(labelled, {
        op: 'slot.add',
        parentId,
        edgeId: 'slot',
        role: 'role/mubtada',
      }).doc,
    );
    expect(g.byKey.get(parentId)?.children).toEqual(['phrase', 'hole:slot']);
    expect(groupPickStart(g, parentId, 'phrase')).toBe(childIds[0]);
  });
});

describe('what still needs work', () => {
  // The practice sentence with مِنَ given a role only: the untyped root group is drawn once a
  // child has a role, and مِنَ is done by its role alone (labelling flow v3: a box may say only
  // the role).
  const bare = newDoc(
    'ذَهَبْتُ مِنَ البَيْتِ إِلَى المَسْجِدِ',
    (() => {
      let i = 0;
      return () => `b${i++}`;
    })(),
  );
  const min = partsInOrder(makeView(bare))[1]?.id as string;
  const blank = applyOp(bare, setRoleOp(makeView(bare), min, 'role/harf_jarr') as Op).doc;

  it('n/N walk the parts not done, then the untyped root group, wrapping', () => {
    const { view, g } = graphOf(blank);
    const parts = g.order.filter((k) => g.byKey.get(k)?.kind === 'part');
    const todo = parts.filter((k) => k !== min);
    const root = g.order.find((k) => g.byKey.get(k)?.kind === 'group') as string;
    expect(parts).toHaveLength(5);
    expect(root).toBeTruthy();
    expect(move(g, view, null, 'nextTodo')).toBe(todo[0]);
    expect(move(g, view, null, 'prevTodo')).toBe(root);
    expect(nextTodo(g, view, 'removed')).toBe(todo[0]);
    expect(sentenceTodo(g, view, 'removed')).toBe(root);
    // مِنَ has its role: it is passed over.
    expect(nextTodo(g, view, todo[0] as string)).toBe(todo[1]);
    expect(nextTodo(g, view, todo[3] as string)).toBe(root);
    expect(nextTodo(g, view, root)).toBe(todo[0]);
    expect(nextTodo(g, view, todo[0] as string, -1)).toBe(root);
    expect(nextTodo(g, view, todo[3] as string, 1, 'parts')).toBe(todo[0]);
    expect(nextTodo(g, view, todo[0] as string, 1, 'groups')).toBe(root);
    expect(needsWork(view, g.byKey.get(root))).toBe(true);
  });

  it("the groups' advance skips the sentence's group; the cursor waits on it instead", () => {
    const { view, g } = graphOf(blank);
    const parts = g.order.filter((k) => g.byKey.get(k)?.kind === 'part');
    const root = g.order.find((k) => g.byKey.get(k)?.kind === 'group') as string;
    expect(isTopGroup(view, root)).toBe(true);
    expect(isTopGroup(view, parts[0] as string)).toBe(false);
    expect(nextTodo(g, view, parts[0] as string, 1, 'inner')).toBeNull();
    expect(sentenceTodo(g, view, parts[1] as string)).toBe(root);
    expect(sentenceTodo(g, view, root)).toBe(root);
    expect(sentenceTodo(g, view, null)).toBe(root);
    // A finished analysis: nothing to wait on.
    const done = graphOf(ex01);
    expect(sentenceTodo(done.g, done.view, n(5))).toBeNull();
    expect(isTopGroup(done.view, n(8))).toBe(true);
    expect(isTopGroup(done.view, n(5))).toBe(false);
  });

  it('reads sibling sentences right to left and wraps from a finished one to an unfinished one', () => {
    const separate = applyOp(ex01, { op: 'reparent', nodeId: n(5), newParentId: n(12) }).doc;
    const { g, view } = graphOf(
      applyOp(separate, { op: 'role.set', edgeId: 'ex01:e13', role: null }).doc,
    );
    expect(g.order.slice(-2)).toEqual([n(8), n(5)]);
    expect(move(g, view, n(8), 'left')).toBe(n(5));
    expect(sentenceTodo(g, view, n(4))).toBe(n(8));
  });

  it('a hole is a stop of its own, right after its group', () => {
    const view0 = makeView(blank);
    const root = view0.roots[0];
    const sentence = root?.kind === 'composition' ? view0.children(root)[0]?.node.id : undefined;
    let i = 0;
    const op = addSlotsOps(view0, sentence as string, () => `h${i++}`, ['role/fiil']) as Op;
    const { view, g } = graphOf(applyOp(blank, op).doc);
    const hole = g.order.find((k) => k.startsWith('hole:')) as string;
    expect(hole).toBeTruthy();
    expect(g.order[g.order.indexOf(hole) - 1]).toBe(sentence);
    expect(g.byKey.get(hole)?.parent).toBe(sentence);
    expect(g.byKey.get(sentence as string)?.children.at(-1)).toBe(hole);
    expect(needsWork(view, g.byKey.get(hole))).toBe(true);
    expect(move(g, view, hole, 'down')).toBe(sentence);
    // The sentence's own slot still counts for the groups' advance.
    expect(nextTodo(g, view, sentence as string, 1, 'inner')).toBe(hole);
  });
});

describe('jump hints (f)', () => {
  it('home row first, then two letters when one is not enough', () => {
    expect(hintLabels(3)).toEqual(['a', 's', 'd']);
    expect(hintLabels(11).at(-1)).toBe('q');
    const many = hintLabels(40);
    expect(many[0]).toBe('aa');
    expect(new Set(many).size).toBe(40);
  });

  it('typing a label picks its node; a wrong letter misses', () => {
    const { g } = graphOf(ex01);
    const hints = hintsFor(g);
    expect(hints.get(n(1))).toBe('a');
    expect(hintStep(hints, 's')).toEqual({ match: n(2) });
    expect(hintStep(hints, 'z')).toEqual({ miss: true });
    const two = new Map([
      ['x', 'aa'],
      ['y', 'as'],
    ]);
    expect(hintStep(two, 'a')).toEqual({ typing: 'a' });
    expect(hintStep(two, 'as')).toEqual({ match: 'y' });
  });

  it('only nodes on screen get a hint, and the shortest labels', () => {
    const { g } = graphOf(ex01);
    const hints = hintsFor(g, (k) => k !== n(1));
    expect(hints.has(n(1))).toBe(false);
    expect(hints.get(n(2))).toBe('a');
    expect(hints.size).toBe(g.order.length - 1);
  });
});

describe('nextAround (the ṣarf pass walks its words with it)', () => {
  const o = ['a', 'b', 'c', 'd'];
  it('walks on in reading order, wrapping, never stopping where it started', () => {
    expect(nextAround(o, 'b', () => true)).toBe('c');
    expect(nextAround(o, 'd', () => true)).toBe('a');
    expect(nextAround(o, 'b', (k) => k !== 'c')).toBe('d');
    expect(nextAround(o, 'b', (k) => k === 'b')).toBeNull();
  });
  it('backwards, and from nowhere (the start, or the end backwards)', () => {
    expect(nextAround(o, 'a', () => true, -1)).toBe('d');
    expect(nextAround(o, null, () => true)).toBe('a');
    expect(nextAround(o, 'x', () => true, -1)).toBe('d');
    expect(nextAround([], 'a', () => true)).toBeNull();
  });
});
