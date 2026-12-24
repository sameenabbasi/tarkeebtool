import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MEDIA } from '../ui/breakpoints.ts';
import type { MoreMenuProps } from './MoreMenu.tsx';
import { useUi } from './store.ts';
import { AppBar } from './Toolbar.tsx';

vi.mock('../library/books.ts', () => ({ useBooks: () => ({}) }));
vi.mock('../app/auth.ts', () => ({ useAccount: () => ({ account: null }) }));

const menu = (): MoreMenuProps => ({
  notes: { enabled: true, open: false, why: '', onToggle: vi.fn() },
  inspector: { enabled: true, open: false, advisories: 0, onToggle: vi.fn() },
  relations: { count: 2, shown: false, onToggle: vi.fn() },
  readings: { list: [], current: null },
  onReading: vi.fn(),
  onExport: vi.fn(async () => {}),
  onMessage: vi.fn(),
  onForms: vi.fn(),
});

function appBar(more: MoreMenuProps, reduced = true) {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches:
        query === MEDIA.compact ||
        query === MEDIA.touch ||
        (reduced && query === MEDIA.reducedMotion),
    }),
  );
  const bar = (props: MoreMenuProps) => (
    <AppBar
      place={{ label: 'Qisas 1.4', line: 'Sentence 2 of 17', index: 2, size: 17 }}
      book={{ slug: 'qisas', position: 2 }}
      prevHref="/books/qisas/1"
      nextHref="/books/qisas/3"
      complete={false}
      more={props}
    />
  );
  const { rerender } = render(bar(more), { wrapper: MemoryRouter });
  return (props: MoreMenuProps) => rerender(bar(props));
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));

afterEach(() => {
  useUi.getState().reset();
  vi.unstubAllGlobals();
});

