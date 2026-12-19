import { assembleBook, BOOK_FORMAT, newDoc } from '@tarkeeb/core';
import {
  analyses,
  books,
  createDb,
  ImportBlocked,
  importBook,
  pruneBooks,
  sentences,
} from '@tarkeeb/db';
import { and, eq, ne } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { json, signUp } from './learner.ts';

const SLUG = 'api-test-library';
const TEXTS = ['ذَهَبَ زَيْدٌ', 'قَامَ عَمْرٌو', 'جَلَسَ بَكْرٌ'];

/** A throwaway structured book: one story with two parts. */
function bookFile(texts = TEXTS) {
  const r = assembleBook({
    format: BOOK_FORMAT,
    slug: SLUG,
    title: 'API test library',
    shortTitle: 'Test',
    order: 5,
    names: { chapter: { one: 'story', many: 'stories' } },
    chapters: [
      {
        key: '1',
        num: '1',
        title: 'One',
        sections: [
          {
            key: 'a',
            num: '1.1',
            title: 'A',
            sentences: texts.slice(0, 2).map((text) => ({ text })),
          },
          { key: 'b', num: '1.2', title: 'B', sentences: texts.slice(2).map((text) => ({ text })) },
        ].filter((section) => section.sentences.length),
      },
    ],
  });
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.book;
}

interface Summary {
  slug: string;
  shortTitle: string;
  sortOrder: number;
  sentenceCount: number;
  doneCount: number;
  startedCount: number;
  position: number | null;
  readAt: string | null;
  contents: { chapters: { sections: { from: number; to: number }[] }[] } | null;
}

