import { applyOverlay, canFill, graphTermOf } from '@tarkeeb/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppearProvider } from '../render/appear.tsx';
import { DUR } from '../ui/motion.ts';
import { GraphSearch } from './GraphSearch.tsx';

// The Grammar map's search field with a Latin keyboard (docs/latin-search.md): it finds Arabic from
// Latin letters, digits pick results except 3 and 7 once a query has begun (they are ع and ح), and a
// miss says how the query was read.

function setup(centre?: string, asked?: string) {
  const callbacks = {
    onPick: vi.fn(),
    onDrop: vi.fn(),
    onAsk: vi.fn(),
    onAhead: vi.fn(),
    onLeave: vi.fn(),
    announce: vi.fn(),
  };
  const inputRef = createRef<HTMLInputElement>();
  const askRef = createRef<HTMLInputElement>();
  const card = (id?: string, question?: string) => (
    <AppearProvider>
      <GraphSearch
        centre={id ? (graphTermOf(id) ?? null) : null}
        asked={question ? (graphTermOf(question) ?? null) : null}
        answer={id && question ? canFill(id, question) : null}
        inputRef={inputRef}
        askRef={askRef}
        {...callbacks}
      />
    </AppearProvider>
  );
  const { rerender } = render(card(centre, asked));
  const show = (id?: string, question?: string) => rerender(card(id, question));
  const field = screen.getByRole('combobox', { name: 'Search the grammar' });
  const type = (value: string) => fireEvent.change(field, { target: { value } });
  const key = (k: string, code: string, mods: object = {}) =>
    fireEvent.keyDown(field, { key: k, code, ...mods });
  const options = () => screen.queryAllByRole('option');
  return { field, ...callbacks, type, key, options, show };
}

