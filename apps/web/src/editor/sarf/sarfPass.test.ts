import {
  type AnalysisDoc,
  applyOp,
  makeView,
  newDoc,
  type Op,
  partsInOrder,
  setClassOp,
  setTypeOp,
  splitWordOps,
  type View,
  type WordType,
} from '@tarkeeb/core';
import { describe, expect, it } from 'vitest';
import { CLASS_ROW, passWords, recorded, rowKeys, rowModels, visibleChips } from './passModel.ts';
import {
  initialPass,
  PASS_DONE,
  PASS_NONE,
  type PassEffect,
  type PassEvent,
  placeOf,
  reduce,
  type SarfPassState,
} from './sarfPass.ts';

// يكتب الطلاب الدرس في الفصل: a verb, three nouns and a particle. The verb and the nouns are
// typed; the particle is a حرف (nothing to ask), so the pass visits four words.
const idGen = () => {
  let n = 0;
  return () => `id${n++}`;
};
const apply = (d: AnalysisDoc, op: Op | null) => (op ? applyOp(d, op).doc : d);
const v = (d: AnalysisDoc): View => makeView(d);
const setType = (d: AnalysisDoc, id: string, t: WordType) => apply(d, setTypeOp(v(d), id, t));

const blank = makeDocs();
function makeDocs() {
  const d = newDoc('يَكْتُبُ الطُّلَّابُ الدَّرْسَ فِي الفَصْلِ', idGen());
  return d;
}
const ids = partsInOrder(v(blank)).map((p) => p.id);
const [verb, talib, dars, fi, fasl] = ids as [string, string, string, string, string];
const typed = [
  [verb, 'fiil'],
  [talib, 'ism'],
  [dars, 'ism'],
  [fi, 'harf'],
  [fasl, 'ism'],
] as const;
const A = typed.reduce((d, [id, t]) => setType(d, id, t), blank);

const run = (a: AnalysisDoc, events: PassEvent[], from: SarfPassState = initialPass) => {
  let state = from;
  const effects: PassEffect[] = [];
  for (const ev of events) {
    const r = reduce(state, ev, v(a));
    state = r.state;
    effects.push(...r.effects);
  }
  return { state, effects };
};
const kinds = (effects: PassEffect[]) => effects.map((e) => e.kind);
const said = (effects: PassEffect[]) =>
  effects.flatMap((e) => (e.kind === 'announce' ? [e.text] : []));
/** Runs the commits, then the SYNC the runtime sends after a change of the document. */
const commit = (a: AnalysisDoc, state: SarfPassState, effects: PassEffect[]) => {
  const b = effects.reduce((x, e) => (e.kind === 'commit' ? apply(x, e.op(v(x))) : x), a);
  return { doc: b, ...run(b, [{ type: 'SYNC' }], state) };
};
const started = (a: AnalysisDoc = A, cursor: string | null = null) =>
  run(a, [{ type: 'START', cursor }]).state;

describe('who the pass visits (§2a)', () => {
  it('every typed word with rows, in reading order; never a particle', () => {
    expect(passWords(v(A))).toEqual([verb, talib, dars, fasl]);
  });

  it('never an untyped word, an implied one, a built noun or a جامد verb', () => {
    let a = blank;
    expect(passWords(v(a))).toEqual([]);
    a = setType(a, verb, 'fiil');
    a = apply(a, {
      op: 'attr.set',
      target: { node: verb },
      attr: 'attr/conjugability',
      value: 'jamid',
    });
    a = setType(a, talib, 'ism');
    a = apply(a, setClassOp(talib, 'class/damir_munfasil'));
    expect(passWords(v(a))).toEqual([]);
  });

  it("a verb's rows: tense, ṣīgha, voice, then form; a مضارع adds its ending", () => {
    expect(rowKeys(v(A), verb)).toEqual([CLASS_ROW, 'attr/sigha', 'attr/voice', 'attr/verb_form']);
    const b = apply(A, setClassOp(verb, 'class/fiil_mudari'));
    expect(rowKeys(v(b), verb)).toEqual([
      CLASS_ROW,
      'attr/sigha',
      'attr/voice',
      'attr/ending',
      'attr/verb_form',
    ]);
  });

  it("a noun's rows: kind, number, ṣarf, ending; the cause once it is a diptote", () => {
    expect(rowKeys(v(A), talib)).toEqual([CLASS_ROW, 'attr/number', 'attr/sarf', 'attr/ending']);
    const b = apply(A, {
      op: 'attr.set',
      target: { node: talib },
      attr: 'attr/sarf',
      value: 'mamnu',
    });
    expect(rowKeys(v(b), talib)).toEqual([
      CLASS_ROW,
      'attr/number',
      'attr/sarf',
      'attr/mani_sarf',
      'attr/ending',
    ]);
  });
});

