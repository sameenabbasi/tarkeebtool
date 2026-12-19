import * as core from '@tarkeeb/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as breakpoints from '../ui/breakpoints.ts';
import { BabTables } from './BabTables.tsx';

/** The rows as the handoff writes them: "#3 · They (M3+) · نَصَرُوْا". */
const rows = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((r) => [...r.querySelectorAll('td')].map((td) => td.textContent).join(' · '));

describe('BabTables', () => {
  afterEach(() => vi.restoreAllMocks());

  it('falls back to the first table when the next verb form has no command', () => {
    const { rerender } = render(<BabTables bab="bab/a_u" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Command' }));
    rerender(<BabTables bab="bab/form_4" />);
    expect(screen.getByRole('tab', { name: 'Past', selected: true })).toBeTruthy();
    expect(rows()[0]).toBe('#1 · He · أَفْعَلَ');
  });

  it('omits the conjugation section when the course gives no tables for a known form', () => {
    vi.spyOn(core, 'conjugate').mockReturnValue([]);
    const { container } = render(<BabTables bab="bab/form_4" />);
    expect(container.childElementCount).toBe(0);
  });

  it('on a phone, names and marks only the matching cell in the list', () => {
    vi.spyOn(breakpoints, 'useCompact').mockReturnValue(true);
    render(<BabTables bab="bab/a_u" marked={3} />);
    const list = screen.getByRole('list', { name: 'Past, active: (ن)' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(14);
    expect(within(list).getByRole('listitem', { current: true })).toBe(items[2]);
    expect(items[2]?.textContent).toContain('#3 · They (M3+) (this word)');
    expect(within(list).getByText('نَصَرُوْا').closest('li')).toBe(items[2]);
    fireEvent.click(screen.getByRole('tab', { name: 'Command' }));
    expect(within(list).queryByText('(this word)')).toBeNull();
  });

  it('tables the model verb of a simple form in the course’s order, past active first', () => {
    render(<BabTables bab="bab/a_u" />);
    expect(screen.getByRole('heading', { name: /Conjugation of \(ن\): نَصَرَ يَنْصُرُ/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Past' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Active' }).getAttribute('aria-selected')).toBe('true');
    const all = rows();
    expect(all).toHaveLength(14);
    expect(all[0]).toBe('#1 · He · نَصَرَ');
    expect(all[2]).toBe('#3 · They (M3+) · نَصَرُوْا');
    expect(all[13]).toBe('#14 · We · نَصَرْنَا');
  });

  it('switches table and voice; the Command has no voice and its six cells', () => {
    render(<BabTables bab="bab/a_u" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Passive' }));
    expect(rows()[0]).toBe('#1 · He · نُصِرَ');
    fireEvent.click(screen.getByRole('tab', { name: 'Present' }));
    expect(screen.getByRole('tab', { name: 'Passive' }).getAttribute('aria-selected')).toBe('true');
    expect(rows()[0]).toBe('#1 · He · يُنْصَرُ');
    fireEvent.click(screen.getByRole('tab', { name: 'Command' }));
    expect(screen.queryByRole('tab', { name: 'Passive' })).toBeNull();
    expect(rows().map((r) => r.split(' · ')[0])).toEqual(['#7', '#8', '#9', '#10', '#11', '#12']);
  });

  it('offers only what the slides table: no passive or command for an enhanced form', () => {
    render(<BabTables bab="bab/form_4" />);
    expect(screen.getByRole('heading', { name: /Conjugation of \(IV\)/ })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Command' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Passive' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Present' })).toBeTruthy();
    expect(rows()[0]).toBe('#1 · He · أَفْعَلَ');
  });

  it('marks the word’s own cell, and names it', () => {
    render(<BabTables bab="bab/a_i" marked={4} />);
    const table = screen.getByRole('table');
    const marked = within(table)
      .getAllByRole('row')
      .filter((r) => r.getAttribute('aria-current') === 'true');
    expect(marked).toHaveLength(1);
    expect(marked[0]?.textContent).toContain('She (this word)');
    expect(marked[0]?.hasAttribute('data-marked')).toBe(true);
  });

  it('draws nothing for an unknown form', () => {
    const { container } = render(<BabTables bab="bab/nope" />);
    expect(container.innerHTML).toBe('');
  });
});
