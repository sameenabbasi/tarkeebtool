import { useQueryClient } from '@tanstack/react-query';
import type { AnalysisDoc } from '@tarkeeb/core';
import { useEffect } from 'react';
import { create } from 'zustand';
import { type Account, api } from '../app/api.ts';
import { ME } from '../app/queryClient.ts';
import { useDoc, useUi } from './store.ts';

const DELAY_MS = 600;

type Save = { doc: AnalysisDoc; done: Promise<void> };
const useSaves = create<Map<string, Save>>(() => new Map());
let flushOpenEditor: (() => void) | null = null;

/** A reopened editor must wait for the last response, not load an older cached history. */
export function usePendingSave(sentenceId: string | undefined) {
  return useSaves((saves) => sentenceId !== undefined && saves.has(sentenceId));
}

/** Pause and sign-out also wait for edits from editors that have already unmounted. */
export async function saveNow() {
  flushOpenEditor?.();
  await Promise.all(Array.from(useSaves.getState().values(), (save) => save.done));
}

function beforeUnload(event: BeforeUnloadEvent) {
  flushOpenEditor?.();
  if (useSaves.getState().size) event.preventDefault();
}

function detachIfIdle() {
  if (!flushOpenEditor && !useSaves.getState().size)
    window.removeEventListener('beforeunload', beforeUnload);
}

function enqueue(sentenceId: string, doc: AnalysisDoc, send: () => Promise<void>) {
  const previous = useSaves.getState().get(sentenceId);
  if (previous?.doc === doc) return;
  const save = previous ? previous.done.then(send) : send();
  const done = save.finally(() => {
    const saves = useSaves.getState();
    if (saves.get(sentenceId)?.done !== done) return;
    const next = new Map(saves);
    next.delete(sentenceId);
    useSaves.setState(next, true);
    detachIfIdle();
  });
  useSaves.setState(new Map(useSaves.getState()).set(sentenceId, { doc, done }), true);
}

/** Save the analysis shortly after each edit, and once more when leaving the sentence. */
export function useAutosave(sentenceId: string | null) {
  const qc = useQueryClient();
  useEffect(() => {
    const account = () => qc.getQueryData<{ user: Account | null }>(ME)?.user;
    const owner = account();
    if (!sentenceId || !owner) return;
    let saved = useDoc.getState().doc;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const flush = () => {
      clearTimeout(timer);
      const { doc: sending, unsaved, sentenceId: open } = useDoc.getState();
      if (!sending || (sending === saved && !unsaved.length) || open !== sentenceId) return;
      const log = [...unsaved];
      const { setSave } = useUi.getState();
      setSave({ state: 'saving' });
      enqueue(sentenceId, sending, async () => {
        if (account() !== owner) return;
        try {
          const res = await api.saveAnalysis(sentenceId, sending, log, owner.id);
          if (account() !== owner) return;
          saved = sending;
          const last = log.at(-1);
          if (last && useDoc.getState().sentenceId === sentenceId)
            useDoc.getState().markSaved(last.seq);
          if (useDoc.getState().doc === sending) setSave({ state: 'saved' });
          qc.setQueryData(['analysis', sentenceId], res);
          void qc.invalidateQueries({ queryKey: ['books'] });
          void qc.invalidateQueries({ queryKey: ['progress'] });
          void qc.invalidateQueries({ queryKey: ['role-usage'] });
        } catch (error) {
          if (useDoc.getState().doc === sending)
            setSave({ state: 'error', error: (error as Error).message });
        }
      });
    };
    flushOpenEditor = flush;
    window.addEventListener('beforeunload', beforeUnload);
    const unsubscribe = useDoc.subscribe((s, prev) => {
      if (s.doc !== prev.doc) {
        clearTimeout(timer);
        if (useUi.getState().save.state === 'saved') useUi.getState().setSave({ state: 'idle' });
        timer = setTimeout(flush, DELAY_MS);
      }
    });
    return () => {
      flushOpenEditor = null;
      unsubscribe();
      flush();
      detachIfIdle();
    };
  }, [sentenceId, qc]);
}
