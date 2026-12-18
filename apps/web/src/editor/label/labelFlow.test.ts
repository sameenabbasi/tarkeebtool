import {
  type AnalysisDoc,
  applyOp,
  makeView,
  newDoc,
  type Op,
  partsInOrder,
  setRoleOp,
  setTypeOp,
  splitWordOps,
  type View,
  type WordType,
} from '@tarkeeb/core';
import { describe, expect, it } from 'vitest';
import {
  ALL_LABELLED,
  type Effect,
  type FlowEvent,
  initialFlow,
  type LabelFlowState,
  reduce,
} from './labelFlow.ts';

// The sample sentence split into its six parts, nothing labelled (the e2e fixture, §7).
const idGen = () => {
  let n = 0;
  return () => `id${n++}`;
};
const apply = (d: AnalysisDoc, op: Op | null) => (op ? applyOp(d, op).doc : d);
const v = (d: AnalysisDoc): View => makeView(d);
const blank = (): AnalysisDoc => {
  const newId = idGen();
  const d = newDoc('ذَهَبْتُ مِنَ البَيْتِ إِلَى المَسْجِدِ', newId);
  return apply(d, splitWordOps(v(d), 0, ['ذَهَبْ', 'تُ'], newId));
};
const A = blank();
const ids = partsInOrder(v(A)).map((p) => p.id);
const [dhahab, tu, min] = ids as [string, string, string, string, string, string];
const setType = (d: AnalysisDoc, id: string, t: WordType) => apply(d, setTypeOp(v(d), id, t));
const setRole = (d: AnalysisDoc, id: string, r: string, t: WordType = 'ism') =>
  apply(setType(d, id, t), setRoleOp(v(setType(d, id, t)), id, r));
const partType = (d: AnalysisDoc, id: string) => partsInOrder(v(d)).find((p) => p.id === id)?.type;

const run = (a: AnalysisDoc, events: FlowEvent[], from: LabelFlowState = initialFlow) => {
  let state = from;
  const effects: Effect[] = [];
  for (const ev of events) {
    const r = reduce(state, ev, v(a));
    state = r.state;
    effects.push(...r.effects);
  }
  return { state, effects };
};
const kinds = (effects: { kind: string }[]) => effects.map((e) => e.kind);
const commitAll = (a: AnalysisDoc, effects: Effect[]) =>
  effects.reduce((x, e) => (e.kind === 'commit' ? apply(x, e.op(v(x))) : x), a);

// Ask both: the full analysis, type then role, as the flow always asked before v3.
const BOTH: LabelFlowState = { ...initialFlow, both: true };

