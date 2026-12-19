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
  const unsplit = newDoc('ذَهَبْتُ مِنَ البَيْتِ', id);
  let doc = unsplit;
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
    unsplit,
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

describe('label flow: changing the question mid-walk', () => {
  it('keeps the query on a repeat click or Select; moving back clears it', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.min });
    f.send({ type: 'PICK_TYPE', wordType: 'harf' });
    f.send({ type: 'PICK_CLASS', classId: 'class/harf_jarr' });
    f.send({ type: 'SET_QUERY', query: 'jar' });
    f.send({ type: 'CLICK_PART', id: f.min, again: true });
    f.send({ type: 'TOOL', tool: 'select' });
    expect(f.state.popover).toMatchObject({ step: 'role', query: 'jar', phase: 'enter' });
    f.send({ type: 'BACK' });
    expect(f.state.popover).toMatchObject({ step: 'label', query: '', dir: 'back' });
  });

  it('the toolbar moves to mixed labels and resets the query without repeating the edit', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.verb });
    f.send({ type: 'TOOLBAR_TYPE', wordType: 'fiil' });
    expect(f.state.popover).toMatchObject({ step: 'label', dir: 'fwd' });
    const typed = f.doc;
    f.send({ type: 'SET_QUERY', query: 'subject' });
    f.send({ type: 'TOOLBAR_TYPE', wordType: 'fiil' });
    expect(f.doc).toBe(typed);
    expect(f.state.popover).toMatchObject({ step: 'label', query: '', walk: true });
    expect(f.send({ type: 'PICK_ROLE', roleId: 'role/fiil' })).toContainEqual({
      kind: 'announce',
      text: 'ذَهَبْ: فعل.',
    });
    expect(f.state.popover?.step).toBe('class');
    f.send({ type: 'SKIP' });
    expect(f.send({ type: 'ADVANCE' })).toEqual([{ kind: 'announce', text: 'Next: تُ.' }]);
  });

  it('a type shortcut on a fully labelled part reopens it without editing or advancing', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.tu });
    f.send({ type: 'PICK_TYPE', wordType: 'ism' });
    f.send({ type: 'PICK_ROLE', roleId: 'role/fail' });
    f.send({ type: 'CLOSE' });
    const labelled = f.doc;
    f.send({ type: 'TOOLBAR_TYPE', wordType: 'ism', open: true });
    expect(f.state.popover).toMatchObject({ step: 'label', phase: 'enter', walk: false });
    f.send({ type: 'PICK_ROLE', roleId: 'role/fail' });
    f.send({ type: 'SKIP' });
    expect(f.state.popover?.phase).toBe('exit');
    expect(f.state.advancing).toBeNull();
    expect(f.doc).toBe(labelled);
  });

  it('reopening a left-out part lets the learner replace the mark with a type and role', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.tu });
    f.send({ type: 'LEAVE_OUT' });
    f.send({ type: 'CLICK_PART', id: f.tu });
    f.send({ type: 'CLICK_PART', id: f.tu, again: true });
    expect(f.send({ type: 'LEAVE_OUT' })).toEqual([]);
    f.send({ type: 'PICK_TYPE', wordType: 'ism' });
    expect(f.state.popover).toMatchObject({ step: 'label', dir: 'fwd', walk: false });
    f.send({ type: 'PICK_ROLE', roleId: 'role/fail' });
    expect(f.part(f.tu)).toMatchObject({ type: 'ism', role: 'role/fail' });
    expect(f.part(f.tu)?.node.attrs?.['attr/unlabelled']).toBeUndefined();
    expect(f.state.advancing).toBeNull();
  });

  it('deselect closes the split, even on an already split word', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.verb });
    f.send({ type: 'SPLIT' });
    expect(f.state.split?.wordIndex).toBe(0);
    f.send({ type: 'DESELECT' });
    expect(f.state).toMatchObject({
      selectedId: null,
      split: null,
      popover: { phase: 'exit' },
    });
  });

  it('finishing a reviewed label stays on that word until the learner resumes', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.verb });
    f.send({ type: 'PICK_TYPE', wordType: 'fiil' });
    f.send({ type: 'SKIP' });
    f.send({ type: 'ADVANCE' });
    const pending = f.state;
    f.send({ type: 'REVIEW_LABELS' });
    f.send({ type: 'REVIEW_PART', id: f.min });
    expect(f.state.popover?.step).toBe('review');
    f.send({ type: 'REVIEW_PART', id: f.verb });
    f.send({ type: 'PICK_CLASS', classId: 'class/fiil_madi' });
    f.send({ type: 'PICK_ROLE', roleId: 'role/fiil' });
    expect(f.part(f.verb)).toMatchObject({ wordClass: 'class/fiil_madi', role: 'role/fiil' });
    expect(f.state.popover).toMatchObject({ partId: f.verb, step: 'label', walk: false });
    expect(f.state.advancing).toBeNull();
    f.send({ type: 'RESUME' });
    expect(f.state).toEqual(pending);
  });
});

