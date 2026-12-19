import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { keyboardInset, onKeyboard, revealFocused, useKeyboard } from './keyboard.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function scroller() {
  render(
    <div data-sheet="">
      <section aria-label="Notes" style={{ overflowY: 'auto' }}>
        <div>
          <input />
        </div>
      </section>
    </div>,
  );
  const box = screen.getByRole('region');
  const field = screen.getByRole('textbox');
  Object.defineProperties(box, { clientHeight: { value: 200 }, scrollHeight: { value: 500 } });
  box.getBoundingClientRect = () => new DOMRect(0, 100, 300, 200);
  field.getBoundingClientRect = () => new DOMRect(0, 280, 300, 40);
  return { box, field };
}

describe('phone keyboard', () => {
  it('tracks the obscured height only while typing and reveals the field after the sheet resizes', () => {
    vi.useFakeTimers();
    const frame = () => act(() => vi.advanceTimersToNextFrame());
    const viewport = Object.assign(new EventTarget(), { height: 500, offsetTop: 0, scale: 1 });
    vi.stubGlobal('visualViewport', viewport);
    vi.stubGlobal('innerHeight', 800);
    const { box, field } = scroller();
    const root = document.documentElement;
    const { result } = renderHook(useKeyboard);
    const changed = vi.fn();
    const off = onKeyboard(changed);
    frame();
    expect(result.current).toBe(0); // no focused field
    viewport.scale = 2;
    field.focus();
    frame();
    expect(keyboardInset()).toBe(0); // pinch zoom
    viewport.scale = 1;
    viewport.height = 721;
    viewport.dispatchEvent(new Event('resize'));
    frame();
    expect(changed).not.toHaveBeenCalled(); // browser bars

    viewport.height = 470.2;
    viewport.offsetTop = 29.8;
    viewport.dispatchEvent(new Event('resize'));
    fireEvent.resize(window);
    frame();
    expect(result.current).toBe(300);
    expect(root.hasAttribute('data-keyboard')).toBe(true);
    expect(root.style.getPropertyValue('--keyboard-inset')).toBe('300px');
    expect(root.style.getPropertyValue('--visible-top')).toBe('30px');
    expect(root.style.getPropertyValue('--visible-height')).toBe('470px');
    expect(box.scrollTop).toBe(0);
    frame();
    expect(box.scrollTop).toBe(36);
    expect(changed).toHaveBeenCalledOnce();

    viewport.offsetTop = 50;
    viewport.dispatchEvent(new Event('scroll'));
    frame();
    expect(result.current).toBe(280);
    expect(changed).toHaveBeenCalledTimes(2);
    off();
    field.blur();
    frame();
    expect(result.current).toBe(0);
    expect(changed).toHaveBeenCalledTimes(2);
    expect(root.hasAttribute('data-keyboard')).toBe(false);
    for (const name of ['--keyboard-inset', '--visible-top', '--visible-height']) {
      expect(root.style.getPropertyValue(name)).toBe('');
    }
  });

  it('scrolls up only as far as needed for the top margin, leaving a visible field alone', () => {
    const { box, field } = scroller();
    field.focus();
    box.style.overflowY = 'scroll';
    box.scrollTop = 100;
    field.getBoundingClientRect = () => new DOMRect(0, 90, 300, 40);
    revealFocused();
    expect(box.scrollTop).toBe(74);
    field.getBoundingClientRect = () => new DOMRect(0, 116, 300, 40);
    revealFocused();
    expect(box.scrollTop).toBe(74);
  });

  it('never scrolls the page or a non-scrollable sheet to reveal a field', () => {
    const { box, field } = scroller();
    box.style.overflowY = 'hidden';
    field.focus();
    revealFocused();
    expect(box.scrollTop).toBe(0);
    field.closest('[data-sheet]')?.removeAttribute('data-sheet');
    box.style.overflowY = 'auto';
    revealFocused();
    expect(box.scrollTop).toBe(0);
  });
});
