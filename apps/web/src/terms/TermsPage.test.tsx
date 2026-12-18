import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { applyOverlay, registry, type UserTerm } from '@tarkeeb/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../app/api.ts';
import { MEDIA } from '../ui/breakpoints.ts';
import { TermsPage } from './TermsPage.tsx';

const role: UserTerm = {
  id: 'user/role/sworn_by',
  kind: 'role',
  ar: 'مقسم به',
  en: 'sworn by',
  family: 'fam/majrurat',
  case: 'jarr',
  parents: ['user/cx/oath'],
};
const oath: UserTerm = { id: 'user/cx/oath', kind: 'cx', ar: 'قسم' };
const particle: UserTerm = {
  id: 'user/class/special',
  kind: 'class',
  ar: 'حرف خاص',
  parent: 'class/harf',
};
const client = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: Infinity } },
});
const families = registry.families;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  client.clear();
  registry.families = families;
  applyOverlay([]);
});

function open(terms: UserTerm[], path = '/terms') {
  client.setQueryData(['terms'], terms);
  applyOverlay(terms);
  const load = vi.spyOn(api, 'terms').mockResolvedValue(terms);
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <TermsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return load;
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const form = () => screen.getByRole('form', { name: 'Term' });
const change = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } });
const field = (name: string | RegExp) => screen.getByLabelText(name);
const pressEscape = (target: HTMLElement) => fireEvent.keyDown(target, { key: 'Escape' });

it('searches the grouped list and moves focus between search and edit actions, not delete buttons', () => {
  open([oath, role]);
  const search = screen.getByRole('searchbox');
  expect(document.activeElement).toBe(search);
  change(search, 'zzzz');
  expect(screen.getByText(/Nothing matches “zzzz”/)).toBeTruthy();
  fireEvent.keyDown(search, { key: 'ArrowDown' });
  expect(document.activeElement).toBe(search);
  change(search, 'sworn');
  expect(screen.queryByText(oath.id)).toBeNull();
  pressEscape(search);
  expect(search).toHaveProperty('value', '');
  const first = button(`Edit ${role.ar}`);
  const last = button(`Edit ${oath.ar}`);
  fireEvent.keyDown(search, { key: 'ArrowDown' });
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(first, { key: 'End' });
  expect(document.activeElement).toBe(last);
  fireEvent.keyDown(last, { key: 'Home' });
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(first, { key: 'ArrowUp', ctrlKey: true });
  fireEvent.keyDown(first, { code: 'KeyK', metaKey: true });
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(first, { key: 'ArrowUp' });
  expect(document.activeElement).toBe(search);
  const remove = button(`Delete ${role.ar}`);
  remove.focus();
  fireEvent.keyDown(remove, { key: 'ArrowUp' });
  expect(document.activeElement).toBe(remove);
});

it('starts a role from a menu and saves only distinct selected constructions', async () => {
  const save = vi.spyOn(api, 'saveTerm').mockResolvedValue(role);
  const load = open([oath], `/terms?kind=invalid&ar=${encodeURIComponent(role.ar)}`);
  load.mockResolvedValue([role, oath]);
  const english = field('English');
  expect(document.activeElement).toBe(english);
  expect(field('Arabic name')).toHaveProperty('value', role.ar);
  expect(button('Add term')).toHaveProperty('disabled', true);
  fireEvent.submit(form());
  expect(save).not.toHaveBeenCalled();
  change(english, '  Sworn by  ');
  expect(field(/^Id/)).toHaveProperty('value', 'sworn_by');
  change(field('Family'), 'fam/majrurat');
  change(field('Case (position)'), 'jarr');
  const parent = screen.getByRole('combobox', { name: /^A part of/ });
  expect(within(parent).getAllByRole('option', { name: oath.ar })).toHaveLength(1);
  change(parent, '');
  change(parent, oath.id);
  change(parent, oath.id);
  expect(
    within(screen.getByRole('list', { name: 'A part of' })).getAllByRole('listitem'),
  ).toHaveLength(1);
  fireEvent.click(button('Add term'));
  expect(await screen.findByText(role.id)).toBeTruthy();
  expect(save).toHaveBeenCalledWith({ ...role, en: 'Sworn by' });
  expect(field('Arabic name')).toHaveProperty('value', '');
  expect(screen.queryByRole('list', { name: 'A part of' })).toBeNull();
});

it('retains a failed construction draft and saves a normalized manual id without an English name', async () => {
  const save = vi
    .spyOn(api, 'saveTerm')
    .mockRejectedValueOnce(new Error('Name already taken'))
    .mockResolvedValue(oath);
  const load = open([], '/terms?kind=cx');
  expect(screen.getByText(/No custom terms yet/)).toBeTruthy();
  expect(screen.queryByLabelText('Family')).toBeNull();
  fireEvent.submit(form());
  expect(save).not.toHaveBeenCalled();
  change(field('Arabic name'), `  ${oath.ar}  `);
  change(field(/^Id/), ' --My Oath-- ');
  expect(field(/^Id/)).toHaveProperty('value', 'my_oath');
  fireEvent.click(button('Add term'));
  expect(await screen.findByText('Name already taken')).toBeTruthy();
  expect(field('Arabic name')).toHaveProperty('value', `  ${oath.ar}  `);
  load.mockResolvedValue([oath]);
  change(field(/^Id/), 'Oath');
  fireEvent.click(button('Add term'));
  expect(await screen.findByText(oath.id)).toBeTruthy();
  expect(save).toHaveBeenLastCalledWith({ ...oath, en: null });
});

