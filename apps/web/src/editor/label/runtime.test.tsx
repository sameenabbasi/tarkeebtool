import { makeView, newDoc, partsInOrder } from '@tarkeeb/core';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MEDIA } from '../../ui/breakpoints.ts';
import { ADVANCE_PAUSE, DUR } from '../../ui/motion.ts';
import { loadDoc, useDoc, useUi } from '../store.ts';
import { announce, dispatch, flushAdvance, resetFlow, useFlow } from './runtime.ts';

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
    expect(useFlow.getState().announcement.text).toBe('ذهب: فعل. Next: زيد.');
    vi.advanceTimersByTime(DUR.fast + ADVANCE_PAUSE - 1);
    expect(useUi.getState().selected).toBe(verb);
    expect(useFlow.getState().advancing).toBe(verb);
    vi.advanceTimersByTime(1);
    expect(useUi.getState().selected).toBe(subject);
    expect(useFlow.getState().popover).toMatchObject({ partId: subject, phase: 'enter' });
  });

  it('reduced motion advances on the next tick without waiting for the exit', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === MEDIA.reducedMotion }));
    pickVerb();
    expect(useUi.getState().selected).toBe(verb);
    vi.advanceTimersByTime(0);
    expect(useUi.getState().selected).toBe(subject);
  });

  it('type-ahead consumes the pending advance only once and the next key labels the next part', () => {
    pickVerb();
    expect(flushAdvance()).toBe(true);
    expect(flushAdvance()).toBe(false);
    dispatch({ type: 'PICK_ROLE', roleId: 'role/fail' });
    expect(useDoc.getState().past).toHaveLength(2);
    expect(useFlow.getState().announcement.text).toBe('زيد: فاعل. All parts labelled.');
    vi.runAllTimers();
    expect(useFlow.getState().popover).toBeNull();
    expect(useUi.getState().selected).toBe(subject);
  });

  it('closing during the pause cancels the advance without refocusing or undoing the pick', () => {
    pickVerb();
    dispatch({ type: 'CLOSE' });
    expect(vi.getTimerCount()).toBe(0);
    expect(useFlow.getState().advancing).toBeNull();
    expect(useUi.getState().selected).toBe(verb);
    expect(useDoc.getState().past).toHaveLength(1);
  });

  it('starting a fresh sentence cancels the pending walk and clears the menus', () => {
    pickVerb();
    resetFlow();
    expect(vi.getTimerCount()).toBe(0);
    expect(useFlow.getState()).toMatchObject({
      popover: null,
      split: null,
      advancing: null,
      both: false,
      groupNext: null,
    });
    expect(flushAdvance()).toBe(false);
  });

  it('repeats an identical live message with a new announcement number', () => {
    announce('Choose a part');
    const first = useFlow.getState().announcement;
    announce(first.text);
    expect(useFlow.getState().announcement).toEqual({ text: first.text, n: first.n + 1 });
  });

  it('cannot commit after the view disappears or dispatch into an unloaded editor', () => {
    dispatch({ type: 'CLICK_PART', id: verb });
    const unsubscribe = useFlow.subscribe(({ advancing }) => {
      if (advancing) useDoc.setState({ doc: null });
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