describe('label flow: out-of-context commands', () => {
  it('ignores menu commands without a menu and label commands without a part', () => {
    const f = fixture();
    const events: FlowEvent[] = [
      { type: 'CLICK_PART', id: 'missing' },
      { type: 'OPEN_ROLE', id: 'missing' },
      { type: 'TOOLBAR_TYPE', wordType: 'ism' },
      { type: 'SET_QUERY', query: 'jar' },
      { type: 'PICK_TYPE', wordType: 'fiil' },
      { type: 'PICK_ROLE', roleId: 'role/fail' },
      { type: 'PICK_CLASS', classId: 'class/ism' },
      { type: 'LEAVE_OUT' },
      { type: 'BACK' },
      { type: 'CLOSE' },
      { type: 'SPLIT' },
      { type: 'OPEN_SPLIT', wordIndex: 99 },
      { type: 'SPLIT_MADE' },
      { type: 'SPLIT_CLOSE' },
      { type: 'REVIEW_LABELS' },
      { type: 'REVIEW_PART', id: f.min },
      { type: 'RESUME' },
      { type: 'LABEL_UNDONE', id: 'missing' },
    ];
    for (const event of events) {
      expect(reduce(initialFlow, event, makeView(f.doc)), event.type).toEqual({
        state: initialFlow,
        effects: [],
      });
    }
  });

  it('does not commit unknown terms, or step back from the standalone role menu', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.min });
    f.send({ type: 'PICK_TYPE', wordType: 'harf' });
    f.send({ type: 'OPEN_ROLE', id: f.min });
    const before = f.state;
    const events: FlowEvent[] = [
      { type: 'PICK_CLASS', classId: 'unknown' },
      { type: 'PICK_CLASS', classId: 'class/harf_jarr' },
      { type: 'PICK_ROLE', roleId: 'unknown' },
      { type: 'BACK' },
      { type: 'SPLIT' },
      { type: 'PICK_TYPE', wordType: 'ism' },
    ];
    for (const event of events) {
      expect(f.send(event), event.type).toEqual([]);
      expect(f.state, event.type).toEqual(before);
    }
  });

  it('does not apply a late type pick to a replacement part after a split is undone', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.tu });
    f.load(f.unsplit);
    expect(f.send({ type: 'PICK_TYPE', wordType: 'ism' })).toEqual([]);
    expect(f.doc).toBe(f.unsplit);
    f.send({ type: 'UNDO' });
    expect(f.state).toEqual(initialFlow);
  });

  it('undo keeps a surviving selection but dismisses the picker', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.verb });
    f.load(f.unsplit);
    f.send({ type: 'UNDO' });
    expect(f.state).toEqual({ ...initialFlow, selectedId: f.verb });
  });

  it('cannot split a single letter, even with a vowel mark', () => {
    const f = fixture();
    f.send({ type: 'CLICK_PART', id: f.tu });
    f.send({ type: 'SPLIT' });
    expect(f.state.split).toBeNull();
    expect(f.state.popover?.phase).toBe('enter');
  });
});
