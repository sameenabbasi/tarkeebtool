import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useUi } from '../store.ts';
import { Anchored } from './Anchored.tsx';

afterEach(() => {
  vi.restoreAllMocks();
  useUi.getState().reset();
});

const card = (onClose: () => void, state: 'enter' | 'exit' = 'enter') => (
  <Anchored
    anchor="#word"
    label="Word menu"
    caption="Role"
    title="زيد"
    state={state}
    onClose={onClose}
  >
    <input aria-label="Search" />
  </Anchored>
);

it('keeps Tab inside the dialog and handles Escape without sending it to the editor', () => {
  const close = vi.fn();
  const editorKey = vi.fn();
  render(
    <div role="application" onKeyDown={editorKey}>
      {card(close)}
    </div>,
  );
  const field = screen.getByRole('textbox');
  const button = screen.getByRole('button', { name: 'Close' });
  field.focus();
  fireEvent.keyDown(field, { key: 'Tab' });
  expect(document.activeElement).toBe(button);
  fireEvent.keyDown(button, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(field);
  expect(close).not.toHaveBeenCalled();
  editorKey.mockClear();
  fireEvent.keyDown(field, { key: 'Escape' });
  expect(close).toHaveBeenCalledOnce();
  expect(editorKey).not.toHaveBeenCalled();
});

it('reserves diagram presses for the cursor and releases focus immediately on exit', () => {
  const close = vi.fn();
  useUi.getState().select('part');
  render(
    <button type="button" data-nav="part">
      <span>زيد</span>
    </button>,
  );
  const { rerender } = render(card(close));
  const field = screen.getByRole('textbox');
  field.focus();
  fireEvent.pointerDown(field);
  fireEvent.pointerDown(screen.getByText('زيد', { selector: 'button span' }));
  expect(close).not.toHaveBeenCalled();
  fireEvent.pointerDown(document.body);
  expect(close).toHaveBeenCalledOnce();
  rerender(card(close, 'exit'));
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'زيد' }));
  expect(screen.getByRole('dialog').hasAttribute('inert')).toBe(true);
  fireEvent.pointerDown(document.body);
  expect(close).toHaveBeenCalledOnce();
});

it('flips above a word at the foot of the viewport and opens from the caret', async () => {
  vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(900);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(600);
  render(
    <button id="word" type="button">
      Word
    </button>,
  );
  vi.spyOn(screen.getByRole('button'), 'getBoundingClientRect').mockReturnValue(
    new DOMRect(400, 550, 100, 50),
  );
  render(card(vi.fn()));
  const dialog = screen.getByRole('dialog', { name: 'Word menu' });
  await waitFor(() => expect(dialog.getAttribute('data-motion')).toBe('pop-up'));
  expect(dialog.style.transformOrigin).toMatch(/^\d+(\.\d+)?px 100%$/);
  expect(parseFloat(dialog.style.top)).toBeLessThan(550);
});
