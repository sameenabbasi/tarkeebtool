import { makeView, newDoc, partsInOrder } from '@tarkeeb/core';
import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MEDIA } from '../../ui/breakpoints.ts';
import { ADVANCE_PAUSE, DUR } from '../../ui/motion.ts';
import { loadDoc, useDoc, useUi } from '../store.ts';
import {
  announce,
  dispatch,
  flushAdvance,
  resetFlow,
  undoLastLabel,
  useFlow,
  useLastLabel,
} from './runtime.ts';

const doc = newDoc('ذهب زيد');
const [verb, subject] = partsInOrder(makeView(doc)).map((p) => p.id) as [string, string];
const pickVerb = () => {
  dispatch({ type: 'CLICK_PART', id: verb });
  dispatch({ type: 'PICK_TYPE', wordType: 'fiil' });
};

beforeEach(() => {
  vi.useFakeTimers();
  loadDoc(null, doc);
});

afterEach(() => {
  resetFlow();
  useUi.setState(useUi.getInitialState());
  useDoc.setState(useDoc.getInitialState());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('label dispatcher', () => {
  it('commits before the exit, then opens on the next part after the pause', () => {
    pickVerb();
    expect(useDoc.getState().doc?.nodes[verb]).toMatchObject({ wordClass: 'class/fiil' });
    expect(useFlow.getState().announcement.text).toBe('ذهب: فعل.');
    expect(useFlow.getState().popover?.step).toBe('label');
    expect(useFlow.getState().advancing).toBeNull();
    dispatch({ type: 'SKIP' });
    vi.advanceTimersByTime(DUR.fast + ADVANCE_PAUSE - 1);
    expect(useUi.getState().selected).toBe(verb);
    expect(useFlow.getState().advancing).toBe(verb);
    vi.advanceTimersByTime(1);
    expect(useUi.getState().selected).toBe(subject);
    expect(useFlow.getState().popover).toMatchObject({
      partId: subject,
      step: 'type',
      phase: 'enter',
    });
    expect(useFlow.getState().announcement.text).toBe('Next: زيد.');
  });

  it('reduced motion advances on the next tick without waiting for the exit', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === MEDIA.reducedMotion }));
    pickVerb();
    dispatch({ type: 'SKIP' });
    expect(useUi.getState().selected).toBe(verb);
    vi.advanceTimersByTime(0);
    expect(useUi.getState().selected).toBe(subject);
  });

  it('type-ahead consumes the pending advance only once and the next key labels the next part', () => {
    pickVerb();
    dispatch({ type: 'SKIP' });
    flushAdvance();
    expect(useFlow.getState().popover).toMatchObject({ partId: subject, step: 'type' });
    expect(useFlow.getState().advancing).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    const next = useFlow.getState().announcement;
    flushAdvance();
    expect(useFlow.getState().announcement).toEqual(next);
    expect(useDoc.getState().past).toHaveLength(1);
    dispatch({ type: 'PICK_TYPE', wordType: 'ism' });
    dispatch({ type: 'PICK_ROLE', roleId: 'role/fail' });
    expect(useDoc.getState().past).toHaveLength(3);
    expect(useFlow.getState().announcement.text).toBe('زيد: فاعل.');
    dispatch({ type: 'SKIP' });
    vi.runAllTimers();
    expect(useFlow.getState().announcement.text).toBe('All parts labelled.');
    expect(useFlow.getState().popover).toBeNull();
    expect(useUi.getState().selected).toBe(subject);
  });

  it('closing during the pause cancels the advance without refocusing or undoing the pick', () => {
    pickVerb();
    dispatch({ type: 'SKIP' });
    dispatch({ type: 'CLOSE' });
    expect(vi.getTimerCount()).toBe(0);
    expect(useFlow.getState().advancing).toBeNull();
    expect(useUi.getState().selected).toBe(verb);
    expect(useDoc.getState().past).toHaveLength(1);
  });

  it('starting a fresh sentence cancels the pending walk and clears the menus', () => {
    pickVerb();
    dispatch({ type: 'SKIP' });
    resetFlow();
    flushAdvance();
    expect(vi.getTimerCount()).toBe(0);
    expect(useFlow.getState()).toMatchObject({
      popover: null,
      split: null,
      advancing: null,
      resume: null,
      labelEdit: null,
      groupNext: null,
    });
  });

  it('repeats an identical live message with a new announcement number', () => {
    announce('Choose a part');
    const first = useFlow.getState().announcement;
    announce(first.text);
    expect(useFlow.getState().announcement).toEqual({ text: first.text, n: first.n + 1 });
  });

  it('cannot commit after the view disappears or dispatch into an unloaded editor', () => {
    dispatch({ type: 'CLICK_PART', id: verb });
    const unsubscribe = useFlow.subscribe(({ popover }) => {
      if (popover?.step === 'label') useDoc.setState({ doc: null });
    });
    try {
      dispatch({ type: 'PICK_TYPE', wordType: 'fiil' });
      expect(useDoc.getState().past).toHaveLength(0);
      vi.runAllTimers();
      dispatch({ type: 'DESELECT' });
      expect(useUi.getState().selected).toBe(verb);
    } finally {
      unsubscribe();
    }
  });
});

