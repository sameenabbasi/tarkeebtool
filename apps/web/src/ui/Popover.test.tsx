import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Popover } from './Popover.tsx';

const anchor = { label: 'Settings', top: 40, left: 20, caretX: 16 };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Popover', () => {
  it('opens below the anchor and wraps Tab in both directions, skipping inert and disabled controls', () => {
    render(
      <Popover {...anchor} onClose={vi.fn()}>
        <button type="button" disabled>
          Disabled
        </button>
        <button type="button">First</button>
        <input />
        <div inert>
          <button type="button">Leaving</button>
        </div>
      </Popover>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    expect(dialog.style.top).toBe('40px');
    expect(dialog.style.transformOrigin).toBe('16px 0px');
    const first = screen.getByText('First');
    const last = screen.getByRole('textbox');
    expect(document.activeElement).toBe(first);
    expect(fireEvent.keyDown(first, { key: 'Tab' })).toBe(true); // native between controls
    expect(fireEvent.keyDown(first, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(last);
    expect(fireEvent.keyDown(last, { key: 'Tab', shiftKey: true })).toBe(true);
    expect(fireEvent.keyDown(last, { key: 'Tab' })).toBe(false);
    expect(document.activeElement).toBe(first);
    dialog.focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(document.activeElement).toBe(first);
  });

  it('focuses the dialog without controls; only Escape and outside presses close it', () => {
    const close = vi.fn();
    const { rerender, unmount } = render(
      <Popover {...anchor} onClose={close}>
        Help
      </Popover>,
    );
    const dialog = screen.getByRole('dialog');
    expect(document.activeElement).toBe(dialog);
    expect(fireEvent.keyDown(dialog, { key: 'Tab' })).toBe(true);
    fireEvent.pointerDown(dialog);
    expect(close).not.toHaveBeenCalled();
    fireEvent.pointerDown(document.body);
    expect(close).toHaveBeenCalledOnce();
    rerender(
      <Popover {...anchor} onClose={close} closeOnOutside={false}>
        Help
      </Popover>,
    );
    fireEvent.pointerDown(document.body);
    expect(close).toHaveBeenCalledOnce();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(close).toHaveBeenCalledTimes(2);
    unmount();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('respects focus taken by its content and points down when anchored above', () => {
    render(
      <Popover {...anchor} bottom={64} onClose={vi.fn()}>
        <button type="button">Back</button>
        <input ref={(field) => field?.focus()} />
      </Popover>,
    );
    const dialog = screen.getByRole('dialog');
    expect(document.activeElement).toBe(screen.getByRole('textbox'));
    expect(dialog.style.top).toBe('');
    expect(dialog.style.bottom).toBe('64px');
    expect(dialog.style.transformOrigin).toBe('16px 100%');
  });

  it('reports its bottom on open and resize, releasing the space when unmounted', () => {
    const bottom = vi.fn();
    const disconnect = vi.fn();
    let resize: (() => void) | undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(report: () => void) {
          resize = report;
        }
        observe = vi.fn();
        disconnect = disconnect;
      },
    );
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockReturnValue(40);
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(80);
    const { unmount } = render(
      <Popover {...anchor} onClose={vi.fn()} onBottom={bottom}>
        Options
      </Popover>,
    );
    expect(bottom).toHaveBeenLastCalledWith(120);
    height.mockReturnValue(150);
    resize?.();
    expect(bottom).toHaveBeenLastCalledWith(190);
    unmount();
    expect(disconnect).toHaveBeenCalledOnce();
    expect(bottom).toHaveBeenLastCalledWith(0);
  });
});
