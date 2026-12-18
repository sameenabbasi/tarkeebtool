import { applyOp, makeView, newDoc, partsInOrder, setClassOp } from '@tarkeeb/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADVANCE_PAUSE, DUR } from '../../ui/motion.ts';
import { useFlow } from '../label/runtime.ts';
import { loadDoc, undo, useDoc, useUi } from '../store.ts';
import {
  dispatchPass,
  endPass,
  flushPass,
  focusPass,
  passOn,
  passUndo,
  resetPass,
  setPassHooks,
  setPassPhone,
  togglePass,
  usePass,
} from './passRuntime.ts';
import { initialPass, PASS_DONE } from './sarfPass.ts';

const blank = newDoc('كتب زيد');
const [verb, noun] = partsInOrder(makeView(blank)).map((p) => p.id) as [string, string];
const one = applyOp(blank, setClassOp(verb, 'class/fiil')).doc;
const both = applyOp(one, setClassOp(noun, 'class/ism')).doc;
const advance = DUR.fast + ADVANCE_PAUSE;
const skip = () => dispatchPass({ type: 'SKIP_WORD' });
const state = usePass.getState;

beforeEach(() => {
  vi.useFakeTimers();
  loadDoc(null, both);
});

afterEach(() => {
  resetPass();
  setPassPhone(false);
  useDoc.setState(useDoc.getInitialState());
  useUi.setState(useUi.getInitialState());
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('word forms in the editor', () => {
  it('needs an open document and ignores stop and undo while off', () => {
    useDoc.setState({ doc: null });
    togglePass();
    endPass();
    passUndo();
    expect(state()).toEqual(initialPass);
    expect(flushPass()).toBe(false);
  });

  it('commits a chip, follows the new rows, and stops the advance before undo', () => {
    togglePass();
    dispatchPass({ type: 'PICK', row: 'class', value: 'class/fiil_mudari' });
    expect(useDoc.getState().doc?.nodes[verb]).toMatchObject({ wordClass: 'class/fiil_mudari' });
    expect(state().row).toBe('attr/sigha');
    expect(state().rows).toContain('attr/ending');
    skip();
    passUndo();
    undo();
    vi.advanceTimersByTime(advance);
    expect(state()).toMatchObject({ phase: 'asking', partId: verb });
    expect(state().rows).not.toContain('attr/ending');
    expect(useDoc.getState().past).toHaveLength(0);
  });

  it('keeps a refused pick on its row without recording anything', () => {
    togglePass();
    dispatchPass({ type: 'PICK', row: 'class', value: 'class/missing' });
    expect(useUi.getState().refusal).toBeTruthy();
    expect(state()).toMatchObject({ phase: 'asking', row: 'class', picked: null });
    expect(useDoc.getState().doc).toBe(both);
  });

  it('does not commit into a document closed while the pick is being dispatched', () => {
    togglePass();
    const unsubscribe = usePass.subscribe((s) => {
      if (s.picked) useDoc.setState({ doc: null });
    });
    try {
      dispatchPass({ type: 'PICK', row: 'class', value: 'class/fiil_madi' });
      expect(useDoc.getState().past).toHaveLength(0);
      expect(useDoc.getState().doc).toBeNull();
    } finally {
      unsubscribe();
    }
  });

  it('starts from the selection, announces the skip and moves the cursor only after the pause', () => {
    useUi.getState().select(noun);
    togglePass();
    expect(state().partId).toBe(noun);
    skip();
    expect(useFlow.getState().announcement.text).toBe('Skipped. Next: كتب.');
    vi.advanceTimersByTime(advance - 1);
    expect(useUi.getState().selected).toBe(noun);
    vi.advanceTimersByTime(1);
    expect(useUi.getState().selected).toBe(verb);
    expect(state().phase).toBe('asking');
    skip();
    expect(flushPass()).toBe(true);
    expect(useFlow.getState().announcement.text).toBe(PASS_DONE);
    expect(passOn()).toBe(false);
    vi.advanceTimersByTime(DUR.fast);
    expect(state()).toEqual({ ...initialPass, done: true });
    useUi.getState().select(noun);
    expect(state().done).toBe(false);
  });

  it('uses the longer sheet exit on phones and cancels it when reopened', () => {
    setPassPhone(true);
    togglePass();
    togglePass();
    vi.advanceTimersByTime(DUR.fast);
    expect(state().phase).toBe('closing');
    togglePass();
    vi.advanceTimersByTime(DUR.brisk);
    expect(state().phase).toBe('asking');
    endPass();
    vi.advanceTimersByTime(DUR.brisk);
    expect(state()).toEqual(initialPass);
  });

  it('completes without motion delays and keeps the hint until a document edit', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    loadDoc(null, one);
    togglePass();
    skip();
    vi.advanceTimersByTime(0);
    expect(state().phase).toBe('closing');
    vi.advanceTimersByTime(1);
    expect(state()).toEqual({ ...initialPass, done: true });
    useDoc.getState().markSaved(0);
    expect(state().done).toBe(true);
    useDoc.getState().apply(setClassOp(noun, 'class/ism'));
    expect(state().done).toBe(false);
  });

  it('closes the label menu before selecting the first word', () => {
    const closeMenus = vi.fn(() => expect(useUi.getState().selected).toBeNull());
    setPassHooks({ closeMenus });
    try {
      togglePass();
      expect(closeMenus).toHaveBeenCalledOnce();
      expect(useUi.getState().selected).toBe(verb);
    } finally {
      setPassHooks({ closeMenus: () => {} });
    }
  });
});

describe('focus between the word and the pass', () => {
  function button(parent: HTMLElement = document.body) {
    const b = document.createElement('button');
    parent.append(b);
    return b;
  }
  it('ignores a leaving card, preferring a live row over the sheet stop and then the box', () => {
    togglePass();
    const box = document.createElement('div');
    box.dataset.sarfPass = '';
    box.tabIndex = -1;
    document.body.append(box);
    box.setAttribute('inert', '');
    expect(focusPass()).toBe(false);
    box.removeAttribute('inert');
    expect(focusPass()).toBe(true);
    expect(document.activeElement).toBe(box);
    const fallback = button(box);
    fallback.dataset.passFocus = '';
    const row = document.createElement('div');
    row.dataset.passRow = 'class';
    box.append(row);
    const chip = button(row);
    chip.tabIndex = 0;
    focusPass();
    expect(document.activeElement).toBe(chip);
    row.setAttribute('inert', '');
    focusPass();
    expect(document.activeElement).toBe(fallback);
  });

  it('restores focus from the card but does not override a later keyboard move', () => {
    const tile = button();
    tile.dataset.nav = verb;
    const card = button();
    card.dataset.sarfPass = '';
    togglePass();
    card.focus();
    endPass();
    vi.advanceTimersToNextFrame();
    expect(document.activeElement).toBe(tile);
    togglePass();
    endPass();
    const other = button();
    other.focus();
    vi.advanceTimersToNextFrame();
    expect(document.activeElement).toBe(other);
  });
});