describe('AppBar', () => {
  it('dismisses a diagram menu for Contents and returns focus to the title on close', () => {
    appBar(menu(), false);
    expect(screen.getByRole('link', { name: 'Previous sentence' }).getAttribute('href')).toBe(
      '/books/qisas/1',
    );
    const title = button('Contents: Qisas 1.4, Sentence 2 of 17');
    expect(title.textContent).toContain('Sentence 2 of 17');
    expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Library' })).toBeNull();
    useUi.getState().openPopover({ kind: 'preset' });
    fireEvent.click(title);
    expect(useUi.getState().popover).toBeNull();
    expect(title.getAttribute('aria-expanded')).toBe('true');
    const panel = screen.getByRole('dialog', { name: 'Contents' });
    click('Close');
    expect(document.activeElement).toBe(title);
    expect(panel.hasAttribute('inert')).toBe(true);
    expect(title.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('MoreMenu', () => {
  it('focuses the first enabled row, explains unavailable actions and hides Reading without alternatives', () => {
    const props = menu();
    props.notes.enabled = false;
    props.notes.why = 'Give the part a type first';
    props.inspector.enabled = false;
    props.relations.count = 0;
    appBar(props, false);
    useUi.getState().openPopover({ kind: 'preset' });
    click('More');
    expect(useUi.getState().popover).toBeNull();
    expect(document.activeElement).toBe(button(/^Word forms/));
    for (const name of [
      /^Notes.*Give the part a type first/,
      /^Inspector.*Tap a word or a group first/,
      /^Relations.*none yet/,
    ]) {
      expect(button(name).hasAttribute('disabled')).toBe(true);
    }
    expect(button(/^Relations/).hasAttribute('aria-pressed')).toBe(false);
    expect(screen.queryByRole('button', { name: /^Reading/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Library' }).getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: 'Vocab bank' }).getAttribute('href')).toBe(
      '/vocab/isms',
    );
    click('More');
    expect(screen.getByRole('dialog', { name: 'More' }).hasAttribute('inert')).toBe(true);
  });

  it('reports open panels, advisories and visible arcs, then closes after each action', () => {
    const props = menu();
    props.notes.open = true;
    props.inspector.advisories = 1;
    props.relations.shown = true;
    const update = appBar(props);
    const trigger = button('More');
    fireEvent.click(trigger);
    expect(document.activeElement).toBe(button(/^Notes.*the word under the cursor/));
    expect(button(/^Notes/).getAttribute('aria-pressed')).toBe('true');
    expect(button(/^Inspector/).textContent).toContain('1 note on fit');
    expect(button(/^Relations.*arcs on · 2/).getAttribute('aria-pressed')).toBe('true');
    click(/^Notes/);
    expect(props.notes.onToggle).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(trigger);
    update({
      ...props,
      inspector: { ...props.inspector, advisories: 2 },
      relations: { ...props.relations, shown: false },
    });
    fireEvent.click(trigger);
    expect(button(/^Relations.*arcs off · 2/).getAttribute('aria-pressed')).toBe('false');
    click(/^Inspector.*2 notes on fit/);
    expect(props.inspector.onToggle).toHaveBeenCalledOnce();
    fireEvent.click(trigger);
    click(/^Relations/);
    expect(props.relations.onToggle).toHaveBeenCalledOnce();
    fireEvent.click(trigger);
    click(/^Word forms/);
    expect(props.onForms).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('moves between a named reading and custom choices, applying each immediately', () => {
    const props = menu();
    props.readings = { list: [{ id: 'r1', label: 'First reading' }], current: null };
    const update = appBar(props);
    click('More');
    click(/^Reading.*Custom choices/);
    expect(screen.getByRole('radio', { checked: true }).textContent).toBe('Custom choices');
    fireEvent.click(screen.getByRole('radio', { name: 'First reading' }));
    expect(props.onReading).toHaveBeenCalledWith('r1');
    expect(screen.queryByRole('dialog')).toBeNull();
    update({ ...props, readings: { ...props.readings, current: 'r1' } });
    click('More');
    click(/^Reading.*First reading/);
    expect(screen.getByRole('radio', { checked: true }).textContent).toBe('First reading');
    fireEvent.click(screen.getByRole('radio', { name: 'Custom choices' }));
    expect(props.onReading).toHaveBeenLastCalledWith(null);
    expect(document.activeElement).toBe(button('More'));
  });

  it('shows settings without a duplicate heading, returns focus on Back, and opens help separately', () => {
    appBar(menu());
    click('More');
    click(/^Settings.*generated text, suggestions, account/);
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Suggestions' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Generated text', checked: false })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Settings' })).toBeNull();
    click('Back to the menu');
    expect(document.activeElement).toBe(button(/^Settings/));
    click(/^How it works/);
    expect(screen.queryByRole('dialog', { name: 'More' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'How Tarkeeb works' })).toBeTruthy();
    click('Close');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button('More'));
  });

  it('closes before export settles and reports only clipboard success or failures', async () => {
    const props = menu();
    let finishCopy!: () => void;
    const pending = new Promise<void>((resolve) => {
      finishCopy = resolve;
    });
    vi.mocked(props.onExport)
      .mockReturnValueOnce(pending)
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('No permission'));
    appBar(props);
    const choose = (name: RegExp) => {
      click('More');
      click(/^Export/);
      click(name);
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(button('More'));
    };
    choose(/^Copy text/);
    expect(props.onExport).toHaveBeenCalledWith('copy');
    expect(props.onMessage).not.toHaveBeenCalled();
    finishCopy();
    await pending;
    expect(props.onMessage).toHaveBeenCalledWith('Copied the text.');
    choose(/^Diagram, light/);
    await Promise.resolve();
    expect(props.onExport).toHaveBeenLastCalledWith('svg');
    expect(props.onMessage).toHaveBeenCalledOnce();
    choose(/^Analysis/);
    await Promise.resolve();
    expect(props.onExport).toHaveBeenLastCalledWith('json');
    expect(props.onMessage).toHaveBeenLastCalledWith('Export failed: No permission');
  });
});