describe('undo last label', () => {
  it('cancels the pending advance and restores the exact question and query', () => {
    pickVerb();
    dispatch({ type: 'SET_QUERY', query: 'verb' });
    const question = useFlow.getState().popover;
    dispatch({ type: 'PICK_ROLE', roleId: 'role/fiil' });
    dispatch({ type: 'SKIP' });
    expect(useFlow.getState().advancing).toBe(verb);
    expect(undoLastLabel()).toBe(true);
    vi.runAllTimers();
    expect(useUi.getState().selected).toBe(verb);
    expect(useFlow.getState().popover).toEqual(question);
    expect(useFlow.getState().announcement.text).toBe('Last label undone.');
    expect(useDoc.getState().past).toHaveLength(1);
    expect(undoLastLabel()).toBe(false);
  });

  it('does not offer label undo over a newer non-label edit', () => {
    pickVerb();
    const { result } = renderHook(useLastLabel);
    expect(result.current).toMatchObject({ id: verb, notice: null });
    act(() => {
      useDoc
        .getState()
        .apply({ op: 'attr.set', target: { node: verb }, attr: 'attr/voice', value: 'majhul' });
    });
    expect(result.current).toBeNull();
    expect(undoLastLabel()).toBe(false);
    expect(useDoc.getState().past).toHaveLength(2);
  });

  it.each([
    { role: true, facts: false, lost: 'the previous role' },
    { role: false, facts: true, lost: 'incompatible facts' },
    { role: true, facts: true, lost: 'the previous role and incompatible facts' },
  ])('reports clearing $lost and restores the entire edit in one undo', ({ role, facts, lost }) => {
    pickVerb();
    if (role) dispatch({ type: 'PICK_ROLE', roleId: 'role/fiil' });
    if (facts)
      useDoc
        .getState()
        .apply({ op: 'attr.set', target: { node: verb }, attr: 'attr/voice', value: 'majhul' });
    dispatch({ type: 'CLOSE' });
    const before = useDoc.getState().doc;
    dispatch({ type: 'TOOLBAR_TYPE', wordType: 'ism' });
    const notice = `Changing the word type cleared ${lost}.`;
    expect(useFlow.getState().labelEdit?.notice).toBe(notice);
    expect(useFlow.getState().announcement.text).toBe(notice);
    expect(useDoc.getState().doc?.nodes[verb]).toMatchObject({ wordClass: 'class/ism' });
    expect(undoLastLabel()).toBe(true);
    expect(useDoc.getState().doc).toEqual(before);
    expect(useFlow.getState().popover).toBeNull();
  });

  it('repeating a type does not replace the undoable edit with a no-op', () => {
    pickVerb();
    dispatch({ type: 'TOOLBAR_TYPE', wordType: 'fiil' });
    expect(useDoc.getState().past).toHaveLength(1);
    expect(undoLastLabel()).toBe(true);
    expect(useFlow.getState().popover?.step).toBe('type');
    expect(useDoc.getState().doc).toEqual(doc);
  });

  it('replacing a left-out mark with a role is one edit without a type-change warning', () => {
    dispatch({ type: 'CLICK_PART', id: verb });
    dispatch({ type: 'LEAVE_OUT' });
    const leftOut = useDoc.getState().doc;
    dispatch({ type: 'OPEN_ROLE', id: verb });
    dispatch({ type: 'PICK_ROLE', roleId: 'role/fiil' });
    expect(useFlow.getState().labelEdit).toMatchObject({ id: verb, notice: null });
    expect(useDoc.getState().doc?.nodes[verb]?.attrs?.['attr/unlabelled']).toBeUndefined();
    expect(undoLastLabel()).toBe(true);
    expect(useDoc.getState().doc).toEqual(leftOut);
  });

  it('reopens the basic question after undoing a shortcut with no prior picker', () => {
    useUi.getState().select(verb);
    dispatch({ type: 'TOOLBAR_TYPE', wordType: 'fiil', open: true });
    expect(useFlow.getState().popover?.step).toBe('label');
    expect(undoLastLabel()).toBe(true);
    expect(useFlow.getState().popover).toMatchObject({ partId: verb, step: 'type', walk: true });
    expect(useDoc.getState().doc).toEqual(doc);
  });

  it('does not offer undo on the new sentence when loading it during a commit', () => {
    const next = newDoc('كتب');
    const unsubscribe = useDoc.subscribe(({ past }) => {
      if (past.length) loadDoc(null, next);
    });
    try {
      pickVerb();
      expect(useDoc.getState().doc).toBe(next);
      expect(useFlow.getState().labelEdit).toBeNull();
      expect(undoLastLabel()).toBe(false);
    } finally {
      unsubscribe();
    }
  });
});

describe('focus one frame after closing the label menu', () => {
  it('leaves focus in a role menu reopened before the next paint', () => {
    render(
      <>
        <button type="button" data-nav={verb}>
          ذهب
        </button>
        <div role="dialog">
          <input aria-label="Search" />
        </div>
      </>,
    );
    const field = screen.getByRole('textbox');
    dispatch({ type: 'OPEN_ROLE', id: verb });
    field.focus();
    dispatch({ type: 'CLOSE' });
    screen.getByText('ذهب').focus();
    dispatch({ type: 'OPEN_ROLE', id: verb });
    field.focus();
    vi.advanceTimersToNextFrame();
    expect(document.activeElement).toBe(field);
  });

  it.each(['body', 'dialog', 'elsewhere'])('when focus is on %s', (target) => {
    render(
      <>
        <button type="button" data-nav={verb}>
          ذهب
        </button>
        <button type="button">Role</button>
        <div role="dialog">
          <input aria-label="Search" />
        </div>
      </>,
    );
    const tile = screen.getByText('ذهب');
    const opener = screen.getByText('Role');
    dispatch({ type: 'OPEN_ROLE', id: verb });
    screen.getByRole('textbox').focus();
    dispatch({ type: 'CLOSE' });
    if (target === 'body') screen.getByRole('textbox').blur();
    if (target === 'elsewhere') opener.focus();
    vi.advanceTimersToNextFrame();
    expect(document.activeElement).toBe(target === 'elsewhere' ? opener : tile);
  });
});
