import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { type Account, api } from './api.ts';
import { queryClient } from './queryClient.ts';
import { SignInPage } from './SignInPage.tsx';

afterEach(() => {
  vi.restoreAllMocks();
  queryClient.clear();
});

it('blocks duplicate submissions and clears login errors when switching to account creation', async () => {
  let rejectLogin!: (error: Error) => void;
  const login = vi.spyOn(api, 'signIn').mockImplementation(
    () =>
      new Promise((_, reject) => {
        rejectLogin = reject;
      }),
  );
  let created!: (response: { user: Account }) => void;
  const signup = vi.spyOn(api, 'signUp').mockImplementation(
    () =>
      new Promise((resolve) => {
        created = resolve;
      }),
  );
  render(
    <QueryClientProvider client={queryClient}>
      <SignInPage />
    </QueryClientProvider>,
  );
  const form = screen.getByRole('form', { name: 'Sign in' });
  const username = screen.getByRole('textbox', { name: 'Username' });
  const password = screen.getByLabelText('Password');
  expect(password.getAttribute('autocomplete')).toBe('current-password');
  fireEvent.change(username, { target: { value: ' new_user ' } });
  fireEvent.change(password, { target: { value: ' password ' } });
  fireEvent.submit(form);
  expect(await screen.findByRole('button', { name: 'Signing in…' })).toHaveProperty(
    'disabled',
    true,
  );
  fireEvent.submit(form);
  rejectLogin(new Error('Invalid login'));
  expect((await screen.findByRole('alert')).textContent).toBe('Invalid login');
  expect(login).toHaveBeenCalledOnce();

  fireEvent.click(screen.getByRole('button', { name: 'Create account', pressed: false }));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(username).toHaveProperty('minLength', 3);
  expect(username).toHaveProperty('maxLength', 32);
  expect(password).toHaveProperty('minLength', 8);
  expect(password.getAttribute('autocomplete')).toBe('new-password');
  fireEvent.submit(screen.getByRole('form', { name: 'Create account' }));
  expect(await screen.findByRole('button', { name: 'Creating account…' })).toHaveProperty(
    'disabled',
    true,
  );
  expect(signup).toHaveBeenCalledWith('new_user', ' password ');
  const user = { id: '2', username: 'new_user' };
  created({ user });
  await waitFor(() => expect(queryClient.getQueryData(['me'])).toEqual({ user }));
});