describe('label flow v3: one label per part (docs/labelling-flow-v3.md §7)', () => {
  it('a part not done opens the one label menu', () => {
    const { state } = run(A, [{ type: 'CLICK_PART', id: dhahab }]);
    expect(state.selectedId).toBe(dhahab);
    expect(state.popover).toMatchObject({ partId: dhahab, step: 'label', phase: 'enter' });
  });

  it('a role alone finishes the part and starts the advance', () => {
    const { state, effects } = run(A, [
      { type: 'CLICK_PART', id: tu },
      { type: 'PICK_ROLE', roleId: 'role/fail' },
    ]);
    expect(state.popover?.phase).toBe('exit');
    expect(state.advancing).toBe(tu);
    expect(kinds(effects)).toEqual(['commit', 'announce', 'startAdvance']);
    expect(effects[1]).toMatchObject({ text: 'تُ: فاعل. Next: مِنَ.' });
    const after = commitAll(A, effects);
    expect(partsInOrder(v(after)).find((p) => p.id === tu)).toMatchObject({
      role: 'role/fail',
      wordClass: undefined,
    });
  });

  it('a word type alone (picked by name) finishes the part', () => {
    const { state, effects } = run(A, [
      { type: 'CLICK_PART', id: min },
      { type: 'PICK_CLASS', classId: 'class/harf_jarr' },
    ]);
    expect(state.advancing).toBe(min);
    const after = commitAll(A, effects);
    expect(partsInOrder(v(after)).find((p) => p.id === min)).toMatchObject({
      wordClass: 'class/harf_jarr',
      role: null,
    });
  });

  it('1 2 3 in the menu give the type alone, and finish', () => {
    const { state, effects } = run(A, [
      { type: 'CLICK_PART', id: dhahab },
      { type: 'PICK_TYPE', wordType: 'fiil' },
    ]);
    expect(state.advancing).toBe(dhahab);
    expect(partType(commitAll(A, effects), dhahab)).toBe('fiil');
  });

  it('Leave out finishes a part with nothing recorded, and never one that has a label', () => {
    const { state, effects } = run(A, [{ type: 'CLICK_PART', id: tu }, { type: 'LEAVE_OUT' }]);
    expect(state.advancing).toBe(tu);
    const after = commitAll(A, effects);
    expect(partsInOrder(v(after)).find((p) => p.id === tu)?.node.attrs).toEqual({
      'attr/unlabelled': 'yes',
    });
    const typed = setType(A, tu, 'ism');
    const r = run(typed, [{ type: 'CLICK_ROLE_CHIP', id: tu }, { type: 'LEAVE_OUT' }]);
    expect(kinds(r.effects)).not.toContain('commit');
  });

  it('the advance opens the next part not done, passing over finished ones', () => {
    const a = setRole(A, tu, 'role/fail');
    const picked = run(a, [
      { type: 'CLICK_PART', id: dhahab },
      { type: 'PICK_TYPE', wordType: 'fiil' },
    ]);
    const after = commitAll(a, picked.effects);
    const { state } = run(after, [{ type: 'ADVANCE' }], picked.state);
    expect(state.popover).toMatchObject({ partId: min, step: 'label', phase: 'enter' });
  });

  it('with nothing left it closes, keeps the part and announces', () => {
    let a = A;
    for (const id of ids.slice(1)) a = setType(a, id, 'harf');
    const picked = run(a, [
      { type: 'CLICK_PART', id: dhahab },
      { type: 'PICK_TYPE', wordType: 'fiil' },
    ]);
    const { state, effects } = run(
      commitAll(a, picked.effects),
      [{ type: 'ADVANCE' }],
      picked.state,
    );
    expect(state.popover).toBeNull();
    expect(state.selectedId).toBe(dhahab);
    expect(effects).toContainEqual({ kind: 'announce', text: ALL_LABELLED });
  });

  it('a finished part is only selected; a second click opens its menu (no timer to race)', () => {
    const a = setType(A, min, 'harf');
    const first = run(a, [{ type: 'CLICK_PART', id: min }]);
    expect(first.state.popover).toBeNull();
    expect(first.state.selectedId).toBe(min);
    const second = run(a, [{ type: 'CLICK_PART', id: min, again: true }], first.state);
    expect(second.state.popover).toMatchObject({ partId: min, step: 'label', phase: 'enter' });
  });

  it('the role chip opens the role menu, typed or not', () => {
    expect(run(A, [{ type: 'CLICK_ROLE_CHIP', id: dhahab }]).state.popover?.step).toBe('role');
    const a = setRole(A, dhahab, 'role/fiil', 'fiil');
    expect(run(a, [{ type: 'CLICK_ROLE_CHIP', id: dhahab }]).state.popover?.step).toBe('role');
  });

  it('a first type keeps a role given alone; adding the other half finishes again', () => {
    const roleOnly = commitAll(
      A,
      run(A, [
        { type: 'CLICK_PART', id: tu },
        { type: 'PICK_ROLE', roleId: 'role/fail' },
      ]).effects,
    );
    const typed = commitAll(
      roleOnly,
      run(roleOnly, [{ type: 'TOOLBAR_TYPE', wordType: 'ism' }], { ...initialFlow, selectedId: tu })
        .effects,
    );
    expect(partsInOrder(v(typed)).find((p) => p.id === tu)).toMatchObject({
      type: 'ism',
      role: 'role/fail',
    });
  });
});

