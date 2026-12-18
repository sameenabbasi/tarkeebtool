import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef, StrictMode, Suspense } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DUR } from './motion.ts';
import { Sheet, SheetContent, SheetFooter, SheetHead, SheetScroll, SheetSlot } from './Sheet.tsx';

const nextPop = () =>
  new Promise<PopStateEvent>((resolve) => {
    window.addEventListener('popstate', resolve, { once: true });
  });

describe('Sheet and browser Back', () => {
  it('shares one history entry across overlapping sheets and dismisses only the newest', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const latest = vi.fn();
    const router = { idx: 3, key: 'lesson' };
    history.replaceState(router, '');
    const push = vi.spyOn(history, 'pushState');
    const view = render(
      <StrictMode>
        <Sheet state="enter" onDismiss={first}>
          Menu
        </Sheet>
      </StrictMode>,
    );
    await Promise.resolve();
    const top = render(
      <Sheet state="enter" onDismiss={second}>
        Notes
      </Sheet>,
    );
    await Promise.resolve();
    top.rerender(
      <Sheet state="enter" onDismiss={latest}>
        Notes
      </Sheet>,
    );
    expect(push).toHaveBeenCalledOnce();
    expect(history.state).toMatchObject(router);
    const pop = nextPop();
    history.back();
    await pop;
    expect(history.state).toEqual(router);
    expect(latest).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
    top.unmount();
    view.unmount();
  });

  it('reuses an entry on a same-tick swap, then removes it on close without dismissing again', async () => {
    history.replaceState(null, '');
    const close = vi.fn();
    const first = render(
      <Sheet state="enter" onDismiss={close}>
        Role
      </Sheet>,
    );
    await Promise.resolve();
    const entry = history.state;
    expect(entry).not.toBeNull();
    first.unmount();
    const next = render(
      <Sheet state="enter" onDismiss={close}>
        Split
      </Sheet>,
    );
    await Promise.resolve();
    expect(history.state).toBe(entry);
    const pop = nextPop();
    next.rerender(
      <Sheet state="exit" onDismiss={close}>
        Split
      </Sheet>,
    );
    await pop;
    expect(history.state).toBeNull();
    expect(close).not.toHaveBeenCalled();
  });

  it('does not navigate back if the router already replaced the sheet entry', async () => {
    const back = vi.spyOn(history, 'back');
    const close = vi.fn();
    const { unmount } = render(
      <Sheet state="enter" onDismiss={close}>
        Menu
      </Sheet>,
    );
    await Promise.resolve();
    history.replaceState({ key: 'next lesson' }, '');
    unmount();
    await Promise.resolve();
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(back).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Sheet', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['queueMicrotask', 'setTimeout', 'clearTimeout', 'requestAnimationFrame'],
    });
  });
  afterEach(() => {
    history.replaceState(null, ''); // leave no pending back navigation in the next test
    cleanup();
    vi.runAllTicks();
    vi.useRealTimers();
  });

  it('hides the app until the last modal exits, keeping Tab inside and closing by Escape or scrim', () => {
    render(<main id="root">Editor</main>);
    const root = screen.getByRole('main');
    const close = vi.fn();
    const view = (state: 'enter' | 'exit') => (
      <Sheet state={state} modal label="Notes" onDismiss={close}>
        <SheetHead kicker="Notes" title="كَتَبَ" aside="Verb" onClose={close} />
        <SheetScroll>
          <textarea />
        </SheetScroll>
        <SheetFooter>
          <button type="button">Save</button>
        </SheetFooter>
      </Sheet>
    );
    const { rerender } = render(view('enter'));
    expect(root.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByText('كَتَبَ').dir).toBe('rtl');
    expect(screen.getByText('Verb')).toBeTruthy();
    expect(screen.queryByRole('region')).toBeNull();
    const button = screen.getByRole('button', { name: 'Close' });
    expect(document.activeElement).toBe(button);
    fireEvent.keyDown(button, { key: 'Tab', shiftKey: true });
    const save = screen.getByRole('button', { name: 'Save' });
    expect(document.activeElement).toBe(save);
    fireEvent.keyDown(save, { key: 'Escape' });
    expect(close).toHaveBeenCalledOnce();
    const scrim = document.querySelector('[data-motion="scrim"]');
    if (!scrim) throw new Error('Missing modal scrim');
    fireEvent.click(scrim);
    expect(close).toHaveBeenCalledTimes(2);

    const help = render(
      <Sheet state="enter" modal label="Help" onDismiss={close}>
        Tips
      </Sheet>,
    );
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Help' }));
    help.unmount();
    expect(root.getAttribute('aria-hidden')).toBe('true');
    const notes = screen.getByRole('dialog', { name: 'Notes' });
    rerender(view('exit'));
    expect(root.hasAttribute('aria-hidden')).toBe(false);
    expect(notes.hasAttribute('inert')).toBe(true);
    rerender(view('enter'));
    expect(document.activeElement).toBe(button);
    expect(notes.hasAttribute('inert')).toBe(false);
  });

  it('keeps the editor interactive while portalled menus change in place', () => {
    const close = vi.fn();
    const back = vi.fn();
    const first = createRef<HTMLDivElement>();
    const second = vi.fn();
    const menus = (advance: boolean) => (
      <>
        <main id="root">Editor</main>
        <Sheet state="enter" onDismiss={close}>
          <SheetSlot state="enter" />
        </Sheet>
        <SheetContent
          ref={first}
          state={advance ? 'exit' : 'enter'}
          label="Type"
          kicker="Type"
          onClose={close}
          onBack={back}
        >
          <button type="button">Noun</button>
        </SheetContent>
        {advance && (
          <SheetContent
            ref={second}
            state="enter"
            label="Role"
            kicker="Role"
            onClose={close}
            onKeyDown={(e) => {
              if (e.shiftKey) e.preventDefault();
            }}
            footer={<button type="button">Skip</button>}
          >
            <input />
          </SheetContent>
        )}
      </>
    );
    const { rerender, unmount } = render(menus(false));
    const menu = screen.getByRole('dialog', { name: 'Type' });
    const frame = menu.closest('[data-sheet]');
    expect(frame).not.toBeNull();
    expect(first.current).toBe(menu);
    expect(menu.getAttribute('aria-modal')).toBe('false');
    expect(menu.hasAttribute('data-swap')).toBe(false);
    expect(screen.getByRole('main').hasAttribute('aria-hidden')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(back).toHaveBeenCalledOnce();
    const noun = screen.getByRole('button', { name: 'Noun' });
    noun.focus();
    fireEvent.keyDown(noun, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Back' }));
    rerender(menus(true));
    expect(menu.hasAttribute('inert')).toBe(true);
    const role = screen.getByRole('dialog', { name: 'Role' });
    expect(role.closest('[data-sheet]')).toBe(frame);
    expect(role.dataset.swap).toBe('true');
    expect(second).toHaveBeenCalledWith(role);
    const skip = screen.getByRole('button', { name: 'Skip' });
    fireEvent.keyDown(skip, { key: 'Escape', shiftKey: true });
    expect(close).not.toHaveBeenCalled();
    fireEvent.keyDown(skip, { key: 'Escape' });
    expect(close).toHaveBeenCalledOnce();
    unmount();
    expect(first.current).toBeNull();
    expect(second).toHaveBeenLastCalledWith(null);
  });

  it('leaves non-modal keys to the menu and renders its content only while the slot exists', () => {
    const close = vi.fn();
    const content = (
      <SheetContent state="enter" label="Form" kicker="Word" onClose={close}>
        Choose
      </SheetContent>
    );
    render(content);
    expect(screen.queryByRole('dialog')).toBeNull();
    const host = render(
      <Sheet state="enter" onDismiss={close}>
        <SheetSlot state="enter" />
      </Sheet>,
    );
    const text = screen.getByText('Choose');
    const frame = text.closest('[data-sheet]');
    if (!frame) throw new Error('Missing sheet');
    fireEvent.keyDown(frame, { key: 'Escape' });
    expect(close).not.toHaveBeenCalled();
    host.unmount();
    expect(screen.queryByText('Choose')).toBeNull();
  });

  it('reports sheet plus keyboard height, releasing bottom space when docked or removed', () => {
    const viewport = Object.assign(new EventTarget(), { offsetTop: 0, height: 500, scale: 1 });
    vi.stubGlobal('visualViewport', viewport);
    vi.stubGlobal('innerHeight', 800);
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(120);
    const cover = vi.fn();
    const view = (side: boolean) => (
      <Sheet state="enter" side={side} onCover={cover} onDismiss={vi.fn()}>
        <input />
      </Sheet>
    );
    const { rerender, unmount } = render(view(false));
    expect(cover).toHaveBeenLastCalledWith(120);
    screen.getByRole('textbox').focus();
    vi.advanceTimersToNextFrame();
    expect(cover).toHaveBeenLastCalledWith(420);
    vi.stubGlobal('ResizeObserver', undefined);
    rerender(view(true));
    expect(cover).toHaveBeenLastCalledWith(0);
    height.mockReturnValue(140);
    rerender(view(false));
    expect(cover).toHaveBeenLastCalledWith(440);
    unmount();
    vi.advanceTimersToNextFrame();
    expect(cover).toHaveBeenLastCalledWith(0);
  });

  describe('dragging', () => {
    // Both speed and distance count. jsdom supplies no layout or real gesture timing.
    function pointer(
      target: Element,
      type: string,
      y: number,
      time: number,
      init: PointerEventInit = {},
    ) {
      const event = new PointerEvent(type, {
        bubbles: true,
        pointerId: 1,
        pointerType: 'touch',
        clientY: y,
        ...init,
      });
      Object.defineProperty(event, 'timeStamp', { value: time });
      fireEvent(target, event);
    }

    function open(side = false) {
      const close = vi.fn();
      const view = (state: 'enter' | 'exit') => (
        <Sheet state={state} modal label="Tools" side={side} onDismiss={close}>
          <SheetHead heading="Tools" onClose={close} />
          <p>Body</p>
        </Sheet>
      );
      const { rerender } = render(view('enter'));
      const sheet = screen.getByRole('dialog');
      Object.defineProperties(sheet, { offsetHeight: { value: 300 }, offsetWidth: { value: 180 } });
      const head = screen.getByRole('heading');
      return { head, sheet, close, setState: (state: 'enter' | 'exit') => rerender(view(state)) };
    }

    it('ignores secondary clicks, interactive header controls and the body', () => {
      const { head, sheet, close } = open();
      for (const target of [head, screen.getByRole('button'), screen.getByText('Body')]) {
        pointer(target, 'pointerdown', 0, 0, {
          pointerType: 'mouse',
          button: target === head ? 2 : 0,
        });
        pointer(sheet, 'pointermove', 200, 10);
        pointer(sheet, 'pointerup', 200, 20);
        expect(sheet.style.transform).toBe('');
      }
      expect(close).not.toHaveBeenCalled();
    });

    it('follows only the captured finger, clamps upward motion and releases capture at rest', () => {
      const { head, sheet, close } = open();
      sheet.setPointerCapture = vi.fn();
      sheet.hasPointerCapture = (id) => id === 1;
      sheet.releasePointerCapture = vi.fn();
      pointer(head, 'pointerdown', 50, 0);
      expect(sheet.setPointerCapture).toHaveBeenCalledWith(1);
      pointer(sheet, 'pointermove', 250, 50, { pointerId: 2 });
      pointer(sheet, 'pointerup', 250, 60, { pointerId: 2 });
      expect(sheet.style.transform).toBe('');
      pointer(sheet, 'pointermove', 30, 100);
      expect(sheet.style.transform).toBe('translateY(0px)');
      pointer(sheet, 'pointerup', 30, 110);
      expect(sheet.releasePointerCapture).toHaveBeenCalledWith(1);
      expect(sheet.style.transform).toBe('');
      expect(close).not.toHaveBeenCalled();
    });

    it('snaps back at the distance and velocity boundaries, but closes past a third and resets on reopen', () => {
      const { head, sheet, close, setState } = open();
      pointer(head, 'pointerdown', 10, 0);
      pointer(sheet, 'pointermove', 110, 200);
      expect(sheet.style.transform).toBe('translateY(100px)');
      pointer(sheet, 'pointerup', 110, 210);
      expect(close).not.toHaveBeenCalled();
      expect(sheet.style.transform).toBe('translateY(0px)');
      vi.advanceTimersByTime(DUR.normal);
      expect(sheet.style.transform).toBe('');
      pointer(head, 'pointerdown', 10, 300);
      pointer(sheet, 'pointermove', 111, 600);
      pointer(sheet, 'pointerup', 111, 610);
      expect(close).toHaveBeenCalledOnce();
      expect(sheet.style.transform).toBe('translateY(100%)');
      setState('exit');
      setState('enter');
      expect(sheet.style.transform).toBe('');
      expect(sheet.style.transition).toBe('');
    });

    it('closes a docked sheet with a short horizontal flick, but never on pointer cancel', () => {
      vi.stubGlobal('matchMedia', () => ({ matches: true }));
      const { head, sheet, close } = open(true);
      pointer(head, 'pointerdown', 0, 0, { clientX: 30 });
      pointer(sheet, 'pointermove', 0, 10, { clientX: 160 });
      pointer(sheet, 'pointercancel', 0, 20, { clientX: 160 });
      expect(close).not.toHaveBeenCalled();
      vi.advanceTimersByTime(0); // reduced motion
      expect(sheet.style.transform).toBe('');
      pointer(head, 'pointerdown', 0, 30, { clientX: 30 });
      pointer(sheet, 'pointermove', 0, 60, { clientX: 50 });
      expect(sheet.style.transform).toBe('translateX(20px)');
      pointer(sheet, 'pointerup', 0, 70, { clientX: 50 });
      expect(close).toHaveBeenCalledOnce();
      expect(sheet.style.transform).toBe('translateX(100%)');
    });

    it('does not dismiss a sheet when its content suspends during snap-back', async () => {
      const close = vi.fn();
      let done: (value: string) => void = () => {};
      const loading = new Promise<string>((resolve) => {
        done = resolve;
      });
      const view = (ready: boolean) => (
        <Suspense fallback="Loading">
          <Sheet state="enter" modal label="Tools" onDismiss={close}>
            {ready ? <SheetHead heading="Tools" onClose={close} /> : loading}
          </Sheet>
        </Suspense>
      );
      const { rerender } = render(view(true));
      const head = screen.getByRole('heading');
      pointer(head, 'pointerdown', 0, 0);
      pointer(head, 'pointermove', 80, 100);
      pointer(head, 'pointercancel', 80, 110);
      await act(async () => rerender(view(false)));
      expect(screen.getByText('Loading')).toBeTruthy();
      vi.advanceTimersByTime(DUR.normal);
      await act(async () => done('Options'));
      expect(screen.getByRole('dialog', { name: 'Tools' }).textContent).toBe('Options');
      expect(close).not.toHaveBeenCalled();
    });
  });
});
