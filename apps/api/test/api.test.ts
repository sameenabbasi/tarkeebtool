import { readdirSync, readFileSync } from 'node:fs';
import { newDoc, parseDoc } from '@tarkeeb/core';
import { analyses, books, createDb, sentences, vocabOccurrences } from '@tarkeeb/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { json, signUp } from './learner.ts';

const examplesDir = new URL('../../../docs/tarkib-spec/examples/', import.meta.url).pathname;
const exampleNames = readdirSync(examplesDir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -5))
  .sort();
const loadExample = (name: string) =>
  parseDoc(JSON.parse(readFileSync(`${examplesDir}${name}.json`, 'utf8')));

// Runs against the devenv test database (see vitest.config.ts), migrated + seeded, as a learner
// signed up for this file.
describe('api', () => {
  const { db, client } = createDb();
  const app = createApp(db);
  let me: Awaited<ReturnType<typeof signUp>>;
  beforeAll(async () => {
    me = await signUp(app);
  });
  afterAll(() => client.end());
  // The e2e run shares this database: start each test from a clean practice sentence.
  beforeEach(async () => {
    const [s] = await db
      .select({ id: sentences.id })
      .from(sentences)
      .where(eq(sentences.text, 'ذَهَبْتُ مِنَ البَيْتِ إِلَى المَسْجِدِ'));
    if (!s) return;
    await db.delete(vocabOccurrences).where(eq(vocabOccurrences.sentenceId, s.id));
    await db.delete(analyses).where(eq(analyses.sentenceId, s.id));
  });

  it('GET /api/health runs select 1', async () => {
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, db: 'up' });
  });

  it('returns a JSON 404 for unknown routes', async () => {
    const res = await app.request('/api/no-such-route');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not found' });
  });

  it('GET /api/books lists the practice book', async () => {
    const res = await me.request('/api/books');
    const books = (await res.json()) as { slug: string; sentenceCount: number }[];
    expect(books.find((b) => b.slug === 'practice-sentences')?.sentenceCount).toBeGreaterThan(0);
  });

  it('GET a sentence by book and position', async () => {
    const res = await me.request('/api/books/practice-sentences/sentences/1');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { sentence: { text: string }; total: number };
    expect(body.sentence.text).toBe('ذَهَبْتُ مِنَ البَيْتِ إِلَى المَسْجِدِ');
    expect(body.total).toBeGreaterThan(0);
  });

  it('404s unknown books and positions', async () => {
    expect((await me.request('/api/books/nope/sentences/1')).status).toBe(404);
    expect((await me.request('/api/books/practice-sentences/sentences/999')).status).toBe(404);
  });

  const put = (sentenceId: string, body: unknown) =>
    me.request(`/api/analyses/${sentenceId}`, json('PUT', body));
  const practice = async () =>
    (
      (await (await me.request('/api/books/practice-sentences/sentences/1')).json()) as {
        sentence: { id: string; text: string };
      }
    ).sentence;

  it('rejects reads, saves and notes for a missing sentence', async () => {
    const path = '/api/analyses/00000000-0000-4000-8000-000000000000';
    for (const res of [
      await me.request(path),
      await me.request(path, json('PUT', { doc: newDoc('ذَهَبَ زَيْدٌ') })),
      await me.request(`${path}/notes/n1`, json('PUT', { text: 'note', highlight: false })),
    ]) {
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'No such sentence' });
    }
  });

  it('reports malformed JSON at the document root without overwriting the saved analysis', async () => {
    const s = await practice();
    const doc = newDoc(s.text);
    const saved = await put(s.id, { doc });
    expect(await saved.json()).toMatchObject({
      doc,
      lastSeq: 0,
      history: { past: [], future: [] },
    });
    const path = `/api/analyses/${s.id}`;
    const res = await me.request(path, { method: 'PUT', body: '{' });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: 'Invalid analysis document',
      issues: [{ path: '(root)' }],
    });
    expect(await (await me.request(path)).json()).toMatchObject({ doc });
  });

  it('PUT with a malformed document returns 400 and a readable error (I8)', async () => {
    const res = await put('00000000-0000-4000-8000-000000000000', { schema: 'x', nodes: 'x' });
    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      error: string;
      message: string;
      issues: { path: string }[];
    };
    expect(body.error).toBe('Invalid analysis document');
    expect(body.issues.map((i) => i.path)).toEqual(expect.arrayContaining(['schema', 'nodes']));
  });

  it('PUT refuses a document that breaks an integrity invariant, and one for another text', async () => {
    const s = await practice();
    const doc = newDoc(s.text);
    const root = doc.nodes[doc.roots[0] as string];
    if (root?.kind === 'composition') root.children.push({ id: 'x', childId: 'nope', role: null });
    const res = await put(s.id, doc);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { issues: { path: string }[] }).issues[0]?.path).toBe('I1');
    expect((await put(s.id, newDoc('نص آخر'))).status).toBe(400);
  });

  it('a fresh analysis saves as not started and reads back unchanged', async () => {
    const s = await practice();
    const doc = newDoc(s.text);
    const res = await put(s.id, doc);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { status: string }).status).toBe('not_started');
    const get = (await (await me.request(`/api/analyses/${s.id}`)).json()) as {
      doc: unknown;
      vocab: unknown;
    };
    expect(get.doc).toEqual(doc);
    expect(get.vocab).toEqual({});
    await db.delete(analyses).where(eq(analyses.sentenceId, s.id));
  });

  it('notes on the diagram are saved, read with the analysis and removed when emptied', async () => {
    const s = await practice();
    const put = (body: unknown) =>
      me.request(`/api/analyses/${s.id}/notes/n1`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    expect((await put({ text: ' check this ', highlight: true })).status).toBe(200);
    const get = (await (await me.request(`/api/analyses/${s.id}`)).json()) as {
      notes: Record<string, { text: string; highlight: boolean }>;
    };
    expect(get.notes).toEqual({ n1: { text: 'check this', highlight: true } });
    expect(await (await put({ text: '', highlight: false })).json()).toEqual({});
    expect((await put({ text: 1 })).status).toBe(400);
  });

  it('GET /api/analyses/role-usage counts roles across the learner’s own analyses', async () => {
    const learner = await signUp(app);
    const usage = async () =>
      (await (await learner.request('/api/analyses/role-usage')).json()) as Record<string, number>;
    // Starting analyses are not the learner's own until they edit them.
    expect(await usage()).toEqual({});
    const s = (await (await learner.request('/api/books/spec-examples/sentences/1')).json()) as {
      sentence: { id: string };
    };
    const saved = await learner.request(`/api/analyses/${s.sentence.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(loadExample('ex01')),
    });
    expect(saved.status).toBe(200);
    const counts = await usage();
    // ex01 uses فاعل and فعل.
    expect(counts['role/fail']).toBeGreaterThan(0);
    expect(counts['role/fiil']).toBeGreaterThan(0);
    expect(Object.values(counts).every((n) => Number.isInteger(n) && n > 0)).toBe(true);
  });

  it('the seeded spec examples load complete', async () => {
    for (const [pos, ex] of [
      [1, 'ex01'],
      [2, 'ex02'],
      [3, 'ex05'],
    ] as const) {
      const s = (await (await me.request(`/api/books/spec-examples/sentences/${pos}`)).json()) as {
        sentence: { id: string };
      };
      const get = (await (await me.request(`/api/analyses/${s.sentence.id}`)).json()) as {
        doc: unknown;
        status: string;
      };
      expect(get.doc).toEqual(loadExample(ex));
      expect(get.status).toBe('complete');
    }
  });

  it('all eight spec examples survive save and reload unchanged', async () => {
    // A throwaway book holding the examples' texts (deleted again below; cascades).
    const [book] = await db
      .insert(books)
      .values({ slug: 'api-test-examples', title: 'API test' })
      .returning();
    try {
      for (const [i, name] of exampleNames.entries()) {
        const doc = loadExample(name);
        const [s] = await db
          .insert(sentences)
          .values({ bookId: book?.id as string, position: i + 1, text: doc.source.text })
          .returning();
        const res = await put(s?.id as string, doc);
        expect(res.status, name).toBe(200);
        const get = (await (await me.request(`/api/analyses/${s?.id}`)).json()) as {
          doc: unknown;
        };
        expect(get.doc, name).toEqual(doc);
      }
    } finally {
      await db.delete(books).where(eq(books.id, book?.id as string));
    }
  });
});

describe('edit history (spec §13.1)', () => {
  const { db, client } = createDb();
  const app = createApp(db);
  let me: Awaited<ReturnType<typeof signUp>>;
  beforeAll(async () => {
    me = await signUp(app);
  });
  afterAll(() => client.end());

  it('stores the log with the document and rebuilds the undo and redo stacks', async () => {
    const s = (await (await me.request('/api/books/practice-sentences/sentences/1')).json()) as {
      sentence: { id: string; text: string };
    };
    await db.delete(analyses).where(eq(analyses.sentenceId, s.sentence.id));
    const doc = newDoc(s.sentence.text);
    const a = { op: 'relation.remove', relationId: 'a' };
    const b = { op: 'relation.remove', relationId: 'b' };
    const send = (log: unknown[]) =>
      me.request(`/api/analyses/${s.sentence.id}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ doc, log }),
      });
    expect(
      (
        await send([
          { seq: 1, kind: 'do', op: a, inverse: a },
          { seq: 2, kind: 'do', op: b, inverse: b },
        ])
      ).status,
    ).toBe(200);
    // Re-sending an entry is harmless; the undo arrives in the next save.
    const res = await send([
      { seq: 2, kind: 'do', op: b, inverse: b },
      { seq: 3, kind: 'undo', op: b, inverse: b },
    ]);
    const body = (await res.json()) as {
      history: { past: unknown[]; future: unknown[] };
      lastSeq: number;
    };
    expect(body.lastSeq).toBe(3);
    expect(body.history.past).toEqual([{ op: a, inverse: a }]);
    expect(body.history.future).toEqual([{ op: b, inverse: b }]);
    const bad = await send([{ seq: 0, kind: 'nope', op: a, inverse: a }]);
    expect(bad.status).toBe(400);
    await db.delete(analyses).where(eq(analyses.sentenceId, s.sentence.id));
  });
});
