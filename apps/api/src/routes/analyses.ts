import { zValidator } from '@hono/zod-validator';
import {
  checkIntegrity,
  checkSchema,
  docStatus,
  historyFromLog,
  type LogEntry,
  parseDoc,
  roleUsage,
} from '@tarkeeb/core';
import {
  analyses,
  analysisNotes,
  analysisOps,
  type Database,
  sentences,
  startingAnalyses,
  vocabOccurrences,
} from '@tarkeeb/db';
import { and, asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { type AuthEnv, requireUser } from '../auth/session.ts';
import { readableError } from '../validation.ts';

const Params = z.object({ sentenceId: z.uuid() });

/** The learner's "in a vocab bank" marks on a sentence: leaf node id → bank and entry. */
async function vocabMarks(db: Database, userId: string, sentenceId: string) {
  const rows = await db
    .select()
    .from(vocabOccurrences)
    .where(and(eq(vocabOccurrences.userId, userId), eq(vocabOccurrences.sentenceId, sentenceId)));
  return Object.fromEntries(
    rows.map((r) => [
      r.segmentId,
      r.ismId
        ? { bank: 'ism', entryId: r.ismId }
        : r.verbId
          ? { bank: 'fil', entryId: r.verbId }
          : { bank: 'harf', entryId: r.particleId },
    ]),
  );
}

/** The learner's notes and highlights on the diagram: node id → note. */
async function notesOf(db: Database, userId: string, sentenceId: string) {
  const rows = await db
    .select()
    .from(analysisNotes)
    .where(and(eq(analysisNotes.userId, userId), eq(analysisNotes.sentenceId, sentenceId)));
  return Object.fromEntries(rows.map((r) => [r.nodeId, { text: r.text, highlight: r.highlight }]));
}

const NoteParams = Params.extend({ nodeId: z.string().min(1).max(200) });
const Note = z.object({ text: z.string().max(4000), highlight: z.boolean() });

/** New entries of the edit history, sent with the document by autosave (spec §13.1). */
const Log = z.array(
  z.object({
    seq: z.number().int().min(1),
    kind: z.enum(['do', 'undo', 'redo']),
    op: z.looseObject({ op: z.string() }),
    inverse: z.looseObject({ op: z.string() }),
  }),
);

/** The undo/redo stacks rebuilt from the log, and the last sequence number. */
async function history(db: Database, analysisId: string | undefined) {
  if (!analysisId) return { history: { past: [], future: [] }, lastSeq: 0 };
  const rows = await db
    .select()
    .from(analysisOps)
    .where(eq(analysisOps.analysisId, analysisId))
    .orderBy(asc(analysisOps.seq));
  const log = rows.map((r) => ({
    seq: r.seq,
    kind: r.kind,
    op: r.op,
    inverse: r.inverse,
  })) as LogEntry[];
  return { history: historyFromLog(log), lastSeq: rows.at(-1)?.seq ?? 0 };
}

const invalid = (issues: { path: string; message: string }[]) => ({
  error: 'Invalid analysis document',
  message: issues.map((i) => `${i.path}: ${i.message}`).join('\n'),
  issues,
});

export function analysisRoutes(db: Database) {
  return (
    new Hono<AuthEnv>()
      .use(requireUser(db))
      // How often each role is used across the learner's analyses (role menus rank by it, G17).
      .get('/role-usage', async (c) => {
        const rows = await db
          .select({ graph: analyses.graph })
          .from(analyses)
          .where(eq(analyses.userId, c.get('user').id));
        return c.json(roleUsage(rows.map((r) => r.graph as { nodes: Record<string, unknown> })));
      })
      // The learner's analysis; else the sentence's starting analysis (their first edit saves a
      // copy of it as their own); else none.
      .get('/:sentenceId', zValidator('param', Params, readableError('sentence id')), async (c) => {
        const { sentenceId } = c.req.valid('param');
        const me = c.get('user').id;
        const [sentence] = await db
          .select({ id: sentences.id })
          .from(sentences)
          .where(eq(sentences.id, sentenceId));
        if (!sentence) return c.json({ error: 'No such sentence' }, 404);

        const [row] = await db
          .select()
          .from(analyses)
          .where(and(eq(analyses.userId, me), eq(analyses.sentenceId, sentenceId)));
        const [starting] = row
          ? []
          : await db
              .select()
              .from(startingAnalyses)
              .where(eq(startingAnalyses.sentenceId, sentenceId));
        const vocab = await vocabMarks(db, me, sentenceId);
        const notes = await notesOf(db, me, sentenceId);
        const h = await history(db, row?.id);
        return c.json({
          sentenceId,
          status: row?.status ?? starting?.status ?? 'not_started',
          doc: row?.graph ?? starting?.graph ?? null,
          vocab,
          notes,
          ...h,
          updatedAt: row?.updatedAt ?? null,
        });
      })
      .put('/:sentenceId', zValidator('param', Params, readableError('sentence id')), async (c) => {
        const { sentenceId } = c.req.valid('param');
        const me = c.get('user').id;
        const raw = await c.req.json().catch(() => null);
        // Older clients send a bare document or { doc, log }. An owner is a precondition,
        // never the identity to write as: another tab may have changed the session.
        const envelope = raw && typeof raw === 'object' && 'doc' in raw;
        if (envelope && 'ownerId' in raw && raw.ownerId !== me) {
          return c.json({ error: 'Account changed. Reload before editing.' }, 409);
        }
        const body = envelope ? (raw as { doc: unknown }).doc : raw;
        const log = Log.safeParse(envelope ? ((raw as { log?: unknown }).log ?? []) : []);
        if (!log.success) {
          return c.json(
            invalid(
              log.error.issues.map((i) => ({
                path: `log.${i.path.join('.')}`,
                message: i.message,
              })),
            ),
            400,
          );
        }
        // Only the spec's integrity invariants (I1–I8) block a save; grammar never does (§14).
        const schemaIssues = checkSchema(body);
        if (schemaIssues.length) {
          return c.json(
            invalid(schemaIssues.map((m) => ({ path: m.split(':')[0] || '(root)', message: m }))),
            400,
          );
        }
        const doc = parseDoc(body);
        const errs = checkIntegrity(doc).filter((i) => i.severity === 'error');
        if (errs.length) {
          return c.json(invalid(errs.map((e) => ({ path: e.code, message: e.message }))), 400);
        }

        const [sentence] = await db
          .select({ id: sentences.id, text: sentences.text })
          .from(sentences)
          .where(eq(sentences.id, sentenceId));
        if (!sentence) return c.json({ error: 'No such sentence' }, 404);
        if (doc.source.text !== sentence.text.normalize('NFC')) {
          return c.json(
            invalid([{ path: 'source.text', message: 'does not match the stored sentence text' }]),
            400,
          );
        }

        const values = {
          graph: doc,
          schemaVersion: 2,
          registryVersion: doc.registry.version,
          status: docStatus(doc),
        };
        const [row] = await db
          .insert(analyses)
          .values({ userId: me, sentenceId, ...values })
          .onConflictDoUpdate({ target: [analyses.userId, analyses.sentenceId], set: values })
          .returning();
        if (row && log.data.length) {
          await db
            .insert(analysisOps)
            .values(log.data.map((e) => ({ analysisId: row.id, ...e })))
            .onConflictDoNothing();
        }
        return c.json({
          sentenceId,
          status: row?.status,
          doc: row?.graph,
          vocab: await vocabMarks(db, me, sentenceId),
          notes: await notesOf(db, me, sentenceId),
          ...(await history(db, row?.id)),
          updatedAt: row?.updatedAt,
        });
      })
      // One note on a part or group; an empty note without a highlight is removed.
      .put(
        '/:sentenceId/notes/:nodeId',
        zValidator('param', NoteParams, readableError('note target')),
        zValidator('json', Note, readableError('note')),
        async (c) => {
          const { sentenceId, nodeId } = c.req.valid('param');
          const note = c.req.valid('json');
          const me = c.get('user').id;
          const [sentence] = await db
            .select({ id: sentences.id })
            .from(sentences)
            .where(eq(sentences.id, sentenceId));
          if (!sentence) return c.json({ error: 'No such sentence' }, 404);
          const text = note.text.trim();
          if (!text && !note.highlight) {
            await db
              .delete(analysisNotes)
              .where(
                and(
                  eq(analysisNotes.userId, me),
                  eq(analysisNotes.sentenceId, sentenceId),
                  eq(analysisNotes.nodeId, nodeId),
                ),
              );
          } else {
            await db
              .insert(analysisNotes)
              .values({ userId: me, sentenceId, nodeId, text, highlight: note.highlight })
              .onConflictDoUpdate({
                target: [analysisNotes.userId, analysisNotes.sentenceId, analysisNotes.nodeId],
                set: { text, highlight: note.highlight },
              });
          }
          return c.json(await notesOf(db, me, sentenceId));
        },
      )
  );
}
