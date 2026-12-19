import { zValidator } from '@hono/zod-validator';
import type { AnalysisStatus } from '@tarkeeb/core';
import {
  analyses,
  books,
  type Database,
  readingPositions,
  sentences,
  startingAnalyses,
} from '@tarkeeb/db';
import { and, asc, count, eq, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { type AuthEnv, requireUser } from '../auth/session.ts';
import { readableError } from '../validation.ts';

const SlugParam = z.object({ slug: z.string().min(1) });
const SentenceParams = SlugParam.extend({
  position: z.coerce.number().int().min(1),
});
const PositionBody = z.object({ position: z.number().int().min(1) });

/** A sentence's status for this learner: their own analysis, else its starting one. */
const statusOf = sql<AnalysisStatus | null>`coalesce(${analyses.status}, ${startingAnalyses.status})`;

export function bookRoutes(db: Database) {
  return new Hono<AuthEnv>()
    .use(requireUser(db))
    .get('/', async (c) => {
      const me = c.get('user').id;
      // A sentence counts as done by the learner's own analysis, else by its starting one.
      const rows = await db
        .select({
          id: books.id,
          slug: books.slug,
          title: books.title,
          titleAr: books.titleAr,
          shortTitle: sql<string>`coalesce(${books.shortTitle}, ${books.title}, ${books.slug})`,
          author: books.author,
          source: books.source,
          license: books.license,
          sortOrder: books.sortOrder,
          contents: books.contents,
          sentenceCount: count(sentences.id),
          doneCount: sql<number>`count(*) filter (where ${statusOf} = 'complete')`.mapWith(Number),
          startedCount: sql<number>`count(*) filter (where ${statusOf} = 'in_progress')`.mapWith(
            Number,
          ),
          // Unlike count(*), min(integer) already returns an integer (or null).
          firstUnfinished: sql<number | null>`min(${sentences.position}) filter (
            where ${statusOf} is distinct from 'complete')`,
          position: readingPositions.position,
          readAt: readingPositions.updatedAt,
        })
        .from(books)
        .leftJoin(sentences, eq(sentences.bookId, books.id))
        .leftJoin(analyses, and(eq(analyses.sentenceId, sentences.id), eq(analyses.userId, me)))
        .leftJoin(startingAnalyses, eq(startingAnalyses.sentenceId, sentences.id))
        .leftJoin(
          readingPositions,
          and(eq(readingPositions.bookId, books.id), eq(readingPositions.userId, me)),
        )
        .groupBy(books.id, readingPositions.position, readingPositions.updatedAt)
        .orderBy(asc(books.sortOrder), asc(books.slug));
      return c.json(rows);
    })
    .get('/:slug/progress', zValidator('param', SlugParam, readableError('book')), async (c) => {
      const me = c.get('user').id;
      const { slug } = c.req.valid('param');
      const [book] = await db.select({ id: books.id }).from(books).where(eq(books.slug, slug));
      if (!book) return c.json({ error: `No book "${slug}"` }, 404);
      const rows = await db
        .select({ status: statusOf })
        .from(sentences)
        .leftJoin(analyses, and(eq(analyses.sentenceId, sentences.id), eq(analyses.userId, me)))
        .leftJoin(startingAnalyses, eq(startingAnalyses.sentenceId, sentences.id))
        .where(eq(sentences.bookId, book.id))
        .orderBy(asc(sentences.position));
      // One per position, in order (positions run 1…N).
      return c.json({ statuses: rows.map((r) => r.status ?? 'not_started') });
    })
    .put(
      '/:slug/position',
      zValidator('param', SlugParam, readableError('book')),
      zValidator('json', PositionBody, readableError('position')),
      async (c) => {
        const me = c.get('user').id;
        const { slug } = c.req.valid('param');
        const { position } = c.req.valid('json');
        const [book] = await db.select({ id: books.id }).from(books).where(eq(books.slug, slug));
        if (!book) return c.json({ error: `No book "${slug}"` }, 404);
        const [sentence] = await db
          .select({ id: sentences.id })
          .from(sentences)
          .where(and(eq(sentences.bookId, book.id), eq(sentences.position, position)));
        if (!sentence) return c.json({ error: `"${slug}" has no sentence ${position}` }, 404);
        await db
          .insert(readingPositions)
          .values({ userId: me, bookId: book.id, position })
          .onConflictDoUpdate({
            target: [readingPositions.userId, readingPositions.bookId],
            set: { position, updatedAt: sql`now()` },
          });
        return c.json({ position });
      },
    )
    .get(
      '/:slug/sentences/:position',
      zValidator('param', SentenceParams, readableError('sentence address')),
      async (c) => {
        const { slug, position } = c.req.valid('param');
        const [book] = await db.select().from(books).where(eq(books.slug, slug));
        if (!book) return c.json({ error: `No book "${slug}"` }, 404);

        const [sentence] = await db
          .select()
          .from(sentences)
          .where(and(eq(sentences.bookId, book.id), eq(sentences.position, position)));
        if (!sentence) return c.json({ error: `"${slug}" has no sentence ${position}` }, 404);

        const total = await db.$count(sentences, eq(sentences.bookId, book.id));

        return c.json({
          book: {
            id: book.id,
            slug: book.slug,
            title: book.title,
            titleAr: book.titleAr,
            shortTitle: book.shortTitle ?? book.title ?? book.slug,
            contents: book.contents,
          },
          sentence: {
            id: sentence.id,
            position: sentence.position,
            text: sentence.text,
            reference: sentence.reference,
          },
          total,
        });
      },
    );
}
