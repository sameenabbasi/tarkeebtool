import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signOut } from '../app/auth.ts';
import { useSettings } from '../app/settings.ts';
import { MEDIA } from '../ui/breakpoints.ts';
import { InfoModal } from './InfoModal.tsx';
import { KeySheet } from './KeySheet.tsx';
import { Toolbar } from './Toolbar.tsx';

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
  localStorage.removeItem('tarkeeb.generated-text');
  localStorage.removeItem('tarkeeb.group-colours');
  localStorage.removeItem('tarkeeb.transliteration');
});

const button = (name: string) => screen.getByRole('button', { name });
const region = (name: string) => screen.getByRole('region', { name });

function previewToolbar() {
  render(
    <Toolbar
      place={{ label: 'Practice', line: 'Sentence 1 of 1', index: 1, size: 1 }}
      book={null}
      prevHref={null}
      nextHref={null}
      complete={false}
      tool="select"
      onTool={vi.fn()}
      canUndo={false}
      canRedo={false}
      onUndo={vi.fn()}
      onRedo={vi.fn()}
      hasSelectedWord={false}
      onRole={vi.fn()}
      notesEnabled={false}
      notesOpen={false}
      onNotes={vi.fn()}
      inspectorEnabled={false}
      inspectorOpen={false}
      onInspector={vi.fn()}
      formsOn={false}
      onForms={vi.fn()}
    />,
    { wrapper: MemoryRouter },
  );
}

describe('SettingsPanel', () => {
  it('keeps independent browser preferences and offers terms and account actions', () => {
    media(MEDIA.reducedMotion);
    previewToolbar();
    expect(screen.getByRole('link', { name: 'Library' }).getAttribute('href')).toBe('/');
    const gear = button('Settings');
    fireEvent.click(gear);
    const panel = screen.getByRole('dialog', { name: 'Settings' });
    expect(within(panel).getByRole('heading', { name: 'Settings' })).toBeTruthy();
    const toggle = within(panel).getByRole('switch', { name: 'Suggestions', checked: false });
    const generated = within(panel).getByRole('switch', { name: 'Generated text', checked: false });
    fireEvent.click(generated);
    expect(generated.getAttribute('aria-checked')).toBe('true');
    expect(localStorage.getItem('tarkeeb.generated-text')).toBe('true');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(localStorage.getItem('tarkeeb.suggestions')).toBe('true');
    expect(generated.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(generated);
    expect(localStorage.getItem('tarkeeb.generated-text')).toBe('false');
    expect(toggle.getAttribute('aria-checked')).toBe('true');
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

  it('turns colour by construction and transliteration on and off, both off at first', () => {
    previewToolbar();
    fireEvent.click(button('Settings'));
    for (const [name, key] of [
      ['Colour by construction', 'tarkeeb.group-colours'],
      ['Transliteration', 'tarkeeb.transliteration'],
    ] as const) {
      const toggle = screen.getByRole('switch', { name });
      expect(toggle.getAttribute('aria-checked')).toBe('false');
      fireEvent.click(toggle);
      expect(localStorage.getItem(key)).toBe('true');
      expect(toggle.getAttribute('aria-checked')).toBe('true');
    }
  });

  it('offers light, dark and the device’s theme', () => {
    previewToolbar();
    fireEvent.click(button('Settings'));
    const theme = within(screen.getByRole('group', { name: 'Theme' }));
    expect(theme.getByRole('button', { name: 'Light', pressed: true })).toBeTruthy();
    fireEvent.click(theme.getByRole('button', { name: 'Dark' }));
    expect(theme.getByRole('button', { name: 'Dark', pressed: true })).toBeTruthy();
    expect(localStorage.getItem('tarkeeb.theme')).toBe('dark');
    fireEvent.click(theme.getByRole('button', { name: 'Match device' }));
    expect(localStorage.getItem('tarkeeb.theme')).toBe('system');
    fireEvent.click(theme.getByRole('button', { name: 'Light' }));
  });

  it('returns focus to the gear when Escape closes Settings', () => {
    previewToolbar();
    fireEvent.click(button('Settings'));
    expect(document.activeElement).toBe(screen.getByRole('switch', { name: 'Suggestions' }));
    const settings = screen.getByRole('dialog', { name: 'Settings' });
    fireEvent.keyDown(settings, { key: 'Escape' });
    expect(settings.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(button('Settings'));
  });
});

describe('InfoModal and KeySheet', () => {
  it('opens compact mouse and keyboard help with the bilingual colour key from More', () => {
    media(MEDIA.reducedMotion);
    previewToolbar();
    const more = button('More actions');
    fireEvent.click(more);
    fireEvent.click(button('How Tarkeeb works'));
    expect(screen.queryByRole('dialog', { name: 'More actions' })).toBeNull();
    expect(region('Steps').textContent).toContain('Open a word with a click or Enter');
    expect(region('Steps').textContent).toContain('Choose اسم, فعل or حرف');
    expect(region('Steps').textContent).toContain('Turn on Generated text in Settings');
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
    expect(document.activeElement).toBe(more);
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
    expect(region('Steps').textContent).toContain('Tap a word and choose اسم, فعل or حرف');
    expect(region('Steps').textContent).toContain('tap Skip to move on');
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