describe('label flow with Ask both (the §3b rules of v2)', () => {
  it('1 · an untyped part opens on the type step', () => {
    const { state } = run(A, [{ type: 'CLICK_PART', id: dhahab }], BOTH);
    expect(state.popover).toMatchObject({ partId: dhahab, step: 'type', dir: 'none' });
  });

  it('2 · a typed part without a role opens on the role step', () => {
    const a = setType(A, dhahab, 'fiil');
    expect(run(a, [{ type: 'CLICK_PART', id: dhahab }], BOTH).state.popover?.step).toBe('role');
  });

  it('3 · a part with both is only selected', () => {
    const a = setRole(A, dhahab, 'role/fiil', 'fiil');
    const { state } = run(a, [{ type: 'CLICK_PART', id: dhahab }], BOTH);
    expect(state.selectedId).toBe(dhahab);
    expect(state.popover).toBeNull();
  });

  it('5 · picking a type commits it and moves forward to the role step', () => {
    const { state, effects } = run(
      A,
      [
        { type: 'CLICK_PART', id: dhahab },
        { type: 'PICK_TYPE', wordType: 'fiil' },
      ],
      BOTH,
    );
    expect(state.popover).toMatchObject({ step: 'role', dir: 'fwd' });
    expect(partType(commitAll(A, effects), dhahab)).toBe('fiil');
  });

  it('6 · Back returns to the type step without changing data', () => {
    const { state, effects } = run(
      setType(A, dhahab, 'fiil'),
      [{ type: 'CLICK_PART', id: dhahab }, { type: 'BACK' }],
      BOTH,
    );
    expect(state.popover).toMatchObject({ step: 'type', dir: 'back' });
    expect(kinds(effects)).not.toContain('commit');
  });

  it('7–8 · a role finishes the part; the next part lacking a half opens on what it lacks', () => {
    const a = setType(A, dhahab, 'fiil');
    const picked = run(
      a,
      [
        { type: 'CLICK_PART', id: dhahab },
        { type: 'PICK_ROLE', roleId: 'role/fiil' },
      ],
      BOTH,
    );
    expect(kinds(picked.effects)).toEqual(['commit', 'announce', 'startAdvance']);
    expect(picked.effects[1]).toMatchObject({ text: 'ذَهَبْ: فعل. Next: تُ, its type.' });
    const after = commitAll(a, picked.effects);
    const { state } = run(after, [{ type: 'ADVANCE' }], picked.state);
    expect(state.popover).toMatchObject({ partId: tu, step: 'type', phase: 'enter' });
    expect(state.both).toBe(true);
  });

  it('a class picked by name goes on to the role', () => {
    const { state } = run(A, [{ type: 'CLICK_PART', id: min }, { type: 'TOGGLE_BOTH' }]);
    expect(state.both).toBe(true);
    expect(state.popover?.step).toBe('type');
    const r = run(A, [{ type: 'PICK_CLASS', classId: 'class/harf_jarr' }], state);
    expect(r.state.popover?.step).toBe('role');
  });

  it('Ask both lasts for the walk: closing the menu ends it', () => {
    const { state } = run(A, [{ type: 'CLICK_PART', id: min }, { type: 'CLOSE' }], BOTH);
    expect(state.both).toBe(false);
  });

  it('a part left out is passed over by Ask both too', () => {
    const left = commitAll(
      A,
      run(A, [{ type: 'CLICK_PART', id: tu }, { type: 'LEAVE_OUT' }]).effects,
    );
    const a = setType(left, dhahab, 'fiil');
    const picked = run(
      a,
      [
        { type: 'CLICK_PART', id: dhahab },
        { type: 'PICK_ROLE', roleId: 'role/fiil' },
      ],
      BOTH,
    );
    const { state } = run(commitAll(a, picked.effects), [{ type: 'ADVANCE' }], picked.state);
    expect(state.popover?.partId).toBe(min);
  });
});

