import { Capacitor } from '@capacitor/core';
import type {
  AnalysisDoc,
  AnalysisStatus,
  BookContents,
  History,
  IsmEntry,
  LogEntry,
  ParticleEntry,
  UserTerm,
  VerbEntry,
} from '@tarkeeb/core';
import type { DiagramNotes, VocabMarks } from '../editor/store.ts';
import { nativeRequest, type WriteMethod } from './mobile.ts';

export interface BookSummary {
  id: string;
  slug: string;
  /** English title, when the book has one (titles are never machine-translated). */
  title: string | null;
  titleAr: string | null;
  /** Used in labels ("Qisas 1.4: …"). */
  shortTitle: string;
  author: string | null;
  sortOrder: number;
  /** Chapters and sections with the positions they span (null on a book imported before). */
  contents: BookContents | null;
  sentenceCount: number;
  /** The learner's sentences done (complete) and started (in progress). */
  doneCount: number;
  startedCount: number;
  firstUnfinished: number | null;
  /** Where the learner is in the book (the sentence last opened), and when they were there. */
  position: number | null;
  readAt: string | null;
}

export interface SentenceResponse {
  book: {
    id: string;
    slug: string;
    title: string | null;
    titleAr: string | null;
    shortTitle: string;
    contents: BookContents | null;
  };
  sentence: { id: string; position: number; text: string; reference: string | null };
  total: number;
}

export interface AnalysisResponse {
  sentenceId: string;
  status: AnalysisStatus;
  /** The analysis document of the tarkīb spec, or null when none is saved yet. */
  doc: AnalysisDoc | null;
  /** "In a vocab bank" marks: leaf node id → bank and entry. */
  vocab: VocabMarks;
  /** The learner's notes and highlights on parts and groups. */
  notes: DiagramNotes;
  /** The undo and redo stacks rebuilt from the saved edit history, and its last sequence number. */
  history: History;
  lastSeq: number;
  updatedAt: string | null;
}

/** The signed-in learner. */
export interface Account {
  id: string;
  username: string;
}

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let onSignedOut = () => {};
/**
 * Called when the API answers 401 outside /auth: the session ended (expired, or signed out in
 * another tab), so the app shows the sign-in form again.
 */
export function whenSignedOut(handler: () => void) {
  onSignedOut = handler;
}

type Path = `/${string}`;

async function request<T>(
  path: Path,
  init?: { method: WriteMethod; body: string | undefined },
): Promise<T> {
  const endpoint = `/api${path}` as const;
  const res = Capacitor.isNativePlatform()
    ? await nativeRequest(endpoint, init?.method, init?.body)
    : await fetch(endpoint, {
        ...init,
        // A delete sent as the page closes (Remove with Undo) must still reach the server.
        keepalive: init?.method === 'DELETE',
        headers: init?.body ? { 'content-type': 'application/json' } : undefined,
      });
  if (res.status === 401 && !path.startsWith('/auth/')) onSignedOut();
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: string;
      message?: string;
    } | null;
    throw new ApiError(res.status, body?.message ?? body?.error ?? res.statusText);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const get = <T>(path: Path) => request<T>(path);
const send = <T>(method: WriteMethod, path: Path, body?: unknown) =>
  request<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export type BankSlug = 'isms' | 'verbs' | 'particles';
export const BANK_SLUG = { ism: 'isms', fil: 'verbs', harf: 'particles' } as const;

export interface EntryTypes {
  isms: IsmEntry;
  verbs: VerbEntry;
  particles: ParticleEntry;
}

export interface SeenIn {
  sentenceId: string;
  nodeId: string;
  position: number;
  text: string;
  bookSlug: string;
  bookTitle: string;
  /** Index of the word (among printed words) to underline, or null if it was re-split. */
  wordIndex: number | null;
}

export interface VocabRecord<B extends BankSlug> {
  id: string;
  entry: EntryTypes[B];
  seenIn: SeenIn[];
}

export interface Occurrence {
  sentenceId: string;
  /** The leaf node of the part. */
  nodeId: string;
}

export const api = {
  /** Who is signed in (`user` is null when no one is). */
  me: () => get<{ user: Account | null }>('/auth/me'),
  signIn: (username: string, password: string) =>
    send<{ user: Account }>('POST', '/auth/login', { username, password }),
  signUp: (username: string, password: string) =>
    send<{ user: Account }>('POST', '/auth/signup', { username, password }),
  signOut: () => send<void>('POST', '/auth/logout'),

  books: () => get<BookSummary[]>('/books'),
  sentence: (slug: string, position: number) =>
    get<SentenceResponse>(`/books/${encodeURIComponent(slug)}/sentences/${position}`),
  /** The learner's status of every sentence of a book, by position (index 0 = sentence 1). */
  progress: (slug: string) =>
    get<{ statuses: AnalysisStatus[] }>(`/books/${encodeURIComponent(slug)}/progress`),
  /** Remember where the learner is in a book (the Library opens it there). */
  savePosition: (slug: string, position: number) =>
    send<{ position: number }>('PUT', `/books/${encodeURIComponent(slug)}/position`, { position }),
  analysis: (sentenceId: string) => get<AnalysisResponse>(`/analyses/${sentenceId}`),
  /** Set one note (an empty one without a highlight is removed); returns all the notes. */
  saveNote: (sentenceId: string, nodeId: string, note: { text: string; highlight: boolean }) =>
    send<DiagramNotes>('PUT', `/analyses/${sentenceId}/notes/${encodeURIComponent(nodeId)}`, note),
  /** Custom terms (spec §12 user overlays). */
  terms: () => get<UserTerm[]>('/terms'),
  saveTerm: (t: UserTerm) => send<UserTerm>('PUT', '/terms', t),
  deleteTerm: (id: string) => send<null>('DELETE', `/terms/${id.slice('user/'.length)}`),
  /** Role id → how often it is used across the learner's saved analyses (gap G17). */
  roleUsage: () => get<Record<string, number>>('/analyses/role-usage'),
  saveAnalysis: (sentenceId: string, doc: AnalysisDoc, log: LogEntry[], ownerId: string) =>
    send<AnalysisResponse>('PUT', `/analyses/${sentenceId}`, { doc, log, ownerId }),

  vocabCounts: () => get<Record<BankSlug, number>>('/vocab/counts'),
  vocab: <B extends BankSlug>(bank: B) => get<VocabRecord<B>[]>(`/vocab/${bank}`),
  vocabEntry: <B extends BankSlug>(bank: B, id: string) =>
    get<VocabRecord<B>>(`/vocab/${bank}/${id}`),
  createVocab: <B extends BankSlug>(bank: B, entry: EntryTypes[B], occurrence?: Occurrence) =>
    send<{ id: string }>('POST', `/vocab/${bank}`, { entry, occurrence }),
  updateVocab: <B extends BankSlug>(
    bank: B,
    id: string,
    entry: EntryTypes[B],
    occurrence?: Occurrence,
  ) => send<{ id: string }>('PUT', `/vocab/${bank}/${id}`, { entry, occurrence }),
  deleteVocab: (bank: BankSlug, id: string) => send<void>('DELETE', `/vocab/${bank}/${id}`),
};
