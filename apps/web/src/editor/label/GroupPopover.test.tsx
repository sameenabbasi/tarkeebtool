import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as core from '@tarkeeb/core';
import { makeView, newDoc, partsInOrder, setRoleOp } from '@tarkeeb/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MEDIA } from '../../ui/breakpoints.ts';
import { SheetSlot } from '../../ui/Sheet.tsx';
import { currentView, loadDoc, useDoc, useUi, useView } from '../store.ts';
import { cancelGroupAdvance } from '../vimRuntime.ts';
import { GroupPopover } from './GroupPopover.tsx';

const doc = newDoc('ذهب زيد');
const [verb, subject] = partsInOrder(makeView(doc)) as [core.Part, core.Part];
const sentence = verb.parentId as string;
const root = doc.roots[0] as string;

beforeEach(() => loadDoc(null, doc));
afterEach(() => {
  cancelGroupAdvance();
  useUi.setState(useUi.getInitialState());
  useDoc.setState(useDoc.getInitialState());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Menu() {
  const view = useView();
  const menu = useUi((s) => s.popover);
  return view && menu?.kind === 'groupLabel' ? <GroupPopover view={view} {...menu} /> : null;
}

function open(id = sentence) {
  useUi.getState().openPopover({ kind: 'groupLabel', id, step: 'construction', query: '' });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <SheetSlot state="enter" />
        <Menu />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const search = (value: string) =>
  fireEvent.change(screen.getByRole('combobox'), { target: { value } });
const option = (name: string | RegExp) => screen.getByRole('option', { name });

it('searches beyond fitting constructions, then records the construction and role as separate edits', () => {
  useDoc.getState().apply(setRoleOp(makeView(doc), verb.id, 'role/fiil'));
  open();
  expect(
    screen.getByRole('dialog', { name: 'Choose the construction of the group ذهب زيد' }),
  ).toBeTruthy();
  expect(option('جملة فعلية').title).toBe('verbal sentence');
  expect(screen.queryByRole('option', { name: 'جملة اسمية' })).toBeNull();
  search('nominal sentence');
  expect(option('جملة اسمية').title).toContain('required part(s) still missing');
  search('verbal sentence');
  fireEvent.click(option('جملة فعلية'));
  expect(currentView()?.doc.nodes[sentence]).toMatchObject({ construction: 'cx/jumla_fiiliyya' });
  expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Search all roles' }));
  search('opening clause');
  fireEvent.click(option(/^جملة ابتدائية/));
  expect(currentView()?.parentOf.get(sentence)?.child.role).toBe('role/jumla_ibtidaiyya');
  expect(useUi.getState().popover).toBeNull();
  expect(useUi.getState().lastEdit).toMatchObject({
    kind: 'group',
    construction: 'cx/jumla_fiiliyya',
    role: 'role/jumla_ibtidaiyya',
  });
  useDoc.getState().undo();
  expect(currentView()?.parentOf.get(sentence)?.child.role).toBeNull();
  expect(currentView()?.doc.nodes[sentence]).toMatchObject({ construction: 'cx/jumla_fiiliyya' });
});

it('keeps Untyped group available for unmatched searches and both ways back reset the search', () => {
  open();
  expect(screen.getByRole('group', { name: /clause/ })).toBeTruthy();
  expect(screen.getByRole('group', { name: /phrase/ })).toBeTruthy();
  search('غيرموجودأبدا');
  expect(screen.getAllByRole('option')).toEqual([option('Untyped group, current')]);
  fireEvent.click(option('Untyped group, current'));
  expect(useDoc.getState().past).toHaveLength(0);
  search('subject');
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('combobox', { name: 'Search all constructions' })).toHaveProperty(
    'value',
    '',
  );
  fireEvent.click(option('جملة فعلية'));
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Backspace' });
  expect(option('جملة فعلية, current')).toBeTruthy();
  fireEvent.click(option('Untyped group'));
  expect(currentView()?.doc.nodes[sentence]).toMatchObject({ construction: null });
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(useUi.getState().popover).toBeNull();
});

it('uses bilingual rows in the phone sheet, which stays open on outside presses', () => {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: query === MEDIA.compact || query === MEDIA.touch }),
  );
  useDoc.getState().apply(setRoleOp(makeView(doc), verb.id, 'role/fiil'));
  useDoc.getState().apply(setRoleOp(makeView(doc), subject.id, 'role/fail'));
  open();
  const dialog = screen.getByRole('dialog');
  expect(document.activeElement).toBe(dialog);
  const verbal = option('جملة فعلية');
  expect(verbal.textContent).toContain('verbal sentence');
  expect(verbal.querySelector('[lang="ar"]')?.textContent).toBe('جملة فعلية');
  expect(verbal.title).toBe('verbal sentence');
  expect(verbal.closest('[dir]')?.getAttribute('dir')).toBe('ltr');
  fireEvent.pointerDown(document.body);
  expect(screen.getByRole('dialog')).toBe(dialog);
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('finishes a root at construction because it has no parent to take a role in', () => {
  open(root);
  fireEvent.click(option('جملة فعلية'));
  expect(useUi.getState().popover).toBeNull();
  expect(useUi.getState().lastEdit).toEqual({
    kind: 'group',
    construction: 'cx/jumla_fiiliyya',
    role: null,
  });
});

it('never opens for a leaf, and an exiting menu cannot take focus', () => {
  const view = makeView(doc);
  const { rerender } = render(
    <GroupPopover view={view} id={verb.id} step="construction" query="" />,
  );
  expect(screen.queryByRole('dialog')).toBeNull();
  rerender(<GroupPopover view={view} id={sentence} step="construction" query="" state="exit" />);
  expect(screen.getByRole('dialog').hasAttribute('inert')).toBe(true);
  expect(document.activeElement).toBe(document.body);
});

it('uses the registry kind as a heading when the editor has no translation for it', () => {
  // Simulate a newer registry at the ranking boundary, without modifying the shared terms.
  const fits = core
    .constructionsFor([])
    .map((fit) =>
      fit.cx.id === 'cx/jumla_fiiliyya'
        ? { ...fit, cx: { ...fit.cx, kind: 'untranslated' as core.Construction['kind'] } }
        : fit,
    );
  vi.spyOn(core, 'constructionsFor').mockReturnValue(fits);
  open();
  expect(screen.getByRole('group', { name: /untranslated/ }).contains(option('جملة فعلية'))).toBe(
    true,
  );
});
