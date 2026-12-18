import { absentCells } from '@tarkeeb/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DIGIT_WAIT } from '../../ui/motion.ts';
import { gridLayout, partialNote, SighaGrid, type SighaGridProps } from './SighaGrid.tsx';

function grid(props: Partial<SighaGridProps> = {}) {
  const onPick = vi.fn();
  const onClear = vi.fn();
  const r = render(<SighaGrid label="Word form" onPick={onPick} onClear={onClear} {...props} />);
  return { ...r, onPick, onClear };
}

const table = () => screen.getByRole('grid', { name: 'Word form' });
const cell = (n: number) => {
  const el = table().querySelector<HTMLElement>(`[data-n="${n}"]`);
  if (!el) throw new Error(`no cell #${n}`);
  return el;
};
const key = (k: string, code = k) => {
  const el = document.activeElement as HTMLElement;
  fireEvent.keyDown(el, { key: k, code });
};
const digit = (d: number) => key(String(d), `Digit${d}`);
const focused = () => Number((document.activeElement as HTMLElement).dataset.n);

afterEach(() => {
  vi.useRealTimers();
});

describe('SighaGrid: anatomy and ARIA', () => {
  it('is a layout grid of fourteen named cells, five persons by three numbers', () => {
    grid();
    const g = table();
    expect(g.getAttribute('dir')).toBe('rtl');
    const cells = within(g).getAllByRole('gridcell');
    expect(cells).toHaveLength(14);
    expect(cells[2]?.getAttribute('aria-label')).toBe('#3, They (M3+), هُمْ');
    const cols = within(g)
      .getAllByRole('columnheader')
      .map((h) => h.textContent);
    expect(cols).toEqual(['Person', 'Singular', 'Dual (2)', 'Plural (3+)']);
    const rows = within(g)
      .getAllByRole('rowheader')
      .map((h) => h.textContent);
    expect(rows[0]).toContain('3rd person, Masculine');
    expect(rows[4]).toContain('1st person');
    // #14 "We" takes the first person's dual and plural.
    expect(cell(14).getAttribute('colspan')).toBe('2');
  });

  it('never pre-selects: nothing is chosen until a cell is recorded', () => {
    grid();
    for (const c of within(table()).getAllByRole('gridcell'))
      expect(c.getAttribute('aria-selected')).toBe('false');
  });

  it('shows the recorded cell as chosen, and has one Tab stop on it', () => {
    grid({ value: 9 });
    expect(cell(9).getAttribute('aria-selected')).toBe('true');
    const stops = within(table())
      .getAllByRole('gridcell')
      .filter((c) => c.tabIndex === 0);
    expect(stops).toEqual([cell(9)]);
  });
});

describe('SighaGrid: choosing', () => {
  it('a click chooses; the chosen cell clicked again clears', () => {
    const g = grid({ value: 4 });
    fireEvent.click(cell(6));
    expect(g.onPick).toHaveBeenCalledWith(6);
    fireEvent.click(cell(4));
    expect(g.onClear).toHaveBeenCalledTimes(1);
  });

  it('focus moves without choosing; Enter and Space choose; Delete clears', () => {
    const g = grid({ value: 2 });
    cell(2).focus();
    key('ArrowLeft'); // reading order, right to left: Dual → Plural
    expect(focused()).toBe(3);
    key('ArrowDown');
    expect(focused()).toBe(6);
    key('ArrowRight');
    expect(focused()).toBe(5);
    key('ArrowUp');
    expect(focused()).toBe(2);
    key('End');
    expect(focused()).toBe(3);
    key('Home');
    expect(focused()).toBe(1);
    expect(g.onPick).not.toHaveBeenCalled();
    key('Enter');
    expect(g.onPick).toHaveBeenLastCalledWith(1);
    key('ArrowLeft');
    key(' ');
    expect(g.onPick).toHaveBeenCalledTimes(1); // #2 is the chosen one: Space clears it
    expect(g.onClear).toHaveBeenCalledTimes(1);
    key('Delete');
    expect(g.onClear).toHaveBeenCalledTimes(2);
  });

  it('moves into and out of the wide first-person cell', () => {
    grid();
    cell(13).focus();
    key('ArrowLeft');
    expect(focused()).toBe(14);
    key('ArrowLeft'); // the row ends: stays
    expect(focused()).toBe(14);
    key('ArrowUp');
    expect(focused()).toBe(11);
  });

  it('digits choose by course number; 1 then 0–4 is #10–#14', () => {
    vi.useFakeTimers();
    const g = grid();
    cell(1).focus();
    digit(3);
    expect(g.onPick).toHaveBeenLastCalledWith(3);
    expect(focused()).toBe(3);
    digit(1);
    digit(2);
    expect(g.onPick).toHaveBeenLastCalledWith(12);
    expect(g.onPick).toHaveBeenCalledTimes(2);
    digit(1);
    expect(g.onPick).toHaveBeenCalledTimes(2); // waits for a second digit
    act(() => vi.advanceTimersByTime(DIGIT_WAIT));
    expect(g.onPick).toHaveBeenLastCalledWith(1);
    expect(g.onPick).toHaveBeenCalledTimes(3);
  });
});

