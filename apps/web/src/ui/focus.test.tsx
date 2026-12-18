import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { giveBack, isField, panelEscape, useOpener } from './focus.ts';
import { useKeyboard, watchKeyboard } from './keyboard.ts';

function Panel() {
  const opener = useOpener();
  const inset = useKeyboard();
  return <p>{`${opener}:${inset}`}</p>;
}

it('has no opener or keyboard during server rendering', () => {
  vi.stubGlobal('document', undefined);
  vi.stubGlobal('window', undefined);
  try {
    watchKeyboard();
    expect(renderToString(<Panel />)).toBe('<p>null:0</p>');
  } finally {
    vi.unstubAllGlobals();
  }
});

describe('panel focus', () => {
  it('remembers the original opener through renders and restores it on close', () => {
    render(
      <>
        <button type="button">Open</button>
        <input />
      </>,
    );
    const opener = screen.getByRole('button');
    opener.focus();
    const { result, rerender } = renderHook(useOpener);
    screen.getByRole('textbox').focus();
    rerender();
    const fallback = vi.fn();
    giveBack(result.current, fallback);
    expect(document.activeElement).toBe(opener);
    expect(fallback).not.toHaveBeenCalled();
  });

  it('falls back for missing, detached, inert or disabled openers', () => {
    render(
      <>
        <div inert>
          <button type="button">Leaving</button>
        </div>
        <button type="button" disabled>
          Busy
        </button>
      </>,
    );
    for (const opener of [
      null,
      document.body,
      document.createElement('button'),
      ...screen.getAllByRole('button'),
    ]) {
      const fallback = vi.fn();
      giveBack(opener, fallback);
      expect(fallback).toHaveBeenCalledOnce();
    }
  });

  it('recognises editable targets, not buttons or non-HTML targets', () => {
    const editable = document.createElement('div');
    Object.defineProperty(editable, 'isContentEditable', { value: true });
    expect(isField(editable)).toBe(true);
    expect(isField(document.createElement('select'))).toBe(true);
    expect(isField(document.createElement('button'))).toBe(false);
    expect(isField(null)).toBe(false);
  });

  it('leaves a field on the first Escape and closes the panel on the next, unless already handled', () => {
    const close = vi.fn();
    const commit = vi.fn();
    render(
      <section
        aria-label="Notes"
        tabIndex={-1}
        onKeyDown={(e) => panelEscape(e, e.currentTarget, close)}
      >
        <textarea
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.shiftKey) e.preventDefault();
          }}
        />
      </section>,
    );
    const field = screen.getByRole('textbox');
    field.focus();
    expect(fireEvent.keyDown(field, { key: 'a' })).toBe(true);
    fireEvent.keyDown(field, { key: 'Escape', shiftKey: true });
    expect(document.activeElement).toBe(field);
    expect(fireEvent.keyDown(field, { key: 'Escape' })).toBe(false);
    expect(commit).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    const panel = screen.getByRole('region');
    expect(document.activeElement).toBe(panel);
    expect(fireEvent.keyDown(panel, { key: 'Escape' })).toBe(false);
    expect(close).toHaveBeenCalledOnce();
  });
});
