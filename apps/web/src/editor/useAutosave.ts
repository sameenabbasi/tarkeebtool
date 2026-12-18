import { useQueryClient } from '@tanstack/react-query';
import type { AnalysisDoc } from '@tarkeeb/core';
import { useEffect } from 'react';
import { api } from '../app/api.ts';
import { useDoc, useUi } from './store.ts';

const DELAY_MS = 600;

/** The open editor's "save now", while one is open. */
let saveOpenEditor: (() => Promise<void>) | null = null;

/**
 * Save an edit still waiting for its autosave, and wait for every save under way. Signing out
 * does this first, so the last edit isn't sent after the session has ended.
 */
export function saveNow(): Promise<void> {
  return saveOpenEditor?.() ?? Promise.resolve();
}

function saveQueue() {
  let pending: { doc: AnalysisDoc; done: Promise<void> } | null = null;
  return {
    enqueue(doc: AnalysisDoc, send: () => Promise<void>) {
      if (pending?.doc === doc) return;
      const save = pending ? pending.done.then(send) : send();
      const done = save.finally(() => {
        if (pending?.done === done) pending = null;
      });
      pending = { doc, done };
    },
    drain: () => pending?.done ?? Promise.resolve(),
  };
}

/** Save the analysis shortly after each edit, and once more when leaving the sentence. */
export function useAutosave(sentenceId: string | null) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!sentenceId) return;
    let saved: AnalysisDoc | null = useDoc.getState().doc;
    const queue = saveQueue();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const flush = () => {
      clearTimeout(timer);
      const { doc: sending, unsaved, sentenceId: open } = useDoc.getState();
      if (!sending || (sending === saved && !unsaved.length) || open !== sentenceId) return;
      // The document and the new entries of its edit history (spec §13.1), in one request.
      const log = [...unsaved];
      const { setSave } = useUi.getState();
      setSave({ state: 'saving' });
      const send = () =>
        api
          .saveAnalysis(sentenceId, sending, log)
          .then((res) => {
            saved = sending;
            const last = log.at(-1);
            if (last && useDoc.getState().sentenceId === sentenceId)
              useDoc.getState().markSaved(last.seq);
            // A newer edit is waiting for its own save: leave the state to that one.
            if (useDoc.getState().doc === sending) setSave({ state: 'saved' });
            qc.setQueryData(['analysis', sentenceId], res);
            void qc.invalidateQueries({ queryKey: ['books'] });
            void qc.invalidateQueries({ queryKey: ['progress'] });
            void qc.invalidateQueries({ queryKey: ['role-usage'] });
          })
          .catch((e: Error) => {
            if (useDoc.getState().doc === sending) setSave({ state: 'error', error: e.message });
          });
      queue.enqueue(sending, send);
    };
    saveOpenEditor = () => {
      flush();
      return queue.drain();
    };

    const unsubscribe = useDoc.subscribe((s, prev) => {
      if (s.doc !== prev.doc) {
        clearTimeout(timer);
        if (useUi.getState().save.state === 'saved') useUi.getState().setSave({ state: 'idle' });
        timer = setTimeout(flush, DELAY_MS);
      }
    });
    window.addEventListener('beforeunload', flush);
    return () => {
      saveOpenEditor = null;
      unsubscribe();
      window.removeEventListener('beforeunload', flush);
      flush();
    };
  }, [sentenceId, qc]);
}
