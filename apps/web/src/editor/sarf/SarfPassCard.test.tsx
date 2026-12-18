import { applyOp, applyOverlay, makeView, newDoc, partsInOrder, setClassOp } from '@tarkeeb/core';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, assert, describe, expect, it, vi } from 'vitest';
import { MEDIA } from '../../ui/breakpoints.ts';
import { ADVANCE_PAUSE, DUR } from '../../ui/motion.ts';
import { SheetSlot } from '../../ui/Sheet.tsx';
import { loadDoc, useDoc, useView } from '../store.ts';
import { dispatchPass, resetPass, usePass } from './passRuntime.ts';
import { SarfPassCard } from './SarfPassCard.tsx';

function LiveCard() {
  const view = useView();
  return view && <SarfPassCard view={view} />;
}

function media(...queries: string[]) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: queries.includes(q),
    addEventListener() {},
    removeEventListener() {},
  }));
}

function start(text: string, ...classes: string[]) {
  let doc = newDoc(text);
  const parts = partsInOrder(makeView(doc));
  for (const [i, part] of parts.entries()) {
    doc = applyOp(doc, setClassOp(part.id, classes[i] ?? 'class/ism')).doc;
  }
  loadDoc(null, doc);
  dispatchPass({ type: 'START', cursor: null });
  return parts;
}

const dialog = () => screen.getByRole('dialog');
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const group = (name: RegExp) => screen.getByRole('group', { name });
const focus = (el: HTMLElement) => act(() => el.focus());
const key = (key: string, code = key, options: KeyboardEventInit = {}) =>
  fireEvent.keyDown(document.activeElement as HTMLElement, { key, code, ...options });
const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));

const verb = 'class/fiil';

