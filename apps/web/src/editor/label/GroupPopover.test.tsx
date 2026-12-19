import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  addAlternativeOps,
  makeView,
  newDoc,
  newId,
  type Part,
  partsInOrder,
  setRoleOp,
} from '@tarkeeb/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MEDIA } from '../../ui/breakpoints.ts';
import { SheetSlot } from '../../ui/Sheet.tsx';
import { currentView, loadDoc, useDoc, useUi, useView } from '../store.ts';
import { cancelGroupAdvance } from '../vimRuntime.ts';
import { GroupPopover } from './GroupPopover.tsx';

const doc = newDoc('ذهب زيد');
const [verb, subject] = partsInOrder(makeView(doc)) as [Part, Part];
const sentence = verb.parentId as string;
const root = doc.roots[0] as string;

beforeEach(() => loadDoc(null, doc));
afterEach(() => {
  cancelGroupAdvance();
  useUi.setState(useUi.getInitialState());
  useDoc.setState(useDoc.getInitialState());
  vi.unstubAllGlobals();
});

function Menu() {
  const view = useView();
  const menu = useUi((s) => s.popover);
  return view && menu?.kind === 'groupLabel' ? <GroupPopover view={view} popover={menu} /> : null;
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
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const option = (name: string | RegExp) => screen.getByRole('option', { name });

it('searches beyond fitting constructions, then records the construction and role as separate edits', () => {
  useDoc.getState().apply(setRoleOp(makeView(doc), verb.id, 'role/fiil'));
  open();
  expect(
    screen.getByRole('dialog', { name: 'Choose the construction of the group ذهب زيد' }),
  ).toBeTruthy();
  expect(option('جملة فعلية').title).toBe('');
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
  expect(screen.getByRole('group', { name: 'جملة' }).contains(option('جملة فعلية'))).toBe(true);
  expect(screen.getByRole('group', { name: 'مركب' }).contains(option('جار ومجرور'))).toBe(true);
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

it('uses Arabic-only rows in the phone sheet, which stays open on outside presses', () => {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: query === MEDIA.compact || query === MEDIA.touch }),
  );
  useDoc.getState().apply(setRoleOp(makeView(doc), verb.id, 'role/fiil'));
  useDoc.getState().apply(setRoleOp(makeView(doc), subject.id, 'role/fail'));
  open();
  const dialog = screen.getByRole('dialog');
  expect(document.activeElement).toBe(dialog);
  const verbal = option('جملة فعلية');
  expect(verbal.textContent).not.toContain('verbal sentence');
  expect(verbal.lang).toBe('ar');
  expect(verbal.querySelector('[dir="rtl"]')?.textContent).toBe('جملة فعلية');
  expect(verbal.title).toBe('');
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
  const menu = { kind: 'groupLabel', id: sentence, step: 'construction', query: '' } as const;
  const { rerender } = render(<GroupPopover view={view} popover={{ ...menu, id: verb.id }} />);
  expect(screen.queryByRole('dialog')).toBeNull();
  rerender(<GroupPopover view={view} popover={menu} state="exit" />);
  expect(screen.getByRole('dialog').hasAttribute('inert')).toBe(true);
  expect(document.activeElement).toBe(document.body);
  rerender(
    <GroupPopover
      view={view}
      popover={{ ...menu, review: { memberId: null, query: '' } }}
      state="exit"
    />,
  );
  expect(screen.getByRole('list').closest('[inert]')).toBeTruthy();
  expect(document.activeElement).toBe(document.body);
});