describe('the rows as chips (§2b)', () => {
  it("a noun's kind: the course's three kinds, the rest behind Other kinds…", () => {
    const kind = rowModels(v(A), talib)[0];
    if (kind?.kind !== 'chips') throw new Error('chips');
    expect(kind.groups.map((g) => g.id)).toEqual(['jamid', 'masdar', 'mushtaqq']);
    expect(kind.groups[1]?.chips.map((c) => c.value)).toEqual([
      'class/masdar',
      'class/masdar_mimi',
      'class/ism_masdar',
    ]);
    expect(kind.more?.kind).toBe('search');
    expect(kind.more?.groups[0]?.chips.map((c) => c.value)).toContain('class/alam');
  });

  it('a long flat list keeps the common five and the rest behind More…', () => {
    const number = rowModels(v(A), talib)[1];
    if (number?.kind !== 'chips') throw new Error('chips');
    expect(number.groups[0]?.chips.map((c) => c.value)).toEqual([
      'mufrad',
      'muthanna',
      'jam_mudhakkar_salim',
      'jam_muannath_salim',
      'jam_taksir',
    ]);
    expect(number.more?.label).toBe('More…');
    expect(visibleChips(number, false)).toHaveLength(5);
    expect(visibleChips(number, true).length).toBeGreaterThan(5);
  });

  it('a value kept behind More… still shows once recorded', () => {
    const b = apply(A, {
      op: 'attr.set',
      target: { node: talib },
      attr: 'attr/number',
      value: 'ism_jam',
    });
    const number = rowModels(v(b), talib)[1];
    if (number?.kind !== 'chips') throw new Error('chips');
    expect(visibleChips(number, false).map((c) => c.value)).toContain('ism_jam');
  });

  it("the book's pairs: فعل ماض · past tense verb; the verb forms by kind", () => {
    const [tense, , voice, form] = rowModels(v(A), verb);
    if (tense?.kind !== 'chips' || voice?.kind !== 'chips' || form?.kind !== 'chips')
      throw new Error('chips');
    expect(tense.groups[0]?.chips[0]).toEqual({
      value: 'class/fiil_madi',
      ar: 'فعل ماض',
      en: 'past tense verb',
    });
    expect(voice.groups[0]?.chips.map((c) => c.ar)).toEqual(['معروف', 'مجهول']);
    expect(form.groups.map((g) => g.id)).toEqual(['mujarrad', 'mazid']);
    expect(form.groups[0]?.chips[0]).toMatchObject({ ar: 'نَصَرَ يَنْصُرُ', en: '(ن)' });
  });

  it('the ṣīgha is the grid; a command verb cannot take #1–#6, #13, #14', () => {
    const b = apply(A, setClassOp(verb, 'class/fiil_amr'));
    const sigha = rowModels(v(b), verb)[1];
    expect(sigha).toMatchObject({ kind: 'sigha', disabled: [1, 2, 3, 4, 5, 6, 13, 14] });
  });
});

