import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { makeView, newDoc, partsInOrder } from '@tarkeeb/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../app/api.ts';
import { examples } from '../../app/examples.ts';
import { loadDoc, useDoc, useUi } from '../store.ts';
import { RoleStep, usePrefetchRoleUsage } from './RoleStep.tsx';

const view = makeView(newDoc('كتب'));
const [word] = partsInOrder(view);
if (!word) throw new Error('missing test part');
const actions = { pick: vi.fn(), back: vi.fn(), query: vi.fn() };
const step = (query = '', active = true) => (
  <RoleStep
    view={view}
    filler={word.node}
    parentId={undefined}
    current={null}
    query={query}
    active={active}
    actions={actions}
  />
);

function Prefetch() {
  usePrefetchRoleUsage();
  return null;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  useDoc.setState(useDoc.getInitialState());
});

describe('RoleStep', () => {
  it('orders roles by prefetched usage, frozen until the next opening', async () => {
    vi.spyOn(api, 'roleUsage').mockResolvedValue({ 'role/harf_nasikh': 5 });
    const client = new QueryClient();
    const editor = (query: string | null) => (
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Prefetch />
          {query !== null && step(query)}
        </MemoryRouter>
      </QueryClientProvider>
    );
    const { rerender } = render(editor(null));
    await waitFor(() => expect(client.isFetching()).toBe(0));
    const first = () =>
      within(screen.getByRole('group', { name: 'العوامل' })).getAllByRole('option')[0]?.ariaLabel;
    rerender(editor(''));
    expect(first()).toBe('الحرف المشبه بالفعل');
    client.setQueryData(['role-usage'], { 'role/fiil': 7 });
    rerender(editor('فعل'));
    expect(screen.getByRole('group', { name: 'النتائج' })).toBeTruthy();
    rerender(editor(''));
    expect(first()).toBe('الحرف المشبه بالفعل');
    rerender(editor(null));
    rerender(editor(''));
    expect(first()).toBe('فعل');
  });

  it('delegates queries, picks and back without directly editing or setting a repeat target', () => {
    loadDoc(null, view.doc);
    render(<QueryClientProvider client={new QueryClient()}>{step()}</QueryClientProvider>);
    expect(screen.queryByRole('group', { name: 'في هذا التركيب' })).toBeNull();
    const field = screen.getByRole('combobox');
    fireEvent.keyDown(field, { key: 'Backspace' });
    expect(actions.back).toHaveBeenCalledOnce();
    fireEvent.change(field, { target: { value: 'verb' } });
    expect(actions.query).toHaveBeenCalledWith('verb');
    fireEvent.click(screen.getByRole('option', { name: 'فعل' }));
    expect(actions.pick).toHaveBeenCalledWith('role/fiil');
    expect(useDoc.getState().past).toHaveLength(0);
    expect(useUi.getState().lastEdit).toBeNull();
  });

  it('marks the recorded role and distinguishes a fit with notes from an unlisted search result', () => {
    if (!examples.ex01) throw new Error('Expected example one');
    const sentence = makeView(examples.ex01);
    const noun = partsInOrder(sentence)[1];
    if (!noun) throw new Error('Expected a subject');
    const client = new QueryClient();
    const menu = (query: string) => (
      <QueryClientProvider client={client}>
        <RoleStep
          view={sentence}
          filler={noun.node}
          parentId={noun.parentId}
          current={noun.role}
          query={query}
          active
          actions={actions}
        />
      </QueryClientProvider>
    );
    const { rerender } = render(menu(''));
    const here = screen.getByRole('group', { name: 'في هذا التركيب' });
    expect(within(here).getByRole('option', { name: 'فاعل, current' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'شرط, fits, with notes' }).textContent).toContain(
      '•',
    );
    rerender(menu('فعل'));
    const verb = screen.getByRole('option', { name: /^فعل, not listed/ });
    expect(verb.dataset.fit).toBe('unlisted');
    fireEvent.click(verb);
    expect(actions.pick).toHaveBeenCalledWith('role/fiil');
  });

  it('keeps focus outside an exiting menu and links an unmatched search to a new role', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>{step(' zzqx & ', false)}</MemoryRouter>
      </QueryClientProvider>,
    );
    expect(document.activeElement).toBe(document.body);
    expect(screen.getByText(/No role matches/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Add it to my terms' }).getAttribute('href')).toBe(
      '/terms?kind=role&ar=zzqx%20%26',
    );
  });
});
