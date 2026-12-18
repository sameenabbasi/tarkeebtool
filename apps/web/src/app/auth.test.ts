import { afterEach, expect, it, vi } from 'vitest';
import { saveNow } from '../editor/useAutosave.ts';
import { api } from './api.ts';
import { signedIn, signOut } from './auth.ts';
import { lastSentence, rememberSentence } from './lastSentence.ts';
import { queryClient } from './queryClient.ts';

vi.mock('../editor/useAutosave.ts', () => ({ saveNow: vi.fn() }));
afterEach(() => {
  vi.restoreAllMocks();
  queryClient.clear();
  localStorage.clear();
});

it('replaces the session and drops cached answers on account change', () => {
  signedIn({ id: 'one', username: 'first' });
  queryClient.setQueryData(['vocab', 'verbs'], ['private']);
  queryClient.setQueryData(['terms'], ['private']);
  const user = { id: 'two', username: 'second' };
  signedIn(user);
  expect(queryClient.getQueryData(['me'])).toEqual({ user });
  expect(queryClient.getQueryData(['vocab', 'verbs'])).toBeUndefined();
  expect(queryClient.getQueryData(['terms'])).toBeUndefined();
});

it('finishes pending edits before logout and forgets local data even if logout fails', async () => {
  const user = { id: 'one', username: 'first' };
  signedIn(user);
  rememberSentence({ href: '/books/demo/1', position: 1, bookTitle: 'Demo' });
  queryClient.setQueryData(['analysis', 's1'], { notes: 'private' });
  let saved!: () => void;
  vi.mocked(saveNow).mockReturnValueOnce(
    new Promise<void>((resolve) => {
      saved = resolve;
    }),
  );
  const logout = vi.spyOn(api, 'signOut').mockRejectedValue(new Error('offline'));
  const pending = signOut();
  await Promise.resolve();
  expect(logout).not.toHaveBeenCalled();
  expect(queryClient.getQueryData(['me'])).toEqual({ user });
  saved();
  await pending;
  expect(logout).toHaveBeenCalledOnce();
  expect(queryClient.getQueryData(['me'])).toEqual({ user: null });
  expect(queryClient.getQueryData(['analysis', 's1'])).toBeUndefined();
  expect(lastSentence()).toBeNull();
});
