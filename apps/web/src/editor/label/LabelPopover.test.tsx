import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  type AnalysisDoc,
  applyOp,
  G,
  isLeftOut,
  makeView,
  newDoc,
  newId,
  partOf,
  partsInOrder,
  setRoleOp,
  splitWordOps,
} from '@tarkeeb/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { examples } from '../../app/examples.ts';
import { useSettings } from '../../app/settings.ts';
import { MEDIA } from '../../ui/breakpoints.ts';
import { ADVANCE_PAUSE, DUR } from '../../ui/motion.ts';
import { SheetSlot } from '../../ui/Sheet.tsx';
import { currentView, loadDoc, useUi, useView } from '../store.ts';
import { LabelPopover } from './LabelPopover.tsx';
import { dispatch, resetFlow, useFlow } from './runtime.ts';

function EditorMenu() {
  const view = useView();
  return view && <LabelPopover view={view} />;
}

function open({
  doc = newDoc('كتب زيد'),
  id,
  roleOnly = false,
}: {
  doc?: AnalysisDoc;
  id?: string;
  roleOnly?: boolean;
} = {}) {
  const part = partsInOrder(makeView(doc)).find((p) => !id || p.id === id);
  if (!part) throw new Error('missing test part');
  loadDoc(null, doc);
  useUi.getState().select(part.id);
  if (roleOnly) dispatch({ type: 'OPEN_ROLE', id: part.id });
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
    return view && partOf(view, part.id);
  };
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const roots = () => screen.getByRole('group', { name: 'Word type' });
const field = () => screen.getByRole('combobox');
const option = (name: string | RegExp) => screen.getByRole('option', { name });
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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('TypeStep: the basic word type', () => {
  it('starts with three Arabic choices and lets a basic type finish the part', () => {
    const part = open();
    expect(document.activeElement).toBe(roots());
    expect(within(roots()).getAllByRole('button')).toEqual([
      button('اسم'),
      button('فعل'),
      button('حرف'),
    ]);
    expect(roots().textContent).not.toMatch(/[A-Za-z]/);
    expect(screen.queryByRole('combobox')).toBeNull();
    fireEvent.click(button('فعل'));
    expect(part()?.wordClass).toBe('class/fiil');
    expect(useFlow.getState().advancing).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('combobox', { name: 'Search roles and word types' }),
    );
    fireEvent.click(button('Skip'));
    expect(part()?.role).toBeNull();
    expect(useFlow.getState().advancing).toBe(part()?.id);
    expect(document.activeElement).toBe(button('Cursor'));
    tick(DUR.fast + ADVANCE_PAUSE);
    expect(screen.getByRole('dialog').ariaLabel).toBe('Choose the type of زيد');
  });

  it('wraps arrows in reading order and accepts physical and keypad digits', () => {
    const part = open();
    fireEvent.keyDown(roots(), { key: 'ArrowLeft' });
    const noun = button('اسم');
    expect(document.activeElement).toBe(noun);
    fireEvent.keyDown(noun, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(button('حرف'));
    fireEvent.keyDown(button('حرف'), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(noun);
    fireEvent.keyDown(noun, { code: 'Digit2', key: '٢' });
    expect(part()?.wordClass).toBe('class/fiil');
    expect(document.activeElement).toBe(field());
    fireEvent.keyDown(field(), { key: 'Backspace' });
    expect(document.activeElement).toBe(roots());
    expect(button('فعل').ariaPressed).toBe('true');
    fireEvent.keyDown(roots(), { code: 'Numpad1' });
    expect(part()?.wordClass).toBe('class/ism');
  });

  it('ignores modified and composing digits and consumes repeats without choosing a type', () => {
    const part = open();
    for (const modifier of [
      { ctrlKey: true },
      { altKey: true },
      { metaKey: true },
      { shiftKey: true },
      { isComposing: true },
    ]) {
      expect(fireEvent.keyDown(roots(), { code: 'Digit1', ...modifier })).toBe(true);
    }
    expect(fireEvent.keyDown(roots(), { code: 'Digit4' })).toBe(true);
    expect(fireEvent.keyDown(roots(), { code: 'Digit1', repeat: true })).toBe(false);
    expect(part()?.wordClass).toBeUndefined();
    expect(document.activeElement).toBe(roots());
    fireEvent.keyDown(roots(), { code: 'Digit3' });
    expect(part()?.wordClass).toBe('class/harf');
  });

  it('leaves out an untyped part with Space only on the group, not on a button', () => {
    const part = open();
    button('اسم').focus();
    expect(fireEvent.keyDown(button('اسم'), { key: ' ' })).toBe(true);
    expect(isLeftOut(part()?.node)).toBe(false);
    roots().focus();
    expect(fireEvent.keyDown(roots(), { key: ' ' })).toBe(false);
    expect(isLeftOut(part()?.node)).toBe(true);
    expect(useFlow.getState().advancing).toBe(part()?.id);
  });

  it('leaves arrows on Split alone and splits with physical S from the type group', () => {
    open();
    const split = button('Split');
    split.focus();
    expect(fireEvent.keyDown(split, { key: 'ArrowLeft' })).toBe(true);
    expect(document.activeElement).toBe(split);
    roots().focus();
    fireEvent.keyDown(roots(), { code: 'KeyS', key: 'س' });
    expect(useFlow.getState().split).toMatchObject({ wordIndex: 0, phase: 'enter' });
  });

  it('splits a whole word by button, but never splits one grapheme', () => {
    open({ doc: newDoc('وَ كتب') });
    expect(screen.queryByText('Split')).toBeNull();
    expect(fireEvent.keyDown(roots(), { code: 'KeyS' })).toBe(true);
    const view = currentView();
    const next = view && partsInOrder(view)[1];
    if (!next) throw new Error('missing second word');
    act(() => dispatch({ type: 'CLICK_PART', id: next.id }));
    fireEvent.click(button('Split'));
    expect(useFlow.getState().split).toMatchObject({ wordIndex: 1, phase: 'enter' });
  });

  it('keeps the precise type of an implied part when going back and offers neither Split nor Leave out', () => {
    const part = open({ doc: examples.ex02, id: 'ex02:n3' });
    expect(within(screen.getByRole('group', { name: 'الصرف' })).getAllByRole('option')[0]).toBe(
      option('ضمير مستتر, word type, current'),
    );
    fireEvent.click(button('Back to the type'));
    expect(button('اسم').ariaPressed).toBe('true');
    expect(screen.queryByText('Split')).toBeNull();
    expect(screen.queryByText('Leave out')).toBeNull();
    expect(fireEvent.keyDown(roots(), { key: ' ' })).toBe(true);
    expect(part()?.wordClass).toBe('class/damir_mustatir');
  });
});

describe('LabelStep: optional roles and precise types', () => {
  it('distinguishes same-name options, leading with the role on a tie and retaining it on refinement', () => {
    const part = open({ doc: newDoc('من زيد') });
    fireEvent.click(button('حرف'));
    search('Hrf jr');
    const role = option(/^حرف جر, role/);
    expect(screen.getByRole('option', { selected: true })).toBe(role);
    expect(within(role).getByText('دور')).toBeTruthy();
    expect(within(option('حرف جر, word type')).getByText('نوع')).toBeTruthy();
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(part()).toMatchObject({ role: 'role/harf_jarr', wordClass: 'class/harf' });
    expect(document.activeElement).toBe(
      screen.getByRole('combobox', { name: 'Search word types' }),
    );
    expect(screen.queryByRole('group', { name: 'الإعراب' })).toBeNull();
    expect(screen.getByRole('heading').textContent).toContain('حرف جر');
    search('preposition');
    fireEvent.click(option('حرف جر, word type'));
    expect(part()).toMatchObject({ role: 'role/harf_jarr', wordClass: 'class/harf_jarr' });
    expect(useFlow.getState().advancing).toBe(part()?.id);
  });

  it('leads with a better word type match and follows a precise type with roles alone', () => {
    const part = open();
    fireEvent.click(button('فعل'));
    search('أمر');
    expect(screen.getByRole('option', { selected: true })).toBe(option('فعل أمر, word type'));
    expect(screen.getAllByRole('group')).toHaveLength(2);
    search('فعل ماض');
    fireEvent.click(option('فعل ماض, word type'));
    expect(part()?.wordClass).toBe('class/fiil_madi');
    expect(screen.getByRole('heading').textContent).toContain('فعل ماض');
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Search all roles' }));
    expect(screen.queryByRole('group', { name: 'الصرف' })).toBeNull();
    fireEvent.click(option(/^فعل(?:,|$)/));
    expect(part()).toMatchObject({ role: 'role/fiil', wordClass: 'class/fiil_madi' });
    expect(useUi.getState().lastEdit).toEqual({ kind: 'part', type: 'fiil', role: 'role/fiil' });
    expect(useFlow.getState().advancing).toBe(part()?.id);
  });

  it('limits the follow-up to the chosen family and omits Browse when all types fit', () => {
    const part = open();
    fireEvent.click(button('فعل'));
    fireEvent.click(option(/^فعل, role/));
    expect(screen.getAllByRole('option')).toHaveLength(3);
    expect(screen.queryByText('Browse all')).toBeNull();
    search('preposition');
    expect(screen.queryByRole('option')).toBeNull();
    expect(screen.getByText(/Nothing matches/)).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    search('');
    fireEvent.keyDown(field(), { key: ' ' });
    expect(part()).toMatchObject({ role: 'role/fiil', wordClass: 'class/fiil' });
    expect(useFlow.getState().advancing).toBe(part()?.id);
  });

  it('expands the Arabic shortlist into families and puts construction roles first', () => {
    open({ doc: examples.ex01, id: 'ex01:n2' });
    const roles = screen.getByRole('group', { name: 'الإعراب' });
    expect(within(roles).getAllByRole('option')).toHaveLength(5);
    expect(within(roles).getAllByRole('option')[0]).toBe(option('فاعل, role, current'));
    expect(
      within(screen.getByRole('group', { name: 'الصرف' })).getAllByRole('option'),
    ).toHaveLength(3);
    expect(screen.getByRole('listbox').textContent).not.toMatch(/[A-Za-z]/);
    search('pronoun');
    fireEvent.click(button('Browse all'));
    expect(field()).toHaveProperty('value', '');
    expect(button('Show fewer').ariaExpanded).toBe('true');
    const first = screen.getAllByRole('group')[0];
    expect(first).toBe(screen.getByRole('group', { name: 'في هذا التركيب' }));
    expect(option('فاعل, role, current').closest('[role=group]')).toBe(first);
    expect(screen.getByRole('group', { name: 'المرفوعات' })).toBeTruthy();
    expect(option('ضمير, word type')).toBeTruthy();
    expect(option('شرط, role, fits, with notes').textContent).toContain('•');
    fireEvent.click(button('Show fewer'));
    expect(button('Browse all').ariaExpanded).toBe('false');
    expect(screen.getAllByRole('option')).toHaveLength(8);
  });

  it('treats fit as advice, allowing an unlisted role without starting another walk', () => {
    const part = open({ doc: examples.ex01, id: 'ex01:n2' });
    search('فعل');
    const verb = option(/^فعل, role, not listed/);
    expect(verb.dataset.fit).toBe('unlisted');
    fireEvent.click(verb);
    expect(part()?.role).toBe('role/fiil');
    expect(useUi.getState().lastEdit).toEqual({ kind: 'part', type: 'ism', role: 'role/fiil' });
    fireEvent.click(button('Skip'));
    expect(useFlow.getState().advancing).toBeNull();
    tick(DUR.fast);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('suggests adding an unmatched query and reserves Space only for an empty search', () => {
    const part = open();
    fireEvent.click(button('اسم'));
    search(' zzqx & ');
    expect(screen.getByRole('link').getAttribute('href')).toBe('/terms?kind=role&ar=zzqx%20%26');
    for (const key of ['+', ' ']) expect(fireEvent.keyDown(field(), { key })).toBe(true);
    expect(useFlow.getState().advancing).toBeNull();
    search('');
    expect(fireEvent.keyDown(field(), { key: ' ' })).toBe(false);
    expect(isLeftOut(part()?.node)).toBe(false);
    expect(useFlow.getState().advancing).toBe(part()?.id);
  });

  it('opens a direct role search without a type, Back or Skip', () => {
    open({ roleOnly: true });
    expect(screen.queryByRole('button', { name: /Back|Skip/ })).toBeNull();
    expect(screen.getByRole('heading').textContent).toBe('كتب');
    expect(fireEvent.keyDown(field(), { key: ' ' })).toBe(true);
    search('zzqx');
    expect(screen.getByText(/Nothing matches/)).toBeTruthy();
    expect(screen.getByRole('link').getAttribute('href')).toBe('/terms?kind=role&ar=zzqx');
  });

  it('omits a missing personal role from the shortlist but allows replacing it', () => {
    const doc = newDoc('كتب');
    const view = makeView(doc);
    const word = partsInOrder(view)[0];
    const role = word && setRoleOp(view, word.id, 'user/role/old');
    if (!role) throw new Error('missing role edge');
    const part = open({ doc: applyOp(doc, role).doc, roleOnly: true });
    expect(screen.queryByRole('option', { name: /current/ })).toBeNull();
    expect(part()?.role).toBe('user/role/old');
    search('فعل');
    fireEvent.click(option('فعل'));
    expect(part()?.role).toBe('role/fiil');
  });

  it('shows notes for a typed noun but permits even an unlisted role from direct search', () => {
    const part = open({ doc: examples.ex01, id: 'ex01:n2', roleOnly: true });
    search('شرط');
    expect(option('شرط, fits, with notes').textContent).toContain('•');
    search('فعل');
    fireEvent.click(option(/^فعل, not listed/));
    expect(part()?.role).toBe('role/fiil');
  });
});

describe('Transliteration in the label menus (Settings)', () => {
  afterEach(() => useSettings.setState({ transliteration: false }));

  it('writes a Latin line under word types, types and roles, for the eye only', () => {
    useSettings.setState({ transliteration: true });
    open();
    const latin = () => [...document.querySelectorAll('[data-latin]')].map((l) => l.textContent);
    expect(latin()).toContain('ism');
    fireEvent.click(button('فعل'));
    search('ماض');
    expect(latin()).toContain('fiʿl māḍin');
    search('');
    expect(latin()).toContain('fiʿl');
    expect(option(/^فعل, role/).textContent).toContain('fiʿl');
  });

  it('writes none while it is off', () => {
    open();
    fireEvent.click(button('فعل'));
    expect(document.querySelector('[data-latin]')).toBeNull();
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
    const { viewportPadding } = G.labelPopover;
    expect(dialog.style.getPropertyValue('--label-room')).toBe(`${600 - 2 * viewportPadding}px`);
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
    for (const target of [roots(), screen.getByText('Toolbar'), screen.getByText('Diagram')]) {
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

  it('returns from a follow-up using Backspace outside the field without losing the role', () => {
    const part = open();
    fireEvent.click(button('فعل'));
    fireEvent.click(option(/^فعل, role/));
    const back = button('Back to labels');
    back.focus();
    expect(fireEvent.keyDown(back, { key: 'Backspace' })).toBe(false);
    expect(document.activeElement).toBe(field());
    expect(option('فعل, role, current')).toBeTruthy();
    expect(part()?.role).toBe('role/fiil');
  });

  it('undoes the last label from the next word but leaves modified shortcuts and text undo alone', () => {
    const part = open();
    fireEvent.click(button('فعل'));
    fireEvent.click(option(/^فعل, role/));
    fireEvent.click(button('Skip'));
    tick(DUR.fast + ADVANCE_PAUSE);
    const undo = { code: 'KeyZ', ctrlKey: true };
    expect(fireEvent.keyDown(roots(), { ...undo, shiftKey: true })).toBe(true);
    expect(fireEvent.keyDown(roots(), { ...undo, altKey: true })).toBe(true);
    expect(fireEvent.keyDown(roots(), { code: 'KeyR', ctrlKey: true })).toBe(true);
    expect(part()?.role).toBe('role/fiil');
    expect(fireEvent.keyDown(roots(), undo)).toBe(false);
    expect(part()?.role).toBeNull();
    expect(part()?.wordClass).toBe('class/fiil');
    expect(document.activeElement).toBe(field());
    expect(fireEvent.keyDown(button('Close'), { code: 'KeyZ', metaKey: true })).toBe(true);
    fireEvent.click(option(/^فعل, role/));
    search('past');
    expect(fireEvent.keyDown(field(), undo)).toBe(true);
    expect(part()?.role).toBe('role/fiil');
  });

  it('focuses the first reviewed word and closes directly from review', () => {
    open();
    fireEvent.click(button('Leave out'));
    tick(DUR.fast + ADVANCE_PAUSE);
    fireEvent.click(button('Review labels'));
    expect(screen.getByRole('dialog').ariaLabel).toBe('Review labels');
    expect(screen.getByRole('heading').textContent).toBe('Review labels');
    expect(document.activeElement).toBe(button(/كتب.*Left out/));
    fireEvent.click(button('Close'));
    expect(screen.getByRole('dialog').hasAttribute('inert')).toBe(true);
    tick(DUR.fast);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps Split unavailable while reviewing a type and resumes the pending search', () => {
    open();
    fireEvent.click(button('فعل'));
    fireEvent.click(button('Skip'));
    tick(DUR.fast + ADVANCE_PAUSE);
    fireEvent.click(button('اسم'));
    search('pronoun');
    fireEvent.click(button('Review labels'));
    fireEvent.click(button(/كتب.*فعل/));
    fireEvent.click(button('Back to the type'));
    expect(screen.queryByText('Split')).toBeNull();
    expect(fireEvent.keyDown(roots(), { code: 'KeyS' })).toBe(true);
    expect(useFlow.getState().split).toBeNull();
    fireEvent.click(button('Resume labelling'));
    expect(screen.getByRole('dialog').ariaLabel).toBe('Choose the label of زيد');
    expect(field()).toHaveProperty('value', 'pronoun');
  });

  it('skips the step transition and closes immediately with reduced motion', () => {
    media(MEDIA.reducedMotion);
    open();
    fireEvent.click(button('اسم'));
    expect(screen.queryByRole('group', { name: 'Word type' })).toBeNull();
    expect(field().closest('[data-step-dir]')).toBeNull();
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
    expect(document.activeElement).toBe(roots());
    expect(roots().textContent).not.toMatch(/\d/);
    fireEvent.pointerDown(document.body);
    expect(dialog.hasAttribute('inert')).toBe(false);
    fireEvent.click(button('Leave out'));
    expect(isLeftOut(part()?.node)).toBe(true);
    tick(DUR.brisk);
    expect(dialog.isConnected && dialog.hasAttribute('inert')).toBe(true);
    tick(DUR.fast + ADVANCE_PAUSE - DUR.brisk);
    expect(screen.getByRole('dialog').ariaLabel).toBe('Choose the type of زيد');
    fireEvent.click(button('Leave out'));
    tick(DUR.brisk);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('switches steps in place without overlapping menus, and handles Back and Close', () => {
    open();
    const dialog = screen.getByRole('dialog');
    fireEvent.click(button('فعل'));
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(document.activeElement).toBe(dialog);
    expect(screen.queryByText('Split')).toBeNull();
    expect(field().closest('[data-step-dir]')?.getAttribute('data-step-dir')).toBe('fwd');
    fireEvent.click(button('Back to the type'));
    expect(button('فعل').closest('[data-step-dir]')?.getAttribute('data-step-dir')).toBe('back');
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
    open({ doc: cut, id: pronoun.id });
    expect(screen.queryByText('Split')).toBeNull();
    act(() => dispatch({ type: 'CLICK_PART', id: verb.id }));
    fireEvent.click(button('Split'));
    expect(useFlow.getState().split?.wordIndex).toBe(0);
  });
});
