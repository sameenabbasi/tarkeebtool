import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { isLeftOut, makeView, newDoc, partsInOrder, setRoleOp } from '@tarkeeb/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { MEDIA } from '../../ui/breakpoints.ts';
import { SheetSlot } from '../../ui/Sheet.tsx';
import { currentView, loadDoc, useDoc, useUi, useView } from '../store.ts';
import { LabelPopover } from './LabelPopover.tsx';
import { dispatch, flushAdvance, resetFlow, useFlow } from './runtime.ts';

function Menu() {
  const view = useView();
  return view && <LabelPopover view={view} />;
}

function open(text: string, roleOnly = false) {
  const doc = newDoc(text);
  loadDoc(null, doc);
  const [part] = partsInOrder(makeView(doc));
  if (!part) throw new Error('Expected a part');
  dispatch({ type: roleOnly ? 'OPEN_ROLE' : 'CLICK_PART', id: part.id });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <SheetSlot state="enter" />
        <Menu />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const option = (name: string) => screen.getByRole('option', { name });
const parts = () => {
  const view = currentView();
  if (!view) throw new Error('Expected a view');
  return partsInOrder(view);
};

afterEach(() => {
  resetFlow();
  useDoc.setState(useDoc.getInitialState());
  useUi.setState(useUi.getInitialState());
  vi.unstubAllGlobals();
});

it('lists completed parts in order, focuses the first and excludes the current and unfinished parts', () => {
  open('ذهب زيد إلى البيت اليوم غدا');
  const view = currentView();
  const noun = parts()[3];
  if (!view || !noun) throw new Error('Expected a noun');
  act(() => {
    useDoc.getState().apply(setRoleOp(view, noun.id, 'role/majrur'));
  });
  fireEvent.click(button('فعل'));
  fireEvent.click(option('فعل, role'));
  fireEvent.click(button('Skip'));
  act(flushAdvance);
  fireEvent.click(button('اسم'));
  fireEvent.click(button('Skip'));
  act(flushAdvance);
  fireEvent.click(button('Leave out'));
  expect(isLeftOut(parts()[2]?.node)).toBe(true);
  act(flushAdvance);
  expect(screen.getByRole('dialog').ariaLabel).toBe('Choose the type of اليوم');
  fireEvent.click(button('اسم'));
  fireEvent.click(button('Review labels'));
  const list = screen.getByRole('list');
  expect(within(list).getAllByRole('button')).toEqual([
    button(/ذهب\s*فعل\s*فعل/),
    button(/زيد\s*اسم/),
    button(/إلى\s*Left out/),
    button(/البيت\s*مجرور/),
  ]);
  expect(document.activeElement).toBe(button(/^ذهب/));
  fireEvent.click(button('Close'));
  expect(screen.getByRole('dialog').hasAttribute('inert')).toBe(true);
  expect(useFlow.getState().resume).toBeNull();
});

it('reviews a previous label on touch and resumes the exact optional question and search', () => {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: query === MEDIA.compact || query === MEDIA.touch }),
  );
  open('ذهب زيد اليوم');
  fireEvent.click(button('فعل'));
  fireEvent.click(button('Skip'));
  act(flushAdvance);
  fireEvent.click(button('اسم'));
  fireEvent.click(option('فاعل, role'));
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'pronoun' } });
  fireEvent.click(button('Review labels'));
  expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Review labels' }));
  fireEvent.click(button(/^ذهب/));
  expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
  fireEvent.click(option('فعل ماض, word type'));
  expect(parts()[0]?.wordClass).toBe('class/fiil_madi');
  fireEvent.click(button('Resume labelling'));
  expect(screen.getByRole('dialog').ariaLabel).toBe('Choose the class of زيد');
  expect(screen.getByRole('combobox')).toHaveProperty('value', 'pronoun');
  fireEvent.click(button('Skip'));
  act(flushAdvance);
  expect(screen.getByRole('dialog').ariaLabel).toBe('Choose the type of اليوم');
});

it('reports a lost role and lets Undo recover the previous type and role', () => {
  open('إلى');
  fireEvent.click(button('حرف'));
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'حرف جر' } });
  expect(option('حرف جر, role').textContent).toContain('دور');
  expect(option('حرف جر, word type').textContent).toContain('نوع');
  fireEvent.click(option('حرف جر, role'));
  fireEvent.click(button('Back to labels'));
  fireEvent.click(button('Back to the type'));
  fireEvent.click(button('اسم'));
  expect(parts()[0]).toMatchObject({ wordClass: 'class/ism', role: null });
  expect(screen.getByRole('status').textContent).toBe(
    'Changing the word type cleared the previous role.',
  );
  fireEvent.click(button('Undo last label'));
  expect(parts()[0]).toMatchObject({ wordClass: 'class/harf', role: 'role/harf_jarr' });
  expect(screen.queryByRole('status')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Undo last label' })).toBeNull();
  expect(button('حرف').ariaPressed).toBe('true');
});

it('opens Split from the basic question before any labels are recorded', () => {
  open('ذهب');
  fireEvent.click(button('Split'));
  expect(useFlow.getState().split).toEqual({ wordIndex: 0, phase: 'enter', made: false });
  expect(useDoc.getState().past).toHaveLength(0);
});

it('offers no walk actions on a direct role edit', () => {
  open('ذهب', true);
  expect(screen.getByRole('combobox', { name: 'Search all roles' })).toBeTruthy();
  expect(screen.getAllByRole('button')).toEqual([button('Close'), button('Browse all')]);
});
