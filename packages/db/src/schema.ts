import type { AnalysisDoc, AttrValue, BookContents } from '@tarkeeb/core';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const id = () => uuid('id').primaryKey().default(sql`gen_random_uuid()`);
const timestamps = () => ({
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
const textArray = (name: string) => text(name).array().notNull().default(sql`'{}'::text[]`);
/**
 * A vocab entry's facts: the same registry `attr/…` → value pairs a word carries (registry 0.3;
 * docs/decisions.md "Ṣarf"). Checked by core's `entryFactsErrors` before it is written.
 */
const facts = () =>
  jsonb('facts').$type<Partial<Record<string, AttrValue>>>().notNull().default({});

/**
 * A learner's account. Books and sentences are shared; everything a learner makes (analyses,
 * notes, vocab, custom terms) carries the owner's `user_id`.
 */
export const users = pgTable(
  'users',
  {
    id: id(),
    /**
     * Unique ignoring case; shown as typed. Null (with the password) only on the placeholder that
     * holds work saved before accounts existed (migration 0006), until the first sign-up takes
     * it over.
     */
    username: text('username'),
    /** `scrypt$N$r$p$salt$key` (apps/api/src/auth/password.ts). */
    passwordHash: text('password_hash'),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('users_username_lower_unique').on(sql`lower(${t.username})`),
    check('users_placeholder_check', sql`(${t.username} is null) = (${t.passwordHash} is null)`),
  ],
);

/** The owner of a row: deleting an account deletes its work. */
const owner = () =>
  uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' });

/**
 * Signed-in browsers. The cookie holds a random token; only its SHA-256 is stored, so a copy of
 * this table can't be replayed as cookies.
 */
export const sessions = pgTable(
  'sessions',
  {
    /** Hex SHA-256 of the cookie's token. */
    id: text('id').primaryKey(),
    userId: owner(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

/** A book, imported from a `tarkeeb-book/1` file (docs/book-format.md) by the seed. */
export const books = pgTable('books', {
  id: id(),
  slug: text('slug').notNull().unique(),
  /** English title: only as the source gives it or a person wrote it (else null, with title_ar). */
  title: text('title'),
  titleAr: text('title_ar'),
  /** Used in labels ("Qisas 1.4: …"); null on books imported before it existed (use title). */
  shortTitle: text('short_title'),
  author: text('author'),
  source: text('source'),
  license: text('license'),
  /** Place in the Library, low first. */
  sortOrder: integer('sort_order').notNull().default(100),
  /** Chapters and sections with the positions they span; null on books imported before it. */
  contents: jsonb('contents').$type<BookContents>(),
  ...timestamps(),
});

export const sentences = pgTable(
  'sentences',
  {
    id: id(),
    bookId: uuid('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    text: text('text').notNull(),
    reference: text('reference'),
    ...timestamps(),
  },
  (t) => [
    unique('sentences_book_position_unique').on(t.bookId, t.position),
    check('sentences_position_positive', sql`${t.position} >= 1`),
  ],
);

/**
 * Where a learner is in each book they have opened: the sentence the editor last showed. The
 * Library's Continue card and book cards open there.
 */
export const readingPositions = pgTable(
  'reading_positions',
  {
    userId: owner(),
    bookId: uuid('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.bookId] }),
    check('reading_positions_position_positive', sql`${t.position} >= 1`),
  ],
);

/** A learner's own analysis of a sentence: one per learner and sentence. */
export const analyses = pgTable(
  'analyses',
  {
    id: id(),
    userId: owner(),
    sentenceId: uuid('sentence_id')
      .notNull()
      .references(() => sentences.id, { onDelete: 'cascade' }),
    /** The analysis document of the tarkīb spec (docs/tarkib-spec, §10), validated by core. */
    graph: jsonb('graph').$type<AnalysisDoc>().notNull(),
    /** 2 = `tarkib-analysis@0.2` documents (1 was the pre-spec graph, removed in 0001). */
    schemaVersion: integer('schema_version').notNull(),
    /** The registry version the document pins (`doc.registry.version`). */
    registryVersion: text('registry_version').notNull(),
    status: text('status', { enum: ['not_started', 'in_progress', 'complete'] })
      .notNull()
      .default('not_started'),
    ...timestamps(),
  },
  (t) => [
    unique('analyses_user_sentence_unique').on(t.userId, t.sentenceId),
    check('analyses_status_check', sql`${t.status} in ('not_started', 'in_progress', 'complete')`),
  ],
);

/**
 * A worked analysis a sentence starts from (a spec example named in the book file), shared by
 * every learner. Seeded, never edited in the app: a learner who opens the sentence sees it, and
 * their first edit saves their own copy in `analyses`.
 */
export const startingAnalyses = pgTable(
  'starting_analyses',
  {
    sentenceId: uuid('sentence_id')
      .primaryKey()
      .references(() => sentences.id, { onDelete: 'cascade' }),
    graph: jsonb('graph').$type<AnalysisDoc>().notNull(),
    registryVersion: text('registry_version').notNull(),
    status: text('status', { enum: ['not_started', 'in_progress', 'complete'] }).notNull(),
    ...timestamps(),
  },
  (t) => [
    check(
      'starting_analyses_status_check',
      sql`${t.status} in ('not_started', 'in_progress', 'complete')`,
    ),
  ],
);

/**
 * The edit history of an analysis (spec §13.1): every applied op with its inverse, in order.
 * `kind` says whether the learner did it, or undid / redid an earlier step, so the undo and redo
 * stacks can be rebuilt exactly after a reload. The document snapshot stays the source of truth.
 */
export const analysisOps = pgTable(
  'analysis_ops',
  {
    analysisId: uuid('analysis_id')
      .notNull()
      .references(() => analyses.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    kind: text('kind', { enum: ['do', 'undo', 'redo'] }).notNull(),
    op: jsonb('op').notNull(),
    inverse: jsonb('inverse').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.analysisId, t.seq] }),
    check('analysis_ops_kind_check', sql`${t.kind} in ('do', 'undo', 'redo')`),
  ],
);

export const vocabIsms = pgTable(
  'vocab_isms',
  {
    id: id(),
    userId: owner(),
    singular: text('singular').notNull(),
    soundPlurals: textArray('sound_plurals'),
    brokenPlurals: textArray('broken_plurals'),
    english: text('english').notNull().default(''),
    root: textArray('root'),
    facts: facts(),
    note: text('note'),
    ...timestamps(),
  },
  (t) => [index('vocab_isms_user_idx').on(t.userId)],
);

export const vocabVerbs = pgTable(
  'vocab_verbs',
  {
    id: id(),
    userId: owner(),
    past: text('past').notNull(),
    present: text('present').notNull(),
    masdars: textArray('masdars'),
    english: text('english').notNull().default(''),
    root: textArray('root'),
    facts: facts(),
    note: text('note'),
    ...timestamps(),
  },
  // The verb form (bāb) is a fact: `facts['attr/verb_form']`, a bab/ id (migration 0010).
  (t) => [index('vocab_verbs_user_idx').on(t.userId)],
);

export const vocabParticles = pgTable(
  'vocab_particles',
  {
    id: id(),
    userId: owner(),
    particle: text('particle').notNull(),
    meaning: text('meaning').notNull(),
    facts: facts(),
    note: text('note'),
    ...timestamps(),
  },
  (t) => [index('vocab_particles_user_idx').on(t.userId)],
);

export const vocabOccurrences = pgTable(
  'vocab_occurrences',
  {
    id: id(),
    /** The owner of the entry (and so of the "in a vocab bank" mark). */
    userId: owner(),
    sentenceId: uuid('sentence_id')
      .notNull()
      .references(() => sentences.id, { onDelete: 'cascade' }),
    /** The leaf node the note is about (the column keeps its first name; ids are stable). */
    segmentId: text('segment_id').notNull(),
    ismId: uuid('ism_id').references(() => vocabIsms.id, { onDelete: 'cascade' }),
    verbId: uuid('verb_id').references(() => vocabVerbs.id, { onDelete: 'cascade' }),
    particleId: uuid('particle_id').references(() => vocabParticles.id, { onDelete: 'cascade' }),
    ...timestamps(),
  },
  (t) => [
    check(
      'vocab_occurrences_exactly_one_entry',
      sql`num_nonnulls(${t.ismId}, ${t.verbId}, ${t.particleId}) = 1`,
    ),
    index('vocab_occurrences_sentence_user_idx').on(t.sentenceId, t.userId),
    index('vocab_occurrences_ism_idx').on(t.ismId),
    index('vocab_occurrences_verb_idx').on(t.verbId),
    index('vocab_occurrences_particle_idx').on(t.particleId),
  ],
);

/**
 * Custom grammar terms the learner defined (spec §12 "user overlays"): roles, constructions and
 * word classes in the `user/` namespace. The web app merges them into the registry at runtime;
 * analyses refer to them by id like any other term.
 */
export const userTerms = pgTable(
  'user_terms',
  {
    userId: owner(),
    /** `user/role/<slug>`, `user/cx/<slug>` or `user/class/<slug>`; unique per learner. */
    id: text('id').notNull(),
    kind: text('kind', { enum: ['role', 'cx', 'class'] }).notNull(),
    ar: text('ar').notNull(),
    en: text('en'),
    /** Role: its family and case, and the constructions it is a slot of. */
    family: text('family'),
    case: text('case'),
    parents: textArray('parents'),
    /** Class: its parent class. */
    parent: text('parent'),
    ...timestamps(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.id] }),
    check('user_terms_kind_check', sql`${t.kind} in ('role', 'cx', 'class')`),
    check('user_terms_id_check', sql`${t.id} ~ '^user/(role|cx|class)/[a-z0-9_]+$'`),
    check('user_terms_id_kind', sql`split_part(${t.id}, '/', 2) = ${t.kind}`),
  ],
);

/**
 * The learner's own notes and highlights on parts and groups of a sentence's diagram. They are
 * not grammar, so they live beside the analysis document (whose `meta` is closed), keyed by the
 * node id. A note whose node was erased stays, so Undo brings it back; it is just not shown.
 */
export const analysisNotes = pgTable(
  'analysis_notes',
  {
    userId: owner(),
    sentenceId: uuid('sentence_id')
      .notNull()
      .references(() => sentences.id, { onDelete: 'cascade' }),
    nodeId: text('node_id').notNull(),
    text: text('text').notNull().default(''),
    highlight: boolean('highlight').notNull().default(false),
    ...timestamps(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.sentenceId, t.nodeId] })],
);
