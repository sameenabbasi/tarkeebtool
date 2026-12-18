import { QueryClientProvider } from '@tanstack/react-query';
import { applyOverlay, registry, type UserTerm } from '@tarkeeb/core';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from './api.ts';
import { signedIn } from './auth.ts';
import { queryClient } from './queryClient.ts';
import { OptionalTerms, UserTerms } from './terms.tsx';

const custom: UserTerm = { id: 'user/role/addition', kind: 'role', ar: 'إضافة' };
function Menu() {
  return <p>{registry.roles.find((r) => r.id === custom.id)?.ar ?? 'Built-in only'}</p>;
}

afterEach(() => {
  vi.restoreAllMocks();
  queryClient.clear();
  applyOverlay([]);
});

it('holds the public page for account and terms, applying the overlay before the menu draws', async () => {
  const user = { id: '1', username: 'reader' };
  vi.spyOn(api, 'me').mockResolvedValue({ user });
  let loaded!: (terms: UserTerm[]) => void;
  const terms = vi.spyOn(api, 'terms').mockImplementation(
    () =>
      new Promise((resolve) => {
        loaded = resolve;
      }),
  );
  const { container } = render(
    <QueryClientProvider client={queryClient}>
      <OptionalTerms>
        <Menu />
      </OptionalTerms>
    </QueryClientProvider>,
  );
  expect(container.textContent).toBe('');
  await waitFor(() => expect(terms).toHaveBeenCalledOnce());
  expect(container.textContent).toBe('');
  loaded([custom]);
  expect(await screen.findByText(custom.ar)).toBeTruthy();
});

it('never uses or requests private terms for a signed-out visitor', async () => {
  applyOverlay([custom]);
  queryClient.setQueryData(['terms'], [custom]);
  vi.spyOn(api, 'me').mockResolvedValue({ user: null });
  const terms = vi.spyOn(api, 'terms').mockResolvedValue([custom]);
  render(
    <QueryClientProvider client={queryClient}>
      <OptionalTerms>
        <Menu />
      </OptionalTerms>
    </QueryClientProvider>,
  );
  expect(await screen.findByText('Built-in only')).toBeTruthy();
  expect(terms).not.toHaveBeenCalled();
});

it('falls back to built-in terms if the signed-in learner is offline', async () => {
  signedIn({ id: '1', username: 'reader' });
  applyOverlay([custom]);
  vi.spyOn(api, 'terms').mockRejectedValue(new Error('offline'));
  render(
    <QueryClientProvider client={queryClient}>
      <UserTerms>
        <Menu />
      </UserTerms>
    </QueryClientProvider>,
  );
  expect(screen.queryByText(custom.ar)).toBeNull();
  expect(await screen.findByText('Built-in only')).toBeTruthy();
});
