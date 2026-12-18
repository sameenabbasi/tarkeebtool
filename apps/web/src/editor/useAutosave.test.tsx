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
    expect(send).toHaveBeenCalledExactlyOnceWith('s1', doc, unsaved);
    expect(useDoc.getState().unsaved).toEqual([]);
    expect(useUi.getState().save.state).toBe('saved');
    expect(client.getQueryData(['analysis', 's1'])).toMatchObject({ doc, lastSeq: 2 });
    for (const key of lists) expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    unload();
    expect(send).toHaveBeenCalledOnce();
    useDoc.getState().redo();
    expect(useUi.getState().save.state).toBe('idle');
    await saveNow();
    expect(send).toHaveBeenLastCalledWith('s1', useDoc.getState().doc, [
      expect.objectContaining({ kind: 'redo', seq: 3 }),
    ]);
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

  it('keeps the log after failure so the next flush can retry it', async () => {
    const { send, edit } = open();
    send.mockRejectedValueOnce(new Error('offline'));
    edit();
    const { doc, unsaved } = useDoc.getState();
    await saveNow();
    expect(useUi.getState().save).toEqual({ state: 'error', error: 'offline' });
    expect(useDoc.getState().unsaved).toEqual(unsaved);
    await saveNow();
    expect(send).toHaveBeenNthCalledWith(2, 's1', doc, unsaved);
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
      expect(send).toHaveBeenCalledExactlyOnceWith('s1', next, []);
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
