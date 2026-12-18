import { useQuery, useQueryClient } from '@tanstack/react-query';
import { checkSchema, newDoc, where } from '@tarkeeb/core';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { api } from '../app/api.ts';
import { rememberSentence } from '../app/lastSentence.ts';
import shell from '../app/Shell.module.css';
import { EditorView } from './EditorView.tsx';
import { arrived } from './goTo.ts';
import { resetFlow } from './label/runtime.ts';
import { resetPass } from './sarf/passRuntime.ts';
import { loadDoc, useDoc, useUi } from './store.ts';
import { useAutosave, usePendingSave } from './useAutosave.ts';

export function EditorPage() {
  const { bookSlug = '', position: raw = '1' } = useParams();
  const position = Number(raw);

  const sentence = useQuery({
    queryKey: ['sentence', bookSlug, position],
    queryFn: () => api.sentence(bookSlug, position),
  });
  const sentenceId = sentence.data?.sentence.id;
  const saving = usePendingSave(sentenceId);
  const analysis = useQuery({
    queryKey: ['analysis', sentenceId],
    queryFn: () => api.analysis(sentenceId as string),
    enabled: sentenceId !== undefined && !saving,
    staleTime: Number.POSITIVE_INFINITY,
  });

  // Load the sentence into the editor once per sentence.
  const [loaded, setLoaded] = useState<string | null>(null);
  const text = sentence.data?.sentence.text;
  useEffect(() => {
    if (!sentenceId || !text || !analysis.data || loaded === sentenceId || saving) return;
    const stored = analysis.data.doc;
    loadDoc(
      sentenceId,
      stored && checkSchema(stored).length === 0 ? stored : newDoc(text),
      analysis.data.vocab ?? {},
      // A fresh document starts a fresh history.
      stored && checkSchema(stored).length === 0
        ? { history: analysis.data.history, lastSeq: analysis.data.lastSeq }
        : { lastSeq: analysis.data.lastSeq },
      analysis.data.notes ?? {},
    );
    useUi.getState().reset();
    resetFlow();
    resetPass();
    setLoaded(sentenceId);
  }, [sentenceId, text, analysis.data, loaded, saving]);

  useAutosave(loaded === sentenceId ? loaded : null);
  const ready =
    loaded !== null && loaded === sentenceId && useDoc.getState().sentenceId === sentenceId;

  const book = sentence.data?.book;
  const total = sentence.data?.total ?? 0;
  const place = useMemo(
    () => (book ? where(book, position, total) : null),
    [book, position, total],
  );
  const qc = useQueryClient();
  useEffect(() => {
    if (!book || !ready || !place) return;
    arrived();
    rememberSentence({
      href: `/books/${book.slug}/${position}`,
      position,
      bookTitle: book.title ?? book.shortTitle,
      title: place.title,
    });
    // Where the learner is in this book: the Library's Continue card opens here.
    api
      .savePosition(book.slug, position)
      .then(() => qc.invalidateQueries({ queryKey: ['books'] }))
      .catch(() => undefined);
  }, [book, position, ready, place, qc]);
  useEffect(() => arrived, []);

  const error = sentence.error ?? analysis.error;
  if (error) return <p className={shell.message}>Could not load this sentence: {error.message}</p>;
  if (!sentence.data || !ready || !book || !place) return <p className={shell.message}>Loading…</p>;

  const href = (n: number) => `/books/${book.slug}/${n}`;
  return (
    <EditorView
      place={place}
      book={{ slug: book.slug, position }}
      prevHref={position > 1 ? href(position - 1) : null}
      nextHref={position < total ? href(position + 1) : null}
    />
  );
}
