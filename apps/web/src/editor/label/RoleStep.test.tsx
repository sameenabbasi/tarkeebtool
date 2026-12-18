import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { makeView, newDoc, partsInOrder } from '@tarkeeb/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../app/api.ts';
import { loadDoc, useDoc, useUi } from '../store.ts';
import { RoleStep, usePrefetchRoleUsage } from './RoleStep.tsx';
import { resetFlow } from './runtime.ts';

const view = makeView(newDoc('كتب'));
const [word] = partsInOrder(view);
if (!word) throw new Error('missing test part');
const step = (query = '') => (
  <RoleStep
    view={view}
    filler={word.node}
    parentId={undefined}
    current={null}
    query={query}
    active
  />
);

function Prefetch() {
  usePrefetchRoleUsage();
  return null;
}

afterEach(() => {
  vi.restoreAllMocks();
  resetFlow();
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
      within(screen.getByRole('group', { name: /governing words/ })).getAllByRole('option')[0]
        ?.ariaLabel;
    rerender(editor(''));
    expect(first()).toBe('الحرف المشبه بالفعل');
    client.setQueryData(['role-usage'], { 'role/fiil': 7 });
    rerender(editor('فعل'));
    expect(screen.getByRole('group', { name: /matches/ })).toBeTruthy();
    rerender(editor(''));
    expect(first()).toBe('الحرف المشبه بالفعل');
    rerender(editor(null));
    rerender(editor(''));
    expect(first()).toBe('فعل');
  });

  it('does not edit or set a repeat target when a pick arrives without an open part', () => {
    loadDoc(null, view.doc);
    render(<QueryClientProvider client={new QueryClient()}>{step()}</QueryClientProvider>);
    expect(screen.queryByText('fits here')).toBeNull();
    fireEvent.click(screen.getByRole('option', { name: 'فعل' }));
    expect(useDoc.getState().past).toHaveLength(0);
    expect(useUi.getState().lastEdit).toBeNull();
  });
});
