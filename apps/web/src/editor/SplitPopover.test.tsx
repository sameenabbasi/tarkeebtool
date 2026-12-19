import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { SheetSlot } from '../ui/Sheet.tsx';
import { SplitPopover } from './SplitPopover.tsx';

function Editor({
  initial,
  sheet,
  onSplit,
  onClose,
}: {
  initial: string[];
  sheet: boolean;
  onSplit: (parts: string[]) => void;
  onClose: () => void;
}) {
  const [parts, setParts] = useState(initial);
  return (
    <>
      {sheet && <SheetSlot state="enter" />}
      <span data-word-index="0">{parts.join('')}</span>
      <SplitPopover
        sheet={sheet}
        anchor='[data-word-index="0"]'
        word={{ text: parts.join(''), segments: parts.map((text) => ({ text })) }}
        onSplit={(next) => {
          onSplit(next);
          setParts(next);
        }}
        onClose={onClose}
      />
    </>
  );
}

function split(initial: string[], sheet = false) {
  const onSplit = vi.fn();
  const onClose = vi.fn();
  render(<Editor initial={initial} sheet={sheet} onSplit={onSplit} onClose={onClose} />);
  return { onSplit, onClose };
}

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const key = (key: string, shiftKey = false) =>
  fireEvent.keyDown(document.activeElement as HTMLElement, { key, shiftKey });
const touch = { pointerType: 'touch', pointerId: 3 };
function tap(letter: HTMLElement) {
  fireEvent.pointerDown(letter, touch);
  fireEvent.pointerUp(letter, touch);
}

describe('SplitPopover', () => {
  it('moves in RTL by whole letters, extends with Shift and cuts only once on Enter', () => {
    const { onSplit, onClose } = split(['كِتَابُهُ']);
    expect(button('Selected: هُ').getAttribute('aria-pressed')).toBe('true');
    expect(button('Undo cut').disabled).toBe(true);
    key('ArrowLeft'); // already at the suffix
    key('ArrowRight', true);
    expect(screen.getByText('كِتَا')).toBeTruthy();
    expect(button('Selected: بُ')).toBeTruthy();
    key('Enter');
    expect(onSplit).toHaveBeenCalledWith(['كِتَا', 'بُهُ']);
    expect(button(/^Make part/).disabled).toBe(true);
    key('Enter');
    expect(onSplit).toHaveBeenCalledTimes(1);
    key('ArrowLeft');
    expect(button('بُ').getAttribute('aria-pressed')).toBe('false');
    expect(button(/^Make part/).disabled).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    key('Escape');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('undoes both boundaries of a mouse selection together, then earlier cuts from the end', () => {
    const { onSplit } = split(['وَ', 'لِ', 'كِتَابِهِ']);
    const start = button('تَ');
    fireEvent.pointerDown(start, { pointerType: 'mouse' });
    expect(button('Selected: تَ')).toBe(start);
    fireEvent.pointerEnter(button('بِ'));
    fireEvent.pointerUp(window);
    fireEvent.click(button(/^Make part/));
    expect(onSplit).toHaveBeenLastCalledWith(['وَ', 'لِ', 'كِ', 'تَابِ', 'هِ']);
    fireEvent.click(button('Undo cut'));
    expect(onSplit).toHaveBeenLastCalledWith(['وَ', 'لِ', 'كِتَابِهِ']);
    fireEvent.click(button('Undo cut'));
    expect(onSplit).toHaveBeenLastCalledWith(['وَ', 'لِكِتَابِهِ']);
  });

  it('restarts a range after two taps and closes the phone sheet immediately after a cut', () => {
    const { onSplit, onClose } = split(['كِتَابُهُ'], true);
    expect(screen.queryByRole('button', { name: 'Undo cut' })).toBeNull();
    tap(button('بُ'));
    tap(button('تَ'));
    expect(screen.getByText('تَابُ')).toBeTruthy();
    tap(button('كِ'));
    tap(button('Selected: كِ'));
    expect(button('تَ').getAttribute('aria-pressed')).toBe('false');
    tap(button('بُ'));
    fireEvent.click(button('Make part'));
    expect(onSplit).toHaveBeenCalledWith(['كِتَابُ', 'هُ']);
    expect(onClose).toHaveBeenCalledOnce();
    expect(onSplit).toHaveBeenCalledBefore(onClose);
  });

  it('ignores a cancelled press and releases capture so a finger can drag across keys', () => {
    const { onSplit, onClose } = split(['وَ', 'كِتَابُهُ'], true);
    fireEvent.click(button('Undo cut'));
    expect(onSplit).toHaveBeenCalledWith(['وَكِتَابُهُ']);
    const start = button('كِ');
    fireEvent.pointerDown(start, touch);
    fireEvent.pointerCancel(start, touch);
    fireEvent.pointerEnter(button('تَ'), touch);
    fireEvent.pointerUp(window, touch);
    expect(button('Selected: هُ')).toBeTruthy();
    const release = vi.fn();
    Object.assign(start, { hasPointerCapture: () => true, releasePointerCapture: release });
    fireEvent.pointerDown(start, touch);
    expect(release).toHaveBeenCalledWith(touch.pointerId);
    fireEvent.pointerEnter(start, touch);
    expect(button('Selected: هُ')).toBeTruthy();
    fireEvent.pointerEnter(button('بُ'), touch);
    fireEvent.pointerUp(window, touch);
    fireEvent.click(button('Make part'));
    expect(onSplit).toHaveBeenLastCalledWith(['وَ', 'كِتَابُ', 'هُ']);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