it('offers only built-in parents for a class and restores its selected parent on edit', async () => {
  const save = vi.spyOn(api, 'saveTerm').mockResolvedValue(particle);
  const load = open([]);
  fireEvent.click(button(/^Class/));
  change(field('Arabic name'), particle.ar);
  change(field('English'), 'Special');
  change(field('Under'), 'class/harf');
  load.mockResolvedValue([particle]);
  fireEvent.click(button('Add term'));
  const edit = await screen.findByRole('button', { name: `Edit ${particle.ar}` });
  expect(save).toHaveBeenCalledWith({ ...particle, en: 'Special' });
  applyOverlay([particle]);
  fireEvent.click(edit);
  expect(field('Under')).toHaveProperty('value', 'class/harf');
  expect(within(field('Under')).queryByRole('option', { name: particle.ar })).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(field('Arabic name')));
  fireEvent.click(button('Cancel'));
  expect(document.activeElement).toBe(edit);
});

it('edits a role, including a missing parent, and returns focus to its row after saving', async () => {
  const save = vi.spyOn(api, 'saveTerm').mockResolvedValue(role);
  const load = open([role]);
  const edit = button(`Edit ${role.ar}`);
  fireEvent.click(edit);
  await waitFor(() => expect(document.activeElement).toBe(field('Arabic name')));
  expect(field(/^Id/)).toHaveProperty('disabled', true);
  expect(button(/^Construction/)).toHaveProperty('disabled', true);
  expect(field('Family')).toHaveProperty('value', role.family);
  expect(field('Case (position)')).toHaveProperty('value', role.case);
  expect(button(`Remove ${oath.id}`).textContent).toBe(oath.id);
  change(screen.getByRole('combobox', { name: /^A part of/ }), 'cx/jumla_ismiyya');
  fireEvent.click(button(`Remove ${oath.id}`));
  change(field('English'), 'Updated');
  const updated = { ...role, parents: ['cx/jumla_ismiyya'], en: 'Updated' };
  load.mockResolvedValue([updated]);
  fireEvent.click(button('Save term'));
  expect(await screen.findByText('Updated')).toBeTruthy();
  expect(save).toHaveBeenCalledWith(updated);
  expect(document.activeElement).toBe(edit);
  expect(screen.getByText('New term')).toBeTruthy();
});

it('Esc leaves a field before cancelling an edit; outside edit mode it returns to search', async () => {
  open([oath]);
  const edit = button(`Edit ${oath.ar}`);
  fireEvent.click(edit);
  await waitFor(() => expect(document.activeElement).toBe(field('Arabic name')));
  change(field('English'), 'Discard me');
  pressEscape(field('Arabic name'));
  expect(document.activeElement).toBe(form());
  expect(screen.getByText('Edit term')).toBeTruthy();
  pressEscape(form());
  expect(document.activeElement).toBe(edit);
  expect(field('English')).toHaveProperty('value', '');
  form().focus();
  pressEscape(form());
  expect(document.activeElement).toBe(screen.getByRole('searchbox'));
});

it('waits for a tap on touch and refreshes the list after deletion', async () => {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q === MEDIA.touch,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  const remove = vi.spyOn(api, 'deleteTerm').mockResolvedValue(null);
  open([role]).mockResolvedValue([]);
  expect(document.activeElement).not.toBe(screen.getByRole('searchbox'));
  fireEvent.click(button(`Delete ${role.ar}`));
  expect(await screen.findByText(/No custom terms yet/)).toBeTruthy();
  expect(remove).toHaveBeenCalledWith(role.id);
  expect(screen.queryByText(role.id)).toBeNull();
});

it('reports a load failure while still allowing a new role with an Arabic-only family', async () => {
  registry.families = [{ id: 'fam/umda', ar: 'المرفوعات' }];
  vi.spyOn(api, 'terms').mockRejectedValue(new Error('offline'));
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TermsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(await screen.findByText('Could not load your terms: offline')).toBeTruthy();
  expect(within(field('Family')).getByRole('option').textContent).toBe('المرفوعات');
  expect(field('Family')).toHaveProperty('value', 'fam/umda');
});

it('leaves missing family and slug fields blank rather than assigning a malformed term a new id', async () => {
  registry.families = [];
  open([{ kind: 'role', id: 'user/role', ar: 'ناقص' }]);
  expect(field('Family')).toHaveProperty('value', '');
  fireEvent.click(button('Edit ناقص'));
  await waitFor(() => expect(document.activeElement).toBe(field('Arabic name')));
  expect(field(/^Id/)).toHaveProperty('value', '');
  expect(button('Save term')).toHaveProperty('disabled', true);
});
