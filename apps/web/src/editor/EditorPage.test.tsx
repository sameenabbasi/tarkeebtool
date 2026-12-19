import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { applyOp, makeView, newDoc, partsInOrder, setClassOp } from '@tarkeeb/core';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AnalysisResponse, api, type SentenceResponse } from '../app/api.ts';
import { forgetSentence, lastSentence } from '../app/lastSentence.ts';
import { EditorPage } from './EditorPage.tsx';
import type { EditorViewProps } from './EditorView.tsx';
import { useFlow } from './label/runtime.ts';
import { useDoc, useUi } from './store.ts';

vi.mock('../app/api.ts', () => ({
  api: { sentence: vi.fn(), analysis: vi.fn(), savePosition: vi.fn(), saveAnalysis: vi.fn() },
}));

// Keep routing, queries and the editor stores live; only the diagram and its controls sit out.
vi.mock('./EditorView.tsx', () => ({
  EditorView: ({ place, book, prevHref, nextHref }: EditorViewProps) => (
    <main aria-label={book?.slug}>
      <h1>{place.line}</h1>
      {prevHref && <Link to={prevHref}>Previous</Link>}
      {nextHref && <Link to={nextHref}>Next</Link>}
    </main>
  ),
}));

const sentence: SentenceResponse = {
  book: {
    id: 'b',
    slug: 'practice',
    title: 'Practice sentences',
    titleAr: null,
    shortTitle: 'Practice',
    contents: null,
  },
  sentence: { id: 'one', position: 1, text: 'كتب زيد', reference: null },
  total: 2,
};
const bare = newDoc(sentence.sentence.text);
const first = partsInOrder(makeView(bare))[0]?.id as string;
const op = setClassOp(first, 'class/fiil');
const { doc, inverse } = applyOp(bare, op);
const saved: AnalysisResponse = {
  sentenceId: 'one',
  status: 'in_progress',
  doc,
  notes: { [first]: { text: 'past', highlight: true } },
  vocab: { [first]: { bank: 'fil', entryId: 'v' } },
  history: { past: [{ op, inverse }], future: [] },
  lastSeq: 7,
  updatedAt: null,
};

function open(
  path = '/books/practice/1',
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) {
  client.setQueryData(['me'], { user: { id: 'alice' } });
  client.setQueryData(['books'], []);
  const page = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/books/:bookSlug/:position" element={<EditorPage />} />
          <Route path="/" element={<EditorPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { client, ...page };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.sentence).mockResolvedValue(sentence);
  vi.mocked(api.analysis).mockResolvedValue(saved);
  vi.mocked(api.savePosition).mockImplementation(async (_, position) => ({ position }));
  useDoc.setState(useDoc.getInitialState(), true);
});

afterEach(() => {
  forgetSentence();
  delete document.documentElement.dataset.leaving;
});