describe('Grammar map search, from a Latin keyboard', () => {
  it('finds Arabic from Latin letters: fa3l is فاعل, mbtda is مبتدأ', () => {
    const { type, options } = setup();
    type('fa3l');
    expect(options()[0]?.getAttribute('data-term')).toBe('role/fail');
    type('mbtda');
    expect(options()[0]?.getAttribute('data-term')).toBe('role/mubtada');
    type('Dmyr mtSl');
    expect(options()[0]?.getAttribute('data-term')).toBe('class/damir_muttasil');
  });

  it('still finds by English and by transliteration', () => {
    const { type, options } = setup();
    type('direct object');
    expect(options()[0]?.getAttribute('data-term')).toBe('role/maful_bih');
    type('majrur');
    expect(options()[0]?.getAttribute('data-term')).toBe('role/majrur');
  });

  it('in an empty field every digit picks a suggestion, 3 too', () => {
    const { field, onPick, key } = setup();
    fireEvent.focus(field);
    expect(key('3', 'Digit3')).toBe(false); // default prevented: picked, not typed
    expect(onPick).toHaveBeenLastCalledWith('cat/jumla'); // the third suggestion
  });

  it('once a query has begun, 3 and 7 are typed (fa3l, 7rf), the other digits still pick', () => {
    const { onPick, type, key } = setup();
    type('jmlh'); // 26 results
    expect(key('3', 'Digit3')).toBe(true); // not prevented: the browser types the 3
    expect(key('7', 'Digit7')).toBe(true);
    expect(key('3', 'Numpad3')).toBe(true);
    expect(onPick).not.toHaveBeenCalled();
    expect(key('1', 'Digit1')).toBe(false);
    expect(onPick).toHaveBeenCalledTimes(1);
    type('jmlh'); // a pick clears the field and closes the list
    expect(key('4', 'Digit4')).toBe(false);
    expect(onPick).toHaveBeenCalledTimes(2);
  });

  it('on an Arabic layout the 3 key (٣) keeps picking', () => {
    const { onPick, type, key } = setup();
    type('jmlh');
    expect(key('٣', 'Digit3')).toBe(false);
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it('the hints for 3 and 7 give way to an empty gap while a query is typed', () => {
    const { type, options } = setup();
    type('jmlh');
    const has = options()
      .slice(0, 9)
      .map((o) => o.querySelector('kbd')?.textContent ?? null);
    expect(has).toEqual(['1', '2', null, '4', '5', '6', null, '8', '9']);
  });

  it('says how a query was read when nothing matches', () => {
    const { type } = setup();
    type('zzqx');
    expect(screen.getByRole('status').textContent).toContain('Nothing called “zzqx”. Read as زقخ.');
    type('subject-less');
    expect(screen.getByRole('status').textContent).not.toContain('Read as');
  });

  it('leaves case and spelling alone: the scheme tells d from D', () => {
    const { field } = setup();
    expect(field.getAttribute('autocapitalize')).toBe('none');
    expect(field.getAttribute('autocorrect')).toBe('off');
  });
});

describe('navigating the grammar results', () => {
  afterEach(() => vi.useRealTimers());

  it('wraps the highlight, previews its links and picks with Enter without moving focus', () => {
    const { field, key, onAhead, onPick } = setup();
    act(() => field.focus());
    const selected = () => screen.getByRole('option', { selected: true });
    expect(onAhead).toHaveBeenLastCalledWith('role/majrur');
    expect(key('ArrowDown', 'ArrowDown', { altKey: true })).toBe(true);
    expect(selected().getAttribute('data-term')).toBe('role/majrur');
    key('ArrowUp', 'ArrowUp');
    expect(selected().getAttribute('data-term')).toBe('class/damir_muttasil');
    expect(field.getAttribute('aria-activedescendant')).toBe(selected().id);
    key('ArrowDown', 'ArrowDown');
    expect(onAhead).toHaveBeenLastCalledWith('role/majrur');
    key('9', 'Digit9');
    expect(onPick).not.toHaveBeenCalled();
    key('Enter', 'Enter');
    expect(onPick).toHaveBeenCalledWith('role/majrur');
    expect(field.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(field);
    key('ArrowDown', 'ArrowDown');
    expect(field.getAttribute('aria-expanded')).toBe('true');
  });

  it('reopens on click, highlights on hover and lets a click pick without blurring', () => {
    const { field, type, onAhead, onPick } = setup();
    act(() => field.focus());
    type('jumla');
    act(() => field.blur());
    expect(field.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(field);
    const row = screen.getByRole('option', { name: /جملة اسمية, nominal sentence/ });
    fireEvent.pointerMove(row);
    expect(row.getAttribute('aria-selected')).toBe('true');
    expect(onAhead).toHaveBeenLastCalledWith('cx/jumla_ismiyya');
    expect(fireEvent.mouseDown(row)).toBe(false);
    fireEvent.click(row);
    expect(onPick).toHaveBeenCalledWith('cx/jumla_ismiyya');
    expect(screen.getByDisplayValue('')).toBe(field);
  });

  it('announces only the settled count, ignores Enter without results and escapes in two steps', () => {
    vi.useFakeTimers();
    const { field, type, key, announce, onPick, onLeave } = setup();
    type('jumla');
    type('zzqx');
    act(() => vi.advanceTimersByTime(DUR.moderate));
    expect(announce.mock.calls).toEqual([['No results']]);
    key('Enter', 'Enter');
    expect(onPick).not.toHaveBeenCalled();
    key('Escape', 'Escape');
    expect(screen.getByRole('group', { name: 'Try' })).toBeTruthy();
    expect(onLeave).not.toHaveBeenCalled();
    key('Escape', 'Escape');
    expect(onLeave).toHaveBeenCalledOnce();
    expect(field.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('Can X be a Y?', () => {
  afterEach(() => {
    vi.useRealTimers();
    applyOverlay([]);
  });

  it('tabs from the picked role to fillers and asks about the highlighted category', () => {
    const { key, onAsk, show } = setup();
    show('role/maful_bih');
    expect(key('Tab', 'Tab')).toBe(false);
    const ask = screen.getByRole('combobox', { name: 'Can what be a مفعول به?' });
    expect(document.activeElement).toBe(ask);
    expect(screen.getByRole('status').textContent).toBe(
      'Type a category, a construction or a word class.',
    );
    fireEvent.change(ask, { target: { value: 'jmlh' } });
    const list = within(screen.getByRole('listbox', { name: 'Terms to ask about' }));
    expect(list.queryByRole('option', { name: /\(role\)/ })).toBeNull();
    expect(ask.getAttribute('aria-activedescendant')).toBe(
      list.getByRole('option', { selected: true }).id,
    );
    fireEvent.keyDown(ask, { key: 'Enter' });
    expect(onAsk).toHaveBeenCalledWith('cat/jumla');
    show('role/maful_bih', 'cat/jumla');
    expect(screen.getByText(/^Yes\. مفعول به takes جملة/)).toBeTruthy();
    expect(screen.getByText(/^Registry note: maqul al-qawl/)).toBeTruthy();
    expect(screen.getByText('Path:').parentElement?.textContent).toBe('Path:مفعول به←جملة');
  });

  it('opens a shared answer, clears just the question and refocuses the role search', () => {
    vi.useFakeTimers();
    const { show, onAsk, onDrop } = setup('cat/jumla', 'role/maful_bih');
    expect(screen.getByText('Path:')).toBeTruthy();
    const clear = screen.getByRole('button', { name: 'Clear مفعول به' });
    expect(fireEvent.mouseDown(clear)).toBe(false);
    fireEvent.click(clear);
    expect(onAsk).toHaveBeenCalledWith(null);
    show('cat/jumla');
    expect(document.activeElement).toBe(
      screen.getByRole('combobox', { name: 'Can جملة be a what?' }),
    );
    expect(screen.getByRole('status').textContent).toBe('Type a role.');
    expect(screen.getByText('Path:')).toBeTruthy();
    act(() => vi.advanceTimersByTime(DUR.fast));
    expect(screen.queryByText('Path:')).toBeNull();
    expect(clear.isConnected).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Clear جملة' }));
    expect(onDrop).toHaveBeenCalledOnce();
  });

  it('explains a negative answer without a path; Backspace drops the centre only when empty', () => {
    const { key, type, onDrop } = setup('role/majrur', 'cat/jumla');
    expect(screen.getByText("No. جملة can't be a مجرور.")).toBeTruthy();
    expect(screen.getByText(/^مجرور is filled by/)).toBeTruthy();
    expect(screen.queryByText('Path:')).toBeNull();
    type('jumla');
    expect(key('Backspace', 'Backspace')).toBe(true);
    expect(onDrop).not.toHaveBeenCalled();
    type('');
    expect(key('Backspace', 'Backspace')).toBe(false);
    expect(onDrop).toHaveBeenCalledOnce();
  });

  it('names an Arabic-only learner role without a dangling comma, and explains why it has no question', () => {
    const id = 'user/role/example';
    applyOverlay([{ id, kind: 'role', ar: 'تجربة' }]);
    const { type, show, key } = setup();
    type('تجربة');
    fireEvent.click(screen.getByRole('option', { name: 'تجربة (role): used in 0, takes 0' }));
    show(id);
    expect(screen.getByText('Nothing can fill a تجربة in the registry.')).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: /Can/ })).toBeNull();
    expect(key('Tab', 'Tab')).toBe(true);
  });
});
