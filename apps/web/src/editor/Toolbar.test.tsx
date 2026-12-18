import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MEDIA } from '../ui/breakpoints.ts';
import { ActionBar } from './ActionBar.tsx';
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
  place: { label: 'Qisas 1.4', line: 'Sentence 2 of 17' },
  book: { slug: 'qisas', position: 2 },
  prevHref: '/books/qisas/1',
  nextHref: '/books/qisas/3',
  complete: false,
  selectedType: null,
  onType: vi.fn(),
  roleOpen: false,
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

function Path() {
  return <output>{useLocation().pathname}</output>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Toolbar', () => {
  it('offers one-shot tools and shows both a waiting tool and a marked relation source', () => {
    const props = toolbar();
    const { rerender } = render(<Toolbar {...props} />, { wrapper: MemoryRouter });
    expect(pressed('Select')).toBe('true');
    expect(pressed('Relate')).toBe('false');
    expect(button('Split').getAttribute('aria-keyshortcuts')).toBe('S');
    expect(button('Group').title).toBe('Group (v … g)');
    expect(button('Group').hasAttribute('aria-keyshortcuts')).toBe(false);
    fireEvent.click(button('Split'));
    expect(props.onTool).toHaveBeenCalledWith('split');
    rerender(<Toolbar {...props} tool="split" />);
    expect(pressed('Split')).toBe('true');
    expect(pressed('Select')).toBe('false');
    rerender(<Toolbar {...props} relating />);
    expect(pressed('Relate')).toBe('true');
    fireEvent.click(button('Undo'));
    fireEvent.click(button('Redo'));
    expect(props.onUndo).toHaveBeenCalledOnce();
    expect(props.onRedo).not.toHaveBeenCalled();
  });

  it('enables labelling on selection, but Notes only once the word has a type', () => {
    const props = toolbar();
    const { rerender } = render(<Toolbar {...props} />, { wrapper: MemoryRouter });
    for (const name of ['اسم', 'فعل', 'حرف', 'Role', 'Notes', 'Inspector']) {
      expect(button(name).hasAttribute('disabled')).toBe(true);
    }
    rerender(<Toolbar {...props} selectedType={undefined} inspectorEnabled />);
    expect(button('Notes').title).toBe('Give the part a type first');
    fireEvent.click(button('Notes'));
    expect(props.onNotes).not.toHaveBeenCalled();
    fireEvent.click(button('فعل'));
    expect(props.onType).toHaveBeenCalledWith('fiil');
    rerender(<Toolbar {...props} selectedType="fiil" notesEnabled inspectorEnabled formsOn />);
    expect(pressed('فعل')).toBe('true');
    expect(pressed('اسم')).toBe('false');
    expect(pressed('Word forms')).toBe('true');
    fireEvent.click(button('Role'));
    fireEvent.click(button('Inspector'));
    fireEvent.click(button('Notes'));
    fireEvent.click(button('Word forms'));
    expect(props.onRole).toHaveBeenCalledOnce();
    expect(props.onInspector).toHaveBeenCalledOnce();
    expect(props.onNotes).toHaveBeenCalledOnce();
    expect(props.onForms).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: 'Vocab' }).getAttribute('href')).toBe('/vocab/isms');
  });

  it('keeps the title in previews without offering Contents or sentence navigation', () => {
    render(<Toolbar {...toolbar()} book={null} prevHref={null} nextHref={null} />, {
      wrapper: MemoryRouter,
    });
    expect(screen.getByText('Sentence 2 of 17')).toBeTruthy();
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
    vi.stubGlobal('matchMedia', (query: string) =>
      Object.assign(new EventTarget(), { matches: query === MEDIA.reducedMotion }),
    );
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
