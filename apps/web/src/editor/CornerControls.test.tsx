import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signOut } from '../app/auth.ts';
import { useSettings } from '../app/settings.ts';
import { MEDIA } from '../ui/breakpoints.ts';
import { CornerControls } from './CornerControls.tsx';
import { InfoModal } from './InfoModal.tsx';
import { KeySheet } from './KeySheet.tsx';

vi.mock('../app/auth.ts', () => ({
  useAccount: () => ({ account: { username: 'learner' } }),
  signOut: vi.fn(),
}));

function media(...matches: string[]) {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: matches.includes(query) }),
  );
}

// jsdom doesn't open native dialogs.
beforeEach(() => {
  if (typeof HTMLDialogElement.prototype.showModal === 'function') return;
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = true;
    },
  });
  return () => {
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
  useSettings.setState(useSettings.getInitialState());
  localStorage.removeItem('tarkeeb.suggestions');
});

const button = (name: string) => screen.getByRole('button', { name });
const region = (name: string) => screen.getByRole('region', { name });

describe('CornerControls', () => {
  it('opens the settings, switches suggestions, and offers terms and account actions', () => {
    media(MEDIA.reducedMotion);
    render(<CornerControls />, { wrapper: MemoryRouter });
    expect(screen.getByRole('link', { name: 'Library' }).getAttribute('href')).toBe('/');
    const gear = button('Settings');
    fireEvent.click(gear);
    const panel = screen.getByRole('dialog', { name: 'Settings' });
    expect(within(panel).getByRole('heading', { name: 'Settings' })).toBeTruthy();
    const toggle = within(panel).getByRole('switch', { name: 'Suggestions', checked: false });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(localStorage.getItem('tarkeeb.suggestions')).toBe('true');
    expect(within(panel).getByRole('link', { name: 'Open' }).getAttribute('href')).toBe('/terms');
    expect(within(panel).getByText('learner')).toBeTruthy();
    fireEvent.click(button('Sign out'));
    expect(signOut).toHaveBeenCalledOnce();
    // A pointerdown on the gear must not dismiss the panel before its click can toggle it.
    fireEvent.pointerDown(gear);
    expect(gear.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(gear);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('hides the corner on narrow screens and restores focus when Settings closes', () => {
    const { rerender } = render(<CornerControls />, { wrapper: MemoryRouter });
    fireEvent.click(button('Settings'));
    media(MEDIA.compact);
    rerender(<CornerControls />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    media();
    rerender(<CornerControls />);
    const settings = screen.getByRole('dialog', { name: 'Settings' });
    fireEvent.keyDown(settings, { key: 'Escape' });
    expect(settings.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(button('Settings'));
  });
});

describe('InfoModal and KeySheet', () => {
  it('opens compact mouse and keyboard help with the bilingual colour key from the corner', () => {
    media(MEDIA.reducedMotion);
    render(<CornerControls />, { wrapper: MemoryRouter });
    fireEvent.click(button('How Tarkeeb works'));
    expect(region('Steps').textContent).toContain('Click a dashed word');
    expect(region('Keys').textContent).toContain('Next node in reading order');
    expect(region('Keys').textContent).not.toContain('Parts, then groups bottom-up');
    expect(screen.queryByRole('region', { name: 'Taps' })).toBeNull();
    const colours = within(region('Colours'));
    expect(colours.getByText('منصوب').closest('li')?.textContent).toContain('accusative');
    expect(colours.getByText('تابع').closest('li')?.textContent).toContain(
      "takes its head's colour",
    );
    fireEvent.click(button('Close'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('explains when each shortcut works on the full keyboard sheet', () => {
    const close = vi.fn();
    render(<KeySheet onClose={close} />);
    expect(screen.getByRole('dialog', { name: 'Keys' })).toBeTruthy();
    const move = within(region('Move'));
    expect(move.getByText('w')).toBeTruthy();
    expect(move.getByText('Next node in reading order').textContent).toContain(
      'Parts, then groups bottom-up',
    );
    fireEvent.click(button('Close'));
    expect(close).toHaveBeenCalledOnce();
  });

  it('leads with taps on tablets without teaching phone-only gestures', () => {
    media(MEDIA.touch);
    render(<InfoModal onClose={vi.fn()} />);
    expect(region('Steps').textContent).toContain('Tap a dashed word');
    expect(region('Steps').querySelector('kbd')).toBeNull();
    const taps = region('Taps');
    expect(taps.textContent).toContain('Press and hold a word, drag');
    expect(taps.textContent).not.toContain('The magnifier');
    const keyboard = region('With a keyboard');
    expect(taps.compareDocumentPosition(keyboard)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(within(keyboard).getByText('Ctrl+Z')).toBeTruthy();
  });

  it('adds the magnifier and sheet dismissal to the phone key sheet before the keys', () => {
    media(MEDIA.touch, MEDIA.compact);
    render(<KeySheet onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Taps and keys' })).toBeTruthy();
    const taps = region('Taps');
    expect(taps.textContent).toContain('The magnifier');
    expect(taps.textContent).toContain('Close a sheet.');
    const keyboard = region('With a keyboard');
    expect(taps.compareDocumentPosition(keyboard)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(keyboard.textContent).toContain('Parts, then groups bottom-up');
  });
});