describe('label flow (§3b, unchanged rules)', () => {
  it('10 · Esc closes, keeps the selection and focuses the tile', () => {
    const { state, effects } = run(A, [{ type: 'CLICK_PART', id: min }, { type: 'CLOSE' }]);
    expect(state.popover?.phase).toBe('exit');
    expect(state.selectedId).toBe(min);
    expect(effects).toContainEqual({ kind: 'focusTile', id: min });
  });

  it('11 · clicking another part not done glides the open popover to it', () => {
    const { state } = run(A, [
      { type: 'CLICK_PART', id: dhahab },
      { type: 'CLICK_PART', id: min },
    ]);
    expect(state.popover).toMatchObject({
      partId: min,
      step: 'label',
      dir: 'none',
      phase: 'enter',
    });
  });

  it('12 · clicking a labelled part while open closes and selects it', () => {
    const a = setRole(A, min, 'role/harf_jarr', 'harf');
    const { state } = run(a, [
      { type: 'CLICK_PART', id: dhahab },
      { type: 'CLICK_PART', id: min },
    ]);
    expect(state.popover?.phase).toBe('exit');
    expect(state.selectedId).toBe(min);
  });

  it('13 · S on the type step opens the split for a word of two letters or more', () => {
    const { state } = run(A, [{ type: 'CLICK_PART', id: min }, { type: 'SPLIT' }]);
    expect(state.popover?.phase).toBe('exit');
    expect(state.split).toMatchObject({ wordIndex: 1, phase: 'enter' });
  });

  it('14 · closing the split after a cut opens the type step on the first new part', () => {
    const newId = idGen();
    const a = newDoc('ذَهَبْتُ', newId);
    const opened = run(a, [{ type: 'OPEN_SPLIT', wordIndex: 0 }, { type: 'SPLIT_MADE' }]);
    const cut = apply(a, splitWordOps(v(a), 0, ['ذَهَبْ', 'تُ'], newId));
    const { state } = run(cut, [{ type: 'SPLIT_CLOSE' }], opened.state);
    const first = partsInOrder(v(cut))[0]?.id;
    expect(state.split).toBeNull();
    expect(state.popover).toMatchObject({ partId: first, step: 'label' });
  });

  it('15 · Esc in the split without a cut just closes it', () => {
    const { state } = run(A, [
      { type: 'CLICK_PART', id: min },
      { type: 'SPLIT' },
      { type: 'SPLIT_CLOSE' },
    ]);
    expect(state.split).toBeNull();
    expect(state.selectedId).toBe(min);
  });

  it('16 · a click while advancing cancels the timer and goes where clicked', () => {
    const a = A;
    const picked = run(a, [
      { type: 'CLICK_PART', id: dhahab },
      { type: 'PICK_ROLE', roleId: 'role/fiil' },
    ]);
    const after = commitAll(a, picked.effects);
    const { state, effects } = run(after, [{ type: 'CLICK_PART', id: min }], picked.state);
    expect(effects[0]).toEqual({ kind: 'cancelAdvance' });
    expect(state.advancing).toBeNull();
    expect(state.popover).toMatchObject({ partId: min, phase: 'enter' });
    // The timer firing late does nothing.
    expect(run(after, [{ type: 'ADVANCE' }], state).state).toEqual(state);
  });

  it('17 · another toolbar tool closes the popover', () => {
    const { state } = run(A, [
      { type: 'CLICK_PART', id: dhahab },
      { type: 'TOOL', tool: 'group' },
    ]);
    expect(state.popover?.phase).toBe('exit');
  });

  it('16b · Esc while advancing only cancels the advance: the part stays selected', () => {
    const a = A;
    const picked = run(a, [
      { type: 'CLICK_PART', id: dhahab },
      { type: 'PICK_ROLE', roleId: 'role/fiil' },
    ]);
    const after = commitAll(a, picked.effects);
    const { state, effects } = run(after, [{ type: 'CANCEL_ADVANCE' }], picked.state);
    expect(kinds(effects)).toEqual(['cancelAdvance']);
    expect(state.advancing).toBeNull();
    expect(state.selectedId).toBe(dhahab);
    expect(run(after, [{ type: 'ADVANCE' }], state).state.popover?.phase).not.toBe('enter');
  });

  it('keys 1 2 3 on the cursor label a part by its type; with Ask both the role step follows', () => {
    const sel = { ...initialFlow, selectedId: tu };
    const one = run(A, [{ type: 'TOOLBAR_TYPE', wordType: 'ism', open: true }], sel);
    expect(one.state.advancing).toBe(tu);
    expect(partType(commitAll(A, one.effects), tu)).toBe('ism');
    const both = run(A, [{ type: 'TOOLBAR_TYPE', wordType: 'ism', open: true }], {
      ...BOTH,
      selectedId: tu,
    });
    expect(both.state.popover).toMatchObject({ partId: tu, step: 'role' });
    // The toolbar's switch on a finished part with the same type leaves it alone.
    const a = setRole(A, min, 'role/harf_jarr', 'harf');
    expect(
      run(a, [{ type: 'TOOLBAR_TYPE', wordType: 'harf' }], { ...initialFlow, selectedId: min })
        .state.popover,
    ).toBeNull();
  });

  it('18 · undo closes the popover at once and keeps a selection that still exists', () => {
    const { state } = run(A, [{ type: 'CLICK_PART', id: dhahab }, { type: 'UNDO' }]);
    expect(state.popover).toBeNull();
    expect(state.selectedId).toBe(dhahab);
    const gone = run(newDoc('ذَهَبْتُ'), [{ type: 'UNDO' }], state).state;
    expect(gone.selectedId).toBeNull();
  });
});

