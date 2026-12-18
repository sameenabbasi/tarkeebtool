import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../app/api.ts';
import { TOAST_HOLD } from '../ui/motion.ts';
import { useDeferredRemove } from './useDeferredRemove.ts';

vi.mock('../app/api.ts');

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(api.deleteVocab).mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  vi.useRealTimers();
});

function setup() {
  const client = new QueryClient();
  client.setQueryData(['vocab', 'isms'], []);
  client.setQueryData(['analysis', 'sentence'], { vocab: {} });
  const { result, unmount } = renderHook(() => useDeferredRemove('isms'), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  act(() => result.current.remove('book', 'كتاب'));
  return { client, result, unmount };
}

it('pauses the countdown and resumes only the unused time before deleting and refreshing linked notes', async () => {
  const { result, client } = setup();
  vi.advanceTimersByTime(TOAST_HOLD - 100);
  act(() => result.current.hold(true));
  vi.advanceTimersByTime(TOAST_HOLD);
  act(() => result.current.hold(false));
  vi.advanceTimersByTime(99);
  expect(api.deleteVocab).not.toHaveBeenCalled();
  expect(result.current.pending).toEqual({ id: 'book', title: 'كتاب' });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
  expect(api.deleteVocab).toHaveBeenCalledExactlyOnceWith('isms', 'book');
  expect(result.current.pending).toBeNull();
  expect(client.getQueryState(['vocab', 'isms'])?.isInvalidated).toBe(true);
  expect(client.getQueryState(['analysis', 'sentence'])?.isInvalidated).toBe(true);
});

it('a second removal commits the first; undo survives leaving the message and the bank', () => {
  const { result, unmount } = setup();
  act(() => result.current.remove('pen', 'قلم'));
  expect(api.deleteVocab).toHaveBeenCalledExactlyOnceWith('isms', 'book');
  expect(result.current.pending?.title).toBe('قلم');
  act(() => {
    result.current.hold(true);
    result.current.undo();
    result.current.hold(false);
  });
  expect(result.current.pending).toBeNull();
  vi.advanceTimersByTime(TOAST_HOLD);
  unmount();
  expect(api.deleteVocab).toHaveBeenCalledTimes(1);
});

it('leaving the bank sends even a paused delete exactly once', () => {
  const { result, unmount } = setup();
  act(() => result.current.hold(true));
  unmount();
  expect(api.deleteVocab).toHaveBeenCalledExactlyOnceWith('isms', 'book');
  window.dispatchEvent(new Event('pagehide'));
  vi.advanceTimersByTime(TOAST_HOLD);
  expect(api.deleteVocab).toHaveBeenCalledTimes(1);
});
