import { act, fireEvent, render, screen } from '@testing-library/react';
import { Link } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from './api.ts';
import { queryClient } from './queryClient.ts';

// Exercise the lazy route and its real OptionalTerms gate without starting the graph worker.
vi.mock('../grammar/GrammarPage.tsx', () => ({
  GrammarPage: () => <Link to="/whats-new">What’s new</Link>,
}));

const defaults = queryClient.getDefaultOptions();
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
  localStorage.clear();
  queryClient.clear();
  queryClient.setDefaultOptions(defaults);
});

it('loads the map offline, retries a private route and reopens its sign-in gate on session expiry', async () => {
  history.replaceState(null, '', '/grammar/overview');
  vi.stubGlobal('scrollTo', vi.fn());
  queryClient.setDefaultOptions({ queries: { ...defaults.queries, retry: false } });
  const me = vi.spyOn(api, 'me').mockRejectedValue(new Error('offline'));
  const terms = vi.spyOn(api, 'terms').mockResolvedValue([]);
  const { App } = await import('./App.tsx');
  render(<App />);
  expect(screen.queryByRole('form')).toBeNull();
  fireEvent.click(await screen.findByRole('link', { name: 'What’s new' }));
  expect(await screen.findByText(/Could not reach the server: offline/)).toBeTruthy();
  expect(terms).not.toHaveBeenCalled();

  me.mockResolvedValue({ user: null });
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  const form = await screen.findByRole('form', { name: 'Sign in' });
  const login = vi
    .spyOn(api, 'signIn')
    .mockResolvedValue({ user: { id: '1', username: 'learner' } });
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: ' learner ' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: ' my password ' } });
  fireEvent.submit(form);
  expect(await screen.findByRole('heading', { name: 'What’s new', level: 1 })).toBeTruthy();
  expect(login).toHaveBeenCalledWith('learner', ' my password ');
  expect(location.pathname).toBe('/whats-new');
  expect(terms).toHaveBeenCalledOnce();

  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(Response.json({ error: 'expired' }, { status: 401 })),
  );
  await act(async () => {
    await expect(api.books()).rejects.toThrow('expired');
  });
  expect(await screen.findByRole('form', { name: 'Sign in' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'What’s new', level: 1 })).toBeNull();
});