describe('label flow: changing the question mid-walk', () => {
  it('keeps the query on a repeat click or Select; toggling Ask both clears it', () => {
    const a = setType(A, min, 'harf');
    const { state } = run(a, [
      { type: 'OPEN_ROLE', id: min },
      { type: 'SET_QUERY', query: 'jar' },
      { type: 'CLICK_PART', id: min, again: true },
      { type: 'TOOL', tool: 'select' },
    ]);
    expect(state.popover).toMatchObject({ step: 'role', query: 'jar', phase: 'enter' });
    const both = run(a, [{ type: 'TOGGLE_BOTH' }], state);
    expect(both.state.popover).toMatchObject({ step: 'role', query: '', dir: 'none' });
    const single = run(a, [{ type: 'TOGGLE_BOTH' }], both.state);
    expect(single.state.popover).toMatchObject({ step: 'label', dir: 'fwd' });
    expect(single.effects).toContainEqual({ kind: 'announce', text: 'One label per part.' });
  });

  it('the toolbar moves an open type menu forward but never replays the role transition', () => {
    const a = setType(A, tu, 'ism');
    const first = run(a, [
      { type: 'TOGGLE_BOTH' },
      { type: 'CLICK_PART', id: dhahab },
      { type: 'TOOLBAR_TYPE', wordType: 'fiil' },
    ]);
    expect(first.state.popover).toMatchObject({ step: 'role', dir: 'fwd' });
    const typed = commitAll(a, first.effects);
    const again = run(
      typed,
      [
        { type: 'SET_QUERY', query: 'subject' },
        { type: 'TOOLBAR_TYPE', wordType: 'fiil' },
      ],
      first.state,
    );
    expect(again.state.popover).toMatchObject({ step: 'role', dir: 'none', query: '' });
    const picked = run(typed, [{ type: 'PICK_ROLE', roleId: 'role/fiil' }], again.state);
    expect(picked.effects).toContainEqual({
      kind: 'announce',
      text: 'ذَهَبْ: فعل. Next: تُ, its role.',
    });
  });

  it('a type shortcut on a fully labelled part closes without advancing, even with Ask both', () => {
    const a = setRole(A, tu, 'role/fail');
    const { state, effects } = run(a, [
      { type: 'CLICK_PART', id: tu },
      { type: 'CLICK_PART', id: tu, again: true },
      { type: 'TOGGLE_BOTH' },
      { type: 'TOOLBAR_TYPE', wordType: 'ism', open: true },
    ]);
    expect(state.popover?.phase).toBe('exit');
    expect(state.advancing).toBeNull();
    expect(commitAll(a, effects)).toBe(a);
  });

  it('reopening a left-out part in Ask both lets the learner give a type and then a role', () => {
    const left = commitAll(
      A,
      run(A, [{ type: 'CLICK_PART', id: tu }, { type: 'LEAVE_OUT' }]).effects,
    );
    const { state, effects } = run(
      left,
      [
        { type: 'CLICK_PART', id: tu },
        { type: 'CLICK_PART', id: tu, again: true },
        { type: 'PICK_TYPE', wordType: 'ism' },
      ],
      BOTH,
    );
    expect(state.popover).toMatchObject({ step: 'role', dir: 'fwd' });
    expect(state.advancing).toBeNull();
    expect(partType(commitAll(left, effects), tu)).toBe('ism');
  });

  it('deselect ends Ask both and closes the split, even on an already split word', () => {
    const opened = run(A, [{ type: 'CLICK_PART', id: tu }, { type: 'SPLIT' }], BOTH);
    expect(opened.state.split?.wordIndex).toBe(0);
    const { state } = run(A, [{ type: 'DESELECT' }], opened.state);
    expect(state).toMatchObject({
      selectedId: null,
      split: null,
      both: false,
      popover: { phase: 'exit' },
    });
  });
});

