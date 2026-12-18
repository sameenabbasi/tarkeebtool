import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { docStatus, historyFromLog, makeView, newDoc, partsInOrder } from '@tarkeeb/core';
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../app/api.ts';
import { loadDoc, useDoc, useUi } from './store.ts';
import { saveNow, useAutosave } from './useAutosave.ts';

beforeEach(() => {
  vi.useFakeTimers();
  useUi.getState().reset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const respond: typeof api.saveAnalysis = async (id, graph, log = []) => ({
  sentenceId: id,
  doc: graph,
  status: docStatus(graph),
  history: historyFromLog(log),
  lastSeq: log.at(-1)?.seq ?? 0,
  vocab: {},
  notes: {},
  updatedAt: null,
});

function open(sentenceId: string | null = 's1') {
  const doc = newDoc('بَاعَ');
  const part = partsInOrder(makeView(doc))[0];
  if (!part) throw new Error('Expected a word');
  loadDoc(sentenceId, doc);
  const client = new QueryClient();
  client.setQueryData(['me'], { user: { id: 'alice' } });
  const send = vi.spyOn(api, 'saveAnalysis').mockImplementation(respond);
  const { unmount } = renderHook(() => useAutosave(sentenceId), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  const edit = () =>
    useDoc.getState().apply({ op: 'class.set', nodeId: part.id, wordClass: 'class/fiil' });
  return { client, send, edit, unmount };
}

const unload = () => window.dispatchEvent(new Event('beforeunload'));

describe('useAutosave', () => {
  it('debounces edits into one document and undo log, then updates analysis and invalidates dependent lists', async () => {
    const { client, send, edit } = open();
    const lists = [['books'], ['progress', 'book'], ['role-usage']];
    for (const key of lists) client.setQueryData(key, []);
    edit();
    await vi.advanceTimersByTimeAsync(500);
    useDoc.getState().undo();
    await vi.advanceTimersByTimeAsync(599);
    expect(send).not.toHaveBeenCalled();
    const { doc, unsaved } = useDoc.getState();
    expect(unsaved.map((step) => step.kind)).toEqual(['do', 'undo']);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledExactlyOnceWith('s1', doc, unsaved, 'alice');
    expect(useDoc.getState().unsaved).toEqual([]);
    expect(useUi.getState().save.state).toBe('saved');
    expect(client.getQueryData(['analysis', 's1'])).toMatchObject({ doc, lastSeq: 2 });
    for (const key of lists) expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    unload();
    expect(send).toHaveBeenCalledOnce();
    useDoc.getState().redo();
    expect(useUi.getState().save.state).toBe('idle');
    await saveNow();
    expect(send).toHaveBeenLastCalledWith(
      's1',
      useDoc.getState().doc,
      [expect.objectContaining({ kind: 'redo', seq: 3 })],
      'alice',
    );
  });

  it('can pause with no edits and no save in flight', async () => {
    const { send } = open();
    await saveNow();
    expect(send).not.toHaveBeenCalled();
  });

  it('waits on sign-out and only acknowledges the edits in the sent snapshot', async () => {
    const { send, edit } = open();
    send.mockImplementationOnce(async (...args) => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      return respond(...args);
    });
    edit();
    const done = vi.fn();
    const saving = saveNow().then(done);
    useDoc.getState().undo();
    await vi.advanceTimersByTimeAsync(0);
    expect(done).not.toHaveBeenCalled();
    expect(useUi.getState().save.state).toBe('saving');
    await vi.advanceTimersByTimeAsync(100);
    await saving;
    expect(done).toHaveBeenCalledOnce();
    expect(useUi.getState().save.state).toBe('saving');
    expect(useDoc.getState().unsaved.map((e) => e.seq)).toEqual([2]);
    await vi.advanceTimersByTimeAsync(600);
    expect(useUi.getState().save.state).toBe('saved');
    expect(useDoc.getState().unsaved).toEqual([]);
  });

  it('does not send a second copy if the app pauses while the same edit is being saved', async () => {
    const { send, edit } = open();
    edit();
    vi.advanceTimersByTime(600);
    await saveNow();
    expect(send).toHaveBeenCalledOnce();
    expect(useUi.getState().save.state).toBe('saved');
  });

  it('queues a pause snapshot behind a slow save so older edits cannot overwrite it', async () => {
    const { client, send, edit } = open();
    send.mockImplementationOnce(async (...args) => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return respond(...args);
    });
    edit();
    vi.advanceTimersByTime(600);
    useDoc.getState().undo();
    const latest = useDoc.getState().doc;
    const paused = saveNow();
    expect(send).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1000);
    await paused;
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith('s1', latest, expect.any(Array), 'alice');
    expect(client.getQueryData(['analysis', 's1'])).toMatchObject({ doc: latest, lastSeq: 2 });
    expect(useDoc.getState().unsaved).toEqual([]);
    expect(useUi.getState().save.state).toBe('saved');
  });

  it('keeps sign-out waiting on both writes after leaving for the Library', async () => {
    const { send, edit, unmount } = open();
    send.mockImplementationOnce(async (...args) => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return respond(...args);
    });
    edit();
    vi.advanceTimersByTime(600);
    useDoc.getState().undo();
    unmount();
    const logout = vi.fn();
    const pending = saveNow().then(logout);
    await vi.advanceTimersByTimeAsync(0);
    expect(logout).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    await pending;
    expect(send).toHaveBeenCalledTimes(2);
    expect(logout).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledBefore(logout);
  });

  it('discards old responses and queued writes if the account changes during a request', async () => {
    const { client, send, edit, unmount } = open();
    edit();
    vi.advanceTimersByTime(600);
    useDoc.getState().undo();
    unmount();
    client.setQueryData(['me'], { user: { id: 'bob' } });
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledOnce();
    expect(client.getQueryData(['analysis', 's1'])).toBeUndefined();
  });

  it('warns before closing a tab with queued work even after leaving the editor', async () => {
    const { edit, unmount } = open();
    const close = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    expect(close()).toBe(true);
    edit();
    vi.advanceTimersByTime(600);
    useDoc.getState().undo();
    unmount();
    expect(close()).toBe(false);
    await saveNow();
    expect(close()).toBe(true);
  });

  it('does not acknowledge another sentence’s unsaved log when leaving during a save', async () => {
    const { edit, unmount } = open();
    edit();
    const saving = saveNow();
    unmount();
    loadDoc('s2', newDoc('قَرَأَ'));
    const next = useDoc.getState().doc;
    if (!next) throw new Error('Expected the new sentence');
    const part = partsInOrder(makeView(next))[0];
    if (!part) throw new Error('Expected a word');
    useDoc.getState().apply({ op: 'class.set', nodeId: part.id, wordClass: 'class/fiil' });
    await saving;
    expect(useDoc.getState().unsaved.map((e) => e.seq)).toEqual([1]);
  });

  it('does not show an older snapshot’s error over a newer edit', async () => {
    const { send, edit } = open();
    send.mockRejectedValueOnce(new Error('offline'));
    edit();
    const first = saveNow();
    useDoc.getState().undo();
    await first;
    expect(useUi.getState().save.state).not.toBe('error');
    await saveNow();
    expect(useDoc.getState().unsaved).toEqual([]);
  });

  it('keeps the log after failure so the next flush can retry it', async () => {
    const { send, edit } = open();
    send.mockRejectedValueOnce(new Error('offline'));
    edit();
    const { doc, unsaved } = useDoc.getState();
    await saveNow();
    expect(useUi.getState().save).toEqual({ state: 'error', error: 'offline' });
    expect(useDoc.getState().unsaved).toEqual(unsaved);
    await saveNow();
    expect(send).toHaveBeenNthCalledWith(2, 's1', doc, unsaved, 'alice');
    expect(useUi.getState().save.state).toBe('saved');
  });

  it.each(['unload', 'unmount'])(
    'flushes a replacement document without a log on %s, cancelling the timer',
    async (event) => {
      const { send, unmount } = open();
      const next = newDoc('كَتَبَ');
      loadDoc('s1', next);
      if (event === 'unload') unload();
      else unmount();
      expect(send).toHaveBeenCalledExactlyOnceWith('s1', next, [], 'alice');
      await vi.advanceTimersByTimeAsync(600);
      expect(send).toHaveBeenCalledOnce();
      expect(useUi.getState().save.state).toBe('saved');
    },
  );

  it('never sends a preview, even on an explicit flush or exit', async () => {
    const { send, edit, unmount } = open(null);
    edit();
    await saveNow();
    unload();
    unmount();
    await vi.advanceTimersByTimeAsync(600);
    expect(send).not.toHaveBeenCalled();
  });

  it('does not save an empty store or write a newly loaded sentence under the previous id', async () => {
    const { send, edit, unmount } = open();
    edit();
    useDoc.setState({ doc: null });
    unload();
    loadDoc('s2', newDoc('قَرَأَ'));
    unmount();
    await saveNow();
    await vi.advanceTimersByTimeAsync(600);
    expect(send).not.toHaveBeenCalled();
  });
});