describe('books: Library and contents', () => {
  const { db, client } = createDb();
  const app = createApp(db);
  let me: Awaited<ReturnType<typeof signUp>>;
  let other: Awaited<ReturnType<typeof signUp>>;
  let ids: string[] = [];
  beforeAll(async () => {
    me = await signUp(app);
    other = await signUp(app);
    await importBook(db, bookFile());
    const [book] = await db.select().from(books).where(eq(books.slug, SLUG));
    ids = (
      await db
        .select({ id: sentences.id })
        .from(sentences)
        .where(eq(sentences.bookId, book?.id as string))
        .orderBy(sentences.position)
    ).map((r) => r.id);
  });
  afterAll(async () => {
    await db.delete(books).where(eq(books.slug, SLUG));
    await client.end();
  });

  const list = async (who = me) => (await (await who.request('/api/books')).json()) as Summary[];
  const mine = async (who = me) => (await list(who)).find((b) => b.slug === SLUG) as Summary;

  it('lists books by their order, with contents and the learner’s progress', async () => {
    const all = await list();
    expect(all.map((b) => b.sortOrder)).toEqual(
      [...all.map((b) => b.sortOrder)].sort((a, b) => a - b),
    );
    expect(all[0]?.slug).toBe(SLUG);
    expect(all.find((b) => b.slug === 'qisas')?.sentenceCount).toBe(208);
    const b = await mine();
    expect(b).toMatchObject({ shortTitle: 'Test', sentenceCount: 3, doneCount: 0, position: null });
    expect(b.contents?.chapters[0]?.sections.map((s) => [s.from, s.to])).toEqual([
      [1, 2],
      [3, 3],
    ]);
  });

  it('serves one status per position, the learner’s own', async () => {
    await db.insert(analyses).values([
      {
        userId: me.user.id,
        sentenceId: ids[0] as string,
        graph: newDoc(TEXTS[0] as string),
        schemaVersion: 2,
        registryVersion: 'x',
        status: 'complete',
      },
      {
        userId: me.user.id,
        sentenceId: ids[1] as string,
        graph: newDoc(TEXTS[1] as string),
        schemaVersion: 2,
        registryVersion: 'x',
        status: 'in_progress',
      },
    ]);
    const res = await me.request(`/api/books/${SLUG}/progress`);
    expect(await res.json()).toEqual({ statuses: ['complete', 'in_progress', 'not_started'] });
    expect(await mine()).toMatchObject({ doneCount: 1, startedCount: 1 });
    const theirs = await other.request(`/api/books/${SLUG}/progress`);
    expect(await theirs.json()).toEqual({
      statuses: ['not_started', 'not_started', 'not_started'],
    });
    expect((await me.request('/api/books/nope/progress')).status).toBe(404);
  });

  it('remembers where each learner is in a book', async () => {
    const res = await me.request(`/api/books/${SLUG}/position`, json('PUT', { position: 2 }));
    expect(res.status).toBe(200);
    const b = await mine();
    expect(b.position).toBe(2);
    expect(b.readAt).toBeTruthy();
    expect((await mine(other)).position).toBeNull();
    await me.request(`/api/books/${SLUG}/position`, json('PUT', { position: 3 }));
    expect((await mine()).position).toBe(3);
    expect(
      (await me.request(`/api/books/${SLUG}/position`, json('PUT', { position: 9 }))).status,
    ).toBe(404);
    expect(
      (await me.request(`/api/books/${SLUG}/position`, json('PUT', { position: 0 }))).status,
    ).toBe(400);
    expect(
      (await me.request('/api/books/nope/position', json('PUT', { position: 1 }))).status,
    ).toBe(404);
  });

  it('serves the book’s contents with a sentence', async () => {
    const res = await me.request(`/api/books/${SLUG}/sentences/3`);
    const body = (await res.json()) as { book: { shortTitle: string; contents: unknown } };
    expect(body.book.shortTitle).toBe('Test');
    expect(body.book.contents).toMatchObject({ total: 3 });
  });

  it('uses a legacy book’s title or slug and reports no unfinished position when complete', async () => {
    const slug = 'api-test-legacy';
    const [book] = await db.insert(books).values({ slug, title: 'Legacy' }).returning();
    if (!book) throw new Error('No test book');
    try {
      const doc = newDoc('ذَهَبَ زَيْدٌ');
      const [sentence] = await db
        .insert(sentences)
        .values({ bookId: book.id, position: 1, text: doc.source.text })
        .returning();
      if (!sentence) throw new Error('No test sentence');
      const load = async () => (await me.request(`/api/books/${slug}/sentences/1`)).json();
      expect(await load()).toMatchObject({ book: { shortTitle: 'Legacy' }, total: 1 });
      await db.update(books).set({ title: null }).where(eq(books.id, book.id));
      expect(await load()).toMatchObject({ book: { shortTitle: slug }, total: 1 });
      await db.insert(analyses).values({
        userId: me.user.id,
        sentenceId: sentence.id,
        graph: doc,
        schemaVersion: 2,
        registryVersion: doc.registry.version,
        status: 'complete',
      });
      const summary = async (who: typeof me) => (await list(who)).find((b) => b.slug === slug);
      expect(await summary(me)).toMatchObject({ firstUnfinished: null, doneCount: 1 });
      expect(await summary(other)).toMatchObject({ firstUnfinished: 1, doneCount: 0 });
    } finally {
      await db.delete(books).where(eq(books.id, book.id));
    }
  });

  it('refuses an import that would change or drop a sentence a learner has work on', async () => {
    await expect(importBook(db, bookFile(['نَصٌّ آخَرُ', ...TEXTS.slice(1)]))).rejects.toThrow(
      ImportBlocked,
    );
    await expect(importBook(db, bookFile(TEXTS.slice(0, 1)))).rejects.toThrow(ImportBlocked);
    // A sentence no one has worked on may change; the refused imports changed nothing.
    const r = await importBook(db, bookFile([...TEXTS.slice(0, 2), 'نَامَ خَالِدٌ']));
    expect(r).toMatchObject({ changed: 1, removed: 0, added: 0 });
    const [first] = await db
      .select()
      .from(sentences)
      .where(eq(sentences.id, ids[0] as string));
    expect(first?.text).toBe(TEXTS[0]);
  });

  it('prunes a book no file names only when no one has work in it', async () => {
    const keep = (
      await db.select({ slug: books.slug }).from(books).where(ne(books.slug, SLUG))
    ).map((b) => b.slug);
    expect(await pruneBooks(db, keep)).toEqual({ pruned: [], kept: [SLUG] });
    await db.delete(analyses).where(and(eq(analyses.userId, me.user.id)));
    expect(await pruneBooks(db, keep)).toEqual({ pruned: [SLUG], kept: [] });
  });
});