describe('label flow: out-of-context commands', () => {
  it('ignores menu commands without a menu and label commands without a part', () => {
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
    ];
    for (const event of events) {
      expect(reduce(initialFlow, event, v(A)), event.type).toEqual({
        state: initialFlow,
        effects: [],
      });
    }
  });

  it('does not commit unknown terms, or step back from the standalone role menu', () => {
    const { state } = run(A, [{ type: 'OPEN_ROLE', id: min }]);
    expect(
      run(
        A,
        [
          { type: 'PICK_CLASS', classId: 'unknown' },
          { type: 'PICK_ROLE', roleId: 'unknown' },
          { type: 'BACK' },
          { type: 'SPLIT' },
          { type: 'PICK_TYPE', wordType: 'ism' },
        ],
        state,
      ),
    ).toEqual({ state, effects: [] });
  });

  it('does not apply a late type pick to a replacement part after a split is undone', () => {
    const { state } = run(A, [{ type: 'CLICK_PART', id: tu }]);
    const merged = newDoc('ذَهَبْتُ');
    const { effects } = run(merged, [{ type: 'PICK_TYPE', wordType: 'ism' }], state);
    expect(commitAll(merged, effects)).toBe(merged);
    expect(effects).toContainEqual({
      kind: 'announce',
      text: expect.stringContaining('Next: ذَهَبْتُ.'),
    });
  });

  it('cannot split a single letter, even with a vowel mark', () => {
    const a = newDoc('وَ');
    const first = partsInOrder(v(a))[0] as { id: string };
    const { state } = run(a, [{ type: 'CLICK_PART', id: first.id }, { type: 'SPLIT' }]);
    expect(state.split).toBeNull();
    expect(state.popover?.phase).toBe('enter');
  });
});
