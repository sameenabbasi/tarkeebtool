import { zValidator } from '@hono/zod-validator';
import { type Bank, IsmEntry, ParticleEntry, VerbEntry } from '@tarkeeb/core';
import {
  analyses,
  books,
  type Database,
  sentences,
  startingAnalyses,
  vocabIsms,
  vocabOccurrences,
  vocabParticles,
  vocabVerbs,
} from '@tarkeeb/db';
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { type AuthEnv, requireUser } from '../auth/session.ts';
import { readableError } from '../validation.ts';

const BANKS = { isms: 'ism', verbs: 'fil', particles: 'harf' } as const satisfies Record<
  string,
  Bank
>;
type BankSlug = keyof typeof BANKS;

const BankParam = z.object({ bank: z.enum(['isms', 'verbs', 'particles']) });
const EntryParam = BankParam.extend({ id: z.uuid() });
/** Where the entry was seen: a sentence and the leaf node of the part. */
const Occurrence = z.object({ sentenceId: z.uuid(), nodeId: z.string().min(1) });

const bodySchemas = {
  isms: z.object({ entry: IsmEntry, occurrence: Occurrence.optional() }),
  verbs: z.object({ entry: VerbEntry, occurrence: Occurrence.optional() }),
  particles: z.object({ entry: ParticleEntry, occurrence: Occurrence.optional() }),
};

const tables = { isms: vocabIsms, verbs: vocabVerbs, particles: vocabParticles };
const fkColumn = {
  isms: vocabOccurrences.ismId,
  verbs: vocabOccurrences.verbId,
  particles: vocabOccurrences.particleId,
};
const fkKey = { isms: 'ismId', verbs: 'verbId', particles: 'particleId' } as const;

type Row<B extends BankSlug> = (typeof tables)[B]['$inferSelect'];

/**
 * A row as the API serves it: the entry, its facts always present (`{}` when none is recorded;
 * the verb form is `facts['attr/verb_form']`, migration 0010).
 */
function toEntry(bank: BankSlug, row: Row<BankSlug>) {
  const facts = row.facts ?? {};
  if (bank === 'isms') {
    const r = row as Row<'isms'>;
    return {
      singular: r.singular,
      soundPlurals: r.soundPlurals,
      brokenPlurals: r.brokenPlurals,
      english: r.english,
      root: r.root,
      facts,
      note: r.note ?? undefined,
    };
  }
  if (bank === 'verbs') {
    const r = row as Row<'verbs'>;
    return {
      past: r.past,
      present: r.present,
      masdars: r.masdars,
      english: r.english,
      root: r.root,
      facts,
      note: r.note ?? undefined,
    };
  }
  const r = row as Row<'particles'>;
  return { particle: r.particle, meaning: r.meaning, facts, note: r.note ?? undefined };
}

/** An entry as a row. Its facts were checked by core (`entryFactsErrors`) when it was parsed. */
function toRow(bank: BankSlug, entry: z.infer<(typeof bodySchemas)[BankSlug]>['entry']) {
  const note = entry.note?.trim() ? entry.note : null;
  const facts = entry.facts ?? {};
  if (bank === 'verbs') {
    const v = entry as VerbEntry;
    return {
      past: v.past,
      present: v.present,
      masdars: v.masdars,
      english: v.english,
      root: v.root,
      facts,
      note,
    };
  }
  return { ...entry, facts, note };
}

/** Where each of the learner's entries was seen: sentence, its book, and which word to underline. */
async function occurrencesFor(db: Database, userId: string, bank: BankSlug, ids: string[]) {
  if (ids.length === 0) return new Map<string, unknown[]>();
  const fk = fkColumn[bank];
  const rows = await db
    .select({
      entryId: fk,
      segmentId: vocabOccurrences.segmentId,
      sentenceId: sentences.id,
      position: sentences.position,
      text: sentences.text,
      bookSlug: books.slug,
      // The English title; a book with none is named by its short title.
      bookTitle: sql<string>`coalesce(${books.title}, ${books.shortTitle}, ${books.slug})`,
      graph: analyses.graph,
      startingGraph: startingAnalyses.graph,
    })
    .from(vocabOccurrences)
    .innerJoin(sentences, eq(sentences.id, vocabOccurrences.sentenceId))
    .innerJoin(books, eq(books.id, sentences.bookId))
    .leftJoin(analyses, and(eq(analyses.sentenceId, sentences.id), eq(analyses.userId, userId)))
    .leftJoin(startingAnalyses, eq(startingAnalyses.sentenceId, sentences.id))
    .where(and(eq(vocabOccurrences.userId, userId), inArray(fk, ids)))
    .orderBy(asc(books.sortOrder), asc(sentences.position));

  const out = new Map<string, unknown[]>();
  for (const r of rows) {
    // The learner's analysis, or the starting one they haven't edited yet.
    const graph = r.graph ?? r.startingGraph;
    const leaf = graph?.nodes[r.segmentId];
    const seg = leaf?.kind === 'leaf' ? graph?.segments[leaf.segmentId] : undefined;
    const wordIndex = seg ? seg.wordIndex : -1;
    const list = out.get(r.entryId as string) ?? [];
    list.push({
      sentenceId: r.sentenceId,
      nodeId: r.segmentId,
      position: r.position,
      text: r.text,
      bookSlug: r.bookSlug,
      bookTitle: r.bookTitle,
      wordIndex: wordIndex < 0 ? null : wordIndex,
    });
    out.set(r.entryId as string, list);
  }
  return out;
}

