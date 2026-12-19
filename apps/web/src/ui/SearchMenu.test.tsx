import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MEDIA } from './breakpoints.ts';
import { type SearchGroup, SearchMenu } from './SearchMenu.tsx';

const ALL: SearchGroup[] = [
  {
    id: 'a',
    name: 'Common',
    options: [
      { id: 'fail', label: 'فاعل', name: 'فاعل' },
      { id: 'mubtada', label: 'مبتدأ', name: 'مبتدأ', disabled: true },
      { id: 'khabar', label: 'خبر', name: 'خبر' },
    ],
  },
  { id: 'b', name: 'More', options: [{ id: 'hal', label: 'حال', name: 'حال', current: true }] },
];

function Harness({ onPick, onBack }: { onPick: (id: string) => void; onBack?: () => void }) {
  const [q, setQ] = useState('');
  const groups = q
    ? [{ id: 'm', name: 'Matches', options: ALL.flatMap((g) => g.options).slice(2) }]
    : ALL;
  return (
    <SearchMenu
      groups={groups}
      query={q}
      onQuery={setQ}
      onPick={onPick}
      onBack={onBack}
      label="Search roles"
      placeholder="Search"
    />
  );
}

const field = () => screen.getByRole('combobox', { name: 'Search roles' });
const active = () =>
  document.getElementById(field().getAttribute('aria-activedescendant') ?? '')?.textContent;
const key = (k: string, code = k, mods: object = {}) =>
  fireEvent.keyDown(field(), { key: k, code, ...mods });