it('can browse beyond an empty fit list and return to the recorded roles', () => {
  const { apply } = useDoc.getState();
  apply(setRoleOp(makeView(doc), verb.id, 'role/fiil'));
  apply(setRoleOp(makeView(doc), subject.id, 'role/majrur'));
  open();
  expect(screen.getByText(/No construction lists all these roles/)).toBeTruthy();
  expect(screen.getAllByRole('option')).toEqual([option('Untyped group, current')]);
  fireEvent.click(button('Browse all constructions'));
  expect(option('جملة فعلية')).toBeTruthy();
  expect(screen.queryByText(/No construction lists/)).toBeNull();
  fireEvent.click(button('Show fits only'));
  expect(screen.getAllByRole('option')).toEqual([option('Untyped group, current')]);
  fireEvent.click(button('Review member roles'));
  expect(button(/زيد\s*مجرور/)).toBeTruthy();
});

it('reviews, changes and clears a member role without losing the group search', () => {
  open();
  search('verbal sentence');
  fireEvent.click(button('Review member roles'));
  expect(screen.getByRole('dialog').ariaLabel).toBe('Review member roles in ذهب زيد');
  expect(document.activeElement).toBe(
    screen.getByRole('list', { name: 'Roles of the group members' }),
  );
  fireEvent.click(button(/زيد\s*No role/));
  expect(screen.getByRole('dialog').ariaLabel).toBe('Choose the role of the member زيد');
  expect(screen.queryByRole('button', { name: 'Clear this role' })).toBeNull();
  search('subject');
  fireEvent.click(option('فاعل'));
  expect(currentView()?.parentOf.get(subject.id)?.child.role).toBe('role/fail');
  fireEvent.click(button(/زيد\s*فاعل/));
  fireEvent.click(option('فاعل, current'));
  expect(useDoc.getState().past).toHaveLength(1);
  fireEvent.click(button(/زيد\s*فاعل/));
  fireEvent.click(button('Clear this role'));
  expect(currentView()?.parentOf.get(subject.id)?.child.role).toBeNull();
  expect(useDoc.getState().past).toHaveLength(2);
  fireEvent.click(button(/زيد\s*No role/));
  fireEvent.click(button('Back'));
  expect(button(/ذهب\s*No role/)).toBeTruthy();
  fireEvent.click(button('Back'));
  expect(screen.getByRole('combobox', { name: 'Search all constructions' })).toHaveProperty(
    'value',
    'verbal sentence',
  );
  expect(option('جملة فعلية')).toBeTruthy();
});

it('shows but does not offer to edit a role supplied by the selected alternative', () => {
  const alt = addAlternativeOps(makeView(doc), subject.id, newId, { roleOnly: 'role/fail' });
  if (!alt) throw new Error('Expected a role alternative');
  useDoc.getState().apply(alt.op);
  useDoc.getState().pick(alt.choiceId, alt.alternativeId);
  open();
  fireEvent.click(button('Review member roles'));
  const row = screen.getByText('Set by this alternative').closest('li');
  expect(row?.textContent).toMatch(/زيد\s*فاعل/);
  expect(row?.querySelector('button')).toBeNull();
  expect(button(/ذهب\s*No role/)).toBeTruthy();
});

it.each(['clear', 'change'])(
  'keeps the member picker open if a stale edge prevents a role %s',
  (edit) => {
    useDoc.getState().apply(setRoleOp(makeView(doc), subject.id, 'role/fail'));
    const view = currentView();
    if (!view) throw new Error('Expected a view');
    const menu = {
      kind: 'groupLabel',
      id: sentence,
      step: 'construction',
      query: '',
      review: { memberId: subject.id, query: '' },
    } as const;
    useUi.getState().openPopover(menu);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <GroupPopover view={view} popover={menu} />
      </QueryClientProvider>,
    );
    const replacement = newDoc('كتب');
    loadDoc(null, replacement);
    fireEvent.click(edit === 'clear' ? button('Clear this role') : option('مبتدأ'));
    expect(useUi.getState().refusal).toBeTruthy();
    expect(useUi.getState().popover).toEqual(menu);
    expect(useDoc.getState().doc).toBe(replacement);
    expect(useDoc.getState().past).toHaveLength(0);
  },
);