/** Record that one of the learner's entries was seen at a part (one entry per part each). */
async function linkOccurrence(
  db: Database,
  userId: string,
  bank: BankSlug,
  entryId: string,
  occ: z.infer<typeof Occurrence> | undefined,
) {
  if (!occ) return;
  await db
    .delete(vocabOccurrences)
    .where(
      and(
        eq(vocabOccurrences.userId, userId),
        eq(vocabOccurrences.sentenceId, occ.sentenceId),
        eq(vocabOccurrences.segmentId, occ.nodeId),
      ),
    );
  await db.insert(vocabOccurrences).values({
    userId,
    sentenceId: occ.sentenceId,
    segmentId: occ.nodeId,
    [fkKey[bank]]: entryId,
  });
}

export function vocabRoutes(db: Database) {
  return new Hono<AuthEnv>()
    .use(requireUser(db))
    .get('/counts', async (c) => {
      const me = c.get('user').id;
      const [[isms], [verbs], [particles]] = await Promise.all([
        db.select({ n: count() }).from(vocabIsms).where(eq(vocabIsms.userId, me)),
        db.select({ n: count() }).from(vocabVerbs).where(eq(vocabVerbs.userId, me)),
        db.select({ n: count() }).from(vocabParticles).where(eq(vocabParticles.userId, me)),
      ]);
      return c.json({ isms: isms?.n ?? 0, verbs: verbs?.n ?? 0, particles: particles?.n ?? 0 });
    })
    .get('/:bank', zValidator('param', BankParam, readableError('bank')), async (c) => {
      const { bank } = c.req.valid('param');
      const me = c.get('user').id;
      const table = tables[bank];
      const rows = (await db
        .select()
        .from(table)
        .where(eq(table.userId, me))
        .orderBy(asc(table.createdAt))) as Row<BankSlug>[];
      const occ = await occurrencesFor(
        db,
        me,
        bank,
        rows.map((r) => r.id),
      );
      return c.json(
        rows.map((r) => ({ id: r.id, entry: toEntry(bank, r), seenIn: occ.get(r.id) ?? [] })),
      );
    })
    .get(
      '/:bank/:id',
      zValidator('param', EntryParam, readableError('entry address')),
      async (c) => {
        const { bank, id } = c.req.valid('param');
        const me = c.get('user').id;
        const table = tables[bank];
        const [row] = (await db
          .select()
          .from(table)
          .where(and(eq(table.id, id), eq(table.userId, me)))) as Row<BankSlug>[];
        if (!row) return c.json({ error: 'No such entry' }, 404);
        const occ = await occurrencesFor(db, me, bank, [id]);
        return c.json({ id, entry: toEntry(bank, row), seenIn: occ.get(id) ?? [] });
      },
    )
    .post('/:bank', zValidator('param', BankParam, readableError('bank')), async (c) => {
      const { bank } = c.req.valid('param');
      const me = c.get('user').id;
      const parsed = bodySchemas[bank].safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) return readableError('vocab entry')(parsed, c) as Response;
      const table = tables[bank];
      const [row] = (await db
        .insert(table)
        .values({ ...toRow(bank, parsed.data.entry), userId: me } as never)
        .returning()) as Row<BankSlug>[];
      if (!row) throw new Error('insert returned nothing');
      await linkOccurrence(db, me, bank, row.id, parsed.data.occurrence);
      return c.json({ id: row.id, bank: BANKS[bank], entry: toEntry(bank, row) }, 201);
    })
    .put(
      '/:bank/:id',
      zValidator('param', EntryParam, readableError('entry address')),
      async (c) => {
        const { bank, id } = c.req.valid('param');
        const me = c.get('user').id;
        const parsed = bodySchemas[bank].safeParse(await c.req.json().catch(() => null));
        if (!parsed.success) return readableError('vocab entry')(parsed, c) as Response;
        const table = tables[bank];
        const [row] = (await db
          .update(table)
          .set(toRow(bank, parsed.data.entry) as never)
          .where(and(eq(table.id, id), eq(table.userId, me)))
          .returning()) as Row<BankSlug>[];
        if (!row) return c.json({ error: 'No such entry' }, 404);
        await linkOccurrence(db, me, bank, id, parsed.data.occurrence);
        return c.json({ id, bank: BANKS[bank], entry: toEntry(bank, row) });
      },
    )
    .delete(
      '/:bank/:id',
      zValidator('param', EntryParam, readableError('entry address')),
      async (c) => {
        const { bank, id } = c.req.valid('param');
        const table = tables[bank];
        // Its occurrences go with it (ON DELETE CASCADE), and with them the "in vocab bank" marks.
        await db.delete(table).where(and(eq(table.id, id), eq(table.userId, c.get('user').id)));
        return c.body(null, 204);
      },
    );
}