afterEach(() => {
  cleanup();
  resetPass();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Word forms: choosing and clearing rows', () => {
  it('walks chips in Arabic reading order, commits Enter and sends focus to the grid', () => {
    start('يكتب', verb);
    render(<LiveCard />);
    expect(dialog().getAttribute('aria-label')).toBe('Word forms of يكتب');
    expect(button('Previous word').hasAttribute('disabled')).toBe(true);
    const past = button(/past tense/);
    expect(document.activeElement).toBe(past);
    key('ArrowRight');
    expect(document.activeElement).toBe(button(/command verb/));
    key('ArrowLeft');
    key('ArrowLeft');
    const present = button(/present\/future/);
    expect(document.activeElement).toBe(present);
    expect(present.getAttribute('aria-keyshortcuts')).toBe('2');
    expect(useDoc.getState().past).toHaveLength(0);
    key('Enter');
    expect(present.getAttribute('aria-pressed')).toBe('true');
    expect(present.tabIndex).toBe(0);
    expect(past.tabIndex).toBe(-1);
    expect(group(/^Ending/)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('gridcell', { name: /^#1,/ }));
    const cell = screen.getByRole('gridcell', { name: /^#3,/ });
    fireEvent.click(cell);
    expect(cell.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(button(/active voice/));
    expect(useDoc.getState().past).toHaveLength(2);
    fireEvent.click(cell);
    expect(cell.getAttribute('aria-selected')).toBe('false');
    expect(useDoc.getState().past).toHaveLength(3);
  });

  it('counts only visible choices, keeping a recorded extra beside More…', () => {
    start('قوم زيد');
    render(<LiveCard />);
    key('ArrowDown');
    expect(document.activeElement).toBe(button(/Singular/));
    key('6', 'Digit6');
    expect(useDoc.getState().past).toHaveLength(0);
    fireEvent.click(button('More…'));
    const sixth = button(/collective noun/);
    expect(sixth.getAttribute('aria-keyshortcuts')).toBe('6');
    expect(button(/attached to the sound feminine/).hasAttribute('aria-keyshortcuts')).toBe(false);
    key('٦', 'Numpad6');
    expect(sixth.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(button(/Triptote/));
    fireEvent.click(button('Fewer'));
    key('ArrowUp');
    expect(document.activeElement).toBe(button(/collective noun/));
    key('Delete');
    expect(screen.queryByRole('button', { name: /collective noun/ })).toBeNull();
    fireEvent.click(button('More…'));
    fireEvent.click(button('Previous word'));
    expect(screen.getByText('Word forms · 2 of 2')).toBeTruthy();
    expect(button('More…').getAttribute('aria-expanded')).toBe('false');
  });

  it('lets Other kinds own typing and digits; Escape returns to its button and Backspace backs out', () => {
    vi.useFakeTimers();
    start('زيد');
    render(<LiveCard />);
    const other = button('Other kinds…');
    fireEvent.click(other);
    const field = screen.getByRole('combobox', { name: 'Other kinds' });
    expect(document.activeElement).toBe(field);
    expect(key('j', 'KeyJ')).toBe(true);
    fireEvent.change(field, { target: { value: 'abcxyz' } });
    expect(screen.getByText('No kind matches.')).toBeTruthy();
    key('Escape');
    act(() => vi.advanceTimersToNextFrame());
    expect(document.activeElement).toBe(other);
    expect(other.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(other);
    key('Backspace');
    expect(screen.queryByRole('combobox')).toBeNull();
    fireEvent.click(other);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'proper noun' } });
    expect(screen.getByRole('option', { name: 'علم, proper noun' })).toBeTruthy();
    key('1', 'Digit1');
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(button('علم, proper noun').getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(button(/Singular/));
    fireEvent.click(other);
    expect(screen.getByRole('option', { name: 'علم, proper noun, current' })).toBeTruthy();
  });

  it('names a custom noun kind with no English gloss in both the menu and the row', ({
    onTestFinished,
  }) => {
    applyOverlay([{ id: 'user/class/test', kind: 'class', parent: 'class/ism', ar: 'اختبار' }]);
    onTestFinished(() => applyOverlay([]));
    start('زيد');
    render(<LiveCard />);
    fireEvent.click(button('Other kinds…'));
    fireEvent.click(screen.getByRole('option', { name: 'اختبار' }));
    expect(button('اختبار').getAttribute('aria-pressed')).toBe('true');
  });

  it('reveals the cause for a diptote, then makes the exiting row inert when cleared', () => {
    vi.useFakeTimers();
    start('زيد');
    render(<LiveCard />);
    const diptote = button(/Diptote/);
    focus(diptote);
    fireEvent.click(diptote);
    const cause = group(/^Cause/);
    expect(cause.contains(document.activeElement)).toBe(true);
    key('ArrowUp');
    expect(document.activeElement).toBe(diptote);
    key('Backspace');
    const leaving = group(/^Cause/);
    expect(leaving.closest('[inert]')).not.toBeNull();
    tick(DUR.fast);
    expect(leaving.isConnected).toBe(false);
  });

  it('keeps focus in the card when its target row is unavailable, ignoring row shortcuts without a target', () => {
    start('كتب', 'class/fiil_madi');
    // A pass state can name a row absent from this view, or have no active row at all.
    usePass.setState({ row: 'attr/ending' });
    render(<LiveCard />);
    expect(document.activeElement).toBe(dialog());
    act(() => usePass.setState({ row: null }));
    key('1', 'Digit1');
    key('Delete');
    expect(useDoc.getState().past).toHaveLength(0);
    expect(button(/past tense/).getAttribute('aria-pressed')).toBe('true');
    key('ArrowDown');
    expect(document.activeElement).toBe(screen.getByRole('gridcell', { name: /^#1,/ }));
  });

  it('lets the editor handle its shortcuts, and leaves native button activation alone', () => {
    start('كتب', verb);
    render(<LiveCard />);
    expect(key('ArrowDown', 'ArrowDown', { altKey: true })).toBe(true);
    expect(key('u', 'KeyU')).toBe(true);
    expect(key('r', 'KeyR', { ctrlKey: true })).toBe(true);
    expect(key('t', 'KeyT')).toBe(true);
    expect(key('x', 'KeyX')).toBe(true);
    expect(document.activeElement).toBe(button(/past tense/));
    const next = button(/^Next/);
    focus(next);
    expect(key('ArrowLeft')).toBe(true);
    expect(key('Enter')).toBe(true);
    expect(key(' ', 'Space')).toBe(true);
    expect(document.activeElement).toBe(next);
    key('ArrowDown');
    focus(next);
    key('2', 'Digit2'); // The grid, not the card, owns its cell digits.
    expect(useDoc.getState().past).toHaveLength(0);
    expect(usePass.getState().phase).toBe('asking');
  });
});

describe('Word forms: moving between words', () => {
  it('parks focus on the card during advance; Escape cancels only that advance', () => {
    vi.useFakeTimers();
    start('كتب زيد', 'class/fiil_madi');
    render(<LiveCard />);
    const card = dialog();
    key('Enter');
    expect(document.activeElement).toBe(card);
    expect(button(/past tense/).closest('[inert]')).not.toBeNull();
    key('Escape');
    tick(DUR.fast + ADVANCE_PAUSE);
    expect(document.activeElement).toBe(button(/past tense/));
    expect(button(/past tense/).getAttribute('aria-pressed')).toBe('true');
    key('Escape');
    expect(card.hasAttribute('inert')).toBe(true);
    expect(fireEvent.keyDown(card, { key: 'PageUp' })).toBe(true);
    tick(DUR.fast);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('applies an early digit to the next word, Space skips it, and other keys only finish arrival', () => {
    vi.useFakeTimers();
    start('زيد كتب خالد قرأ', 'class/ism', verb, 'class/ism', verb);
    render(<LiveCard />);
    key(' ', 'Space');
    key('1', 'Digit1');
    expect(dialog().getAttribute('aria-label')).toBe('Word forms of كتب');
    expect(button(/past tense/).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button(/^Next/));
    key(' ', 'Space');
    expect(screen.getByText('Word forms · 3 of 4')).toBeTruthy();
    expect(usePass.getState().phase).toBe('advancing');
    key('ArrowDown');
    expect(screen.getByText('Word forms · 4 of 4')).toBeTruthy();
    expect(document.activeElement).toBe(button(/past tense/));
    expect(useDoc.getState().past).toHaveLength(1);
    key('PageUp');
    expect(dialog().getAttribute('aria-label')).toBe('Word forms of خالد');
    fireEvent.click(button(/^Skip/));
    tick(DUR.fast + ADVANCE_PAUSE);
    expect(usePass.getState().done).toBe(true);
  });

  it('replaces the phone sheet content and omits Previous when there is only one word', () => {
    vi.useFakeTimers();
    media(MEDIA.compact, MEDIA.touch);
    const [, second] = start('كتب زيد', verb);
    render(
      <>
        <SheetSlot state="enter" />
        <LiveCard />
      </>,
    );
    const sheet = dialog();
    expect(sheet.hasAttribute('data-sheet-content')).toBe(true);
    fireEvent.click(button(/^Skip/));
    expect(sheet.hasAttribute('inert')).toBe(true);
    tick(DUR.fast + ADVANCE_PAUSE);
    expect(dialog().getAttribute('aria-label')).toBe('Word forms of زيد');
    fireEvent.click(button('Previous word'));
    expect(dialog().getAttribute('aria-label')).toBe('Word forms of كتب');
    assert.isDefined(second);
    act(() => {
      useDoc.getState().apply(setClassOp(second.id, 'class/harf'));
    });
    expect(screen.getByText('Word forms · 1 of 1')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Previous word' })).toBeNull();
  });

  it('closes immediately in reduced motion', () => {
    media(MEDIA.reducedMotion);
    start('زيد');
    render(<LiveCard />);
    fireEvent.click(button('Close'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the exit inert if an edit removes the last word', () => {
    vi.useFakeTimers();
    start('زيد');
    render(<LiveCard />);
    const card = dialog();
    fireEvent.click(button('Other kinds…'));
    act(() => loadDoc(null, newDoc('في')));
    const field = screen.getByRole('combobox');
    // An Escape already on the old search must not reopen a row during exit.
    expect(fireEvent.keyDown(field, { key: 'Escape' })).toBe(false);
    expect(card.hasAttribute('inert')).toBe(true);
    expect(card.getAttribute('aria-label')).not.toContain('زيد');
    tick(DUR.fast);
    expect(card.isConnected).toBe(false);
  });
});

describe('Word forms: layout and focus', () => {
  it('reveals only the clipped portion of a row in the card scroller and never steals Inspector focus', () => {
    start('زيد');
    render(
      <>
        <input aria-label="Inspector" />
        <LiveCard />
      </>,
    );
    const body = dialog().querySelector<HTMLElement>('.m-grow');
    assert.exists(body);
    Object.defineProperties(body, { clientHeight: { value: 120 }, scrollHeight: { value: 500 } });
    vi.spyOn(body, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 350, 120));
    const bounds = (name: RegExp, top: number, height: number) => {
      const row = group(name).closest('[data-pass-row]');
      assert.exists(row);
      vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, top, 350, height));
    };
    bounds(/^Kind/, 70, 160);
    bounds(/^Number/, 170, 80);
    bounds(/^Ṣarf/, 110, 80);
    key('ArrowDown');
    expect(body.scrollTop).toBe(30);
    key('ArrowDown');
    expect(body.scrollTop).toBe(30);
    key('ArrowUp');
    expect(body.scrollTop).toBe(60);
    key('ArrowUp');
    expect(body.scrollTop).toBe(30);
    const inspector = screen.getByRole('textbox');
    focus(inspector);
    act(() => dispatchPass({ type: 'NEXT_ROW' }));
    expect(document.activeElement).toBe(inspector);
    expect(body.scrollTop).toBe(30);
  });

  it('measures after resizing and locks scrolling only during the body’s own transitions', () => {
    let resize: () => void;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    start('كتب', verb);
    render(<LiveCard />);
    const body = dialog().querySelector<HTMLElement>('.m-grow');
    assert.exists(body);
    assert.exists(body.firstElementChild);
    Object.defineProperty(body.firstElementChild, 'offsetHeight', { value: 320 });
    act(() => resize());
    expect(body.style.height).toBe('320px');
    const transition = (el: Element, type: string) =>
      fireEvent(el, new Event(`transition${type}`, { bubbles: true }));
    const chip = button(/past tense/);
    transition(chip, 'start');
    expect(body.dataset.growing).toBeUndefined();
    transition(body, 'start');
    transition(chip, 'end');
    transition(chip, 'cancel');
    expect(body.dataset.growing).toBe('true');
    transition(body, 'end');
    expect(body.dataset.growing).toBeUndefined();
    transition(body, 'start');
    transition(body, 'cancel');
    expect(body.dataset.growing).toBeUndefined();
  });

  it('flips above a low word, limits height to available room and glides only after positioning', async () => {
    vi.stubGlobal('ResizeObserver', undefined);
    const [part] = start('كتب', verb);
    render(<div data-part-column={part?.id}>كتب</div>);
    vi.spyOn(screen.getByText('كتب'), 'getBoundingClientRect').mockReturnValue(
      new DOMRect(180, 550, 80, 50),
    );
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(600);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(800);
    render(<LiveCard />);
    const card = dialog();
    expect(card.classList.contains('m-glide')).toBe(false);
    await waitFor(() => expect(card.classList.contains('m-glide')).toBe(true));
    expect(card.dataset.motion).toBe('pop-up');
    expect(card.style.transformOrigin).toMatch(/px 100%$/);
    expect(Number.parseInt(card.style.getPropertyValue('--pass-room'), 10)).toBeGreaterThan(0);
    expect(within(card).getByRole('grid')).toBeTruthy();
  });
});
