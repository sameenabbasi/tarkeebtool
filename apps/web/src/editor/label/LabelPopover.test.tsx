import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as core from '@tarkeeb/core';
import {
  type AnalysisDoc,
  applyOp,
  isLeftOut,
  makeView,
  newDoc,
  newId,
  partsInOrder,
  splitWordOps,
} from '@tarkeeb/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { examples } from '../../app/examples.ts';
import { MEDIA } from '../../ui/breakpoints.ts';
import { ADVANCE_PAUSE, DUR } from '../../ui/motion.ts';
import * as menu from '../../ui/SearchMenu.tsx';
import { SheetSlot } from '../../ui/Sheet.tsx';
import { resetPass, usePass } from '../sarf/passRuntime.ts';
import { currentView, loadDoc, useUi, useView } from '../store.ts';
import { LabelPopover } from './LabelPopover.tsx';
import type { Step } from './labelFlow.ts';
import { dispatch, resetFlow, useFlow } from './runtime.ts';

function EditorMenu() {
  const view = useView();
  return view && <LabelPopover view={view} />;
}

function open({
  doc = newDoc('كتب زيد'),
  id,
  step = 'label',
}: {
  doc?: AnalysisDoc;
  id?: string;
  step?: Step;
} = {}) {
  const part = partsInOrder(makeView(doc)).find((p) => !id || p.id === id);
  if (!part) throw new Error('missing test part');
  loadDoc(null, doc);
  useUi.getState().select(part.id);
  if (step === 'type') dispatch({ type: 'TOGGLE_BOTH' });
  if (step === 'role') dispatch({ type: 'OPEN_ROLE', id: part.id });
  else dispatch({ type: 'CLICK_PART', id: part.id, again: true });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <button type="button" data-nav={part.id}>
          Cursor
        </button>
        <SheetSlot state="enter" />
        <EditorMenu />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return () => {
    const view = currentView();
    return view && core.partOf(view, part.id);
  };
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const field = () => screen.getByRole('combobox');
const search = (value: string) => fireEvent.change(field(), { target: { value } });
const tick = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const media = (...queries: string[]) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: queries.includes(query),
    addEventListener() {},
    removeEventListener() {},
  }));

beforeEach(() => {
  vi.useFakeTimers();
  useUi.setState(useUi.getInitialState());
});

