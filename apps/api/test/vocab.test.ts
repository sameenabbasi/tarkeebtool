import { readFileSync } from 'node:fs';
import { newDoc } from '@tarkeeb/core';
import {
  analyses,
  createDb,
  sentences,
  vocabIsms,
  vocabOccurrences,
  vocabVerbs,
} from '@tarkeeb/db';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.ts';
import { json, signUp } from './learner.ts';

describe('vocab api', () => {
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

  it('files a verb, shows where it was seen, and clears the mark on delete', async () => {
    const s = (await (await me.request('/api/books/practice-sentences/sentences/1')).json()) as {
      sentence: { id: string; text: string };
    };
    const sentenceId = s.sentence.id;
    const doc = newDoc(s.sentence.text);
    const firstLeaf = Object.values(doc.nodes).find((n) => n.kind === 'leaf')?.id as string;
    expect((await me.request(`/api/analyses/${sentenceId}`, json('PUT', doc))).status).toBe(200);

    const before = (await (await me.request('/api/vocab/counts')).json()) as { verbs: number };
    const created = await me.request(
      '/api/vocab/verbs',
      json('POST', {
        entry: {
          past: 'ذَهَبَ',
          present: 'يَذْهَبُ',
          masdars: ['ذَهَاب'],
          english: 'to go',
          root: ['ذ', 'ه', 'ب'],
          facts: { 'attr/verb_form': 'bab/a_a' },
        },
        occurrence: { sentenceId, nodeId: firstLeaf },
      }),
    );
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };

    const marks = (await (await me.request(`/api/analyses/${sentenceId}`)).json()) as {
      vocab: unknown;
    };
    expect(marks.vocab).toEqual({ [firstLeaf]: { bank: 'fil', entryId: id } });

    const list = (await (await me.request('/api/vocab/verbs')).json()) as {
      id: string;
      entry: { past: string };
      seenIn: { wordIndex: number; bookTitle: string }[];
    }[];
    const mine = list.find((e) => e.id === id);
    expect(mine?.entry.past).toBe('ذَهَبَ');
    expect(mine?.seenIn).toEqual([
      expect.objectContaining({ wordIndex: 0, bookTitle: 'Practice sentences' }),
    ]);
    const after = (await (await me.request('/api/vocab/counts')).json()) as { verbs: number };
    expect(after.verbs).toBe(before.verbs + 1);

    expect((await me.request(`/api/vocab/verbs/${id}`, { method: 'DELETE' })).status).toBe(204);
    const cleared = (await (await me.request(`/api/analyses/${sentenceId}`)).json()) as {
      vocab: unknown;
    };
    expect(cleared.vocab).toEqual({});
    await db.delete(analyses).where(eq(analyses.sentenceId, sentenceId));
  });

  it('locates a noun in a starting analysis and stops underlining it when its leaf disappears', async () => {
    const { sentence } = (await (
      await me.request('/api/books/spec-examples/sentences/1')
    ).json()) as {
      sentence: { id: string; text: string };
    };
    const path = `/api/analyses/${sentence.id}`;
    const nodeId = 'ex01:n3';
    const entry = { singular: 'كِتَاب', note: 'book' };
    const created = await me.request(
      '/api/vocab/isms',
      json('POST', {
        entry,
        occurrence: { sentenceId: sentence.id, nodeId },
      }),
    );
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    const read = async () => (await me.request(`/api/vocab/isms/${id}`)).json();
    expect(await read()).toMatchObject({ entry, seenIn: [{ nodeId, wordIndex: 2 }] });
    expect(await (await me.request(path)).json()).toMatchObject({
      vocab: { [nodeId]: { bank: 'ism', entryId: id } },
    });

    const edited = await me.request(path, json('PUT', newDoc(sentence.text)));
    expect(edited.status).toBe(200);
    expect(await read()).toMatchObject({ entry, seenIn: [{ nodeId, wordIndex: null }] });
    await me.request(`/api/vocab/isms/${id}`, { method: 'DELETE' });
  });

  it('serves an empty facts map even for a stored JSON null', async () => {
    const [row] = await db
      .insert(vocabIsms)
      .values({ userId: me.user.id, singular: 'كِتَاب', facts: sql`'null'::jsonb` })
      .returning();
    if (!row) throw new Error('No test noun');
    const res = await me.request(`/api/vocab/isms/${row.id}`);
    expect(await res.json()).toMatchObject({ entry: { singular: 'كِتَاب', facts: {} } });
    await me.request(`/api/vocab/isms/${row.id}`, { method: 'DELETE' });
  });

  it('reports malformed JSON at the root on both creation and update', async () => {
    const bank = '/api/vocab/isms';
    for (const [method, path] of [
      ['POST', bank],
      ['PUT', `${bank}/00000000-0000-4000-8000-000000000000`],
    ] as const) {
      const res = await me.request(path, { method, body: '{' });
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({
        error: 'Invalid vocab entry',
        issues: [{ path: '(root)' }],
      });
    }
  });

  it('does not report a successful save if no entry was inserted', async () => {
    using insert = vi.spyOn(db, 'insert');
    insert.mockReturnValueOnce({
      values: () => ({ returning: async () => [] }),
    } as unknown as ReturnType<typeof db.insert>);
    using log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await me.request('/api/vocab/isms', json('POST', { entry: { singular: 'كِتَاب' } }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Internal server error' });
    expect(log).toHaveBeenCalledWith(new Error('insert returned nothing'));
  });

  it('rejects an invalid entry with a readable 400', async () => {
    const res = await me.request(
      '/api/vocab/verbs',
      json('POST', { entry: { past: '', present: 'يَذْهَبُ', root: ['ذ', 'ه'] } }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { issues: { path: string }[] };
    expect(body.issues.map((i) => i.path)).toEqual(
      expect.arrayContaining(['entry.past', 'entry.root']),
    );
  });

  type Listed = { id: string; entry: { facts: Record<string, unknown>; root: string[] } };

  it('keeps an entry’s facts, and serves {} for an entry that has none', async () => {
    const facts = {
      'attr/gender': 'muannath',
      'attr/aql': 'ghayr_aqil',
      'attr/mani_sarf': 'alif_tanith_mamduda',
      'attr/wazn': 'فَعْلَاء',
    };
    const made = await me.request(
      '/api/vocab/isms',
      json('POST', {
        entry: { singular: 'صَحْرَاء', english: 'desert', root: ['ص', 'ح', 'ر'], facts },
      }),
    );
    expect(made.status).toBe(201);
    const { id, entry } = (await made.json()) as Listed;
    expect(entry.facts).toEqual(facts);
    const one = (await (await me.request(`/api/vocab/isms/${id}`)).json()) as Listed;
    expect(one.entry.facts).toEqual(facts);

    // An edit replaces the map; leaving it out records none. A noun root may have five letters.
    const five = ['ع', 'ن', 'ك', 'ب', 'و'];
    const put = await me.request(
      `/api/vocab/isms/${id}`,
      json('PUT', { entry: { singular: 'عَنْكَبُوت', root: five } }),
    );
    expect(put.status).toBe(200);
    const list = (await (await me.request('/api/vocab/isms')).json()) as Listed[];
    expect(list.find((e) => e.id === id)?.entry).toMatchObject({ facts: {}, root: five });

    const particle = (await (
      await me.request(
        '/api/vocab/particles',
        json('POST', { entry: { particle: 'لَيْتَ', meaning: 'if only' } }),
      )
    ).json()) as Listed;
    expect(particle.entry.facts).toEqual({});
    expect(await (await me.request('/api/vocab/counts')).json()).toEqual({
      isms: 1,
      verbs: 0,
      particles: 1,
    });

    await me.request(`/api/vocab/isms/${id}`, { method: 'DELETE' });
    await me.request(`/api/vocab/particles/${particle.id}`, { method: 'DELETE' });
  });

  it('refuses facts the registry does not allow, saying why', async () => {
    const res = await me.request(
      '/api/vocab/verbs',
      json('POST', {
        entry: {
          past: 'ذَهَبَ',
          present: 'يَذْهَبُ',
          facts: {
            'attr/verb_form': 'bab/7',
            'attr/transitivity': 'sometimes',
            'attr/aql': 'aqil',
            'attr/root': ['ذ', 'ه', 'ب'],
          },
        },
      }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      error: string;
      message: string;
      issues: { path: string; message: string }[];
    };
    expect(body.error).toBe('Invalid vocab entry');
    expect(body.issues).toEqual([
      { path: 'entry.facts', message: 'attr/verb_form: unknown verb form bab/7' },
      { path: 'entry.facts', message: 'attr/transitivity: sometimes is not one of its values' },
      { path: 'entry.facts', message: 'attr/aql: not a fact a fil entry holds' },
      {
        path: 'entry.facts',
        message: 'attr/root: kept in the entry’s root letters, not in its facts',
      },
    ]);
    expect(body.message).toContain('attr/verb_form: unknown verb form bab/7');
    const verbs = await db.select().from(vocabVerbs).where(eq(vocabVerbs.userId, me.user.id));
    expect(verbs).toEqual([]);
  });

  it('migration 0010 moves a verb’s old form columns into its facts', async () => {
    // The migration's own UPDATE, run on rows shaped as they were before it: a session's temporary
    // table of that name hides the real one (pg_temp is searched first), and goes with the
    // transaction.
    const sql = readFileSync(
      new URL('../../../packages/db/migrations/0010_vocab_facts.sql', import.meta.url),
      'utf8',
    );
    const backfill = sql
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter((s) => s.startsWith('UPDATE "vocab_verbs"'));
    expect(backfill).toHaveLength(1);

    const rows = await client.begin(async (tx) => {
      await tx`create temporary table vocab_verbs (
        n serial, form_kind text not null, simple_pattern smallint, complex_form smallint,
        facts jsonb not null default '{}'
      ) on commit drop`;
      await tx`insert into vocab_verbs (form_kind, simple_pattern, complex_form) values
        ('simple', 1, null), ('simple', 2, null), ('simple', 3, null), ('simple', 4, null),
        ('simple', 5, null), ('simple', 6, null), ('complex', null, 2), ('complex', null, 10)`;
      await tx.unsafe(backfill[0] as string);
      return tx<{ facts: Record<string, string> }[]>`select facts from vocab_verbs order by n`;
    });
    expect(rows.map((r) => r.facts['attr/verb_form'])).toEqual([
      'bab/a_u', // نصر
      'bab/a_i', // ضرب
      'bab/a_a', // فتح
      'bab/i_a', // سمع
      'bab/u_u', // كرم
      'bab/i_i', // حسب
      'bab/form_2',
      'bab/form_10',
    ]);
  });
});
