import {
  type AnalysisDoc,
  applyOp,
  makeView,
  newDoc,
  partOf,
  partsInOrder,
  setRoleOp,
  setTypeOp,
  splitWordOps,
} from '@tarkeeb/core';
import { describe, expect, it } from 'vitest';
import { type FlowEvent, initialFlow, type LabelFlowState, reduce } from './labelFlow.ts';

function fixture() {
  let n = 0;
  const id = () => `id${n++}`;
  let doc = newDoc('ذَهَبْتُ مِنَ البَيْتِ', id);
  const cut = splitWordOps(makeView(doc), 0, ['ذَهَبْ', 'تُ'], id);
  if (cut) doc = applyOp(doc, cut).doc;
  let state: LabelFlowState = initialFlow;
  const words = partsInOrder(makeView(doc));
  const [verb, tu, min, home] = words.map((p) => p.id) as [string, string, string, string];
  function send(event: FlowEvent) {
    const result = reduce(state, event, makeView(doc));
    state = result.state;
    for (const effect of result.effects) {
      if (effect.kind !== 'commit') continue;
      const op = effect.op(makeView(doc));
      if (op) doc = applyOp(doc, op).doc;
    }
    return result.effects;
  }
  return {
    verb,
    tu,
    min,
    home,
    send,
    get state() {
      return state;
    },
    get doc() {
      return doc;
    },
    load(loaded: AnalysisDoc) {
      doc = loaded;
    },
    part(id: string) {
      return partOf(makeView(doc), id);
    },
  };
}

describe('type-first labelling', () => {
  it('commits the basic type before the mixed menu, and can skip both optional labels', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.verb });
    expect(f.state.popover).toMatchObject({ partId: f.verb, step: 'type' });
    f.send({ type: 'SKIP' });
    expect(f.state.advancing).toBeNull();
    f.send({ type: 'PICK_TYPE', wordType: 'fiil' });
    expect(f.state.popover).toMatchObject({ partId: f.verb, step: 'label', back: 'type' });
    expect(f.part(f.verb)).toMatchObject({ wordClass: 'class/fiil', role: null });
    expect(f.state.advancing).toBeNull();
    expect(f.send({ type: 'SKIP' })).toEqual([{ kind: 'startAdvance' }]);
    f.send({ type: 'ADVANCE' });
    expect(f.state.popover).toMatchObject({ partId: f.tu, step: 'type' });
  });

  it('replaces the generic class and asks just for a role; Skip keeps the class', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.min });
    f.send({ type: 'PICK_TYPE', wordType: 'harf' });
    f.send({ type: 'PICK_CLASS', classId: 'class/harf_jarr' });
    expect(f.part(f.min)).toMatchObject({ wordClass: 'class/harf_jarr', role: null });
    expect(f.state.popover).toMatchObject({ partId: f.min, step: 'role', back: 'label' });
    expect(f.state.advancing).toBeNull();
    f.send({ type: 'SKIP' });
    f.send({ type: 'ADVANCE' });
    expect(f.state.popover).toMatchObject({ partId: f.home, step: 'type' });
    expect(f.part(f.min)?.wordClass).toBe('class/harf_jarr');
  });

  it('picking a role first asks only for details of the chosen type, then advances without a loop', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.verb });
    f.send({ type: 'PICK_TYPE', wordType: 'fiil' });
    f.send({ type: 'PICK_ROLE', roleId: 'role/fiil' });
    expect(f.state.popover).toMatchObject({ step: 'class', back: 'label' });
    expect(f.part(f.verb)).toMatchObject({ wordClass: 'class/fiil', role: 'role/fiil' });
    expect(f.send({ type: 'PICK_CLASS', classId: 'class/harf_jarr' })).toEqual([]);
    f.send({ type: 'PICK_CLASS', classId: 'class/fiil_madi' });
    expect(f.state.advancing).toBe(f.verb);
    expect(f.part(f.verb)).toMatchObject({ wordClass: 'class/fiil_madi', role: 'role/fiil' });
  });

  it('Back keeps saved choices; picking a new root clears the previous role', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.min });
    f.send({ type: 'PICK_TYPE', wordType: 'harf' });
    f.send({ type: 'PICK_ROLE', roleId: 'role/harf_jarr' });
    f.send({ type: 'BACK' });
    expect(f.state.popover).toMatchObject({ step: 'label', dir: 'back' });
    f.send({ type: 'BACK' });
    expect(f.state.popover).toMatchObject({ step: 'type', dir: 'back' });
    expect(f.part(f.min)?.role).toBe('role/harf_jarr');
    f.send({ type: 'PICK_TYPE', wordType: 'ism' });
    expect(f.part(f.min)).toMatchObject({ wordClass: 'class/ism', role: null });
    expect(f.state.popover).toMatchObject({ step: 'label', walk: true });
  });

  it('a direct role edit is still possible; adding the first type to a role-only word keeps the role', () => {
    const f = fixture();
    f.send({ type: 'CLICK_ROLE_CHIP', id: f.verb });
    expect(f.state.popover).toMatchObject({ step: 'role', walk: false });
    f.send({ type: 'PICK_ROLE', roleId: 'role/fiil' });
    expect(f.state.popover?.phase).toBe('exit');
    f.send({ type: 'CLICK_PART', id: f.verb, again: true });
    f.send({ type: 'PICK_TYPE', wordType: 'fiil' });
    expect(f.part(f.verb)).toMatchObject({ wordClass: 'class/fiil', role: 'role/fiil' });
  });

  it('review restores the exact active step and query', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.verb });
    f.send({ type: 'PICK_TYPE', wordType: 'fiil' });
    f.send({ type: 'SKIP' });
    f.send({ type: 'ADVANCE' });
    f.send({ type: 'PICK_TYPE', wordType: 'ism' });
    f.send({ type: 'PICK_ROLE', roleId: 'role/fail' });
    f.send({ type: 'SET_QUERY', query: 'pronoun' });
    const before = f.state;
    f.send({ type: 'REVIEW_LABELS' });
    f.send({ type: 'REVIEW_PART', id: f.verb });
    expect(f.state.popover).toMatchObject({ partId: f.verb, step: 'label', walk: false });
    f.send({ type: 'RESUME' });
    expect(f.state).toEqual(before);
  });

  it('can undo and restore the question even after the next part opens', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.verb });
    f.send({ type: 'PICK_TYPE', wordType: 'fiil' });
    f.send({ type: 'PICK_CLASS', classId: 'class/fiil_madi' });
    const from = f.state.popover ?? undefined;
    const beforeRole = f.doc;
    f.send({ type: 'PICK_ROLE', roleId: 'role/fiil' });
    f.send({ type: 'ADVANCE' });
    f.load(beforeRole);
    f.send({ type: 'LABEL_UNDONE', id: f.verb, from });
    expect(f.state.popover).toEqual(from);
    expect(f.part(f.verb)?.role).toBeNull();
  });
});

