import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { examples } from '../app/examples.ts';
import { MEDIA } from '../ui/breakpoints.ts';
import { ActionBar } from './ActionBar.tsx';
import { passOn, resetPass, togglePass } from './sarf/passRuntime.ts';
import { loadDoc, useDoc, useUi } from './store.ts';
import { Toolbar, type ToolbarProps } from './Toolbar.tsx';

vi.mock('../library/books.ts', () => ({ useBooks: () => ({}) }));

const tools = () => ({
  tool: 'select' as const,
  relating: false,
  onTool: vi.fn(),
  canUndo: true,
  canRedo: false,
  onUndo: vi.fn(),
  onRedo: vi.fn(),
});

const toolbar = (): ToolbarProps => ({
  ...tools(),
  place: { label: 'Qisas 1.4', line: 'Sentence 2 of 17', index: 2, size: 17 },
  book: { slug: 'qisas', position: 2 },
  prevHref: '/books/qisas/1',
  nextHref: '/books/qisas/3',
  complete: false,
  hasSelectedWord: false,
  onRole: vi.fn(),
  notesOpen: false,
  notesEnabled: false,
  onNotes: vi.fn(),
  inspectorOpen: false,
  inspectorEnabled: false,
  onInspector: vi.fn(),
  formsOn: false,
  onForms: vi.fn(),
});

const button = (name: string) => screen.getByRole('button', { name });
const pressed = (name: string) => button(name).getAttribute('aria-pressed');

function reduceMotion() {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: query === MEDIA.reducedMotion }),
  );
}

function Path() {
  return <output>{useLocation().pathname}</output>;
}

afterEach(() => {
  resetPass();
  useDoc.setState(useDoc.getInitialState());
  useUi.getState().reset();
  vi.unstubAllGlobals();
});