describe('EditorPage', () => {
  it('opens a saved sentence only after loading its analysis, then updates Continue and Back', async () => {
    useUi.getState().select('old');
    useFlow.setState({ advancing: 'old' });
    document.documentElement.dataset.leaving = '';
    const { client } = open();
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(api.analysis).not.toHaveBeenCalled();
    expect(api.savePosition).not.toHaveBeenCalled();
    expect(await screen.findByRole('heading', { name: 'Sentence 1 of 2' })).toBeTruthy();
    expect(screen.getByRole('main', { name: 'practice' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Previous' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Next' }).getAttribute('href')).toBe(
      '/books/practice/2',
    );
    expect(api.sentence).toHaveBeenCalledWith('practice', 1);
    expect(api.analysis).toHaveBeenCalledWith('one');
    expect(useDoc.getState()).toMatchObject({
      sentenceId: 'one',
      doc,
      notes: saved.notes,
      vocab: saved.vocab,
      ...saved.history,
      lastSeq: 7,
      unsaved: [],
    });
    expect(useUi.getState().selected).toBeNull();
    expect(useFlow.getState().advancing).toBeNull();
    // The heading can mount before the passive effect that records this visit.
    await waitFor(() => expect(document.documentElement.dataset.leaving).toBeUndefined());
    expect(lastSentence()).toEqual({
      href: '/books/practice/1',
      position: 1,
      bookTitle: 'Practice sentences',
      title: 'Sentence 1',
    });
    expect(api.savePosition).toHaveBeenCalledWith('practice', 1);
    await waitFor(() => expect(client.getQueryState(['books'])?.isInvalidated).toBe(true));
  });

  it('leaves the old sentence behind on Next and still opens a fresh one if saving the position fails', async () => {
    const { client } = open();
    const next = await screen.findByRole('link', { name: 'Next' });
    await waitFor(() => expect(client.getQueryState(['books'])?.isInvalidated).toBe(true));
    client.setQueryData(['books'], []);
    vi.mocked(api.sentence).mockResolvedValueOnce({
      ...sentence,
      book: { ...sentence.book, title: null },
      sentence: { id: 'two', position: 2, text: 'قرأ الطالب', reference: null },
    });
    // Older responses may predate diagram notes and vocab marks.
    vi.mocked(api.analysis).mockResolvedValueOnce({
      sentenceId: 'two',
      doc: null,
      lastSeq: 0,
    } as AnalysisResponse);
    vi.mocked(api.savePosition).mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(next);
    expect(await screen.findByRole('heading', { name: 'Sentence 2 of 2' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Previous' }).getAttribute('href')).toBe(
      '/books/practice/1',
    );
    expect(screen.queryByRole('link', { name: 'Next' })).toBeNull();
    const state = useDoc.getState();
    expect(state).toMatchObject({
      sentenceId: 'two',
      doc: { source: { text: 'قرأ الطالب' } },
      past: [],
      future: [],
      lastSeq: 0,
    });
    expect(state.notes).toEqual({});
    expect(state.vocab).toEqual({});
    await waitFor(() =>
      expect(lastSentence()).toMatchObject({ position: 2, bookTitle: 'Practice' }),
    );
    expect(api.savePosition).toHaveBeenLastCalledWith('practice', 2);
    expect(client.getQueryState(['books'])?.isInvalidated).toBe(false);
  });

  it('waits for the last queued snapshot before reopening a cached sentence', async () => {
    const { client, unmount } = open();
    await screen.findByRole('heading');
    let firstSave!: (result: AnalysisResponse) => void;
    let secondSave!: (result: AnalysisResponse) => void;
    vi.mocked(api.saveAnalysis)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            firstSave = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            secondSave = resolve;
          }),
      );
    useDoc.getState().undo();
    window.dispatchEvent(new Event('beforeunload'));
    useDoc.getState().redo();
    unmount();
    expect(api.saveAnalysis).toHaveBeenCalledOnce();
    open('/books/practice/1', client);
    expect(screen.getByText('Loading…')).toBeTruthy();
    await act(async () => firstSave({ ...saved, doc: bare, lastSeq: 8 }));
    expect(api.saveAnalysis).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Loading…')).toBeTruthy();
    await act(async () => secondSave({ ...saved, lastSeq: 9 }));
    await screen.findByRole('heading');
    expect(useDoc.getState()).toMatchObject({ lastSeq: 9, doc, unsaved: [] });
  });

  it('discards an invalid stored document and its undo history but retains the server sequence', async () => {
    vi.mocked(api.analysis).mockResolvedValueOnce({
      ...saved,
      doc: { ...doc, source: { ...doc.source, revision: 1.5 } },
    });
    open();
    await screen.findByRole('heading');
    const state = useDoc.getState();
    expect(state.doc?.source.revision).toBe(1);
    expect(state.doc?.source.text).toBe(sentence.sentence.text);
    expect(state).toMatchObject({ past: [], future: [], lastSeq: 7 });
  });

  it('reports sentence lookup errors without requesting an analysis or leaving the page faded on unmount', async () => {
    vi.mocked(api.sentence).mockRejectedValueOnce(new Error('book missing'));
    document.documentElement.dataset.leaving = '';
    const { unmount } = open('/');
    expect(await screen.findByText('Could not load this sentence: book missing')).toBeTruthy();
    expect(api.sentence).toHaveBeenCalledWith('', 1);
    expect(api.analysis).not.toHaveBeenCalled();
    unmount();
    expect(document.documentElement.dataset.leaving).toBeUndefined();
  });

  it('reports analysis errors without installing a blank document or changing Continue', async () => {
    vi.mocked(api.analysis).mockRejectedValueOnce(new Error('analysis unavailable'));
    open();
    expect(
      await screen.findByText('Could not load this sentence: analysis unavailable'),
    ).toBeTruthy();
    expect(useDoc.getState().doc).toBeNull();
    expect(api.savePosition).not.toHaveBeenCalled();
    expect(lastSentence()).toBeNull();
  });
});