describe('walk, edit and split', () => {
  it('Leave out is for an unlabelled part; the advance skips it', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.tu });
    f.send({ type: 'LEAVE_OUT' });
    expect(f.part(f.tu)?.node.attrs).toEqual({ 'attr/unlabelled': 'yes' });
    f.send({ type: 'CLICK_PART', id: f.verb });
    f.send({ type: 'PICK_TYPE', wordType: 'fiil' });
    expect(f.send({ type: 'LEAVE_OUT' })).toEqual([]);
    f.send({ type: 'SKIP' });
    f.send({ type: 'ADVANCE' });
    expect(f.state.selectedId).toBe(f.min);
  });

  it('closing keeps the tile; a typed word is selected before it can be reopened', () => {
    const f = fixture();
    const a = setTypeOp(makeView(f.doc), f.min, 'harf');
    if (a) f.load(applyOp(f.doc, a).doc);
    f.send({ type: 'CLICK_PART', id: f.min });
    expect(f.state.popover).toBeNull();
    f.send({ type: 'CLICK_PART', id: f.min, again: true });
    expect(f.state.popover).toMatchObject({ partId: f.min, step: 'label', walk: false });
    expect(f.send({ type: 'CLOSE' })).toContainEqual({ kind: 'focusTile', id: f.min });
    expect(f.state.selectedId).toBe(f.min);
  });

  it('a click beats a pending advance and opens the clicked word', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.verb });
    f.send({ type: 'PICK_TYPE', wordType: 'fiil' });
    f.send({ type: 'SKIP' });
    expect(f.send({ type: 'CLICK_PART', id: f.min })[0]).toEqual({ kind: 'cancelAdvance' });
    f.send({ type: 'ADVANCE' });
    expect(f.state.popover).toMatchObject({ partId: f.min, step: 'type' });
  });

  it('cancelling the advance and changing tools never open another question', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.verb });
    f.send({ type: 'PICK_TYPE', wordType: 'fiil' });
    f.send({ type: 'SKIP' });
    expect(f.send({ type: 'CANCEL_ADVANCE' })).toEqual([{ kind: 'cancelAdvance' }]);
    f.send({ type: 'ADVANCE' });
    expect(f.state.selectedId).toBe(f.verb);
    f.send({ type: 'CLICK_PART', id: f.min });
    f.send({ type: 'TOOL', tool: 'group' });
    expect(f.state.popover?.phase).toBe('exit');
  });

  it('the root shortcut opens mixed labels; a toolbar-only edit to a finished word stays closed', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.min });
    f.send({ type: 'TOOLBAR_TYPE', open: true, wordType: 'harf' });
    expect(f.state.popover).toMatchObject({ step: 'label', walk: true });
    f.send({ type: 'CLOSE' });
    f.send({ type: 'TOOLBAR_TYPE', wordType: 'harf' });
    expect(f.state.popover?.phase).toBe('exit');
  });

  it('Split is offered on the first step and opens a new question only after a cut', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.min });
    f.send({ type: 'SPLIT' });
    expect(f.state.split).toMatchObject({ wordIndex: 1, phase: 'enter' });
    f.send({ type: 'SPLIT_CLOSE' });
    expect(f.state.popover?.phase).toBe('exit');
    f.send({ type: 'OPEN_SPLIT', wordIndex: 0 });
    f.send({ type: 'SPLIT_MADE' });
    f.send({ type: 'SPLIT_CLOSE' });
    expect(f.state.popover).toMatchObject({ partId: f.verb, step: 'type' });
  });

  it('editing a role on a typed word does not disturb its class or reopen the walk', () => {
    const f = fixture();
    const v = makeView(f.doc);
    const op = setRoleOp(v, f.verb, 'role/fiil');
    if (op) f.load(applyOp(f.doc, op).doc);
    f.send({ type: 'CLICK_PART', id: f.verb, again: true });
    f.send({ type: 'PICK_TYPE', wordType: 'fiil' });
    f.send({ type: 'PICK_CLASS', classId: 'class/fiil_madi' });
    expect(f.state.popover?.step).toBe('role');
    f.send({ type: 'SKIP' });
    expect(f.state.advancing).toBeNull();
    expect(f.part(f.verb)).toMatchObject({ wordClass: 'class/fiil_madi', role: 'role/fiil' });
  });
});
