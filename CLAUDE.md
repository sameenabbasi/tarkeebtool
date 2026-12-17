# Tarkeeb

Web app for hand-made tarkeeb (تركيب / إعراب) of Arabic sentences: the learner splits words
into parts, labels type and role, links parts to heads; the app draws a dependency diagram
coloured by case and writes the i'rab. It never parses automatically, only suggests.
**The grammar model is the tarkīb spec: `docs/tarkib-spec/` (`SPEC.md`, `registry/*.yaml`,
`schema/model.ts`, `examples/`, `tools/`), with its handoff in `docs/tarkib-spec/HANDOFF.md`.** It wins
over everything below where they disagree. Since registry 0.4 the registry takes the view of one
book, *Tasheel al-Nahw*: the label shown for a term is the book's word, older names are search
aliases (`docs/tasheel-audit.md`; the book's examples as tests: `packages/core/test/tasheel/`). UI and look: `docs/HANDOFF.md`; the labelling flow and
motion system: `docs/HANDOFF-labelling-flow.md` (how its v2, the cursor flow, was chosen:
`docs/labelling-flow-v2.md`); phones and touch: `docs/mobile-plan.md` (spec:
`docs/HANDOFF-mobile.md`); the Grammar map's search and focus view:
`docs/HANDOFF-grammar-search.md`; ṣarf (word forms: the registry's morphology layer, the ṣarf pass,
the Inspector's sections): `docs/HANDOFF-sarf.md` (research: `docs/sarf-research.md`). Decision
log: `docs/decisions.md`.

## Commands (run inside the devenv shell / direnv)

- `devenv up -D` — start Postgres (127.0.0.1:5433) and `npm run dev`; `process-compose down` stops.
  `devenv up postgres` starts Postgres alone.
- `npm run dev` — API (:8787) + web (:5173, proxies `/api`); already running under `devenv up`
- `npm run build` · `npm test` · `npm run lint` (`lint:fix` to apply)
- `npm run db:generate` → review SQL → `npm run db:migrate` · `db:seed` · `db:studio`
- Books: `npm run books:check [-- <path>]` (no database) · `npm run db:import -- <path>` (one
  book) · `npm run book-schema` (regenerate `docs/book-format/*.schema.json`) ·
  `npm run books:ai -- <pdf> data/books/<slug>/<NN-name>.json [--scratch]` (AI pipeline: PDF →
  chapter → database; needs `OR_API_KEY` in `.env`; `docs/book-format.md`)
- Single workspace: `npm run test -w @tarkeeb/core`
- `npm run bench` — the canonical benchmark (core hot paths on the eight spec examples)
- `npm run graph` — SVG graphs of the grammar registry into `docs/grammar-graph/` (`--embed-fonts`,
  `--only grammar|overview|constructions|sarf`, `--out <dir>`); published at
  https://tarkeeb.nasirk.ca/graph/ by every deploy. The same drawing is the app's interactive
  Grammar map (`/grammar`) and its Download SVG: the model, layout and SVG live in core
  `src/grammar-graph/`; the script is only the command line
- `nix build .#tarkeeb` — the production package (`nix/package.nix`); a push to `master`
  deploys it to https://tarkeeb.nasirk.ca through the server flake (`docs/deployment.md`). After
  changing `package-lock.json`, refresh `npmDepsHash` (command in `nix/package.nix`)
- `scripts/worktree-new.sh <branch>` — a parallel worktree with its own ports and databases;
  `--agent "<command>"` starts an agent there in a herdr terminal (see "Parallel worktrees")
- E2E: `npm run e2e -w @tarkeeb/web` — starts its own API (:8788) and web (:5174) on the test
  database (`TEST_DATABASE_URL`, `tarkeebtool_test`; migrated, seeded and emptied first), so it
  never touches your dev data. Browsers come from devenv; keep `@playwright/test` pinned to
  nixpkgs' version. API tests (`npm test`) also use the test database. `npm run e2e:phone -w
  @tarkeeb/web` runs only the phone projects (`e2e/phone/`, Chromium and WebKit).

## Rules

1. Toolchain and Postgres come from devenv. No Docker, no second Postgres.
2. Never invent DB settings; `DATABASE_URL` comes from devenv's env only and is never
   committed. **Ask before editing `devenv.nix`, `devenv.yaml`, `flake.nix` or `.envrc`.**
   One exception: a parallel worktree's gitignored `.env` overrides `DATABASE_URL` /
   `TEST_DATABASE_URL` with its own database, written only by `scripts/worktree-setup.sh` from
   devenv's URLs (only the database name changes).
3. No secrets in the repo.
4. Use current stable package versions; commit the lockfile; note majors in decisions.md.
5. `packages/core` is framework-free: no React, DB, DOM or Node-only APIs.
6. Don't copy GPL code (kaisdukes/quranic-corpus is ideas-only).
7. Third-party skills are reference material; only run `webapp-testing` helpers.
8. Record any change to a decided default in `docs/decisions.md` with one line of why.

## Parallel worktrees (features and benchmarks)

- Each feature or competing idea lives in its own worktree and branch (`.worktrees/<handle>`),
  made with `scripts/worktree-new.sh <branch> [--base <ref>] [--agent "<command>"] [--task <file>]`.
  It runs `scripts/worktree-setup.sh` there, which gives the worktree its own ports (API 8787+10N,
  web 5173+10N, e2e 8788+10N / 5174+10N), its own databases (`tarkeebtool_wt_<handle>` and
  `…_test`, migrated and seeded) and its own `node_modules`. So an agent working in a worktree
  runs everything itself, on its own data: `npm test` (API tests included) and
  `npm run e2e -w @tarkeeb/web`. It should, before it reports.
- `--agent` starts the command in a herdr terminal named after the handle, inside the
  worktree's dev shell: `hc ls`, `hc read <handle>`, `hc attach <handle>`, `hc send <handle> "…"`.
  herdr, tmux and Claude Code are the machine's, not devenv's.
- `scripts/worktree-remove.sh <handle> [--delete-branch]` ends that terminal, drops the two
  databases and removes the folder; it refuses while work is uncommitted (`--force` discards it).
- One Postgres, in the main checkout. The setup script starts it there when it is down
  (`devenv up postgres`, in the herdr terminal `tk-postgres`). Never run `devenv up` in a worktree.
- `research/` is source material only (papers, PDFs), symlinked into every worktree: read it,
  never write to it from a worktree. The user may add new sources; every worktree sees them at
  once. Anything generated from it (e.g. OCR'd sentences) goes into `data/` on the branch.
- Claude's auto-memory is read-only in worktrees: the setup script turns it off there
  (`.claude/settings.local.json`) and imports the shared `MEMORY.md` via `CLAUDE.local.md`. Only
  sessions in the main checkout write memory.
- Watch the agents: `hc ls` (or the herdr window).
- Merging back: migrations from parallel branches collide in drizzle's journal — regenerate them
  on the merged schema rather than hand-merging migration files.

### Parallel benchmarking rules

- Built-in auto-memory holds only repo-wide build/test quirks and shared discoveries; never
  branch-specific prototype hacks or tentative benchmark numbers.
- Don't change the shared harness (`packages/core/bench/`, `npm run bench`) unless asked.
  Measure with `npm run bench` (JSON: `npm run bench -- --reporter=json --outputFile=bench.json`).
- Each branch keeps a `BENCHMARK.md`: the approach, the exact command, the environment (commit,
  Node version, machine load) and the results, so branches compare cleanly.
- Never benchmark in several worktrees at once; take final numbers one after another on an idle
  machine.

## Where things live

- `packages/core` — the tarkīb spec model (plus `books/`: the book format, its assembly and
  contents helpers): compiled grammar registry (`npm run registry` after
  editing `docs/tarkib-spec/registry/*.yaml`), analysis document + views, integrity I1–I8, ops
  with inverses, advisories, iʿrāb and tarkīb-narrative projections, bracket diagram scene, the
  grammar graph (`grammar-graph/`: registry → graph → ELK JSON → SVG; never loads elkjs itself),
  colour tokens, vocab. Golden data: the eight `docs/tarkib-spec/examples` and the text the two
  projections write for them (`packages/core/test/fixtures/{irab,narrative}/`; the projections
  are the reference, regenerated with `npm run test -w @tarkeeb/core -- -u` and reviewed).
- `packages/db` — Drizzle schema, client, migrations, seed.
- `apps/api` — Hono REST under `/api` (auth, books, sentences, analyses, vocab, terms). Every route
  but `/health` and `/auth` needs a session (`src/auth/`) and touches only that learner's rows;
  books and sentences are shared. On a database with work from before accounts, the first
  account created takes it over.
- `apps/web` — Vite + React: `app/` shell, `library/` (Library page, Contents panel),
  `editor/`, `render/` (SVG), `vocab/`, `ui/`, `whats-new/`, `grammar/` (the public Grammar map:
  React Flow, elkjs in a worker), `styles/tokens.css` (the only place
  values live). A push to `master` with a change learners will notice adds an entry, in plain
  words, at the top of `apps/web/src/whats-new/deploys.ts` (the What's new page).
- `data/books/` — the seeded books, in the structured format `tarkeeb-book/1`
  (`docs/book-format.md`): a `<slug>.json`, or a `<slug>/` folder with `book.json` and one file
  per chapter (Qiṣaṣ: `data/books/qisas/`; story 1 made by the AI pipeline, not proofread). Positions come from reading order and are identity;
  the importer refuses to move learners' work. A sentence may name a spec example as its
  starting analysis.
- `data/sources/` — original transcriptions, kept and not seeded (Qiṣaṣ story 1:
  `qisas-1/transcription.json`, AI-made and unverified (the OCR scorer's reference, not a
  ground truth), and `CONVERSION.md`).
- `data/ai/` — the AI pipeline's working files per chapter (`review.md` first; Qiṣaṣ story 1:
  `qisas/01-ibrahim/`, with `RESULTS.md`) and `scripts/agreement.py`.
- `nix/package.nix`, `.github/workflows/deploy.yml` — the production build and the deploy
  workflow; the server side is `apps/tarkeeb.nix` in `github:stdcout1/server` (a local clone may
  sit in the gitignored `server/`). How it all fits: `docs/deployment.md`.
- `data/ocr/` — the OCR experiment on Qiṣaṣ story 1: `OCR.md` (results, verdict, how to rerun),
  `scripts/` (Qari runner, scorer, import check) and `qisas-1/` (raw outputs, scores,
  adjudication, transcription fixes). Its Python env is a throwaway outside devenv (see `OCR.md`).

## Which skill to load

Skills live in `skills/` (`.claude/skills` links to it; pi loads it through `.pi/settings.json`).

- Grammar model, tagsets, colour rule, suggestions, i'rab → `tarkeeb-domain`
- Any screen, component, tokens, RTL, contrast, diagram geometry → `tarkeeb-ui`
  (plus `frontend-design` and the designer skills it names)
- Schema, migrations, seed, DB connection → `tarkeeb-db`
- Screenshots / browser checks of the running app → `webapp-testing`
