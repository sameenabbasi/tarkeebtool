import { readFile } from 'node:fs/promises';
import { assembleBook } from '@tarkeeb/core';
import { drizzle } from 'drizzle-orm/postgres-js';
import type { Sql } from 'postgres';
import { describe, expect, it, vi } from 'vitest';
import example from '../../../docs/tarkib-spec/examples/ex01.json';
import { importBook, pruneBooks } from '../src/books.ts';
import * as schema from '../src/schema.ts';

vi.mock(import('node:fs/promises'), { spy: true });

// Leave Drizzle's SQL, parameter encoding, and row mapping intact. Only postgres-js
// is replaced: each select or returning clause gets a set of raw result rows.
function database(...results: unknown[][][]) {
  const queries: { sql: string; params: unknown[] }[] = [];
  const client = {
    options: { parsers: {}, serializers: {} },
    begin: vi.fn((run: (tx: Sql) => Promise<unknown>) => run(client as unknown as Sql)),
    unsafe(sql: string, params: unknown[]) {
      queries.push({ sql, params });
      return {
        values() {
          const rows = results.shift();
          if (!rows) throw new Error(`Unexpected query: ${sql}`);
          return rows;
        },
      };
    },
  };
  return {
    db: drizzle(client as unknown as Sql, { schema }),
    begin: client.begin,
    queries,
    matching: (pattern: RegExp) => queries.filter((q) => pattern.test(q.sql)),
  };
}

// Grouped counts returned by workOn's three queries, in postgres-js wire format.
type Counts = [sentenceId: string, count: string][];
function workRows({
  analyses = [],
  notes = [],
  vocab = [],
}: {
  analyses?: Counts;
  notes?: Counts;
  vocab?: Counts;
} = {}) {
  return [analyses, notes, vocab];
}

const worked = { text: example.source.text, analysis: 'ex01.json' };
const plain = { text: 'ذَهَبَ زَيْدٌ', page: '3' };
function book(...sentences: { text: string; analysis?: string }[]) {
  const result = assembleBook({
    format: 'tarkeeb-book/1',
    slug: 'reader',
    title: 'Reader',
    sentences,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.book;
}

describe('importBook', () => {
  it('rejects an example for another sentence before opening a transaction', async () => {
    const { db, begin } = database();
    await expect(importBook(db, book(plain, { ...worked, text: plain.text }))).rejects.toThrow(
      'ex01.json: its text is not the sentence text',
    );
    expect(begin).not.toHaveBeenCalled();
  });

  it('rejects a mismatched segment in a matching example before opening a transaction', async () => {
    const invalid = structuredClone(example);
    invalid.segments['ex01:s1'].quote.exact = 'غير';
    vi.mocked(readFile).mockResolvedValueOnce(JSON.stringify(invalid));
    const { db, begin } = database();
    await expect(importBook(db, book(worked))).rejects.toThrow(
      /ex01.json: I4 .*quote does not match/,
    );
    expect(begin).not.toHaveBeenCalled();
  });

  it('adds a worked sentence with its pinned starting analysis, not a learner copy', async () => {
    const { db, begin, matching } = database([['book']], [], [], [['sentence']]);
    await expect(importBook(db, book(worked))).resolves.toEqual({
      slug: 'reader',
      sentences: 1,
      added: 1,
      changed: 0,
      removed: 0,
      starting: 1,
    });
    expect(begin).toHaveBeenCalledOnce();
    expect(matching(/insert into "starting_analyses"/)).toMatchObject([
      {
        sql: expect.stringContaining('on conflict ("sentence_id") do update'),
        params: expect.arrayContaining([
          'sentence',
          JSON.stringify(example),
          example.registry.version,
          'complete',
        ]),
      },
    ]);
    expect(matching(/delete from "starting_analyses"|"analyses"/)).toEqual([]);
  });

  it('counts replacements separately from removals and clears obsolete starts only', async () => {
    const { db, matching } = database(
      [['book']],
      [
        ['s1', 1, worked.text],
        ['s2', 2, 'القديم'],
        ['s3', 3, 'النهاية'],
      ],
      ...workRows(),
      [['s3']], // removed
      [['s1']],
      [['s2']],
    );
    await expect(importBook(db, book(worked, plain))).resolves.toEqual({
      slug: 'reader',
      sentences: 2,
      added: 0,
      changed: 1,
      removed: 1,
      starting: 1,
    });
    for (const table of ['analyses', 'analysis_notes', 'vocab_occurrences']) {
      expect(matching(new RegExp(`from "${table}"`))).toMatchObject([{ params: ['s2', 's3'] }]);
    }
    expect(matching(/delete from "sentences"/)).toMatchObject([
      { params: ['book', 2], sql: expect.stringContaining('"position" >') },
    ]);
    expect(matching(/insert into "sentences"/)[1]).toMatchObject({
      sql: expect.stringContaining('on conflict ("book_id","position") do update'),
      params: expect.arrayContaining(['book', 2, plain.text, 'p. 3']),
    });
    expect(matching(/delete from "starting_analyses"/)).toMatchObject([{ params: ['s2'] }]);
  });

  it('blocks both moving and removing work, with counts by sentence and no sentence writes', async () => {
    const { db, matching } = database(
      [['book']],
      [
        ['a', 1, 'الأول'],
        ['b', 2, 'الثاني'],
        ['c', 3, 'الثالث'],
      ],
      ...workRows({ analyses: [['a', '2']], notes: [['a', '1']], vocab: [['b', '3']] }),
    );
    await expect(importBook(db, book(plain))).rejects.toMatchObject({
      slug: 'reader',
      blocked: [
        { position: 1, was: 'الأول', now: plain.text, work: '2 analyses, 1 notes, 0 vocab marks' },
        { position: 2, was: 'الثاني', now: null, work: '0 analyses, 0 notes, 3 vocab marks' },
      ],
      message: expect.stringContaining(
        `“الأول” → “${plain.text}” [2 analyses, 1 notes, 0 vocab marks]\n  2: “الثاني” → (removed)`,
      ),
    });
    expect(matching(/delete|insert into "sentences"/)).toEqual([]);
  });

  it('aborts if either upsert returns no identity', async () => {
    await expect(importBook(database([]).db, book(plain))).rejects.toThrow(
      'upsert of book reader returned nothing',
    );
    await expect(importBook(database([['book']], [], [], []).db, book(plain))).rejects.toThrow(
      'upsert of reader sentence 1 failed',
    );
  });
});

describe('pruneBooks', () => {
  it('excludes named books and keeps unlisted books with learner notes', async () => {
    const { db, queries, matching } = database(
      [
        ['b1', 'annotated'],
        ['b2', 'unused'],
      ],
      [['s1']],
      ...workRows({ notes: [['s1', '1']] }),
      [['s2']],
      ...workRows(),
    );
    await expect(pruneBooks(db, ['listed'])).resolves.toEqual({
      pruned: ['unused'],
      kept: ['annotated'],
    });
    expect(queries[0]).toMatchObject({
      sql: expect.stringContaining('not in'),
      params: ['listed'],
    });
    expect(matching(/delete from "books"/)).toMatchObject([{ params: ['b2'] }]);
  });

  it('considers every book when no files remain and prunes an empty one', async () => {
    const { db, queries } = database([['id', 'empty']], []);
    await expect(pruneBooks(db, [])).resolves.toEqual({ pruned: ['empty'], kept: [] });
    expect(queries[0]).toMatchObject({ sql: expect.stringContaining('where true'), params: [] });
  });
});