describe('SearchMenu (search first)', () => {
  it('focuses its field on open; options sit in labelled groups', () => {
    render(<Harness onPick={() => {}} />);
    expect(document.activeElement).toBe(field());
    expect(screen.getByRole('group', { name: 'Common' })).toBeTruthy();
    expect(screen.getAllByRole('option')).toHaveLength(4);
    expect(screen.getByRole('option', { name: 'حال, current' })).toBeTruthy();
  });

  it('moves a highlight with ↑ ↓, Ctrl+J/K and Ctrl+N/P, skipping disabled options', () => {
    render(<Harness onPick={() => {}} />);
    expect(active()).toBe('1فاعل');
    key('ArrowDown');
    expect(active()).toBe('3خبر');
    key('j', 'KeyJ', { ctrlKey: true });
    expect(active()).toBe('4حال');
    key('p', 'KeyP', { ctrlKey: true });
    expect(active()).toBe('3خبر');
    key('ArrowUp');
    expect(active()).toBe('1فاعل');
    // Empty field: ← is the next option (right to left).
    key('ArrowLeft');
    expect(active()).toBe('3خبر');
    expect(document.activeElement).toBe(field());
  });

  it('Enter picks the highlight; a new query starts again at the top result', () => {
    const onPick = vi.fn();
    render(<Harness onPick={onPick} />);
    key('ArrowDown');
    fireEvent.change(field(), { target: { value: 'x' } });
    expect(active()).toBe('1خبر');
    key('Enter');
    expect(onPick).toHaveBeenLastCalledWith('khabar');
  });

  it('1–9 pick the first nine options and never reach the field', () => {
    const onPick = vi.fn();
    render(<Harness onPick={onPick} />);
    const e = key('4', 'Digit4');
    expect(onPick).toHaveBeenLastCalledWith('hal');
    expect(e).toBe(false); // default prevented: no digit typed
    key('2', 'Digit2'); // disabled: nothing
    expect(onPick).toHaveBeenCalledTimes(1);
    key('1', 'Numpad1');
    expect(onPick).toHaveBeenLastCalledWith('fail');
  });

  it('does not pick twice when a digit or Enter is held down', () => {
    const onPick = vi.fn();
    render(<Harness onPick={onPick} />);
    key('1', 'Digit1');
    expect(key('1', 'Digit1', { repeat: true })).toBe(false);
    key('Enter');
    expect(key('Enter', 'Enter', { repeat: true })).toBe(false);
    expect(onPick.mock.calls).toEqual([['fail'], ['fail']]);
  });

  it('Backspace in an empty field steps back', () => {
    const onBack = vi.fn();
    render(<Harness onPick={() => {}} onBack={onBack} />);
    key('Backspace');
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('a click picks without taking focus from the field', () => {
    const onPick = vi.fn();
    render(<Harness onPick={onPick} />);
    fireEvent.click(screen.getByRole('option', { name: 'خبر' }));
    expect(onPick).toHaveBeenLastCalledWith('khabar');
    fireEvent.click(screen.getByRole('option', { name: 'مبتدأ' }));
    expect(onPick).toHaveBeenCalledTimes(1);
  });
});

// Latin-keyboard search (docs/latin-search.md): a query in Latin letters is also read as Arabic,
// and the digits 3 (ع) and 7 (ح) are letters of that scheme.
const NINE: SearchGroup[] = [
  {
    id: 'g',
    name: 'All',
    options: Array.from({ length: 9 }, (_, i) => ({
      id: `o${i + 1}`,
      label: `خ${i + 1}`,
      name: `خ${i + 1}`,
    })),
  },
];

function Typing({ onPick }: { onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  return (
    <SearchMenu
      groups={NINE}
      query={q}
      onQuery={setQ}
      onPick={onPick}
      label="Search roles"
      placeholder="Search"
    />
  );
}

const type = (value: string) => fireEvent.change(field(), { target: { value } });
const hints = () => [...document.querySelectorAll('kbd')];

describe('SearchMenu (Latin keyboard)', () => {
  it('in an empty field every digit still picks, 3 and 7 too', () => {
    const onPick = vi.fn();
    render(<Typing onPick={onPick} />);
    expect(key('3', 'Digit3')).toBe(false);
    expect(onPick).toHaveBeenLastCalledWith('o3');
    expect(key('7', 'Digit7')).toBe(false);
    expect(onPick).toHaveBeenLastCalledWith('o7');
  });

  it('once a query has begun, 3 and 7 are typed: fa3l and 7rf can be written', () => {
    const onPick = vi.fn();
    render(<Typing onPick={onPick} />);
    type('fa');
    expect(key('3', 'Digit3')).toBe(true); // not prevented: the browser types the 3
    expect(key('7', 'Digit7')).toBe(true);
    expect(key('3', 'Numpad3')).toBe(true);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('every other digit keeps picking in a field with text (type fa, then 1)', () => {
    const onPick = vi.fn();
    render(<Typing onPick={onPick} />);
    type('fa');
    for (const d of ['1', '2', '4', '5', '6', '8', '9']) {
      expect(key(d, `Digit${d}`), d).toBe(false);
      expect(onPick).toHaveBeenLastCalledWith(`o${d}`);
    }
  });

  it('shortcuts follow the key’s code, so on an Arabic layout the 3 key (٣) still picks', () => {
    const onPick = vi.fn();
    render(<Typing onPick={onPick} />);
    type('fa');
    expect(key('٣', 'Digit3')).toBe(false);
    expect(onPick).toHaveBeenLastCalledWith('o3');
  });

  it('a shifted digit is a symbol, never a pick: $ and * are letters of the scheme', () => {
    const onPick = vi.fn();
    render(<Typing onPick={onPick} />);
    expect(key('$', 'Digit4', { shiftKey: true })).toBe(true);
    expect(key('*', 'Digit8', { shiftKey: true })).toBe(true);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('the hints for 3 and 7 go while a query is typed, and keep their place', () => {
    render(<Typing onPick={() => {}} />);
    expect(hints().map((h) => h.className)).not.toContainEqual(expect.stringMatching(/digitOff/));
    type('fa');
    const off = hints()
      .filter((h) => /digitOff/.test(h.className))
      .map((h) => h.textContent);
    expect(off).toEqual(['3', '7']);
    expect(hints()).toHaveLength(9);
    type('');
    expect(hints().filter((h) => /digitOff/.test(h.className))).toHaveLength(0);
  });

  it('the field leaves case and spelling alone: the scheme tells d from D', () => {
    render(<Typing onPick={() => {}} />);
    expect(field().getAttribute('autocapitalize')).toBe('none');
    expect(field().getAttribute('autocorrect')).toBe('off');
    expect(field().getAttribute('spellcheck')).toBe('false');
  });

  describe('when nothing matches, it says how a Latin query was read', () => {
    const empty = (query: string, props: { empty?: string; groups?: SearchGroup[] } = {}) =>
      render(
        <SearchMenu
          groups={props.groups ?? []}
          query={query}
          onQuery={() => {}}
          onPick={() => {}}
          label="Search roles"
          placeholder="Search"
          empty={'empty' in props ? props.empty : 'No role matches.'}
        />,
      );

    it('shows the reading under the message', () => {
      empty('mbtda');
      expect(screen.getByText('No role matches.')).toBeTruthy();
      const read = screen.getByText(/Read as/);
      expect(read.textContent).toBe('Read as مبتدا');
      expect(read.querySelector('[lang="ar"]')?.textContent).toBe('مبتدا');
    });

    it('reads a query with digits and capitals as the scheme does', () => {
      empty('Dmyr mtSl');
      expect(screen.getByText(/Read as/).textContent).toBe('Read as ضمير متصل');
    });

    it.each([
      ['English', 'subject'],
      ['a word that reads as two letters', 'noun'],
      ['Arabic', 'مبتدأ'],
      ['nothing typed', ''],
    ])('says nothing for %s (%s)', (_what, q) => {
      empty(q);
      expect(screen.queryByText(/Read as/)).toBeNull();
    });

    it('says nothing while there are options, or when the menu has no empty message', () => {
      empty('mbtda', { groups: NINE });
      expect(screen.queryByText(/Read as/)).toBeNull();
    });

    it('says nothing in a menu that shows no empty message of its own', () => {
      empty('mbtda', { empty: undefined });
      expect(screen.queryByText(/Read as/)).toBeNull();
    });
  });
});

describe('SearchMenu input and focus', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const props = {
    groups: ALL,
    query: '',
    onQuery: vi.fn(),
    onPick: vi.fn(),
    label: 'Search roles',
    placeholder: 'Search',
  };

  it('leaves focus alone while closing and on touch focuses the dialog unless already inside', () => {
    vi.stubGlobal('matchMedia', (q: string) =>
      Object.assign(new EventTarget(), { matches: q === MEDIA.touch }),
    );
    const menu = (focusKey: string | null) => (
      <div role="dialog" tabIndex={-1}>
        <SearchMenu {...props} focusKey={focusKey} />
      </div>
    );
    const { rerender } = render(menu(null));
    expect(document.activeElement).toBe(document.body);
    rerender(menu('first'));
    expect(document.activeElement).toBe(screen.getByRole('dialog'));
    field().focus();
    rerender(menu('next'));
    expect(document.activeElement).toBe(field());
  });

  it('reserves Undo for text edits until a new word takes focus', () => {
    const onUndo = vi.fn(() => true);
    const menu = (word: string) => <SearchMenu {...props} focusKey={word} onUndo={onUndo} />;
    const { rerender } = render(menu('first'));
    const undo = () => key('z', 'KeyZ', { ctrlKey: true });
    expect(undo()).toBe(false);
    expect(onUndo).toHaveBeenCalledOnce();
    type('abc');
    type('');
    expect(undo()).toBe(true);
    expect(onUndo).toHaveBeenCalledOnce();
    rerender(menu('second'));
    expect(key('z', 'KeyZ', { metaKey: true })).toBe(false);
    expect(onUndo).toHaveBeenCalledTimes(2);
    onUndo.mockReturnValue(false);
    expect(undo()).toBe(true);
    expect(onUndo).toHaveBeenCalledTimes(3);
  });

  it('moves on pointer hover without stealing focus, skipping disabled options', () => {
    render(<SearchMenu {...props} />);
    const next = screen.getByRole('option', { name: 'خبر' });
    fireEvent.pointerMove(next);
    expect(active()).toBe('3خبر');
    fireEvent.pointerMove(screen.getByRole('option', { name: 'مبتدأ' }));
    expect(active()).toBe('3خبر');
    expect(fireEvent.mouseDown(next)).toBe(false);
    expect(document.activeElement).toBe(field());
  });

  it('moves left-to-right in a list and lets the caller take priority over Enter but not Alt keys', () => {
    const onKey = vi.fn((e) => e.key === 'Enter');
    const onPick = vi.fn();
    render(<SearchMenu {...props} dir="ltr" layout="list" onKey={onKey} onPick={onPick} />);
    expect(key('Enter', 'Enter', { altKey: true })).toBe(true);
    expect(onKey).not.toHaveBeenCalled();
    key('ArrowRight');
    expect(active()).toBe('3خبر');
    key('ArrowLeft');
    expect(active()).toBe('1فاعل');
    expect(key('Enter')).toBe(false);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('omits empty groups and cannot pick or advance when everything is disabled', () => {
    const onPick = vi.fn();
    render(
      <SearchMenu
        {...props}
        onPick={onPick}
        groups={[
          { id: 'a', name: 'Empty', options: [] },
          { id: 'b', name: 'More', options: [{ id: 'role', label: 'Role', disabled: true }] },
        ]}
      />,
    );
    expect(screen.queryByRole('group', { name: 'Empty' })).toBeNull();
    key('ArrowDown');
    expect(
      screen.getByRole('option', { name: 'Role', selected: true }).getAttribute('aria-disabled'),
    ).toBe('true');
    key('Enter');
    expect(onPick).not.toHaveBeenCalled();
  });
});
