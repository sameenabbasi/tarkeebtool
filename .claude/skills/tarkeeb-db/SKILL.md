---
name: tarkeeb-db
description: Use when changing the tarkeeb database — Drizzle schema in packages/db, migrations, the seed script, the DB connection/DATABASE_URL, or the devenv Postgres service.
---

# Tarkeeb database

Depth: `docs/HANDOFF.md` §8.

## Environment

- Postgres 17 comes from the NixOS **devenv** (`devenv.nix`, flake integration). No
  Docker, no second Postgres.
- `DATABASE_URL` is set by `env.DATABASE_URL` in `devenv.nix`
  (127.0.0.1:5433, db/user `tarkeebtool`). Read it from the environment only; never
  write it into any committed file.
- **ASK the user before editing `devenv.nix`, `devenv.yaml`, `flake.nix` or `.envrc`.**
- Start Postgres: `devenv up -D` (detached; the TUI needs a tty). Stop: `process-compose down`.
  Check: `psql "$DATABASE_URL" -c 'select version();'`.
- Don't put `PGUSER`/`PGDATABASE` back in devenv's `env`: devenv's first-run
  `initialDatabases` script would connect as the role it is creating and fail.
- `devenv up -D` also starts `npm run dev` (process `dev`) once Postgres is healthy.

## Drizzle workflow

1. Edit `packages/db/src/schema.ts`.
2. `npm run db:generate` → review the generated SQL in `packages/db/migrations/`.
3. `npm run db:migrate`.
4. Commit the migration (SQL + `meta/`).

- **Never edit an applied migration.** Write a new one.
- `drizzle-kit push` only on a throwaway local database.
- `drizzle.config.ts` and `src/client.ts` fail with a clear message if `DATABASE_URL`
  is missing.

## Tables (summary)

UUID PKs (`gen_random_uuid()`), `created_at`/`updated_at timestamptz` everywhere.

**Accounts (0006):** books, sentences and starting analyses are shared; every row a learner makes
carries `user_id → users` (ON DELETE CASCADE) and every query on it filters by the signed-in
learner. Never read or write those tables without the user condition.

- `users` (username unique on `lower(username)`, password_hash `scrypt$N$r$p$salt$key`; both null
  only on the placeholder holding pre-account work, which the first sign-up takes over)
- `sessions` (id = hex SHA-256 of the cookie token, user_id, expires_at)
- `books` (slug unique, title, title_ar, short_title, author, source, license, sort_order,
  contents jsonb = the outline with position ranges, from the book file)
- `reading_positions` (PK user_id, book_id; position, updated_at): where each learner is
- `sentences` (book_id → books, position, text, reference; unique(book_id, position))
- `analyses` (user_id, sentence_id → sentences, unique(user_id, sentence_id), graph jsonb = the
  tarkīb spec `AnalysisDoc`, schema_version 2, registry_version = `doc.registry.version`, status
  check in not_started|in_progress|complete). jsonb reorders keys: round trips are value-equal.
- `starting_analyses` (sentence_id PK, graph, registry_version, status): seeded, shared; the API
  serves one when the learner has no analysis of the sentence, and their first edit saves a copy.
- `analysis_ops` (analysis_id, seq; the edit history, owned through its analysis)
- `analysis_notes` (PK user_id, sentence_id, node_id), `user_terms` (PK user_id, id)
- `vocab_isms`, `vocab_verbs`, `vocab_particles` each have user_id and `facts jsonb not null
  default '{}'` (0010): the registry's `attr/…` → value pairs a word carries, checked by core
  `entryFactsErrors` in the entry schemas before any write (an unknown or unlisted fact is a
  readable 400 on `entry.facts`). A verb's form is `facts['attr/verb_form']` (a `bab/` id; 0010
  backfilled it from the dropped `form_kind`/`simple_pattern`/`complex_form`). The root stays in
  its `root text[]` column, never in `facts`.
- `vocab_occurrences` (user_id, sentence_id, segment_id text — it holds the part's **leaf node id**,
  name kept to avoid a rename migration; exactly one of ism_id/verb_id/particle_id; index on each
  FK). It is also the source of the editor's "in a vocab bank" marks.

The PUT validates the document with core: I8 (`checkSchema`) and I1–I7 (`checkIntegrity`) block
a save with a readable 400; grammar never does (advisories are not stored).

## Seed and import

Books are files in the structured format **`tarkeeb-book/1`** (`docs/book-format.md`; Zod in
`packages/core/src/books/`, JSON Schemas in `docs/book-format/`). A book is either
`data/books/<slug>.json` or a folder `data/books/<slug>/book.json` plus chapter files (Qiṣaṣ:
`data/books/qisas/`, one story per file). Reading order gives each sentence its position.

- `npm run db:seed` (`packages/db/src/seed.ts`) checks **every** book first, then imports them
  (`src/books.ts`: `discoverBooks`, `readBook`, `importBook`), then prunes books that no file
  names and no one has work in. It is idempotent. Sources: `data/books/` (committed) and
  `research/books/` (private, gitignored; read when present). The old flat shape still imports.
- **Positions are identity.** `importBook` refuses (and writes nothing) to change the text at,
  or drop, a position that has a learner's analysis, note or vocab mark. Restructure such a book
  under a new slug.
- `npm run books:check [-- path]` checks books without a database. `npm run db:import -- <path>`
  imports one book.
- A sentence may name a spec example (`"analysis": "ex01.json"`): it is upserted into
  `starting_analyses` (learners' own analyses are never touched).
- Every sentence must pass core's `checkImportText` (gap G31). Never import from a PDF text
  layer: transcribe from the page images or use a clean source file. Any Arabic text is allowed
  (user, 2026-11-25), Qur'anic quotations included; say where it came from in `source`/`license`.
- Original transcriptions are kept under `data/sources/` (Qiṣaṣ:
  `data/sources/qisas-1/transcription.json`, with `CONVERSION.md`) and are not seeded.

## Test database

`tarkeebtool_test` on the same devenv Postgres (`TEST_DATABASE_URL`). The API tests and e2e use it;
`npm run reset-test -w @tarkeeb/db` removes every account and its work (books, sentences and
starting analyses stay) and refuses any database whose name doesn't end in `_test`. Both test
runners call it in their global setup (after migrate, before seed): API tests sign up a learner per
file (`apps/api/test/learner.ts`), e2e signs up `e2e_learner` in a setup project. devenv only creates it on a fresh data dir; on an existing one run
`createdb -U $USER -h 127.0.0.1 -p 5433 -O tarkeebtool tarkeebtool_test`, then migrate and seed it
with `DATABASE_URL=$TEST_DATABASE_URL`. A new migration must be applied to both databases.
