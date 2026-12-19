import { fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MEDIA } from './breakpoints.ts';
import { Modal } from './Modal.tsx';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Modal', () => {
  // jsdom implements dialog.open but not the top layer or its focus transfer.
  beforeEach(() => {
    const prototype = HTMLDialogElement.prototype;
    const original = Object.getOwnPropertyDescriptor(prototype, 'showModal');
    const showModal = function (this: HTMLDialogElement) {
      if (this.open) throw new Error('Dialog already open');
      this.open = true;
      this.querySelector('button')?.focus();
    };
    Object.defineProperty(prototype, 'showModal', { configurable: true, value: showModal });
    return () => {
      if (original) Object.defineProperty(prototype, 'showModal', original);
      else Reflect.deleteProperty(prototype, 'showModal');
    };
  });

  it('opens once under StrictMode, defers native cancellation through the exit, then returns focus', () => {
    render(<button type="button">Open help</button>);
    const opener = screen.getByRole('button');
    opener.focus();
    const close = vi.fn();
    const modal = (state?: 'exit') => (
      <StrictMode>
        <Modal title="Help" onClose={close} state={state}>
          Contents
        </Modal>
      </StrictMode>
    );
    const { rerender, unmount } = render(modal());
    const dialog = screen.getByRole('dialog', { name: 'Help' });
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByText('Contents'));
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(dialog);
    expect(close).toHaveBeenCalledOnce();
    expect(fireEvent(dialog, new Event('cancel', { cancelable: true }))).toBe(false);
    expect(close).toHaveBeenCalledTimes(2);
    rerender(modal('exit'));
    vi.advanceTimersToNextFrame();
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.dataset.state).toBe('exit');
    expect(document.activeElement).not.toBe(opener);
    unmount();
    vi.advanceTimersToNextFrame();
    expect(document.activeElement).toBe(opener);
  });

  it('does not reclaim focus taken by another control while closing', () => {
    render(
      <>
        <button type="button">Help</button>
        <input />
      </>,
    );
    screen.getByRole('button').focus();
    const close = vi.fn();
    const { unmount } = render(
      <Modal title="Help" onClose={close}>
        Contents
      </Modal>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(close).toHaveBeenCalledOnce();
    unmount();
    const field = screen.getByRole('textbox');
    field.focus();
    vi.advanceTimersToNextFrame();
    expect(document.activeElement).toBe(field);
  });

  it('uses a docked, full-height sheet with a named keyboard-scrollable body on a landscape phone', () => {
    vi.stubGlobal('matchMedia', (query: string) =>
      Object.assign(new EventTarget(), {
        matches: query === MEDIA.short || query === MEDIA.touch,
      }),
    );
    const close = vi.fn();
    const { unmount } = render(
      <Modal title="Keys" kicker="Help" onClose={close}>
        Shortcuts
      </Modal>,
    );
    const sheet = screen.getByRole('dialog', { name: 'Keys' });
    expect(sheet.dataset.full).toBe('true');
    expect(sheet.dataset.side).toBe('true');
    expect(screen.getByRole('heading', { name: 'Keys' })).toBeTruthy();
    expect(screen.getByText('Help')).toBeTruthy();
    const region = screen.getByRole('region', { name: 'Keys' });
    expect(region.tabIndex).toBe(0);
    expect(region.textContent).toBe('Shortcuts');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(close).toHaveBeenCalledOnce();
    unmount();
  });
});