describe('the walk (§2c)', () => {
  it('P1 · START asks the first word with rows, its first row; menus close, the cursor follows', () => {
    const { state, effects } = run(A, [{ type: 'START', cursor: null }]);
    expect(state).toMatchObject({
      phase: 'asking',
      partId: verb,
      row: CLASS_ROW,
      visited: [verb],
      arrival: 'start',
    });
    expect(kinds(effects)).toEqual(['closeMenus', 'select', 'announce']);
    expect(said(effects)).toEqual(['Word forms: يَكْتُبُ, 1 of 4. Tense.']);
  });

  it("P1 · from the cursor's word, else the next one in reading order (wrapping)", () => {
    expect(started(A, dars).partId).toBe(dars);
    // The particle has no rows: the next word after it.
    expect(started(A, fi).partId).toBe(fasl);
  });

  it('P2 · nothing to ask: stays off and says so', () => {
    const { state, effects } = run(blank, [{ type: 'START', cursor: null }]);
    expect(state.phase).toBe('off');
    expect(said(effects)).toEqual([PASS_NONE]);
  });

  it('P3 · a pick commits at once; the next row once the document has it (P5)', () => {
    const s = started();
    const r = run(A, [{ type: 'PICK', row: CLASS_ROW, value: 'class/fiil_mudari' }], s);
    expect(r.state.picked).toBe(CLASS_ROW);
    expect(kinds(r.effects)).toEqual(['commit']);
    const after = commit(A, r.state, r.effects);
    expect(recorded(v(after.doc), verb, CLASS_ROW)).toBe('class/fiil_mudari');
    expect(after.state).toMatchObject({ phase: 'asking', row: 'attr/sigha', picked: null });
  });

  it('P3 · a cell records person, gender and number in one op', () => {
    const s = { ...started(), row: 'attr/sigha' };
    const r = run(A, [{ type: 'PICK', row: 'attr/sigha', value: '3' }], s);
    const commits = r.effects.filter((e) => e.kind === 'commit');
    expect(commits).toHaveLength(1);
    const after = commit(A, r.state, r.effects);
    expect(recorded(v(after.doc), verb, 'attr/sigha')).toBe('3');
    expect(after.state.row).toBe('attr/voice');
  });

  it('P4 · the chosen chip chosen again clears it; Delete clears; an empty row has nothing to clear', () => {
    const b = apply(A, {
      op: 'attr.set',
      target: { node: verb },
      attr: 'attr/voice',
      value: 'maalum',
    });
    const s = { ...started(b), row: 'attr/voice' };
    const again = run(b, [{ type: 'PICK', row: 'attr/voice', value: 'maalum' }], s);
    expect(again.state.picked).toBeNull();
    expect(
      recorded(v(commit(b, again.state, again.effects).doc), verb, 'attr/voice'),
    ).toBeUndefined();
    const del = run(b, [{ type: 'CLEAR' }], s);
    expect(recorded(v(commit(b, del.state, del.effects).doc), verb, 'attr/voice')).toBeUndefined();
    expect(run(A, [{ type: 'CLEAR' }], { ...started(), row: 'attr/voice' }).effects).toEqual([]);
  });

  it('P4 · clearing the tense leaves the verb a فعل (its type stays)', () => {
    const b = apply(A, setClassOp(verb, 'class/fiil_madi'));
    const r = run(b, [{ type: 'CLEAR', row: CLASS_ROW }], started(b));
    const after = commit(b, r.state, r.effects);
    expect(after.doc.nodes[verb]).toMatchObject({ wordClass: 'class/fiil' });
  });

  it('P5 · a pick that brings a row goes to it next (Diptote → Cause)', () => {
    const s = { ...started(A, talib), row: 'attr/sarf' };
    const r = run(A, [{ type: 'PICK', row: 'attr/sarf', value: 'mamnu' }], s);
    expect(commit(A, r.state, r.effects).state.row).toBe('attr/mani_sarf');
  });

  it('P6 · a pick on the last row goes on to the next word', () => {
    const s = { ...started(), row: 'attr/verb_form' };
    const r = run(A, [{ type: 'PICK', row: 'attr/verb_form', value: 'bab/a_u' }], s);
    const after = commit(A, r.state, r.effects);
    expect(after.state.phase).toBe('advancing');
    expect(kinds(after.effects)).toContain('startAdvance');
    expect(said(after.effects)).toEqual(['يَكْتُبُ: 1 recorded. Next: الطُّلَّابُ.']);
  });

  it('P6 · a refused pick moves nothing', () => {
    const s = { ...started(), row: 'attr/verb_form', picked: 'attr/verb_form' };
    expect(run(A, [{ type: 'SYNC', committed: false }], s).state).toMatchObject({
      phase: 'asking',
      row: 'attr/verb_form',
      picked: null,
    });
  });

  it('P7 · the word removed under the pass: on to the next word with rows, or the end', () => {
    // A split word: the pass on its second part; the split undone removes that part.
    const id = idGen();
    const d0 = newDoc('ذَهَبْتُ', id);
    const d1 = apply(d0, splitWordOps(v(d0), 0, ['ذَهَبْ', 'تُ'], id));
    const [p1, p2] = partsInOrder(v(d1)).map((p) => p.id) as [string, string];
    const d2 = setType(setType(d1, p1, 'fiil'), p2, 'ism');
    const s = run(d2, [{ type: 'START', cursor: p2 }]).state;
    const merged = apply(d2, splitWordOps(v(d2), 0, ['ذَهَبْتُ'], id));
    const r = run(merged, [{ type: 'SYNC' }], s);
    expect(r.state).toMatchObject({ phase: 'asking', partId: p1, arrival: 'glide' });
    const gone = apply(merged, { op: 'class.set', nodeId: p1 });
    const end = run(gone, [{ type: 'SYNC' }], { ...s, partId: 'nothing', list: [p1, 'nothing'] });
    expect(end.state.phase).toBe('closing');
    expect(said(end.effects)).toEqual([PASS_DONE]);
  });

  it('P8 · the word has nothing to ask any more (a pronoun): on as after a skip', () => {
    const s = started(A, talib);
    const r = run(A, [{ type: 'PICK', row: CLASS_ROW, value: 'class/damir' }], s);
    const after = commit(A, r.state, r.effects);
    expect(after.state.phase).toBe('advancing');
    expect(said(after.effects)).toEqual(['الطُّلَّابُ: no form to record. Next: الدَّرْسَ.']);
  });

  it('P9 · a row that goes is followed by the next one in order; the focused one stays', () => {
    const b = apply(A, setClassOp(verb, 'class/fiil_mudari'));
    const s = { ...started(b), row: 'attr/ending' };
    // The Inspector (or an undo) makes it a ماضي: the ending row goes; the form comes next.
    const c = apply(b, setClassOp(verb, 'class/fiil_madi'));
    expect(run(c, [{ type: 'SYNC' }], s).state.row).toBe('attr/verb_form');
    expect(run(c, [{ type: 'SYNC' }], { ...s, row: 'attr/voice' }).state.row).toBe('attr/voice');
  });

  it('P10 · ↑ ↓ (and Tab) move between rows, without wrapping', () => {
    const s = started();
    expect(run(A, [{ type: 'NEXT_ROW' }], s).state.row).toBe('attr/sigha');
    expect(run(A, [{ type: 'PREV_ROW' }], s).state.row).toBe(CLASS_ROW);
    const last = run(A, [{ type: 'FOCUS_ROW', row: 'attr/verb_form' }], s).state;
    expect(last.row).toBe('attr/verb_form');
    expect(run(A, [{ type: 'NEXT_ROW' }], last).state.row).toBe('attr/verb_form');
    expect(run(A, [{ type: 'FOCUS_ROW', row: 'attr/number' }], s).state.row).toBe(CLASS_ROW);
  });

  it('P11 · Next word: advancing, with what was recorded and what is next', () => {
    const b = apply(A, setClassOp(verb, 'class/fiil_madi'));
    const { state, effects } = run(b, [{ type: 'NEXT_WORD' }], started(b));
    expect(state.phase).toBe('advancing');
    expect(kinds(effects)).toEqual(['announce', 'startAdvance']);
    expect(said(effects)).toEqual(['يَكْتُبُ: 1 recorded. Next: الطُّلَّابُ.']);
  });

  it('P12 · Skip: nothing committed', () => {
    const { state, effects } = run(A, [{ type: 'SKIP_WORD' }], started());
    expect(state.phase).toBe('advancing');
    expect(kinds(effects)).not.toContain('commit');
    expect(said(effects)).toEqual(['Skipped. Next: الطُّلَّابُ.']);
  });

  it('P13 · the previous word, wrapping, with only the glide', () => {
    const { state, effects } = run(A, [{ type: 'PREV_WORD' }], started());
    expect(state).toMatchObject({
      phase: 'asking',
      partId: fasl,
      arrival: 'glide',
      row: CLASS_ROW,
    });
    expect(kinds(effects)).toEqual(['select', 'announce']);
  });

  it('P14 · a click on a word with rows goes there; on one without, the pass stays', () => {
    const r = run(A, [{ type: 'CLICK_PART', id: dars }], started());
    expect(r.state).toMatchObject({ partId: dars, arrival: 'glide', visited: [verb, dars] });
    const p = run(A, [{ type: 'CLICK_PART', id: fi }], started());
    expect(p.state.partId).toBe(verb);
    expect(said(p.effects)).toEqual(['فِي: no form to record.']);
  });

  it('P15 · the advance asks the next word it has not been on, its rows fading in', () => {
    const s = run(A, [{ type: 'SKIP_WORD' }], started()).state;
    const { state, effects } = run(A, [{ type: 'ADVANCE' }], s);
    expect(state).toMatchObject({
      phase: 'asking',
      partId: talib,
      arrival: 'advance',
      row: CLASS_ROW,
    });
    expect(kinds(effects)).toEqual(['select']);
    // Back to the first, then on: the second is skipped over (it has been visited).
    const back = run(A, [{ type: 'PREV_WORD' }, { type: 'SKIP_WORD' }, { type: 'ADVANCE' }], state);
    expect(back.state.partId).toBe(dars);
  });

  it('P15 · started mid-sentence, it wraps round to the words before', () => {
    let s = started(A, fasl);
    s = run(A, [{ type: 'SKIP_WORD' }, { type: 'ADVANCE' }], s).state;
    expect(s.partId).toBe(verb);
  });

  it('P16 · after the last word: done, the card goes, focus back on the tile', () => {
    let s = started();
    for (let i = 0; i < 3; i++) s = run(A, [{ type: 'SKIP_WORD' }, { type: 'ADVANCE' }], s).state;
    expect(s.partId).toBe(fasl);
    const end = run(A, [{ type: 'SKIP_WORD' }], s);
    expect(said(end.effects)).toEqual(['Skipped.']);
    const { state, effects } = run(A, [{ type: 'ADVANCE' }], end.state);
    expect(state).toMatchObject({ phase: 'closing', done: true });
    expect(kinds(effects)).toEqual(['announce', 'focusTile', 'startClose']);
    expect(said(effects)).toEqual([PASS_DONE]);
  });

  it('P17 · Esc during the advance only stops it; a click or × stop it first, then act', () => {
    const adv = run(A, [{ type: 'SKIP_WORD' }], started()).state;
    const esc = run(A, [{ type: 'CANCEL_ADVANCE' }], adv);
    expect(esc.state).toMatchObject({ phase: 'asking', partId: verb });
    expect(kinds(esc.effects)).toEqual(['cancelAdvance']);
    const click = run(A, [{ type: 'CLICK_PART', id: dars }], adv);
    expect(kinds(click.effects)[0]).toBe('cancelAdvance');
    expect(click.state.partId).toBe(dars);
    // A word's own advance pending: the timer must not fire for a pass that has stopped.
    expect(run(A, [{ type: 'END' }], adv).effects.map((e) => e.kind)).toEqual([
      'cancelAdvance',
      'focusTile',
      'startClose',
    ]);
  });

  it('P18 · END: the card leaves, focus back on the tile; P20 · CLOSED: off', () => {
    const { state, effects } = run(A, [{ type: 'END' }], started());
    expect(state.phase).toBe('closing');
    expect(effects).toEqual([{ kind: 'focusTile', id: verb }, { kind: 'startClose' }]);
    expect(run(A, [{ type: 'CLOSED' }], state).state).toEqual(initialPass);
  });

  it('P19 · undo stays on the word (an advance stops) and computes its rows again', () => {
    const b = apply(A, setClassOp(verb, 'class/fiil_madi'));
    const adv = run(b, [{ type: 'NEXT_WORD' }], started(b)).state;
    const undone = apply(b, setClassOp(verb, 'class/fiil'));
    const { state, effects } = run(undone, [{ type: 'UNDO' }], adv);
    expect(state).toMatchObject({ phase: 'asking', partId: verb, row: CLASS_ROW });
    expect(kinds(effects)).toEqual(['cancelAdvance']);
  });

  it('a running pass ignores START; events out of their state do nothing', () => {
    const s = started();
    expect(run(A, [{ type: 'START', cursor: dars }], s).state).toEqual(s);
    expect(run(A, [{ type: 'PICK', row: CLASS_ROW, value: 'class/fiil_madi' }]).effects).toEqual(
      [],
    );
    expect(run(A, [{ type: 'ADVANCE' }], s).state).toEqual(s);
    expect(run(A, [{ type: 'NEXT_WORD' }]).state).toEqual(initialPass);
  });

  it('the pass never touches the labelling: no role or type is ever committed', () => {
    const s = started();
    const r = run(A, [{ type: 'PICK', row: CLASS_ROW, value: 'class/fiil_madi' }], s);
    const after = commit(A, r.state, r.effects);
    const p = partsInOrder(v(after.doc)).find((x) => x.id === verb);
    expect(p?.type).toBe('fiil');
    expect(p?.role).toBeNull();
  });
});