describe('SighaGrid: cells the word cannot take', () => {
  it('a command verb: the other persons are disabled, skipped and never chosen', () => {
    const g = grid({ disabled: absentCells('class/fiil_amr') });
    for (const n of [1, 6, 13, 14]) expect(cell(n).getAttribute('aria-disabled')).toBe('true');
    expect(cell(7).getAttribute('aria-disabled')).toBeNull();
    // The Tab stop rests on the first cell that can be chosen.
    expect(cell(7).tabIndex).toBe(0);
    fireEvent.click(cell(1));
    expect(g.onPick).not.toHaveBeenCalled();
    cell(7).focus();
    key('ArrowUp'); // nothing above that can be chosen
    expect(focused()).toBe(7);
    key('ArrowDown');
    key('ArrowDown'); // #13 is not for a command
    expect(focused()).toBe(10);
    digit(3);
    expect(g.onPick).not.toHaveBeenCalled();
    digit(1); // only #10–#12 can follow, and #1 cannot be chosen
    digit(1);
    expect(g.onPick).toHaveBeenCalledWith(11);
  });
});

describe('SighaGrid: a partial record', () => {
  it('chooses no cell and says what is recorded and what is not', () => {
    const attrs = { 'attr/person': 'ghaib', 'attr/number': 'jam' };
    const note = partialNote(attrs);
    expect(note).toBe('Recorded: 3rd person, plural (3+); the gender is not.');
    grid({ note });
    expect(table().getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByText(note as string)).toBeTruthy();
    for (const c of within(table()).getAllByRole('gridcell'))
      expect(c.getAttribute('aria-selected')).toBe('false');
  });

  it('is silent for a whole cell, for nothing recorded, and asks no gender of the first person', () => {
    expect(partialNote({ 'attr/person': 'mutakallim', 'attr/number': 'mufrad' })).toBeUndefined();
    expect(partialNote({})).toBeUndefined();
    expect(partialNote({ 'attr/person': 'mutakallim' })).toBe(
      'Recorded: 1st person; the number is not.',
    );
    expect(partialNote({ 'attr/gender': 'muannath' })).toBe(
      'Recorded: Feminine; the person and number are not.',
    );
  });
});

describe('SighaGrid: keyboard boundaries', () => {
  it('returns to the plural column after moving down to the wide first-person cell', () => {
    const g = grid({ value: 12 });
    cell(12).focus();
    key('ArrowDown');
    expect(focused()).toBe(14);
    key('ArrowUp');
    expect(focused()).toBe(12);
    expect(g.onPick).not.toHaveBeenCalled();
  });

  it('ignores a lone zero but accepts it as the second digit in #10', () => {
    vi.useFakeTimers();
    const g = grid({ value: 3 });
    cell(3).focus();
    digit(0);
    expect(focused()).toBe(3);
    expect(g.onPick).not.toHaveBeenCalled();
    expect(g.onClear).not.toHaveBeenCalled();
    digit(1);
    digit(0);
    expect(g.onPick).toHaveBeenCalledWith(10);
    expect(focused()).toBe(10);
  });

  it('settles #1 on blur or a non-completing key, but cancels it on unmount', () => {
    vi.useFakeTimers();
    const g = grid({ compact: true });
    cell(1).focus();
    key('1');
    cell(1).blur();
    expect(g.onPick).toHaveBeenCalledWith(1);
    cell(1).focus();
    digit(1);
    key('ArrowLeft');
    expect(focused()).toBe(2);
    expect(g.onPick).toHaveBeenCalledTimes(2);
    digit(1);
    g.unmount();
    vi.advanceTimersByTime(DIGIT_WAIT);
    expect(g.onPick).toHaveBeenCalledTimes(2);
  });

  it('leaves shortcuts, Tab and an empty Delete alone and never picks a disabled cell', () => {
    const g = grid({ disabled: Array.from({ length: 14 }, (_, i) => i + 1) });
    expect(table().querySelector('[tabindex="0"]')).toBeNull();
    expect(fireEvent.keyDown(cell(1), { key: 'Tab' })).toBe(true);
    expect(fireEvent.keyDown(cell(1), { key: 'Enter', ctrlKey: true })).toBe(true);
    for (const k of ['Enter', 'Delete', 'End']) fireEvent.keyDown(cell(1), { key: k });
    expect(g.onClear).not.toHaveBeenCalled();
    expect(g.onPick).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(document.body);
  });

  it('shows the recorded names when a registry lacks the corresponding labels or cell', () => {
    const old = { person: 'speaker', gender: 'common', number: 'many' };
    const layout = gridLayout([{ ...old, n: 1, en: 'We', pronoun: 'نحن' }]);
    expect(layout.cols).toEqual(['many']);
    expect(layout.rows[0]).toMatchObject({ full: 'speaker, common', cells: [{ col: 0, span: 1 }] });
    expect(
      partialNote({
        'attr/person': old.person,
        'attr/gender': old.gender,
        'attr/number': old.number,
      }),
    ).toBe('Recorded: speaker, common, many.');
  });
});