afterEach(() => {
  resetFlow();
  resetPass();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('LabelStep: a role or a word type in one search', () => {
  it('puts a role ahead of the same word type on a tie and commits only the role', () => {
    const part = open();
    expect(document.activeElement).toBe(field());
    search('فعل');
    expect(screen.getByRole('option', { selected: true }).ariaLabel).toBe('فعل, role');
    expect(screen.getByRole('option', { name: 'فعل, word type' })).toBeTruthy();
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(part()?.role).toBe('role/fiil');
    expect(part()?.wordClass).toBeUndefined();
    expect(document.activeElement).toBe(button('Cursor'));
    tick(DUR.fast + ADVANCE_PAUSE);
    expect(screen.getByRole('dialog').ariaLabel).toBe('Choose the label of زيد');
  });

  it('leads with a strictly better word type match and accepts a subclass by name', () => {
    const part = open();
    search('اسم');
    expect(screen.getByRole('option', { selected: true }).ariaLabel).toBe('اسم, word type');
    expect(screen.getAllByRole('group')).toHaveLength(2);
    search('فعل ماض');
    fireEvent.click(screen.getByRole('option', { name: 'فعل ماض, word type' }));
    expect(part()?.wordClass).toBe('class/fiil_madi');
  });

  it('offers just the three roots without a class and lets a root finish the part', () => {
    const part = open();
    const roots = screen.getByRole('group', { name: /word type/ });
    expect(
      within(roots)
        .getAllByRole('option')
        .map((o) => o.ariaLabel),
    ).toEqual(['اسم, word type', 'فعل, word type', 'حرف, word type']);
    expect(screen.queryByText(/kinds of/)).toBeNull();
    fireEvent.click(within(roots).getByText('verb'));
    expect(part()?.wordClass).toBe('class/fiil');
    expect(useFlow.getState().advancing).toBe(part()?.id);
  });

  it('puts the construction first, marks the existing labels and distinguishes advice from refusal', () => {
    const part = open({ doc: examples.ex01, id: 'ex01:n2' });
    const first = screen.getAllByRole('group')[0];
    expect(first?.textContent).toContain('fits here');
    expect(
      screen.getByRole('option', { name: 'فاعل, role, current' }).closest('[role=group]'),
    ).toBe(first);
    expect(screen.getByRole('option', { name: 'اسم, word type, current' })).toBeTruthy();
    expect(screen.getByRole('group', { name: /kinds of noun/ }).textContent).toContain('ضمير');
    expect(
      screen.getByRole('option', { name: 'شرط, role, fits, with notes' }).textContent,
    ).toContain('•');
    expect(button(/Leave out/).hasAttribute('disabled')).toBe(true);
    expect(fireEvent.keyDown(field(), { key: ' ' })).toBe(true);
    search('فعل');
    const verb = screen.getByRole('option', { name: 'فعل, role' });
    expect(verb.dataset.fit).toBe('unlisted');
    fireEvent.click(verb);
    expect(part()?.role).toBe('role/fiil');
    expect(useUi.getState().lastEdit).toEqual({ kind: 'part', type: 'ism', role: 'role/fiil' });
  });

  it('suggests adding an unmatched query and reserves + and Space only for the empty field', () => {
    const part = open();
    search(' zzqx & ');
    expect(screen.getByRole('link').getAttribute('href')).toBe('/terms?kind=role&ar=zzqx%20%26');
    for (const key of ['+', ' ']) expect(fireEvent.keyDown(field(), { key })).toBe(true);
    expect(isLeftOut(part()?.node)).toBe(false);
    search('');
    fireEvent.keyDown(field(), { key: ' ' });
    expect(isLeftOut(part()?.node)).toBe(true);
  });

  it('keeps subclasses available under a generic heading when the registry lacks a root entry', () => {
    const lookup = core.classOf;
    vi.spyOn(core, 'classOf').mockImplementation((id) =>
      id === 'class/ism' ? undefined : lookup(id),
    );
    open({ doc: examples.ex01, id: 'ex01:n2' });
    const kinds = screen.getByRole('group', { name: /kinds of word/ });
    expect(within(kinds).getByRole('option', { name: 'ضمير, word type' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'اسم, word type, current' })).toBeNull();
  });

  it('keeps an Arabic-only family and its options in both menus', () => {
    const family = core.familyOf('fam/umda');
    if (!family) throw new Error('missing family');
    const en = family.en;
    try {
      delete family.en;
      open();
      const group = screen.getByRole('group', { name: /المرفوعات$/ });
      expect(within(group).getByRole('option', { name: 'فاعل, role' })).toBeTruthy();
      fireEvent.click(screen.getByRole('switch'));
      fireEvent.click(button('اسم noun'));
      const roles = screen.getByRole('group', { name: 'المرفوعات' });
      expect(within(roles).getByRole('option', { name: 'فاعل' })).toBeTruthy();
    } finally {
      family.en = en;
    }
  });

  it('ignores a choice without a recognized kind, even if the rest of its id names a valid role', () => {
    vi.spyOn(menu, 'SearchMenu').mockImplementation(({ onPick }) => (
      <button type="button" onClick={() => onPick('?:role/khabar')}>
        Unknown choice
      </button>
    ));
    const part = open({ doc: examples.ex01, id: 'ex01:n2' });
    fireEvent.click(button('Unknown choice'));
    expect(part()?.role).toBe('role/fail');
    expect(useUi.getState().lastEdit).toBeNull();
    expect(useFlow.getState().advancing).toBeNull();
  });

  it('hands a typed part to the word forms pass', () => {
    const part = open({ doc: examples.ex01, id: 'ex01:n2' });
    fireEvent.click(button('Form'));
    expect(usePass.getState()).toMatchObject({ phase: 'asking', partId: part()?.id });
  });

  it('offers Split for a whole word', () => {
    open();
    expect(screen.queryByText('Form')).toBeNull();
    fireEvent.click(button('Split'));
    expect(useFlow.getState().split).toMatchObject({ wordIndex: 0, phase: 'enter' });
  });

  it('never splits an implied part, even when going back from its role to its type', () => {
    open({ doc: examples.ex02, id: 'ex02:n3' });
    expect(screen.queryByText('Split')).toBeNull();
    fireEvent.click(screen.getByRole('switch'));
    act(() => dispatch({ type: 'OPEN_ROLE', id: 'ex02:n3' }));
    fireEvent.click(button('Back to the type'));
    expect(button(/Split into parts/).hasAttribute('disabled')).toBe(true);
  });
});

describe('Ask both: TypeStep and RoleStep', () => {
  it('moves focus to the incoming step at once and keeps the old step inert only through its exit', () => {
    const part = open();
    fireEvent.keyDown(field(), { key: '+' });
    const noun = button('اسم noun');
    expect(document.activeElement).toBe(noun);
    expect(screen.getByText('Ask both').closest('[inert]')).not.toBeNull();
    tick(DUR.fast);
    expect(screen.queryByText('Ask both')).toBeNull();
    fireEvent.keyDown(noun, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(button('حرف particle'));
    fireEvent.keyDown(button('حرف particle'), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(noun);
    fireEvent.keyDown(noun, { code: 'Digit2', key: '٢' });
    expect(part()?.wordClass).toBe('class/fiil');
    expect(document.activeElement).toBe(field());
    fireEvent.keyDown(field(), { key: 'Backspace' });
    expect(button('فعل verb').ariaPressed).toBe('true');
    fireEvent.keyDown(button('اسم noun'), { code: 'Numpad1' });
    expect(part()?.wordClass).toBe('class/ism');
    fireEvent.click(button('Back to the type'));
    fireEvent.click(button('فعل verb'));
    search('فعل');
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(part()?.role).toBe('role/fiil');
    expect(useUi.getState().lastEdit).toEqual({ kind: 'part', type: 'fiil', role: 'role/fiil' });
  });

  it('allows arrows on Split and modified keys to pass, then splits with physical S', () => {
    open({ step: 'type' });
    const split = button(/Split into parts/);
    split.focus();
    expect(fireEvent.keyDown(split, { key: 'ArrowLeft' })).toBe(true);
    expect(document.activeElement).toBe(split);
    expect(fireEvent.keyDown(split, { code: 'Digit1', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(split, { key: 'a', code: 'KeyA' })).toBe(true);
    fireEvent.keyDown(split, { code: 'KeyS', key: 'س' });
    expect(useFlow.getState().split?.wordIndex).toBe(0);
  });

  it('splits by button too, but never splits one grapheme', () => {
    open({ doc: newDoc('وَ كتب'), step: 'type' });
    expect(button(/Split into parts/).hasAttribute('disabled')).toBe(true);
    expect(fireEvent.keyDown(button('اسم noun'), { code: 'KeyS' })).toBe(true);
    const view = currentView();
    const next = view && partsInOrder(view)[1];
    if (!next) throw new Error('missing second word');
    act(() => dispatch({ type: 'CLICK_PART', id: next.id }));
    fireEvent.click(button(/Split into parts/));
    expect(useFlow.getState().split?.wordIndex).toBe(1);
  });

  it('can open roles without a type or Back, and offers a new term when search misses', () => {
    open({ step: 'role' });
    expect(screen.queryByRole('button', { name: /Back/ })).toBeNull();
    expect(screen.getByText(/Role ·/).textContent?.trim()).toBe('Role ·');
    search('zzqx');
    expect(screen.getByText(/No role matches/)).toBeTruthy();
    expect(screen.getByRole('link').getAttribute('href')).toBe('/terms?kind=role&ar=zzqx');
  });

  it('shows notes for a typed noun but permits even an unlisted role from search', () => {
    const part = open({ doc: examples.ex01, id: 'ex01:n2', step: 'role' });
    expect(screen.getByRole('option', { name: 'شرط, fits, with notes' }).textContent).toContain(
      '•',
    );
    search('فعل');
    fireEvent.click(screen.getByRole('option', { name: /^فعل, not listed/ }));
    expect(part()?.role).toBe('role/fiil');
  });
});

describe('LabelPopover presence and focus', () => {
  it('opens above a low column, sizes to its room and waits for placement before gliding', async () => {
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1000);
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(600);
    const doc = newDoc('كتب');
    const part = partsInOrder(makeView(doc))[0];
    if (!part) throw new Error('missing test part');
    loadDoc(null, doc);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <div data-part-column={part.id}>Column</div>
          <EditorMenu />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    const column = screen.getByText('Column');
    vi.spyOn(column, 'getBoundingClientRect').mockReturnValue(new DOMRect(400, 490, 80, 100));
    await act(async () => dispatch({ type: 'CLICK_PART', id: part.id }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.dataset.motion).toBe('pop-up');
    expect(dialog.style.transformOrigin).toMatch(/px 100%$/);
    const { viewportPadding, offset } = core.G.labelPopover;
    expect(dialog.style.getPropertyValue('--label-room')).toBe(
      `${490 - offset - viewportPadding}px`,
    );
    expect(dialog.classList.contains('m-glide')).toBe(false);
    act(() => {
      vi.advanceTimersToNextFrame();
    });
    expect(dialog.classList.contains('m-glide')).toBe(true);
  });

  it('closes outside, but not on the menu, diagram or toolbar', () => {
    render(
      <>
        <header>Toolbar</header>
        <section aria-label="Sentence analysis">Diagram</section>
      </>,
    );
    open();
    const dialog = screen.getByRole('dialog');
    for (const target of [field(), screen.getByText('Toolbar'), screen.getByText('Diagram')]) {
      fireEvent.pointerDown(target);
      expect(dialog.hasAttribute('inert')).toBe(false);
    }
    fireEvent.pointerDown(document.body);
    expect(dialog.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(button('Cursor'));
    tick(DUR.fast);
    expect(dialog.isConnected).toBe(false);
  });

  it('wraps Tab inside and returns focus on Escape; undo drops even an exiting card', () => {
    open();
    button('Close').focus();
    fireEvent.keyDown(button('Close'), { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(button(/Leave out/));
    fireEvent.keyDown(button(/Leave out/), { key: 'Escape' });
    expect(document.activeElement).toBe(button('Cursor'));
    act(() => dispatch({ type: 'UNDO' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('skips the outgoing step and closes immediately with reduced motion', () => {
    media(MEDIA.reducedMotion);
    open();
    fireEvent.click(screen.getByRole('switch'));
    expect(screen.queryByText('Ask both')).toBeNull();
    expect(button('اسم noun').closest('[data-step-dir]')).toBeNull();
    fireEvent.click(button('Close'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('LabelPopover in the shared phone sheet', () => {
  beforeEach(() => {
    media(MEDIA.compact, MEDIA.touch);
  });

  it('keeps the footer and faded sheet through an advance, but closes after the last word', () => {
    const part = open();
    const dialog = screen.getByRole('dialog');
    expect(dialog.hasAttribute('data-sheet-content')).toBe(true);
    expect(document.activeElement).toBe(dialog);
    expect(screen.queryByText('Space')).toBeNull();
    fireEvent.pointerDown(document.body);
    expect(dialog.hasAttribute('inert')).toBe(false);
    fireEvent.click(button('Leave out'));
    expect(isLeftOut(part()?.node)).toBe(true);
    tick(DUR.brisk);
    expect(dialog.isConnected && dialog.hasAttribute('inert')).toBe(true);
    tick(DUR.fast + ADVANCE_PAUSE - DUR.brisk);
    expect(screen.getByRole('dialog').ariaLabel).toBe('Choose the label of زيد');
    fireEvent.click(button('Leave out'));
    tick(DUR.brisk);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('switches steps in place without overlapping menus, and handles Back and Close', () => {
    open();
    fireEvent.click(screen.getByRole('switch'));
    expect(screen.queryByText('Ask both')).toBeNull();
    fireEvent.click(button('فعل verb'));
    expect(screen.queryByText('Split the word into parts')).toBeNull();
    fireEvent.click(button('Back to the type'));
    expect(button('فعل verb').closest('[data-step-dir]')?.getAttribute('data-step-dir')).toBe(
      'back',
    );
    fireEvent.click(button('Close'));
    tick(DUR.brisk);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('only shows Split on parts with at least two letters, even in a longer word', () => {
    const doc = newDoc('ذهبتُ');
    const split = splitWordOps(makeView(doc), 0, ['ذهب', 'تُ'], newId);
    if (!split) throw new Error('no split');
    const cut = applyOp(doc, split).doc;
    const [verb, pronoun] = partsInOrder(makeView(cut));
    if (!verb || !pronoun) throw new Error('missing parts');
    open({ doc: cut, id: pronoun.id, step: 'type' });
    expect(screen.queryByText('Split the word into parts')).toBeNull();
    act(() => dispatch({ type: 'CLICK_PART', id: verb.id }));
    fireEvent.click(button('Split the word into parts'));
    expect(useFlow.getState().split?.wordIndex).toBe(0);
  });
});
