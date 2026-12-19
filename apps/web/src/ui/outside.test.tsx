import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onPressOutside } from './outside.ts';

describe('onPressOutside', () => {
  let off: () => void;
  afterEach(() => off());

  function open() {
    render(
      <div>
        <div>Menu</div>
        <button type="button">Outside</button>
      </div>,
    );
    const menu = screen.getByText('Menu');
    const outside = screen.getByRole('button');
    const close = vi.fn();
    off = onPressOutside((target) => menu.contains(target), close);
    return { menu, outside, close };
  }

  it.each(['mouse', 'pen'])('closes on an outside %s press, not its click', (pointerType) => {
    const { menu, outside, close } = open();
    fireEvent.pointerDown(menu, { pointerType });
    expect(close).not.toHaveBeenCalled();
    fireEvent.pointerDown(outside, { pointerType });
    expect(close).toHaveBeenCalledOnce();
    fireEvent.click(outside);
    off();
    fireEvent.pointerDown(outside, { pointerType });
    expect(close).toHaveBeenCalledOnce();
  });

  it('waits for a touch click outside, so a swipe and an inside tap are harmless', () => {
    const { menu, outside, close } = open();
    fireEvent.pointerDown(outside, { pointerType: 'touch' });
    fireEvent.pointerCancel(outside);
    fireEvent.pointerDown(menu, { pointerType: 'touch' });
    fireEvent.click(menu);
    fireEvent.pointerDown(outside, { pointerType: 'touch' });
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(outside);
    expect(close).toHaveBeenCalledOnce();
    off();
    fireEvent.click(outside);
    expect(close).toHaveBeenCalledOnce();
  });

  it('ignores a stale opening click and a target removed by its own click handler', () => {
    const { outside, close } = open();
    fireEvent.pointerDown(outside, { pointerType: 'touch' });
    const stale = createEvent.click(outside);
    Object.defineProperty(stale, 'timeStamp', { value: 0 });
    fireEvent(outside, stale);
    outside.addEventListener('click', () => outside.remove());
    fireEvent.click(outside);
    expect(outside.isConnected).toBe(false);
    expect(close).not.toHaveBeenCalled();
  });
});
