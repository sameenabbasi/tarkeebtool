import { getTableName } from 'drizzle-orm';
import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/postgres-js';
import { describe, expect, it, vi } from 'vitest';
import * as sketch from '../../../docs/tarkib-spec/schema/db.ts';
import * as tables from '../src/schema.ts';

function references(table: PgTable, cascade = false) {
  return getTableConfig(table)
    .foreignKeys.map((key) => {
      if (cascade) expect(key.onDelete).toBe('cascade');
      const { columns, foreignTable, foreignColumns } = key.reference();
      return `${columns[0]?.name} → ${getTableName(foreignTable)}.${foreignColumns[0]?.name}`;
    })
    .sort();
}

function primaryKey(table: PgTable) {
  return getTableConfig(table).primaryKeys[0]?.columns.map((column) => column.name);
}

describe('application schema', () => {
  it('cascades deletions only along ownership and content dependencies', () => {
    const owner = 'user_id → users.id';
    const book = 'book_id → books.id';
    const sentence = 'sentence_id → sentences.id';
    expect(references(tables.users)).toEqual([]);
    expect(references(tables.books)).toEqual([]);
    expect(references(tables.sentences, true)).toEqual([book]);
    expect(references(tables.startingAnalyses, true)).toEqual([sentence]);
    expect(references(tables.readingPositions, true)).toEqual([book, owner]);
    for (const table of [
      tables.sessions,
      tables.userTerms,
      tables.vocabIsms,
      tables.vocabVerbs,
      tables.vocabParticles,
    ]) {
      expect(references(table, true)).toEqual([owner]);
    }
    expect(references(tables.analyses, true)).toEqual([sentence, owner]);
    expect(references(tables.analysisNotes, true)).toEqual([sentence, owner]);
    expect(references(tables.analysisOps, true)).toEqual(['analysis_id → analyses.id']);
    expect(references(tables.vocabOccurrences, true)).toEqual([
      'ism_id → vocab_isms.id',
      'particle_id → vocab_particles.id',
      sentence,
      owner,
      'verb_id → vocab_verbs.id',
    ]);
  });

  it('timestamps an edit without resetting its creation time', () => {
    const now = new Date('2025-01-02T12:00:00Z');
    vi.useFakeTimers({ now });
    try {
      const update = drizzle.mock().update(tables.books).set({ title: 'Reader' }).toSQL();
      expect(update.sql).toContain('"updated_at"');
      expect(update.sql).not.toContain('"created_at"');
      expect(update.params).toContain(now.toISOString());
    } finally {
      vi.useRealTimers();
    }
  });

  it('keys sentence identity by book and position, and learner work by owner', () => {
    expect(
      getTableConfig(tables.sentences).uniqueConstraints[0]?.columns.map((c) => c.name),
    ).toEqual(['book_id', 'position']);
    expect(
      getTableConfig(tables.analyses).uniqueConstraints[0]?.columns.map((c) => c.name),
    ).toEqual(['user_id', 'sentence_id']);
    expect(primaryKey(tables.readingPositions)).toEqual(['user_id', 'book_id']);
    expect(primaryKey(tables.analysisNotes)).toEqual(['user_id', 'sentence_id', 'node_id']);
    expect(primaryKey(tables.userTerms)).toEqual(['user_id', 'id']);
    expect(primaryKey(tables.analysisOps)).toEqual(['analysis_id', 'seq']);
  });
});

describe('tarkīb persistence sketch', () => {
  it('pins snapshots to a source and published registry, and keys edits and search edges per analysis', () => {
    expect(references(sketch.analyses)).toEqual([
      'registry_version → registry_versions.version',
      'source_id → source_texts.id',
    ]);
    expect(references(sketch.analysisOps)).toEqual(['analysis_id → analyses.id']);
    expect(primaryKey(sketch.analysisOps)).toEqual(['analysis_id', 'seq']);
    expect(references(sketch.analysisEdges)).toEqual(['analysis_id → analyses.id']);
    expect(primaryKey(sketch.analysisEdges)).toEqual(['analysis_id', 'edge_id']);
    expect(getTableConfig(sketch.analysisEdges).indexes.map((i) => i.config.name)).toEqual([
      'edges_role_idx',
      'edges_child_cx_idx',
    ]);
  });
});