describe('Toolbar', () => {
  it('keeps Split and Group beside the history controls and marks a waiting tool', () => {
    const props = toolbar();
    const { rerender } = render(<Toolbar {...props} />, { wrapper: MemoryRouter });
    expect(pressed('Split')).toBe('false');
    expect(button('Split').getAttribute('aria-keyshortcuts')).toBe('S');
    expect(button('Group').title).toBe('Group (v … g)');
    expect(button('Group').hasAttribute('aria-keyshortcuts')).toBe(false);
    fireEvent.click(button('Split'));
    expect(props.onTool).toHaveBeenCalledWith('split');
    rerender(<Toolbar {...props} tool="split" />);
    expect(pressed('Split')).toBe('true');
    expect(button('More actions').hasAttribute('data-active-tool')).toBe(false);
    fireEvent.click(button('Undo'));
    fireEvent.click(button('Redo'));
    expect(props.onUndo).toHaveBeenCalledOnce();
    expect(props.onRedo).not.toHaveBeenCalled();
  });

  it('replaces a diagram menu with More and returns focus on Escape or a second click', () => {
    render(<Toolbar {...toolbar()} />, { wrapper: MemoryRouter });
    useUi.getState().openPopover({ kind: 'preset' });
    const more = button('More actions');
    fireEvent.click(more);
    expect(useUi.getState().popover).toBeNull();
    const panel = screen.getByRole('dialog', { name: 'More actions' });
    expect(document.activeElement).toBe(button('Relate'));
    expect(screen.getByRole('link', { name: 'Vocab banks' }).getAttribute('href')).toBe(
      '/vocab/isms',
    );
    fireEvent.keyDown(panel, { key: 'Escape' });
    expect(panel.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(more);
    fireEvent.click(more);
    fireEvent.pointerDown(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(more);
  });

  it('marks an active tool or relation source in More and lets the learner cancel it', () => {
    reduceMotion();
    const props = toolbar();
    const { rerender } = render(<Toolbar {...props} />, { wrapper: MemoryRouter });
    const more = button('More actions');
    fireEvent.click(more);
    expect(screen.queryByRole('button', { name: 'Cancel tool' })).toBeNull();
    expect(pressed('Relate')).toBe('false');
    expect(button('Add an implied word').getAttribute('aria-keyshortcuts')).toBe('O');
    fireEvent.click(button('Erase'));
    expect(props.onTool).toHaveBeenCalledWith('erase');
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<Toolbar {...props} tool="erase" />);
    expect(more.hasAttribute('data-active-tool')).toBe(true);
    fireEvent.click(more);
    expect(pressed('Erase')).toBe('true');
    fireEvent.click(button('Relate'));
    expect(props.onTool).toHaveBeenLastCalledWith('relate');
    rerender(<Toolbar {...props} relating />);
    expect(more.hasAttribute('data-active-tool')).toBe(true);
    fireEvent.click(more);
    expect(pressed('Relate')).toBe('true');
    fireEvent.click(button('Cancel tool'));
    expect(props.onTool).toHaveBeenLastCalledWith('select');
    expect(document.activeElement).toBe(more);
    rerender(<Toolbar {...props} />);
    expect(more.hasAttribute('data-active-tool')).toBe(false);
  });

  it('offers Edit role for the selected word, but Notes only once it has a type', () => {
    reduceMotion();
    const props = toolbar();
    const { rerender } = render(<Toolbar {...props} />, { wrapper: MemoryRouter });
    const more = button('More actions');
    fireEvent.click(more);
    for (const name of ['Edit role', 'Notes', 'Inspector']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    rerender(<Toolbar {...props} hasSelectedWord inspectorEnabled />);
    expect(screen.queryByRole('button', { name: 'Notes' })).toBeNull();
    expect(pressed('Inspector')).toBe('false');
    fireEvent.click(button('Edit role'));
    expect(props.onRole).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(more);
    rerender(<Toolbar {...props} hasSelectedWord inspectorEnabled notesEnabled />);
    fireEvent.click(more);
    expect(pressed('Notes')).toBe('false');
    fireEvent.click(button('Inspector'));
    expect(props.onInspector).toHaveBeenCalledOnce();
    rerender(<Toolbar {...props} hasSelectedWord inspectorEnabled inspectorOpen notesEnabled />);
    fireEvent.click(more);
    expect(pressed('Inspector')).toBe('true');
    fireEvent.click(button('Notes'));
    expect(props.onNotes).toHaveBeenCalledOnce();
    rerender(<Toolbar {...props} hasSelectedWord inspectorEnabled notesEnabled notesOpen />);
    fireEvent.click(more);
    expect(pressed('Notes')).toBe('true');
  });

  it('keeps Word forms running when reopening More until toggled off', () => {
    reduceMotion();
    if (!examples.ex01) throw new Error('Missing example 1');
    loadDoc(null, examples.ex01);
    const props = { ...toolbar(), onForms: togglePass };
    const { rerender } = render(<Toolbar {...props} />, { wrapper: MemoryRouter });
    const more = button('More actions');
    fireEvent.click(more);
    expect(pressed('Word forms')).toBe('false');
    fireEvent.click(button('Word forms'));
    expect(passOn()).toBe(true);
    rerender(<Toolbar {...props} formsOn />);
    expect(more.hasAttribute('data-active-tool')).toBe(true);
    fireEvent.click(more);
    expect(passOn()).toBe(true);
    expect(pressed('Word forms')).toBe('true');
    fireEvent.click(button('Word forms'));
    expect(passOn()).toBe(false);
  });

  it('keeps the title in previews without offering Contents or sentence navigation', () => {
    render(<Toolbar {...toolbar()} book={null} prevHref={null} nextHref={null} />, {
      wrapper: MemoryRouter,
    });
    expect(screen.getByText('Qisas 1.4')).toBeTruthy();
    expect(screen.getByText('2/17')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Contents/ })).toBeNull();
    expect(button('Next sentence').hasAttribute('disabled')).toBe(true);
    expect(button('Previous sentence').hasAttribute('disabled')).toBe(true);
  });

  it('toggles Contents from the book title', async () => {
    render(<Toolbar {...toolbar()} />, { wrapper: MemoryRouter });
    const title = button('Contents: Qisas 1.4, Sentence 2 of 17');
    fireEvent.click(title);
    const panel = await screen.findByRole('dialog', { name: 'Contents' });
    expect(title.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(title);
    expect(title.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hasAttribute('inert')).toBe(true);
  });

  it('follows plain sentence clicks but leaves modified clicks to the browser', async () => {
    reduceMotion();
    render(
      <MemoryRouter initialEntries={['/books/qisas/2']}>
        <Toolbar {...toolbar()} complete />
        <Path />
      </MemoryRouter>,
    );
    const prev = screen.getByRole('link', { name: 'Previous sentence' });
    const next = screen.getByRole('link', { name: 'Next sentence' });
    expect(prev.getAttribute('aria-keyshortcuts')).toBe('[');
    expect(next.getAttribute('aria-keyshortcuts')).toBe(']');
    // Catch the browser's default navigation after React has handled the click.
    const browser = vi.fn((event: MouseEvent) => {
      const handled = event.defaultPrevented;
      event.preventDefault();
      return handled;
    });
    document.addEventListener('click', browser, { once: true });
    fireEvent.click(prev, { ctrlKey: true });
    expect(browser).toHaveReturnedWith(false);
    expect(screen.getByRole('status').textContent).toBe('/books/qisas/2');
    fireEvent.click(next);
    expect(await screen.findByText('/books/qisas/3')).toBeTruthy();
  });
});

describe('ActionBar', () => {
  it('omits Select and keeps Group or Relate pressed through a multi-tap action', () => {
    const props = { ...tools(), hidden: false, rail: false, picking: false };
    const { rerender } = render(<ActionBar {...props} />);
    expect(screen.queryByRole('button', { name: 'Select' })).toBeNull();
    expect(button('Group').hasAttribute('aria-keyshortcuts')).toBe(false);
    expect(button('Relate').getAttribute('aria-keyshortcuts')).toBe('A');
    fireEvent.click(button('Group'));
    expect(props.onTool).toHaveBeenCalledWith('group');
    rerender(<ActionBar {...props} tool="group" />);
    expect(pressed('Group')).toBe('true');
    rerender(<ActionBar {...props} picking />);
    expect(pressed('Group')).toBe('true');
    rerender(<ActionBar {...props} relating />);
    expect(pressed('Group')).toBe('false');
    expect(pressed('Relate')).toBe('true');
    rerender(<ActionBar {...props} tool="erase" />);
    expect(pressed('Erase')).toBe('true');
    expect(pressed('Relate')).toBe('false');
  });

  it('makes the bar inert under a menu but leaves the side rail usable', () => {
    const props = { ...tools(), hidden: true, rail: false, picking: false };
    const { rerender } = render(<ActionBar {...props} />);
    const bar = screen.getByRole('toolbar', { name: 'Analysis tools' });
    expect(bar.getAttribute('aria-orientation')).toBe('horizontal');
    expect(bar.hasAttribute('inert')).toBe(true);
    rerender(<ActionBar {...props} rail canUndo={false} canRedo />);
    expect(bar.getAttribute('aria-orientation')).toBe('vertical');
    expect(bar.hasAttribute('inert')).toBe(false);
    fireEvent.click(button('Undo'));
    fireEvent.click(button('Redo'));
    expect(props.onUndo).not.toHaveBeenCalled();
    expect(props.onRedo).toHaveBeenCalledOnce();
  });
});
