import { act, fireEvent, render, screen } from '@testing-library/react';
import { Activity } from 'react';
import { flushSync } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DUR } from '../ui/motion.ts';
import { ExportMenu } from './ExportMenu.tsx';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const item = (name: RegExp) => screen.getByRole('menuitem', { name });
const trigger = () => screen.getByRole('button', { name: 'Export' });

describe('ExportMenu', () => {
  it('wraps focus with arrows, consumes Escape and returns focus to Export while the menu exits', () => {
    vi.useFakeTimers();
    render(<ExportMenu onExport={vi.fn()} />);
    const button = trigger();
    fireEvent.click(button);
    const first = item(/^Diagram, light/);
    const last = item(/^Analysis/);
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(last, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(first);
    const shortcut = vi.fn();
    document.addEventListener('keydown', shortcut, { once: true });
    fireEvent.keyDown(first, { key: 'Escape' });
    expect(shortcut).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('menu').hasAttribute('inert')).toBe(true);
    act(() => vi.advanceTimersByTime(DUR.fast));
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(shortcut).toHaveBeenCalledOnce();
  });

  it('leaves on Tab from a menu item and on outside presses, without an exit delay for reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    }));
    render(<ExportMenu onExport={vi.fn()} />);
    const button = trigger();
    fireEvent.click(button);
    fireEvent.pointerDown(item(/^Copy text/));
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(fireEvent.keyDown(item(/^Diagram, light/), { key: 'Tab' })).toBe(false);
    expect(document.activeElement).toBe(button);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(fireEvent.keyDown(button, { key: 'Tab' })).toBe(true);
    fireEvent.click(button);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('does not pull focus back into a hidden editor on a late menu key', () => {
    const editor = (mode: 'visible' | 'hidden') => (
      <>
        <button type="button">Next sentence</button>
        <Activity mode={mode}>
          <ExportMenu onExport={vi.fn()} />
        </Activity>
      </>
    );
    const { rerender } = render(editor('visible'));
    fireEvent.click(trigger());
    const diagram = item(/^Diagram, light/);
    const next = screen.getByRole('button', { name: 'Next sentence' });
    // Navigation hides the editor before the same key bubbles to the menu.
    diagram.addEventListener(
      'keydown',
      () => {
        flushSync(() => rerender(editor('hidden')));
        next.focus();
      },
      { once: true },
    );
    fireEvent.keyDown(diagram, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(next);
  });

  it.each([
    [/^Diagram, light/, 'svg', 'Export'],
    [/^Diagram, dark/, 'svg-dark', 'Export'],
    [/^Generated text/, 'text', 'Export'],
    [/^Copy text/, 'copy', 'Copied'],
    [/^Analysis/, 'json', 'Export failed: disk full'],
  ] as const)('runs %s and shows transient feedback on the trigger', async (name, kind, label) => {
    vi.useFakeTimers();
    const onExport = vi.fn(async () => {
      if (kind === 'json') throw new Error('disk full');
    });
    render(<ExportMenu onExport={onExport} />);
    const button = trigger();
    fireEvent.click(button);
    await act(async () => {
      fireEvent.click(item(name));
    });
    expect(onExport).toHaveBeenCalledWith(kind);
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('button', { name: label })).toBe(button);
    act(() => vi.advanceTimersByTime(2000));
    expect(trigger()).toBe(button);
  });
});