describe('the walk across document changes', () => {
  it('ignores late events after closing, with no word selected', () => {
    expect(placeOf([verb], null)).toEqual({ n: 0, m: 1 });
    const events: PassEvent[] = [
      { type: 'CLEAR' },
      { type: 'NEXT_ROW' },
      { type: 'FOCUS_ROW', row: CLASS_ROW },
      { type: 'PREV_WORD' },
      { type: 'CLICK_PART', id: verb },
      { type: 'END' },
      { type: 'CLOSED' },
      { type: 'SYNC' },
      { type: 'UNDO' },
    ];
    for (const event of events)
      expect(run(A, [event])).toEqual({ state: initialPass, effects: [] });
  });

  it('stays in the pause after another word loses its type, then advances past it', () => {
    const s = run(A, [{ type: 'SKIP_WORD' }], started()).state;
    const doc = apply(A, { op: 'class.set', nodeId: talib });
    const synced = run(doc, [{ type: 'SYNC' }], s);
    expect(synced.state).toMatchObject({ phase: 'advancing', list: [verb, dars, fasl] });
    expect(synced.effects).toEqual([]);
    expect(run(doc, [{ type: 'ADVANCE' }], synced.state).state.partId).toBe(dars);
  });

  it('falls back to the new last row when the old last row no longer applies', () => {
    const s = run(A, [{ type: 'FOCUS_ROW', row: 'attr/verb_form' }], started()).state;
    const noun = apply(A, setClassOp(verb, 'class/ism'));
    expect(run(noun, [{ type: 'SYNC' }], s).state.row).toBe('attr/ending');
  });

  it('handles row keys after typing was undone and recovers when the rows return', () => {
    const noRows = run(blank, [{ type: 'NEXT_ROW' }], started()).state;
    expect(noRows.row).toBeNull();
    expect(run(blank, [{ type: 'PREV_WORD' }], noRows).state).toEqual(noRows);
    expect(run(A, [{ type: 'PREV_ROW' }], noRows).state.row).toBe(CLASS_ROW);
    expect(run(A, [{ type: 'SYNC' }], noRows).state.row).toBe('attr/verb_form');
  });

  it('ignores a removed click target and does not restore focus to a removed word', () => {
    const s = started();
    expect(run(A, [{ type: 'CLICK_PART', id: 'gone' }], s)).toEqual({ state: s, effects: [] });
    const other = newDoc('خرج');
    expect(run(other, [{ type: 'END' }], s).effects).toEqual([{ kind: 'startClose' }]);
    const leaving = run(other, [{ type: 'NEXT_WORD' }], s);
    expect(said(leaving.effects)[0]).toContain('0 recorded.');
    expect(run(other, [{ type: 'ADVANCE' }], leaving.state).state.done).toBe(true);
  });
});
