import { useQuery } from '@tanstack/react-query';
import { type AnalysisStatus, type BookContents, flatContents, where } from '@tarkeeb/core';
import { api, type BookSummary } from '../app/api.ts';

/** Every book with the learner's progress and place in it (the Library, the Books tab). */
export const useBooks = () => useQuery({ queryKey: ['books'], queryFn: api.books });

/** The learner's status of each sentence of a book (the contents' squares). */
export const useProgress = (slug: string | null) =>
  useQuery({
    queryKey: ['progress', slug],
    queryFn: () => api.progress(slug as string),
    enabled: slug !== null,
  });

export const contentsOf = (b: { contents: BookContents | null; sentenceCount: number }) =>
  b.contents ?? flatContents(b.sentenceCount);

export const sentenceHref = (slug: string, position: number) => `/books/${slug}/${position}`;

/** A book opens where the learner was, else at its first sentence. */
export const openAt = (b: Pick<BookSummary, 'position'>) => b.position ?? 1;

type Counts = Pick<BookSummary, 'doneCount' | 'startedCount' | 'sentenceCount'>;

/** "Not started", "Started", "12 of 208 done", "Complete". */
export function statusText(b: Counts) {
  if (b.sentenceCount > 0 && b.doneCount === b.sentenceCount) return 'Complete';
  if (b.doneCount > 0) return `${b.doneCount} of ${b.sentenceCount} done`;
  return b.startedCount > 0 ? 'Started' : 'Not started';
}

export const percentDone = (b: Counts) =>
  b.sentenceCount ? Math.round((100 * b.doneCount) / b.sentenceCount) : 0;

/** The book on the Continue card: the one read last, else the first in the Library. */
export function continueBook(books: BookSummary[]) {
  const read = books
    .filter((b): b is BookSummary & { readAt: string } => !!b.readAt)
    .sort((a, b) => b.readAt.localeCompare(a.readAt));
  const book = read[0] ?? books[0];
  return book ? { book, started: read.length > 0 } : null;
}

/** The letter on a book's small cover: the first of its Arabic title. */
export const initialOf = (b: Pick<BookSummary, 'slug' | 'title' | 'titleAr'>) =>
  Array.from((b.titleAr ?? b.title ?? b.slug).trim())[0] ?? '';

/** How many of positions from…to (inclusive) have each status. */
export function tally(statuses: AnalysisStatus[] | undefined, from: number, to: number) {
  let done = 0;
  let started = 0;
  for (let p = from; p <= to; p++) {
    const s = statuses?.[p - 1];
    if (s === 'complete') done++;
    else if (s === 'in_progress') started++;
  }
  return { done, started, total: to - from + 1 };
}

/**
 * Names a sentence the way the editor does ("Qisas 1.4", "Sentence 3"),
 * from the books list; until it has loaded, by its position in the book.
 */
export function usePlaceOf() {
  const books = useBooks();
  return (slug: string, position: number) => {
    const b = books.data?.find((x) => x.slug === slug);
    if (!b) return { label: slug, title: `Sentence ${position}` };
    const w = where(b, position, b.sentenceCount);
    return { label: w.label, title: w.title };
  };
}
