# Decisions

Running log. One line of reasoning per decision. Newest changes at the bottom of each section.

## From the design (user)

- Frontend: React + TypeScript.
- Database: PostgreSQL via Drizzle ORM; migrations with drizzle-kit.
- Environment: existing NixOS devenv provides Postgres and the toolchain.
- Content: preloaded books, analysed one sentence at a time, arrows to move between sentences.
- Word splitting: manual, letter by letter, by drag-selecting letters.
- Layout: centred sentence card that grows downward; tools on both sides of the top bar.
- Labelling: type (اسم/فعل/حرف), role, links, hidden words, phrases. *Changed (2026-12-17,
  labelling flow v3):* a part takes its role, its type, both or neither; see "Labelling flow v3".
- Colour: automatic by case; Gold & Parchment scheme; text ≥ 7:1, outlines ≥ 3:1.
- Notes → vocab: three banks (isms, verbs, particles) with the fields in HANDOFF §5d.
- Design rules: follow `Owl-Listener/designer-skills`.

## From planning

> **Superseded by the tarkīb spec v0.2 (2026-11-25)** where it talks about segments, phrases, dependent → head edges, tagsets or zundo (undo now replays stored inverses); see "Tarkīb spec v0.2" below.

- ~~Graph model: segments, phrases and hidden words are nodes; edges dependent → head, one head
  per node — matches the Quranic Arabic Corpus treebank and traditional i'rab.~~
- IDs: nanoid strings, never array indexes — indexes shift on split/insert.
- ~~Tagsets: JSON config, not TS enums — lets us ship smaller beginner tagsets without code changes.~~ (the grammar registry replaced them)
- Rendering: custom SVG — fixed RTL word order fights generic node editors.
- Source of truth: analysis graph JSON validated by Zod — exports are derived (CoNLL-U is lossy).
- ~~Undo/redo: Zustand + Immer + zundo — every edit is a pure transform.~~ (spec ops with inverses)

## Defaults for the handoff

- Web: Vite SPA, React Router (library mode), TanStack Query.
- API: Hono on Node (`@hono/node-server`), validated with `@hono/zod-validator`.
- DB driver: postgres.js with `drizzle-orm/postgres-js`.
- Analyses stored as one JSONB row per sentence; vocab in normal tables.
- Styling: CSS custom properties from tokens + CSS Modules; no Tailwind.
- Fonts: self-hosted `@fontsource/amiri` (real 700) and `@fontsource/inter`.
- Tests: Vitest (core, components), Playwright (e2e). Lint/format: Biome.
- Users: single local user, no auth (room for `owner_id` later). **Changed (user, 2026-11-26):**
  accounts, each with their own work; see "Accounts" below.

## Changes made during init (2026-11-20)

- *Confirmed (user, 2026-11-22):* **npm workspaces instead of pnpm** — devenv provides Node 24 + npm 11 (`languages.javascript.npm`),
  not pnpm; layout unchanged (`apps/*`, `packages/*`, no `pnpm-workspace.yaml`).
- *Confirmed (user, 2026-11-22):* **Internal packages export TS source** (`exports: ./src/index.ts`) — Vite and tsx consume it
  directly; no per-package emit step. `build` in core/db/api is a strict type-check; the API runs
  via `tsx` (`npm start -w @tarkeeb/api`). Add a bundler for the API only when we deploy.
- **TS config**: `module: preserve` + `moduleResolution: bundler`, `.ts` extensions in imports,
  `noUncheckedIndexedAccess` on — fits Vite/tsx and TypeScript 7.
- **Biome style**: 2-space indent, single quotes, trailing commas, width 100; skills, migration
  metadata and lockfiles are excluded from lint.
- **esbuild install scripts left unapproved** (npm 11 `allowScripts`) — they only verify the
  binary, which arrives via optionalDependencies; tsx and drizzle-kit work without them.
- **Postgres first-run fix (devenv.nix, approved 2026-11-20)** — `PGUSER`/`PGDATABASE` removed
  from `env`: devenv's `initialDatabases` script connected as the role it was creating and failed
  on a fresh data dir. Use `psql "$DATABASE_URL"`. Verified with a fresh `devenv up -D`.
- **Playwright browsers from Nix (devenv.nix, approved 2026-11-20)** — npm-downloaded browsers
  don't run on NixOS. devenv sets `PLAYWRIGHT_BROWSERS_PATH = pkgs.playwright-driver.browsers`
  and skips downloads; `@playwright/test` is pinned **exactly** to nixpkgs' playwright-driver
  version (1.64.1). When nixpkgs bumps it, bump the pin to match.
- **`npm run dev` runs under `devenv up`** — `processes.dev` waits for Postgres's readiness probe.
  Vite uses `strictPort` so a busy 5173 fails loudly instead of drifting (e2e expects 5173).
- **webapp-testing** — the skill's examples are Python; this repo uses the same approach with
  the Node `@playwright/test` API, since Python Playwright isn't in the devenv.

> The next block (segment i'rab override, particle lexicon, phrase-internal heads, tile/link/PP
> rules) describes the pre-spec model and is **superseded by spec v0.2**; kept for history.

- **Segment `irab?: string`** — the per-part i'rab override from §5e; replaces the generated
  line verbatim. Sign variants (مقدرة، فرعية) stay manual until §12 Q5 is answered.
- *Confirmed (user, 2026-11-22):* **Particle names in i'rab come from a lexicon** in `irab/templates.json` (e.g. من → «مِن»,
  إلى → «إلى») — the golden text quotes particles in citation form, not as vocalised in context.
- *Confirmed (user, 2026-11-22):* **Phrase-internal heads aren't roots** — a headless part inside a phrase is represented by the
  phrase (e.g. مِنَ inside its PP), which is how the fixture has a single root `s1`.
- **Core tests may use Node** — `src` is type-checked with no ambient types; `test/` has its own
  tsconfig with Node types.
- **Contrast** — every pair meets its target against paper. **Changed (user, 2026-11-22):**
  chip edges must also hold 3:1 against their own fill; `--case-none-edge` darkened
  #B08519 → #AC8218 (was 2.95:1 on its fill, now ≥ 3:1), and the contrast test checks every case.

- **Tile width rule: extra room for long words (user, 2026-11-20)** —
  `ceil8(max(text + 16 + max(0, 16 × letters − 40), role chip + 16, type chip + 16, 56))`, where
  letters are grapheme clusters (a letter plus its harakat). With the widths measured in Chromium
  this reproduces all six frame widths and the §11 positions exactly; asserted in
  `packages/core/test/layout.test.ts` and in the e2e spec.
- *Confirmed (user, 2026-11-22):* **Link colour = case *text* colour; neutral = `--link-neutral`** — as drawn in the frame (bars,
  links, labels, i'rab dots). Tile/chip outlines use the case *edge* colour.
- **PP phrase label reads شبه جملة** (`phrases.json` `label`), as in the frame.
- **Extra tokens** in `tokens.css` (disabled text, subtle toolbar edge, workspace dot, border/stroke
  widths, component sizes, font shorthands) — values taken from the frames so components hard-code
  nothing.
- **`/preview/sample-1`** renders the golden fixture through the real editor view, for visual checks.
- **`GET /api/books` returns `firstUnfinished`** so `/` can redirect to the first unfinished sentence. *(Superseded 2026-11-27: `/` is the Library.)*

## Editor and vocab bank, from the design canvas (2026-11-20)

> **Superseded by the tarkīb spec v0.2 (2026-11-25)** where it talks about segments, edges, phrases, suggestions or the role popover; see "Tarkīb spec v0.2" below.

The vocab bank, autosave, export, Remove/Undo and the test database still hold.

- **Editing is pure core ops** (`graph/edit.ts`): setType/setRole (POS inferred: V, P, PRON for an
  attached pronoun after the first part, N…), addEdge (one head, no loops), splitWord (unchanged
  parts keep ids and labels), addPhrase (PP when it opens with a حرف جر), insertHidden, erase.
  The web store holds only the analysis under zundo, so every edit is one undo step.
- **Suggestions are derived, not stored** (`graph/suggest.ts`): the v1 rule is re-evaluated on
  every edit. **Dismissals changed (user, 2026-11-22):** they are saved in the analysis
  (`dismissed: string[]`, default `[]` so older rows still load) by the `dismissSuggestion` op,
  so turning a suggestion down is one undo step and holds across reloads. Accepting = set role + add the edge,
  in one undo step. A suggested link is drawn in the suggested role's colour.
- **Role popover**: roles allowed for the part's type, grouped by case, four per group (as drawn);
  search shows the full list. Typing a part with no role opens it. *Confirmed (user, 2026-11-22).*
- ~~Generated i'rab appears once the sentence is complete~~ — **changed (user, 2026-11-22):** the
  i'rab shows while you work. It appears with the first role and lists only the parts that have a
  role, so you see the i'rab build up as you label.
- **Popover geometry lives in core `G`** with the rest of the diagram geometry (widths and caret
  offsets from the frames); the host grows to fit an open popover.
- **Hidden tool** (not drawn in the design): a small popover inserts an implied word after the
  clicked word. **Changed (user, 2026-11-22):** it offers the common ones as one-click choices
  (هُوَ، هِيَ، أَنْتَ، أَنَا، نَحْنُ from `tagsets/hidden.json`) plus a free-text field for anything else.
- **Export** in the card header downloads the analysis as JSON; SVG and CoNLL-U are not built yet.
  *Confirmed (user, 2026-11-22): JSON only for now.*
- **Autosave**: 600 ms after the last edit, and on leaving the sentence. Errors show in the card
  header. **Changed (user, 2026-11-22):** the header also shows a quiet "Saving… / Saved", so
  you can see the work was kept.
- **Vocab API** (`/api/vocab`): list (with "seen in", including which word to underline), get,
  create/update (optionally linking the part it came from; one entry per part), delete (also
  clears the mark from saved analyses), counts. Roots may be empty while unknown, otherwise 3–4.
  *Changed (2026-11-30, ṣarf):* a noun's root takes up to five letters, a verb's three or four
  (attr/root; see "Ṣarf").
- ~~Notes card prefills from the part (citation forms, guessed root, pattern from the vowels)~~ —
  **changed (user, 2026-11-22):** only the word itself is filled in, exactly as written
  (`blankEntry` in core); the learner types root, pattern and the rest. ~~The verb pattern starts
  at باب 1 because the schema needs one~~, and no longer follows the vowels. *Changed
  (2026-11-30, ṣarf):* a new entry records no verb form at all ("Not set") until the learner
  picks one (see "Ṣarf").
- **Verb detail in the bank is read-only until Edit** (Verbs frame); isms and particles open as
  forms (Isms/Particles frames).
- ~~Remove asks for confirmation~~ — **changed (user, 2026-11-22):** Remove hides the entry at once
  and shows "Removed … · Undo" for 6 s. The DELETE is held back until the message runs out,
  another entry is removed or the page is left (sent with `keepalive`), so Undo never has to
  restore notes the server would have cleared from analyses.
- *Confirmed (user, 2026-11-22):* **"Back to sentence n"** uses the last sentence opened in the editor (localStorage).
- ~~E2E runs only on the unsaved previews~~ — **changed (user, 2026-11-22):** a separate
  `tarkeebtool_test` database (devenv.nix, approved) for e2e and the API tests. Playwright starts its
  own API (:8788) and web (:5174) on it, migrates, seeds and empties it first, so the real editor
  route, saving and the vocab banks are tested end to end without touching dev data.
- **Unlinked مجرور in the i'rab** — with the i'rab shown mid-work, a مجرور can have its role
  before its link; the line then leaves out «head» instead of printing «».

## Settings, info and icons (user, 2026-11-22)

- **Settings gear + Info button float in the workspace's bottom-left corner** — the top bar is
  full at 1440px, so a gear there would wrap it (user picked the corner over shrinking the bar).
  Settings open upwards in a popover; Info opens a modal (native `<dialog>`) with the steps, keys
  and colour key.
- **Suggestions switch, off by default** — per browser (`localStorage` `tarkeeb.settings`, Zustand
  `persist`), not per sentence. Off means no dashed links, no Suggested row and Enter does
  nothing; saved dismissals stay and apply again when it's on.
- **Icons are Lucide** (`lucide-react`), behind the same `ui/Icon` names, so a swap is one file.
- **Modals use the native `<dialog>`** (`ui/Modal`): focus trap, Escape and focus return for free.

## Labelling flow and motion (handoff, 2026-11-22)

> **Superseded by the tarkīb spec v0.2 (2026-11-25)** where it talks about type/role steps on segments, phrases or Connect; see "Tarkīb spec v0.2" below.
> The current prompts are in [Type first, then optional labels](#type-first-then-optional-labels-2026-12-18).

`docs/HANDOFF-labelling-flow.md` decides most of this; recorded here are its defaults and what
differs in the build.

- **User's answers to its open questions:** after any role pick the flow jumps to the next
  unlabelled part; when everything is labelled but not linked it only announces "connect them (C)";
  and **the role step has a search field instead of the "All roles" toggle** (it searches every role
  of the part's type by Arabic, English or id).
- **Kept from §2b:** CSS keyframes/transitions + `usePresence`, no animation library; Floating UI
  (`@floating-ui/react` 0.27) with `transform: false` so the popover can glide; flow state outside
  undo history; type and role are separate undo steps; Role ▾ opens the same popover.
- **Common roles show under their main type only** (`types[0]`): معطوف is common for اسم but is
  allowed for فعل too; without this the verb menu would show six roles instead of five.
- **`setType` clears the role whenever the type changes** (was: only when the role no longer fit).
- **The label popover anchors to the part's column**, which ends at the tile until a type/role row
  exists, then at the case bar; the popover rides down with it.
- **Split "done" = closing the split popover after at least one cut** (each Make part commits at
  once); then the type step opens on the word's first unlabelled part. Closing with no cut just
  closes (rule 15).
- **The exiting popover is `inert`**, so keys pressed during its 100 ms exit reach the editor
  instead of being swallowed.
- **Suggestions setting key is `tarkeeb.suggestions`** ("true"/"false"), per the handoff §3f
  (was a zustand-persist JSON blob under `tarkeeb.settings`).
- **I'rab e2e (§7 test 2):** with no links the two مجرور lines can't name their حرف جر, so the
  test checks the four link-free lines after labelling, then connects and checks all six against
  HANDOFF §11.
- **Simplified motion, for now:** removed bank rows and i'rab lines disappear without the
  fade-then-collapse (new ones do rise in); a changed i'rab line comes in again rather than
  crossfading; split/hidden popovers pop in but close at once; a new tile fades in without the
  0.96 scale.
- **Vocab tab pill** slides from where it was last drawn, since each bank remounts on a tab change.
- **Disabled primary button** now drops its ink fill (its text was invisible).

## Phrase kinds and phrase links (user, 2026-11-22)

> **Superseded by the tarkīb spec v0.2 (2026-11-25)**: phrases are now registry constructions
> (groups). Kept for history.

- **Four phrase kinds** (`phrases.json`, `group: "phrase"`): POSS مركب إضافي, DESC مركب وصفي,
  PP جار ومجرور, ADV شبه جملة ظرفية. The clause tags S NS VS CS SC stay, under them
  (`group: "clause"`). The user's choice.
- **PP's bracket label is now جار ومجرور** (was شبه جملة), so it can't be confused with ADV.
- **`Phrase.tag` is optional** (unclassified phrases are drawn dashed, labelled مركب؟) and
  **`Phrase.role` is new** (optional). Old analyses still parse; `schemaVersion` stays 1.
- **A phrase may take an اسم role** (user's choice): it colours the bracket label and dot by the
  role's case, is shown as "kind · role", and names the phrase's outgoing link (relation from the
  role, as for parts). PP and ADV (`attaches: true`) take no role and link as متعلق; choosing
  one of those drops the role.
- **Links go both ways** (user's choice): word → phrase is drawn under the phrase band and enters
  the phrase dot from below; phrase → word as before.
- **The kind is guessed** from roles already given (حرف جر first → PP, ظرف first → ADV, a
  مضاف إليه inside → POSS, a نعت inside → DESC). Phrase tool: an unguessed phrase opens on the
  kind step; a guessed POSS/DESC opens on the role step; a guessed PP/ADV opens nothing, so
  Phrase → Connect stays two keys. Clicking a phrase label (any tool but Connect/Erase) opens
  its popover.
- **No i'rab line for a phrase's role** yet: traditional i'rab gives the role to the مضاف /
  منعوت itself. ADV phrases get a متعلق summary line like PP.

## Tarkīb spec v0.2 (2026-11-25)

The app now implements `docs/tarkib-spec` (handoff: `docs/tarkib-spec/HANDOFF.md`). The earlier
model (words → segments with type/role, contiguous phrases, dependent → head edges) is gone.

**User decisions**
- Diagram: the spec's bottom-up brackets (§15.2), replacing dependent → head U-links.
- Controls: an Inspector card under the sentence card (like Notes) instead of side rails; tools
  Select · Split · Group · Relate · Implicit · Erase (Group replaces Connect + Phrase).
- Examples: a seeded book "Spec examples" (ex01–ex05); ex06–ex08 only in tests and /preview.
- Ops: the spec's typed ops in core with inverses for undo/redo; ~~no `analysis_ops` DB log yet~~ (now persisted, see "Edit history persists").
- Old-format analyses: deleted (migration 0001), not converted. The dev DB had one.

**Departures from the spec, and why**
- *ex03 and ex04 are not seeded* although ex01–ex05 were agreed: the DB skill requires Qur'an text
  in books to be Tanzil Uthmani, unaltered; the spec's examples use their own spelling. They load
  at `/preview/examples/ex03|ex04` and in every test.
- *Narrative and role-only alternatives*: `tools/narrate.py` prints the edge's role even when the
  selected alternative overrides it (ex03, Ibn ʿAṭiyya's reading). We print the alternative's
  role, as §9/§10.1 say; the golden test applies exactly that substitution. (Superseded:
  `narrate.py` is retired, see "Generated text" below.)
- *Engine-extension ops* (not in `schema/model.ts`): `class.set` (reclassify a leaf in place; the
  spec only classifies via `leaf.create`), `put` (exact inverses as restore batches, and copying a
  group that shares its words for "add another analysis"), `reading.remove`, `group.parentEdgeId`
  and `reparent.index` (stable ids and placement). Forward edits otherwise use spec ops.
- *Undo* replays stored inverses; ~~the op log is not persisted (agreed)~~ — it now is ("Edit history persists").
- *Storage*: `analyses.graph` (jsonb) holds the `AnalysisDoc`; jsonb reorders keys, so save →
  reload is value-equal, not byte-equal. Byte-stable round trips are tested on the JSON itself.
- *Vocab links* live in `vocab_occurrences` (leaf node id in `segment_id`), not in the document:
  the spec's schema has no place for them (`meta` is closed).
- *A fresh sentence* is a segment + leaf per written word in an untyped group under `cx/nass`;
  nothing is classified (the spec has unanalysed segments; leaves without a class keep tiles).
- *Role menus*: a part classified only by its tripartite class (حرف) fits roles that want a
  subclass (حرف جر): "unknown is skipped, not failed". Menus show the parent construction's
  roles first, then core roles that fit, by family; search finds every role; any role can be
  picked (rule 7 of the labelling flow no longer refuses).
- ~~*Status*: complete = every part has a class and a role, every group a construction, no open
  edges.~~ A split alone is "Not started". *Changed (2026-12-17, labelling flow v3):* a part is
  done with a class, a role or left out; a part's own empty role edge is not an open edge (a
  group's still is).
- *Suggestions setting* now gates the only suggestion the spec allows (مقدم/مؤخر, §10.2).
- *Toolbar*: Notes became an icon button (like the new Inspector button) so the bar keeps one row.
- *Not built yet* (spec phases beyond the handoff's "done means"): text edits with re-anchoring,
  ~~slots/holes UI (top-down building; the ops exist), presets~~ (both built since), drag-to-reparent, collapse/zoom/
  minimap, HarfBuzz glyph rendering, user overlays, computed governors.

**Spec gaps met**: G1/G7 (no drawing convention: brackets per §15.2, dashed over gaps), G6
(restored segments display as written), G20 (iʿrāb wording is ours, in one table), G22 (فاء
labelled and left out of joins, as narrate.py), G24 (implicit nodes after their anchor; `inside`
is drawn as a part of the word), G32 (English narrative only), G33 (ex06–ex08 kept out of seeds).

## After the spec landed (user, 2026-11-25)

- **The generated iʿrāb wording stays ours for now — revisit later.** The connecting words in
  `packages/core/src/project/irab.ts` (مرفوع، وعلامة رفعه…، في محل…، والجملة…) are not taken
  from a book. To revisit: choose a reference (e.g. Qabāwa, or 50 published iʿrāb strings per
  spec §17.3) and align the templates (gap G20).
- **Any Arabic text is allowed** in books, Qur'anic quotations included (was: Tanzil Uthmani
  only). ex03 and ex04 are now seeded too (positions 4–5 of "Spec examples").
- **Imports are checked, not trusted** (gap G31): core `checkImportText` rejects presentation
  forms (except ﴾﴿), private-use glyphs, vowel marks with no letter, known PDF damage and
  non-NFC text; the seed fails on any of them.
- **Qiṣaṣ story 1 is the sample text** (`/` opens it; *since 2026-11-27 the Library, and the
  book is `data/books/qisas/`, structured: see "Library, contents and structured books"*). It was transcribed from the page
  images, never from the PDF text layer, *by an AI assistant, not by a person (correction, user,
  2026-11-27: this said "by hand"; see "AI book pipeline")*; one sentence per logical line, titles and subtitles
  included; chapter number, page and verse go in `reference`. The transcription is committed in
  `data/books/qisas-1-ibrahim.json` (moved there from the gitignored `research/books/` at the
  user's request). It
  needs proofreading: harakat follow the page where legible; Qur'anic quotations were typed in
  plain vowelled orthography (not the printed Uthmani, without ayah numbers); a likely misprint
  (يّفهم) was kept as printed. Partly checked (2026-11-25, branch `qisas-ocr`; *by an AI assistant,
  not a person*): 14 errors in 13 sentences, found where OCR disagreed and checked against 400 DPI
  page images, were fixed
  (`data/ocr/qisas-1/gt-corrections.json`); the misprint يّدعُو (sentence 93) is kept as printed
  too. Sentences where OCR agreed with the transcription were not re-checked. The dev database
  was reseeded with the fixes; the one analysis on a changed sentence (sentence 4) was deleted
  first, since its spans pointed into the old text.
- **OCR is measured, not adopted** *(superseded 2026-11-27 for imports: see "AI book
  pipeline")* (`data/ocr/OCR.md`): Qari-OCR v0.3 beats Tesseract and the PDF
  text layer on vowelled prose, but needs a GPU, a completeness check and a proofreading UI
  before it can feed imports. Qari v0.2 was not run (no CPU path for its 4-bit base). The OCR
  Python env (torch, transformers) stays outside devenv: a one-off, not a project dependency.
- **A fresh sentence leaves punctuation out of its words** (segments are stand-off spans).
- **Edit history persists** (§13.1): `analysis_ops` logs do/undo/redo with op and inverse;
  autosave sends new entries with the document; loading rebuilds both stacks.
- **Top-down slots** (§13.2): holes from the construction's content model, drawn as dashed role
  chips beside the group label; click a hole, then what fills it. Engine extension `slot.remove`
  (the spec has no op to remove an empty slot). With no child roles yet, the construction menu
  lists every construction.
- **Presets** (§5): the eight registry macros are parsed from `expands_to` and expanded into
  ordinary nodes. Implied words take the first text offered (كائن of كائن|مستقر) and are drawn
  before the first picked part of their group; `=fiil of $2` makes an implied word with no text;
  `host{…}` adds its slots to the first pick's group.

## Open decisions review (user, 2026-11-25)

The open and "for now" items above, decided one by one. Built on branch `decisions`, a phase per
commit; each phase adds its own line below as it lands.

- **decisions.md**: pre-spec sections are marked superseded in place, not moved (kept for history).
- **Schools are not shown and not checked.** Every role is offered; no "fits for some schools"
  note, no school names on alternatives. The "fits with notes" hint and menu ordering stay. Where
  one label must be chosen between schools, the ARAB1 course (`research/school/`) decides.
- **Export**: diagram as SVG, iʿrāb and narrative as text (plus copy), beside JSON.
- **Motion**: the five simplifications in "Labelling flow and motion" are restored to the handoff.
- **Long passages (G8)**: groups can be collapsed in the diagram (view state only).
- **Built now from the gap list**: G6 restored forms, G12 حكاية advisory, G17 menu ranking by your
  own use, drag to reparent, custom terms (spec §12 user overlays) and diagram notes/highlights
  (outside the spec document).
- **Deferred**: G20 iʿrāb wording, G5 computed governors, G25 text edits, G32 narrative language,
  G16 coloured joins, G23 facet authority (conflicts with hiding schools), engine-extension ops
  staying app-only, and the content/legal items (G31 proofreading, G33/G15 rights, G27, G3, G21,
  G7/G24 user testing, G22, G9–G11/G29).
- *Schools out (built):* `roleFit` drops the spec's "school-specific" tier (a school-limited
  acceptance counts as fits / fits with notes); the role menu no longer names schools and the
  Inspector no longer lists an alternative's schools (the document keeps them). Labels: ARAB1
  uses موصوف/صفة and "majrur", i.e. the tarkīb labels the diagram, narrative and menus already
  prefer; ARAB1 doesn't cover شرط/جزاء or النداء, so those keep the tarkīb labels too. The iʿrāb
  keeps its classical wording (G20, deferred).
- *Motion restored (built):* removed iʿrāb/narrative lines and bank rows fade (100) then
  collapse (200) via `useExitList` + `[data-exit]`; height animates with `interpolate-size`
  (browsers without it drop the row once faded); bank rows animate only when Removed, not when
  filtered. A changed line crossfades in place (`ui/Crossfade`; lines are keyed by node, not
  text). Split and implicit popovers play `pop-out` (`useLinger`, inert while leaving). A new
  tile scales 0.96 → 1 over 300 ms on the tile itself (the column's transform is its position).
- *Export (built):* Export ▾ in the card header: Diagram (SVG), Generated text (.txt), Copy
  text, Analysis (JSON). The SVG is drawn from the core scene (`render/exportSvg.ts`), not
  copied from the page (the editor's labels are HTML), with every token resolved and Amiri
  400/700 embedded so it opens anywhere; interactive marks (selection, alternatives) are left
  out. The text is the sentence, then the iʿrāb lines, then the tarkīb narrative.
- *Collapse (built, G8):* `scene(…, { collapsed })` folds a group into one tile (kind
  `group`): its words, its construction in the class row, its role and position; nothing inside
  is drawn, its parent's drop lands on the tile, relations to hidden nodes end on it, and an outer
  collapsed group covers inner ones. View state only (`ui.collapsed`, cleared on leaving the
  sentence), never in the document or undo. Toggle: the small button beside a group label, the
  one on top of a collapsed tile, or `-` on a selected group. The tile acts as its group (label
  popover, role, tools) and reads as a stack. Export draws what is collapsed.
- *Restored forms (built, G6):* Inspector → Word → "Restored form" sets `segment.restored`
  (`segment.setRestored`). The iʿrāb names the part by it (`segmentWord`); the diagram keeps the
  written text (restored in the tile's tooltip and accessible name) and the narrative keeps it
  too, because `tools/narrate.py` prints written text (ex06/ex08 golden).
- *حكاية advisory (built, G12):* any group built as `cx/hikaya` gets an info advisory
  (`cx/hikaya#used`), overridable like the rest ("I mean this"), so its use as an escape hatch
  is visible without being refused.
- *Menu ranking by use (built, G17):* `GET /api/analyses/role-usage` counts filled role edges
  across every saved analysis (core `roleUsage`). "Fits here" and search rank by fit, then use;
  family groups by use alone; ties keep registry order. The editor prefetches the counts and a
  menu freezes them when it opens, so chips never move under the pointer. Seeded examples count
  too (they are analyses in the database).
- *Fixes found on the way:* `useLinger` shows a value at once (only the exit waits): mounting
  one effect late let Enter reach the type popover. The e2e `label` helper now waits for the
  popover before checking its step (`isVisible()` doesn't wait; it was flaky before).
- *Drag to reparent (built):* with Select, press a tile or group label and move 4 px to drag;
  the deepest group whose bracket area is under the pointer is the target (dashed glow), and
  the drop index is where the pointer sits among its children, right to left. Core `moveOp`:
  within the same group it only reorders and keeps the role; into another group it clears the
  role (it belonged to the old construction). Moving into itself or a descendant is refused
  (I2); other integrity refusals show in the hint line. A drag swallows its click; Escape
  cancels. Keyboard alternative: Inspector → Move → "Move to group".
- *Custom terms (built, spec §12 user overlays):* table `user_terms` (migration 0004; id
  `user/role|cx|class/<slug>`, checked by the DB and the API), `GET/PUT /api/terms`,
  `DELETE /api/terms/:kind/:slug`. The web app loads them before drawing any screen and core
  `applyOverlay` merges them into the registry (roles: family, case, "a part of" constructions;
  constructions: a free phrase with no content model; classes: under a parent class). A built-in
  id can't be overridden. "My terms" page at `/terms`, linked from Settings and from a role
  search with no match (prefilled). Use is marked by the existing `#custom` advisories. Not
  done: `doc.registry.overlays` stays unset (user ids already name themselves); deleting a term
  leaves analyses that use it showing its slug.
- *Diagram notes and highlights (built):* not grammar, so outside the document (`meta` is
  closed): table `analysis_notes` (migration 0005; sentence + node id → text, highlight),
  returned with `GET /api/analyses/:id` as `notes`, set one at a time with
  `PUT /api/analyses/:id/notes/:nodeId` (empty and unhighlighted = removed). Inspector → "My
  note": a note and a Highlight switch. The diagram marks a noted tile or group label with a
  corner tab (the note is its tooltip and part of its accessible name) and fills a highlighted
  one with `--highlight` #E8F3C4 (core `highlight`; every case text ≥ 7:1 on it, tested).
  Notes go into the text export. **Changed from the plan:** erasing a node keeps its note (Undo
  brings both back); notes whose node is gone are just not shown. Previews keep notes in memory.

## Accounts (user, 2026-11-26)

The user asked for sign-in, with each learner's own work, vocab bank and custom terms (HANDOFF
§12 item 2 said to confirm first; this is that confirmation). Built as follows; the defaults
below were chosen, not asked, and can change.

- **Username and password**, nothing external: no email, no OAuth, no new dependency. Usernames
  are 3–32 letters, digits or `_ . -`, unique ignoring case and shown as typed; passwords are 8+
  characters, NFKC-normalised, hashed with node:crypto **scrypt** (N=2^15, r=8, p=3, one of
  OWASP's equivalent minimums; the parameters are stored in each hash so they can be raised).
  Anyone can create an account (open sign-up). Unknown usernames are checked against a dummy
  hash, so they answer no faster than a wrong password.
- **Sessions in Postgres** (`sessions`, migration 0006), not signed tokens: sign-out and expiry
  are a row delete and no server secret is needed (rule 3). The cookie `tarkeeb_session` holds a
  random 256-bit token; only its SHA-256 is stored. HttpOnly, SameSite=Lax (the defence against
  cross-site writes; every write is a JSON fetch), Secure over https. 30 days, renewed when used
  with fewer than 15 left.
- **What is per learner**: analyses (one per learner and sentence; the edit history follows its
  analysis), diagram notes, the three vocab banks and their occurrences (marks), custom terms
  (ids are unique per learner, so two learners may both have `user/role/x`), and role-menu ranking
  (G17 now literally counts *your* analyses). **Shared**: books and sentences.
- **Starting analyses** (`starting_analyses`): the spec examples a book file names are seeded
  there, shared, and kept in step with the files. A learner who opens the sentence gets it as
  their document; their first edit saves a private copy in `analyses`. The books list counts a
  sentence finished by the learner's own analysis, else by its starting one.
- **Work saved before accounts is kept**: migration 0006 gives it to a placeholder account (no
  username, no password), and the **first account created** on that database takes it over.
  A database with no such work gets no placeholder. After merging: `npm run db:migrate`, then
  `npm run db:seed` (fills `starting_analyses`), then create your account first.
- **API**: `/api/auth` (`GET me` → `{ user }` or `{ user: null }`, `POST signup`, `login`,
  `logout`) and `/api/health` are open; every other route group starts with `requireUser` and
  reads and writes only `c.get('user')`'s rows. A row of another learner is a 404, never a 403.
- **Web**: nothing renders until `/auth/me` answers; signed out, every address shows the sign-in
  card (Sign in | Create account) and opens once signed in. Any later 401 brings the card back.
  Signing in or out drops all cached data, and signing out also forgets "Back to sentence n".
  Sign out is in Settings (account row under My terms); it first saves an edit whose autosave
  is still pending.
- **Tests**: API tests sign up a fresh learner per file (`test/learner.ts`) after a global setup
  that migrates, empties (reset now removes accounts) and seeds the test database; e2e signs up
  `e2e_learner` in a Playwright setup project and every spec reuses its cookie.
- **Not done**: password change or reset (no email; for now an admin would set a new hash),
  sign-in rate limiting, deleting an account from the UI (the FK cascades are in place), sharing
  work between learners.

## Library, contents and structured books (user, 2026-11-27)

From the design canvas page "Book flow" (`BookFlow`, `BookMap`, `BookMotion`), built with the
user's two tweaks (Library in the corner cluster, a Started square state) and their request to
structure Qiṣaṣ properly and set up a format for importing structured stories.

- **`/` is the Library** (was: a redirect to the sample book's first unfinished sentence). It
  shows a Continue card, book cards and vocab tiles, and an account menu with Sign out.
  - **Continue** opens the book read last. A learner who has read nothing sees "Welcome" and
    "Start here" on the first book.
  - A **book card** opens the book where the learner was in it, else at sentence 1.
  - `firstUnfinished` stays in `GET /api/books` but nothing uses it.
- **Where you are is kept per learner on the server** (`reading_positions`, migration 0007),
  not in the browser. The editor saves it each time a sentence opens. The migration backfills
  it from each learner's latest-edited analysis per book.
- **The toolbar's title opens the Contents panel** (Floating UI, `library/ContentsPanel.tsx`).
  - **Contents tab:** chapters › sections › one 44px square per sentence. A chapter with no
    sections and over 60 sentences is listed in runs of 20. There is a filter past 12
    chapters. The group holding your place opens by itself.
  - **Books tab:** switches book; when you're viewing another book, a "Continue at… / Start
    at…" button takes you there.
  - **Footer:** Library and Vocab bank.
  - **Squares:** Not started (dashed), **Started** (solid, half tint: user tweak), Done (tint),
    Where you are (ink ring). Started and Done use the no-case edge: the default border is only
    2.95:1 on the tint.
  - The title's max width is `--nav-title-max` (152px), measured so the bar stays one row at
    1440px.
- **Numbering is within the smallest group**, as in the prototype. The toolbar and card say
  "Sentence 3 of 17" in part 1.4. URLs keep the book-wide position (`/books/qisas/38`).
- **Library button in the corner cluster** (user tweak), before Info and Settings.
- **Going to a sentence** (‹ ›, a square, Continue at…): the card and the toolbar's place fade
  out (100ms), then the new sentence fades in. This is `editor/goTo.ts` plus `data-leaving` in
  `motion.css`. Pages now open scrolled to the top (`ScrollRestoration` in a root layout route).
- **Vocab "Seen in"** names a place as the editor does ("Qisas 1.4 · Sentence 3").
- **Vocab and My terms Back** go to the Library when opened from there (router state
  `{ from: 'library' }`, carried by the bank tabs) or when no sentence has been opened. Otherwise
  they go back to the last sentence, by its within-part title.
- **Structured book format `tarkeeb-book/1`** (`docs/book-format.md`;
  `packages/core/src/books/`). It is book › chapters › sections › sentences, with a chapter
  allowed in a file of its own so a pipeline can emit one story at a time. JSON Schemas are
  generated into `docs/book-format/`. Positions come from reading order and are a sentence's
  identity.
  - **The importer refuses** to change or drop a position any learner has work on, and writes
    nothing.
  - **The seed prunes** books no file names, but only if no one has work in them.
  - `books` gains `short_title`, `author`, `sort_order` and `contents` (the outline with
    position ranges).
  - Old flat files still import.
  - New commands: `books:check`, `db:import`, `book-schema`.
- **Qiṣaṣ is now structured (by an AI assistant: see "AI book pipeline"), and has a new slug** (`qisas`, was `qisas-1-ibrahim`). It
  is the book قصص النبيين › Story 1 › a title page and the story's 16 parts, from its own
  headings.
  - One sentence per entry: 18 multi-sentence lines are split, giving 207 sentences. Text is
    unchanged.
  - The new slug is needed because the split moves every later position, and analyses point at
    positions.
  - The original transcription is kept byte for byte in
    `data/sources/qisas-1/transcription.json` (the OCR scorer's reference; AI-made and
    unverified, so not a ground truth) and is no longer seeded.
    The seed removes the old book where no one has work in it.
  - Every split, and the rules, are in `data/sources/qisas-1/CONVERSION.md`.
  - The author, Nadwī, is from the design and is not checked against an edition.
- **We never translate titles ourselves** (user, 2026-11-27). A book's English titles are only
  what the source gives or a person writes. Everything else is left blank: no machine or
  assistant translations.
  - The format allows this: a chapter or section needs a `title` (English) or a `titleAr`; the
    English one is optional.
  - Qiṣaṣ's title page and 16 parts have no English title for now; the contents shows their
    Arabic headings.
  - Labels then name the place by number only: "Qisas 1.4", "Story 1 › Part 1.4". Arabic
    titles stay out of the English labels.
  - Qiṣaṣ's book title and its story's title are blank too: the Library, the Books tab and the
    contents show قصص النبيين and سيّدنا إبراهيم. A book may now have no English title at all
    (`books.title` nullable, migration 0008); it needs `title`, `titleAr` or both, and is
    named in labels by `shortTitle` ("Qisas 1.4", "Story 1 › Part 1.4").
  - **To do:** when learners can enter their own translations (a future feature), those fill the
    blank titles. Kept: the spec examples' and Practice sentences' own English names (written
    for Tarkeeb, not translations).
  - **Transliterations and provenance are recorded in the book files** (user, 2026-11-27).
    - New format fields: `titleLatin` (the Arabic in Latin letters, kept apart from `title`,
      which is a translation) on books, chapters and sections; `authorAr`; and `provenance`, a
      per-field record of where a value came from (`from`, `checked`, `note`).
    - Qiṣaṣ records:
      - `titleLatin` "Qiṣaṣ an-Nabiyyīn" and the author "Abul Ḥasan ʿAlī Nadwī", from the
        design canvas, unchecked. The author carries the registry's note that the attribution
        is not checked against an edition.
      - `shortTitle` "Qisas" and the story's `titleLatin` "Sayyiduna Ibrahim", from the source
        PDF's file name, unchecked.
    - The app doesn't show `titleLatin`, `authorAr` or `provenance` yet (they aren't stored);
      the Library still shows the author and labels still use "Qisas".
- **Spec examples** are a book of five "examples" (one chapter each, titled from the example's
  `meta.title`), and **Practice sentences** is a book with no chapters. Library order: Qiṣaṣ,
  Spec examples, Practice.
- **New tokens:** the title's max width, the open title's tint, the square size and gap, the
  legend swatch, row heights and indent, the number badge, the Here chip, progress widths and
  bar heights, the book-grid column, cover sizes and insets, and the hover lift.
  - Popover geometry lives in core `G` beside the others: `contentsPanel` 576 wide, 12 below
    its anchor, and `accountMenu` 256 wide.
  - New icons: library, account, sign out, forward.

## AI book pipeline (user, 2026-11-27)

- **There is no source of truth for Qiṣaṣ** (user). The "hand" transcription, its 14
  "corrections" and its structuring were all made by an AI assistant, not by a person; the
  records that said "by hand" are corrected (above, `data/books/qisas/book.json`,
  `data/sources/qisas-1/CONVERSION.md`, `data/ocr/OCR.md`). Comparing readings measures
  agreement, not accuracy.
- **AI transcription is adopted for imports** (was: "OCR is measured, not adopted"):
  `npm run books:ai -- <pdf> data/books/<slug>/<NN-name>.json`, in `packages/db/src/book-ai/`
  (`docs/book-format.md`, "Making a chapter with the AI pipeline"). Why: with no verified text to
  start from, the pipeline must make its own confidence signal, and it does so without a GPU.
  - The model is Gemini 4 Argon (`google/gemini-4-argon`) through OpenRouter; the key is
    `OR_API_KEY` in the gitignored `.env` (loaded by direnv). Plain `fetch`, no SDK.
  - **Page images only** (poppler's `pdftoppm`), never the PDF: on OpenRouter's native PDF path
    the model may also read the text layer, and this PDF's is damaged. The text layer is used
    only to count letters.
  - **Two independent readings per page** (200 DPI and 300 DPI, other seed); a third call
    decides every line they disagree on. Every disagreement, with its verdict, goes into the
    chapter's `review.md` for a person.
  - **Checks** (from OCR.md's lessons): repeated-token loops, line counts of the two readings,
    letters within 10% of the text layer's (alef/hamza family and tatweel left out), page
    numbers in order, `checkImportText`. A failed check or a low-confidence verdict blocks the
    import unless `--force`.
  - **The model structures, a program checks**: the sentences joined with single spaces must be
    the paragraphs joined the same way, so the structuring can only split. Pages, origins and
    Qurʾān references are worked out by the program.
  - The prompt tells the model not to vowel from its own knowledge (it wrote `جدًّا` where the
    page prints `جدّا`, in both readings) and to write the font's `الله` ligature plainly.
  - Working files are committed under `data/ai/<slug>/<chapter>/`; page images never are.
- **`poppler-utils` is in devenv** (asked and approved): `pdftoppm`, `pdfinfo`, `pdftotext`.
  `packages/db` gains `vitest` (same version as the other workspaces) for the pipeline's tests.
- **Qiṣaṣ story 1 ran side by side** first, as the scratch book `qisas-ai` (`--scratch`; under
  `data/ai/`, not seeded; imported into this branch's worktree database only). Results:
  `data/ai/qisas/01-ibrahim/RESULTS.md`.
- **Then the AI chapter replaced the old one** (user, 2026-11-27), before `review.md` is worked
  through: `data/books/qisas/01-ibrahim.json` is the pipeline's output, 208 sentences. Why: both
  texts are AI-made, and wherever they differed and the page was checked, the pipeline matched
  the page. The verse after `للملك:` stays its own sentence, so positions 128–207 became 129–208
  (87 positions changed: 3, 7, 47, 64, 112, 121 and 127–207); the importer refuses that on any
  database where a learner has work on one of them. The old chapter is
  in git history (`4b1d591`); the scratch book is gone.

## Labelling flow v2 — A · Vim (2026-11-27)

> The prompts below are historical; see [Type first, then optional labels](#type-first-then-optional-labels-2026-12-18).
> The cursor, modes and advance still apply.

Branch `lf-vim` ("cursor + verbs"); the record, with its benchmark and the three flows compared:
`docs/labelling-flow-v2.md`. What changed from "Labelling flow and motion" above and from
`docs/HANDOFF-labelling-flow.md` before v2, with why:

- **Three flows were built side by side on 2026-11-27 and the user chose A · Vim.** All three ran
  the `building.spec.ts` task on `/preview/blank` (46 mixed actions before v2: 30 clicks, 16
  keys): A · Vim 49 keys keyboard-only (17 of them typed search letters) / 30 clicks pointer-only;
  B · Guided 35 keys / 28 clicks; C · Palette 37 keys / 29 clicks. B and C (and their branches)
  were deleted. Why A: the user's call after trying all three. (A's sentence rule below made its
  pointer count 31; the keyboard count stayed 49.)

- **A cursor is DOM focus.** One node of the diagram (part, group label, hole, relation label) has
  focus; the whole diagram is one Tab stop (roving tabindex) and `useUi.selected` is the cursor.
  Why: every tile, chip and label was its own Tab stop (labels before tiles), so the keyboard
  could barely reach anything.
- **Vim motions and verbs** from one table (`apps/web/src/editor/keymap.ts`): h/l/←/→ neighbours
  on screen (RTL: ← is the next word), w/b reading order, j/↓ parent bracket, k/↑ back to the
  child you came from else the head, 0/$, n/N next node needing work, f + letters jump hints,
  1 2 3 type, r role, c construction, s split, o implied word, a relate, v visual (Space toggles,
  g groups), x erase, . repeat, u / Ctrl+R undo/redo, i inspector, m notes, - collapse, [ ] sentences,
  ? key sheet. Why: you drive; mnemonic keys learned once beat a pointer round trip per step.
- **Tool keys moved:** Select V → Esc (v is now visual mode), Implicit H → o, Relate R → a, Erase
  E → x, Group G → v … g; Split stays s. Why: h is a motion; v, r and e mean visual, role and
  (nothing) in vim.
- **One-shot tools replace sticky modes.** Group, Relate, Implicit and Erase act once on the cursor
  or the selection and spring back to Select; with nothing to act on they wait for one click.
  Group with picks groups at once. Why: forgetting a sticky mode was the commonest slip (a click
  meant to select erased).
- **Shift/Ctrl/⌘-click adds a node to the selection** (no tool needed); the hint line then offers
  Group them and Preset…. Why: grouping needed the pointer and a tool.
- **Search first** (replaces §3c's "focus moves to its first option"): every menu with a search
  field focuses it on open — role, construction, relation, preset, implicit, the Contents filter,
  the vocab search and My terms' new search (the core's ranked search). ↑↓ / Ctrl+J K / Ctrl+N P move a highlight (`aria-activedescendant`),
  Enter picks, 1–9 pick, Backspace in the empty field steps back. Shared primitive
  `ui/SearchMenu.tsx`. Why: typing a role was Tab → type → Shift+Tab → Enter.
- **Role chips are listbox options** (`role="option"`), not buttons; search results are one ranked
  list ("matches") rather than family groups. Why: the best match must be the one Enter picks.
- **Ranked transliteration search** (`rankTerms`/`searchTerms` in core): ids and
  transliterations fold ' ’ ʿ ʾ ` _ - and spaces, oo→u, ee→i, aa→a and doubled letters; tiers
  exact > prefix > word-prefix > substring; within a tier the tighter (shorter) label first, then
  the caller's order. English glosses split on " / " and never match across a space. Why: fa'il,
  mafool and jarr found nothing; "subject" must put فاعل before the four "subject of …" roles.
- **Shortcuts match `e.code`** for letters and digits (symbols by character or their key), so they
  work with an Arabic layout. Why: س ≠ s.
- **No single key fires behind a modal** (`dialog[open]`, `[aria-modal="true"]`; Modal sets
  `aria-modal`). Why: keys leaked behind the Info modal.
- **Focus is never lost:** leaving popovers hand focus to the cursor synchronously, a focus keeper
  returns it after undo or a removed node, modals return it to their opener after their exit, and
  completion moves it to Next. Why: focus fell to `<body>` after most closes.
- **Esc order:** pending advance (only that) → open menu → hints/fill/relate/visual → a waiting
  tool → the selection. Why: Esc during the advance used to deselect.
- **Auto-advance in two phases:** after a part's role, the next part needing work opens (as
  before); after a group's role, the next *other* group or hole needing work opens. After the last
  part nothing opens; the hint line and live region say "All parts labelled — v to select a group,
  then g". Why: the spec's "you pick what's next" for grouping, the app's rhythm for labels.
- **The sentence's own group never opens by itself** (it used to be "the next group needing work"
  after the first group's role, and one Esc dismissed it every time). With no other group or hole
  left, the cursor waits on the sentence's label and the hint line says "Grouping done? Enter
  labels the sentence. More to group? Go to a word, then v." Why: the app can't know grouping is
  finished without analysing. Costs the pointer one click (31); the keyboard trades the Esc for an
  Enter (49).
- **Jump hints only on screen:** only nodes whose hint corner is inside the scroller and the
  window get a letter, so the home row goes to what you see. Why: a wide diagram hinted nodes
  scrolled out of view.
- **Type-ahead:** 1 2 3 and Enter during the 180 ms advance finish it and act on the part that
  opens. Why: keys typed mid-animation must apply at once, never to the part just labelled.
- **Interruptible presence:** `usePresence` reports enter/exit in the same render; the type → role
  step mounts the new step at once (its entrance waits `--dur-fast` in CSS, the old step overlays
  inert). Why: keys pressed mid-animation hit the outgoing step or an inert popover.
- **`Toolbar complete` is wired** to `docStatus === 'complete'`: Next becomes the one filled
  button; on completion focus moves to it and "Sentence complete." is announced (from any edit,
  not only the advance).
- **Group, relation and preset popovers play exits** (`useLinger`, `data-motion="pop"`).
- **The diagram's scroller never keeps a vertical offset.** Why: a popover focusing itself while
  the host grew scrolled the words out of view.
- **The inspector shows a hole's group** when the cursor is on a hole.
- **`.` remembers across sentences** (`useUi.reset` keeps `lastEdit`), like vim's.
- **The same keyboard rules on every screen** (keymap section "Contents, vocab and terms", mode
  `list`; `ui/roving.ts`): the Contents panel's squares, the tabs and the book list are each one
  roving Tab stop moved with arrows or h j k l (Enter opens, Esc closes back to the title); `/`
  goes to the search on the vocab and terms pages; Esc in a search clears it, then leaves it for
  the list; ↓ from a search goes to its results. Why: the labelling flow's rules (search first,
  Esc and focus return, nothing fires in a field or behind a modal, `e.code`) should hold
  everywhere.
- **Tabs use manual activation** (arrows move focus, Enter or Space picks). Why: switching Contents
  ↔ Books plays an exit and entrance; arrowing past a tab shouldn't trigger it.
- **Esc in a panel or card leaves a field first, then closes** (inspector, notes, vocab entry, term
  form), and focus goes back to the opener. Why: closing on the first Esc would drop a half-typed
  field (fields commit on blur).
- **A vocab entry closed with Esc or × stays closed** (the bank still opens its first entry when
  it loads). Why: it reopened the first entry whenever nothing was selected, so closing the first
  entry opened it again at once.
- **Inside a popover, menu or card only Ctrl/⌘ undo and redo reach the editor** (was: undo and
  redo, `u` included). Why: `u` or `x` on a focused card button must not edit the analysis.
- **A menu opened from a toolbar control gives focus back to it** (Role ▾), not to the cursor.
  Why: the menu-button pattern; keyboard users return where they were.
- ~~**Labelling word classes in the flow: wanted later, not built** (user, 2026-11-28).~~ *Built
  2026-12-17 (labelling flow v3): the label menu offers every word class by name beside the
  roles (اسم استفهام، حرف جر…).* The old note: The flow
  sets only the type (اسم / فعل / حرف) and the role; a subclass (اسم استفهام، ضمير منفصل، حرف
  جر…) can be set only in the Inspector's Class field. The user looked for اسم استفهام in the
  role step after اسم and it wasn't there: it is a class, not a role (مَن، كيف also fill a
  position, مبتدأ، مفعول به، حال…), so making it a role would lose «في محل…» and the case
  colour. Why later: it opens many questions (where classes go in the steps, which subclasses,
  how they meet `mabni` and the iʿrāb). Related, also open: `class/ism_istifham` has no
  subclasses, word list or `mabni` flag (أيّ declines), and متى / أين fit مفعول فيه only as a
  zarf's stand-in.

## Spec gaps to handle later (docs/tarkib-spec/SPEC.md §19)

| Gap | Where the app stands | To do later |
| --- | --- | --- |
| G1 drawing style | Brackets per §15.2 (construction label, then role) | Test with tarkīb readers; adopt a convention if a drawn source turns up (SPEC §20 item 2) |
| G2 شبه جملة label | Closed in the spec | — |
| G3 112 roles enough? | Registry as shipped; custom `user/` terms can be defined in My terms. 30 Solving Tarkeeb sentences (ch. 1) build fully with it ("Solving Tarkeeb, chapter one, built" below) | QAC/MASAQ crosswalk; the rest of the 106 Solving Tarkeeb items |
| G4 default school | Schools hidden, not checked (user, 2026-11-25); one label per term, ARAB1's | — |
| G5 computed governors | Not shown at all; deferred (user, 2026-11-25) | Off-by-default dashed suggestions, stored only when accepted |
| G6 restored forms | Inspector field; the iʿrāb uses it, the diagram and narrative show the written text | Segmentation UI for overlapping restored segments |
| G7 discontinuity drawing | Dashed over gaps, placed below overlapped groups; no bridge hops | User testing with مَنْ قَالَ لَا أَدْرِي وَهُوَ يَتَعَلَّمُ; crossing hops |
| G8 long passages | One card, horizontal scroll; collapsible groups being built (user, 2026-11-25) | Split-by-clause view, virtualisation |
| G9 consistent readings | Readings as saved selections | Explicit constraints between choices |
| G10 school-level positions | Positions not tagged by school | Authority-level tags |
| G11 one analysis per reading | `source.reading` unused | Variant texts linked across readings |
| G12 حكاية as escape hatch | Reported: an info advisory on each use | — |
| G13 irregular case | Reason attribute available in the inspector | Extend the open `taqdir_reason` list as needed |
| G14 elided text optional | Optional; presets supply the first text | — (by design) |
| G15 corpora licences | Nothing bundled | Legal review before bundling QAC/PADT/CamelTB data |
| G16 coloured joins | Plain HTML text tiles (one colour per tile) | HarfBuzz glyph paths or ZWJ fallback when segments are coloured inside a word |
| G17 menu ranking | Ranked by use across your saved analyses | Per-construction counts if global ones mislead |
| G18 one-step predicates | 13 predicates evaluated; governor/school ones skipped | Add predicates as needed |
| G19 silent when unknown | By design | — |
| G20 projection wording | Both texts follow cited books ("Generated text" below); wording is data in `projections.yaml`; a corpus of cited lines checks it | Close the corpus gaps; an Arabic or Urdu narrative |
| G21 tarkīb vs QAC heads | Not exported to QAC | Per-construction projection rules for a crosswalk |
| G22 فاء / parentheticals | فاء labelled, left out of joins | Settle parenthetical attachment |
| G23 facet authority | Facets editable, no authority shown; deferred (conflicts with hiding schools) | Revisit if schools come back |
| G24 implicit placement | After/before/inside the anchor; presets: before their group's first pick | User testing |
| G25 re-anchoring | No text editing | Text edits with re-anchoring and a stale-segment repair list |
| G26 engineering groups | Offered as in the registry | Expert review |
| G27 unverified analyses | Examples used as given | Check against Qabāwa and al-Durr al-Maṣūn before calling them gold |
| G28 مَن الشرطية | Closed in the spec | — |
| G29 school disputes as flags | As in the registry | Authority-level provenance |
| G30 paywalled works | — | SPEC §20 items 3–9 |
| G31 PDF import | AI pipeline `npm run books:ai`: page images only, two Gemini readings per page plus adjudication, completeness checks, a split-only structure check, a review list, then the import check; Qiṣaṣ story 1 made by it and seeded (`data/ai/qisas/01-ibrahim/RESULTS.md`). No text in the repo is verified by a person | A person works through each chapter's `review.md` (story 1's is still open); a proofreading UI with the page image beside the text; prefer publisher source files |
| G32 Urdu narrative | English only | Needs the Urdu Ḥall-e-Tarkīb |
| G33 copyrighted examples | ex06–ex08 kept out of the seeded books; Qiṣaṣ committed in data/books at the user's request | Rights check before shipping any of them |

## Parallel worktrees with workmux (user, 2026-11-25)

> **Superseded in part (2026-12-17)**: workmux and tmux are gone; see "Worktrees with herdr".
> The databases, ports, `node_modules` and `research/` rules below still hold.

- `workmux` (and `tmux`) come from `github:numtide/llm-agents.nix`, added as a flake input
  **without** `inputs.nixpkgs.follows`, so it keeps its CI-tested nixpkgs and its binary cache.
  The cache strings in the brief were wrong; the README's are `https://cache.numtide.com` and
  `niks3.numtide.com-1:DTx8wZduET09hRmMtKdQDxNNthLQETkc/yaX7M4qK0g=`. Nix only uses a flake's
  `nixConfig` when accepted (`--accept-flake-config`); direnv runs non-interactively, so inside
  direnv it is ignored unless `accept-flake-config = true` is set in nix.conf.
- Each worktree gets **its own databases** on the one devenv Postgres (user's choice), so
  prototypes that change schema or data can't clobber each other — an exception to rule 2 for
  the worktree's gitignored `.env`, derived from devenv's own URLs.
- **Not symlinked**: `node_modules` (npm workspace links such as `node_modules/@tarkeeb/core →
  ../../packages/core` would resolve to the main checkout, so a prototype would run master's
  code) and `.devenv` (Postgres state; a second Postgres would clash on 5433). `research/` is
  symlinked: source material only, read-only for worktrees.
- e2e ports come from `E2E_API_PORT` / `E2E_WEB_PORT` (defaults 8788 / 5174) so worktrees can run
  e2e side by side.
- **`npm run bench`** is the canonical benchmark (user's choice): a Vitest 5 bench (`test(…, ({ bench
  }) => bench.compare(…))`, the v5 API) over the eight spec examples — makeView, integrity on
  every view, the diagram scene, advisories, iʿrāb, narrative, and applyOp with integrity checks.

## Grammar graph (user, 2026-11-26)

- **`npm run graph`** (`packages/core/scripts/grammar-graph.ts`) draws the registry as SVG in
  `docs/grammar-graph/`: `grammar.svg` (construction → role slot → filler → word-class tree),
  `overview.svg` (constructions → the categories their slots take) and one file per construction.
  These are generated files and are not committed.
- Layout is **elkjs 0.12** (devDependency of core, used under EPL-2.0; user's choice). It is pure
  JS: graphviz is not in devenv, and a hand-rolled layout would tangle ~460 edges.
- **The drawing is kept acyclic.** Constructions are grouped by the category they fill, and
  a role that accepts a construction points to a reference node instead of back to it. Each
  layer then reads as a column, right to left.
- The script runs under **tsx** (now a devDependency of core). Plain node can't import
  `registry/index.ts`, because its JSON import has no import attribute.
- **Published** at https://tarkeeb.nasirk.ca/graph/ (user, 2026-11-27): every Nix build draws
  them with `--embed-fonts` (visitors don't have Amiri) and nginx serves them as static files,
  opening on `overview.svg`. They stay uncommitted.

## Interactive grammar graph (user, 2026-11-27)

- **The grammar graph is a page of the app**: `/grammar` (the map), `/grammar/overview`,
  `/grammar/<construction id>`, drawn with **React Flow** (`@xyflow/react` 13, MIT; new major).
  The user chose it from three proposals (a core scene drawn as React SVG; React Flow; the static
  SVGs enhanced in place) for its pan, zoom, minimap and keyboard access. It is used on this page
  only; the editor's diagram stays custom (HANDOFF §2).
- **One model and one layout for the page and the files.** The graph, its ELK layout and the SVG
  drawing moved from `packages/core/scripts/grammar-graph.ts` into `packages/core/src/grammar-graph/`
  (pure; core never imports elkjs, callers pass an engine). `npm run graph` is now the command line
  around it and writes the same files byte for byte, except `fiil_murakkab.svg` (below). The canvas
  sizes its HTML nodes with core's estimated box metrics, so screen and file share positions.
- **Download SVG is the original drawing of the whole view**: every family and word class drawn,
  full size, Amiri embedded, links back to the page's views — whatever is folded or zoomed on
  screen (user: "still available in max res").
- **The map opens folded**: each family is one node, word classes show their three roots; a click
  opens one in place, a construction opens its own view, Back returns. What was open and where the
  camera was are kept for the tab (sessionStorage). Fitting never zooms out past 0.6 when the view
  is too big; it starts at the right edge, where reading starts.
- **Node text keeps the files' sizes** (Arabic 15–19 px, English 10–11 px at 100%), under the
  16 px Arabic minimum for some kinds: the canvas zooms, and a node must fill the box laid out for
  the file.
- **elkjs runs in the browser, in a web worker** (`elk-api` + `elk-worker.min.js`, ≈ 470 KB
  gzipped, loaded only by `/grammar`; `elk.bundled.js` on the main thread if the worker fails).
  Layouts are cached per view, open state and the learner's terms (not `registryVersion`, which
  counts overlays that change nothing), and laid out ahead on hover and, for each family, once the
  map has settled: a click starts moving within ~40 ms in a production build.
- **`/grammar` is public**, like `/graph/` (outside the sign-in gate); a signed-in learner's custom
  terms join it (`OptionalTerms`). The gate is now a layout route inside the router rather than
  around it; every other route still asks to sign in.
- **Animation is the CSS motion system only** (labelling handoff §5d rows 43–47). Links fade and
  never morph: old ones fade out as a layer of their own (React Flow drops a link for a frame
  whenever a node is re-measured), new ones fade in after the move. A node opened or closed in place
  stays exactly still: the new layout is shifted so the node keeps its coordinates, rather than the
  camera chasing it (a camera started alongside React Flow's re-render drifted by up to 150 px). The
  camera's own moves use the same 300 ms standard curve (`cubicBezier(EASE.standard)` in
  `ui/motion.ts`, which a test keeps equal to motion.css). Reduced motion: no glide; new nodes and
  links still fade in over 100 ms.
- **`fiil_murakkab` no longer draws itself twice**: its فعل slot accepts the construction itself,
  which gave two nodes one id; the slot now points to a stand-in.
- **The key shows from the start** (user: the page was hard to read without it); Hide the key
  folds it away. It plays its `pop` only when toggled, so nothing animates on load.
- **Full screen** (user: "a bit crowded with the stuff around"): a button with the canvas's zoom
  controls gives the canvas the whole screen (the browser's Fullscreen API; where a page element
  can't go full screen, as on an iPhone, the canvas fills the window instead). Esc leaves either.
  When the canvas changes size, a graph edge that sat at the margin stays there and otherwise the
  middle stays put (`resized` in `grammar/flow.ts`), so leaving full screen returns to the same view.
- `/graph/` stays published as before. elkjs moved from the root `dependencies`, where it had been
  left by mistake, to `apps/web`; core keeps it as a devDependency for the script.
- **Search: a 5th tier, close** (consonant skeleton of a Latin query), after substring — learners
  type majoor and mafool bihi; every menu gains it (grammar map search, 2026-11-29).

## Grammar map search (user, 2026-11-29)

Spec: `docs/HANDOFF-grammar-search.md`; design: the canvas page "Grammar map search".

- **Focus view (A) over lighting in place (B)** (user: "go with A"): a picked term gets a small map
  of its own, what uses it on the right and what fills it on the left. B couldn't show a term's
  links at reading zoom for 166 of the 236 terms.
- The open questions, settled in the spec (§2), not by the user; change them here if you disagree:
  - Search finds terms only, not families or case names: there's no alias list to match them on.
  - In the focus view a click on any node walks to it, constructions included. "Open its
    diagram" sits in the heading: walking keeps one meaning for a click.
  - مفعول به ← جملة stays "Yes", with the registry's note. Answers report the registry as written;
    SPEC.md's table calls it conditional, which is logged as a finding.
  - The question is part of the address (`?can=`), so an answer can be shared. It survives a walk
    when the new centre still sits on the other side of it.
  - A lit path dims everything else to the hover's 25%, so there's one dim level.
- Motion rows 48–58 extend the labelling handoff's system unchanged. The first draft's dash
  sweeping along the path and its springing ✓ were dropped: links never draw on, and the spring
  stays the role chip's alone.
- Web build: a focus view never remembers its camera (like a construction) and never touches the
  map's open families or camera, so leaving it finds the map as it was left. Too big to show whole,
  it opens centred on its term; a lit path partly off screen is framed. Every view now fits right of
  the search card. The field's mixed font stack is a new token, `--font-ui-ar` (Inter, then Amiri).

## Deployment (user, 2026-11-27)

`docs/deployment.md` has the whole flow.
- **Deploys go through the server flake** (`github:stdcout1/server`, deploy-rs), like qmovie.
  The server already runs Postgres, nginx with ACME and CI there; a second hosting setup would
  duplicate all of it.
- **This repo's workflow only bumps the server's `tarkeeb` input.** The server's own workflow
  does the deploy. qmovie's workflow deploys too, so it deploys twice and can race.
- **The package is built with this flake's nixpkgs** (`nodejs_24`), not the server's, which is
  pinned to 2025-05. Production then runs the same Node as devenv.
- **The API runs through tsx in production, as `npm start` does**; `tsx` moved to
  `dependencies` of api and db so the pruned package keeps it. Nothing compiles to JS, and plain
  node can't load core (JSON imports without attributes). A bundling step would break the seed's
  paths relative to the source tree.
- **Production migrates with drizzle-orm's migrator** (`packages/db/src/migrate.ts`). It uses
  the same `drizzle.__drizzle_migrations` journal as `drizzle-kit migrate`, so dev keeps
  `npm run db:migrate` and the package ships without drizzle-kit.
- **Migrate, then seed, on every start** of the API unit. The seed is idempotent, so new books
  land with the deploy. If it refuses to move learners' work, the start fails and deploy-rs
  rolls back.
- **The server runs PostgreSQL 16** (already there for qmovie; dev runs 17). Its database and
  role are `tarkeeb`, reached over the socket, so production holds no secret.
- **`API_HOST`** (optional): the server binds the API to 127.0.0.1 behind nginx. Unset, it binds
  every interface, as in dev.
- **CI tests before every deploy** (`test` job: lint, typecheck, `npm test`; user, 2026-11-27).
  - Node and Postgres come from this flake's nixpkgs (on cache.nixos.org), not a Docker service,
    so CI matches devenv.
  - The API tests use a throwaway `tarkeebtool_test` on the runner (trust auth, TCP only).
    Running devenv itself in CI would also build the shell's tools (claude-code, workmux) for
    nothing.
  - e2e stays local: CI would need Playwright's browsers.

## What's new (user, 2026-11-27)

- **A What's new page lists each deploy learners would notice** (`/whats-new`,
  `apps/web/src/whats-new/`). Every push to master deploys, and learners had no way to see what
  changed.
- **Entries are hand-written in `deploys.ts`, not taken from git.** Commit subjects are written
  for developers ("CI: …", gap and spec numbers), and the Nix build has no git history to read.
  A typed TS file is checked by `tsc` and bundled with the app, so CI, `flake.nix` and the API
  stay as they are.
- **One entry per deploy, `id` = the date (+ `-n`).** The id is the "seen" marker, so it never
  changes once deployed. CI-only pushes get no entry.
- **Signed-in only, linked from the Library header**, like the other pages. A dot on the link
  marks a deploy this browser hasn't shown; the page puts a "New" pill on those for the visit.
- **The seen marker is per browser** (`localStorage` `tarkeeb:whats-new-seen`), kept on
  sign-out. It only decides a dot, so it needs no table or API. With nothing stored, the dot
  shows and only the newest entry is marked new.
- **Kinds are words (Added / Improved / Fixed) on neutral chips**: case colours mean grammar.
- **`--measure-prose: 720px`** (tokens.css): the page's column of running English text.

## Tarkīb spec audit fixes (user, 2026-11-27)

An audit of `docs/tarkib-spec` against *Solving Tarkeeb*, Qabāwa and the course reader; the user
asked for the findings to be fixed. The registry stays 0.2.0 (still a draft; one ID renamed,
see `harf_rada` below).

- **مصدر مؤول is its own category**, no longer a child of `cat/ism`: it was accepted as حال,
  تمييز, نعت, مضاف and منادى. Roles that take it now list it (added: خبر, خبر كان/إن/كاد, مفعول
  لأجله, مفعول فيه, مستثنى, بدل, معطوف, المخصوص).
- **Pronoun restrictions are conditions on the مفرد entry**: no attached pronoun as مبتدأ, خبر or
  منادى; no independent pronoun as اسم إنّ, مجرور or مضاف إليه; no pronoun as نعت, منعوت, حال,
  تمييز or عطف بيان; no demonstrative as مضاف.
- **Clause functions can be derived, not only looked up** (`clauseFunctionOf` in core): a
  follower takes its value from what it follows, جواب الشرط from its edge's position. Every value
  of `facet/clause_function` now has a role that yields it (a test checks this).
- **أنّ has one role**: `harf_nasikh` inside its clause; the clause fills the صلة of the مصدر
  المؤول, whose particle slot is optional for this case only (gap G35).
- **رابط الجواب is offered in every clause** (it was missing exactly where it is obligatory, before
  a nominal jawāb).
- **Labels**: `role/mutaalliq` is written متعلِّق (the narrative goldens and one e2e test follow).
  `class/harf_nasib` lost its QAC tag (QAC's ACC is إنّ and its sisters).
- **Three classes added**: حرف تعليل, تاء التأنيث الساكنة, نون الوقاية (76 → 79).
- **`harf_radd` → `harf_rada`** (role and class; user, 2026-11-27): the slug said الردّ for
  الردع. The registry is still a draft, so the IDs were renamed outright rather than deprecated;
  migration 0009 rewrites stored analyses, starting analyses, op logs and custom classes.
- **Kept as is**: the duplicate ways to record quoted speech and explanation (Arab iʿrāb vs tarkīb; gap G36).
- **The registry build now rejects duplicate YAML keys**; two had silently dropped a note
  (`role/munada`) and a source (`cx/jumla_kana`).

## Phones and touch (user, 2026-11-27)

The plan and its phases: `docs/mobile-plan.md`. This lifts HANDOFF §1's "not in scope: a
mobile-specific layout".

- **Phones get full labelling**, not a read-only view: the flow is already tap, tap, tap.
- **The diagram on a phone scrolls and follows the cursor**, with smaller tiles and an overview
  toggle, rather than shrinking to fit: shrunk to a phone's width, harakat become unreadable.
- **Menus are bottom sheets on phones** (compact width); anchored popovers stay from 640px up.
- **On touch, a menu's search field shows but takes focus only when tapped**: focused on open, the
  phone's keyboard would cover half the screen on every advance. "Menus are search first" still
  holds with a keyboard.
- **Following the cursor animates the scroll** (300 ms, standard): an instant jump between words
  loses your place on a phone. An exception to the motion spec's "scrolling never animates" (§5g).
- **Layout follows the width, touch behaviour follows the input**: `compact` (< 640px) and `short`
  (< 500px tall, a phone on its side) change the layout; `pointer: coarse` changes behaviour, so an
  iPad gets touch rules with the wide layout.
- **Media queries are named in `ui/breakpoints.ts`** (`MEDIA`) and written out in each stylesheet;
  a test rejects any `@media` feature not listed there. Not `@custom-media`: CSS can't read custom
  properties in a media query, and `@custom-media` needs two PostCSS packages to reach every CSS
  module, plus an `npmDepsHash` bump each time they update.
- **Hover styles only under `(hover: hover)`**: on a phone a tap leaves `:hover` stuck on.
- **No browser tap flash; no double-tap zoom on controls** (`touch-action: manipulation`; pinch
  zoom stays): press feedback is our own `.m-press`, and a quick second tap on ‹ › shouldn't zoom.
- **Text fields are at least 16px on touch**: iOS zooms in on a smaller one when it takes focus.
  Desktop keeps the design's 14px search fields.
- **`100dvh` for full-height layout**: `100vh` on a phone includes the browser's bars.
- **`viewport-fit=cover` came with Phase 2's action bar**, which pads by
  `env(safe-area-inset-bottom)`; the page pads by the side insets (a phone on its side).
- **Phone e2e**: a `phone` project (Galaxy S8, 360px, Chromium) and an `iphone` project
  (iPhone 14, WebKit) run `e2e/phone/` only; the desktop project skips that folder.
- **Phases 2 and 3 run in parallel worktrees** branched from `mobile-ui`, not `master`.
- **Phase 1 design, answered by the user (2026-11-27, `docs/HANDOFF-mobile.md` §2a, §8):** Make
  part goes straight on to the type step (*since v3: the label menu*), no Done (Split stays there for a third part): 31 taps for
  the practice sentence, as many as the mouse's clicks. Every menu is a bottom sheet that covers the
  action bar (room for the diagram beats Undo in reach). Press and hold lifts a word: let go to
  start picking, drag to move it into a group (settles the plan's 4f/4g clash). Notes and Inspector
  stay behind ⋯ (no room at 360 px). On its side, a rail and a side sheet. The overview is built
  last and dropped if it doesn't earn its place.
- **Phase 2, the phone chrome (2026-11-27; the first three answered by the user):**
  - The app bar, action bar, ⋯ and chip show when the screen is **compact, or short with touch**
    (`usePhone()`; `useRail()` for the rail). A short desktop window with a mouse keeps the
    toolbar, so "640 px and up with a mouse looks as today" holds.
  - The picking chip says **PICKING (n)**, not VISUAL (n): on a phone no one pressed `v`. The
    desktop pill still says VISUAL.
  - In **relate, fill and hints** the chip shows the mode's text and Cancel only (Cancel leaves the
    mode as Esc does): a phone has no Esc.
  - **A tool waiting for its tap is put down by a second tap** on it in the action bar (nothing
    picked): the action bar has no Select.
  - **`--dur-brisk: 150ms`** joins the motion tokens (and `DUR.brisk`) for the action bar sliding
    away (mobile §5 row 49); phase 4's sheets leave with it too.
  - Until phase 4's sheet, **⋯ is a popover across the width under the bar**; Reading, Export and
    Settings open as a page of it, with Back. A row that is on (Notes, Inspector, Relations) ends
    with a check.
  - **On touch, the vocab bank's and My terms' searches wait for a tap** (as the menus' do): focused
    on load, the keyboard would cover the page.
  - **At phone width the vocab bank opens no entry by itself**; Edit opens one under its card.
  - Text buttons ("Edit"), form segments and My terms' construction chips are **44 px on touch**.
- **Phase 3, the diagram at phone width (2026-11-27):**
  - The drawing is at least as wide as its scroller, not 960 px (`scene` `minWidth`): a short
    sentence centres in what shows instead of off screen. The SVG export keeps 960
    (`exportMinWidth`), so exports don't change.
  - Following (centred, 300 ms) and the faded edges apply on compact **and on touch** (an iPad):
    neither has a scrollbar to show there is more. A mouse at 640 px and up keeps today's "just
    into view, at once" (HANDOFF-mobile: nothing changes there).
  - A relayout (a wider role chip, a split, an undo) keeps the cursor's word still: the scroll
    glides with the words (300 ms, in step with `.m-move`), at every width. It replaces the old
    jump to the far right, which hid the first word; a second exception to §5g, since without it
    the words visibly jump.
  - The compact geometry is used on a phone on its side too (short with touch, `usePhone()` as the
    phone chrome; a short window with a mouse keeps today's tiles), as frame M draws it: 80 px
    tiles leave too little of a 390 px tall screen. Compact draws no row captions (Words, Class,
    Role, Groups): its 16 px side margin has no room, and the frames show none.
  - Bracket labels slide into the part of their bracket that shows (3d), at every width, 32 px
    clear of a side that can scroll; the drop line to a slid label moves with it.
  - The overview's button is at the card header's end, as frame A draws it (in the diagram's
    corner it covered the first word's tile); on its side, at the end of the one-row header.
  - The overview stays, and a tap anywhere in it goes back to the nearest word: a 12-word
    sentence's words are about 8 px wide there, too small to hit, so it works as a map instead.
- **Phase 4, labelling by touch (2026-11-28):**
  - **The label flow's menus share one sheet**: the editor keeps it up while a menu is open or the
    advance is coming, and each menu renders its content into it (`ui/Sheet` `SheetSlot` /
    `SheetContent`), so a tap on another word or the advance swaps the content and the sheet never
    slides between parts. A content that is swapped out fades over the new one; during the
    advance's pause it stays, faded, holding the height (the height never animates).
  - **A phone's sheet closes by ×, a drag, Back or Esc, not by a tap outside** (the handoff lists
    those four): the diagram stays tappable, and a tap elsewhere shouldn't throw a half-made choice
    away.
  - **On touch an outside tap counts on its click, never on pointerdown** (popovers on an iPad, the
    diagram's background): a swipe that scrolls must not close a menu or drop the cursor.
  - **Back is one history entry for "a sheet is up"**, carrying the router's own state, settled once
    per tick: closing by × takes the entry back, so Back afterwards leaves the page as before.
  - **The split marks the last letter on a phone too**, as on the desktop: Make part at once cuts the
    usual suffix, so the practice sentence takes **30 taps**, not the design's 31.
  - **The role step in the sheet keeps the registry's groups** (fits here, then families) rather than
    the frame's one "Roles for اسم" list: the menu is the desktop's, and every label comes from the
    registry. Its captions stay the popover's ("Type of", "Role · اسم").
  - **A menu's sheet stops 160 px under the app bar** (`--sheet-word-room`), its body scrolling
    past that; the handoff's 780 px is for ⋯. With every role the registry has, the role step
    filled the screen and hid the word it was about, against §4h (the node stays above the sheet)
    and frame D.
  - **On phones and touch, a scroller that changes width re-centres the cursor** (a side sheet
    docking beside the rail narrowed it and left the word out of view).
  - **After a group's role the sheet stays up only when a group's menu comes next**; a hole (fill
    opens no menu) or the sentence's label closes it at once.
  - **Key chips hide themselves on touch** (`ui/Kbd`); How it works and the `?` sheet keep theirs
    (`keep`) until phase 5 puts taps first there. The search's highlight shows on touch only while
    the field has focus (the phone keyboard's Enter picks it).
  - **The hint line on touch covers states the handoff's table doesn't** in the same voice: a
    waiting tool, relate, fill, and the relation, preset and implied-word menus.
  - **Reduced motion: a sheet's exit is instant**, not a fade (the labelling handoff §5f: exits are
    instant); its entrance fades over 100 ms without sliding.
  - **Turning the overview on closes an open sheet**, as the prototype does: it shows the sentence's
    shape, not one word's menu.
- **Phase 5, cards and pages (2026-11-28):**
  - **How it works and the `?` key list are full-height sheets on a phone too** (`ui/Modal` renders
    a sheet there), like Contents, the inspector and notes: as a `<dialog>`, the phone's Back left
    the page instead of closing it, and a drag down closed nothing.
  - **On touch both put taps first**: How it works words its steps in taps and lists what a finger
    does (`keymap.ts` `TAPS`, one table, phone-only rows marked) before the colours; the keys come
    last under "With a keyboard", the only place key chips keep showing on touch. With a mouse
    nothing changed.
  - **The inspector's and notes' header is the sheet's**: "Inspector · Part" (or Group, Implicit
    word) over the word, and "Notes" over the word and its class chip. The frame's role chip is
    left out of the inspector's head: the role is the body's "In its parent" row, editable there.
  - **Inside them the cards' key rule holds**, Ctrl/⌘ undo and redo reaching through as on the
    desktop; every other editor key still waits behind the modal.
  - **A modal sheet playing its exit no longer blocks keys** (`modalUp` skips inert): `i` pressed
    just after closing the inspector was lost; a sheet coming back up mid-exit takes focus again.
  - **On touch, Contents' filter waits for a tap**, as the vocab bank's and My terms' searches do:
    the current sentence's square has focus. On a phone the tabs scroll with the list, so a phone
    on its side still shows rows under the header and the footer.
  - **The I'rab | Tarkib tabs keep the app's pill tabs** (the frame draws underlined ones) with
    their Arabic names; the "Generated text" heading is hidden visually on a phone, so both fit in
    one 44 px row at 360 px.
  - **The editor has a toast on a phone, for ⋯'s messages** ("Copied the text.", "Export failed:
    …"): they were only read out, while the desktop's Export menu says "Copied" beside it. It sits
    8 px above the action bar (or the chip), under the app bar over any sheet, above the keyboard.
  - **The keyboard counts only while a field has focus** and the visual viewport is at least 80 px
    shorter than the layout viewport and not pinch-zoomed: the browser's own bars moving, or a
    zoom, must not move the sheets.
  - **The inspector's qualifier chips and link buttons are 44 px on touch**, on the iPad's card too.
- **Phase 6, check and ship (2026-11-29; the user: "do as much yourself, find ways to test as
  much as possible"):**
  - **Checked by machine, not by hand**: the accessibility tree (Playwright's in both engines,
    Chromium's own through CDP), real touch input (CDP `Input.dispatchTouchEvent`: native scrolling,
    touch-action and pointercancel, which dispatched pointer events skip), the CPU slowed 4× (Event
    Timing INP, Long Animation Frames), eight more device sizes in both engines, and an axe-core
    audit run once (not a dependency). VoiceOver and TalkBack themselves, iOS's keyboard and a real
    vibration stay for a person with the phone.
  - **A modal sheet hides the app behind it from screen readers** (`aria-hidden` on `#root`,
    counted across stacked sheets), as a modal `<dialog>` does: aria-modal alone leaves the page to
    TalkBack's swipes. Not `inert`: focus goes back to the opener in `#root` as the sheet closes,
    and an inert root refused it. The toast is portalled to the body, so it is still read over a
    sheet.
  - **On touch the diagram's fold toggles are 24 × 24** (WCAG 2.2's minimum; 20 before), about the
    same centre: 4 px from the group's label, a 44 px box would take the label's taps. The grammar
    map's React Flow attribution is a 24 px target on touch.
  - **On touch the diagram's accessible name speaks taps** ("Tap a word to label it; press and
    hold…"), not the keys.
  - **320 px works** (an iPhone SE 1st gen, a phone with display zoom), below the plan's 360: the
    Library's Continue columns may shrink below `--min-col-wide`, and the action bar's gaps give
    way first so its seven buttons stay 44 wide. No new breakpoint.
  - **The iPad's type switch and readings picker are 44 px on touch** (they were 36 and 28;
    §2b.3), and so is the vocab bank's "Seen in" link (17).
  - **axe's findings in the phone work, fixed**: names that hold their visible text (a space
    between the title's and the type buttons' spans), How it works' scroller a named Tab stop, the
    action bar and chip in a "Tools" landmark. Left: the grammar map's node subtitles at 6.58:1
    (the project asks 7:1) and its nodes' names, from `master`'s grammar map.

## Generated text: iʿrāb and narrative wording (user, 2026-11-27)

How it was researched and what the books write: `docs/irab-wording-research.md`.

- **The TypeScript projections are the reference for generated text; `tools/narrate.py` is
  retired** (was: the narrative had to match narrate.py byte for byte). Why: the wording is being
  brought up to the books', and a second generator would need the whole facts layer written
  twice. Golden text for every example and reading lives in
  `packages/core/test/fixtures/{irab,narrative}/` (the iʿrāb had no goldens before); wording is
  checked against cited book lines, not against a script.
- **Fixed rules only, in `packages/core`.** The same analysis always gives the same text; no
  model writes it. Haskell and a templating library were considered and not taken: both texts are
  computed in the browser on every render, and the wording moves into the registry
  (`projections.yaml`) to be filled by a small slot function.
- **Bug fixes before any new wording (stage 1).** In the iʿrāb: a group's line takes its
  position from the edge whose role it carries (ex08's quoted call is «في محل نصب مقولة», was
  «لا محل لها»); lines follow one reading order shared with the cursor (`readingOrder` in
  `model/derive.ts`), a group's line right after its last word; «الظاهرة» agrees with the sign
  (السكون الظاهر; nothing after a letter sign); «والجملة … ابتدائية», not «والجملة … جملة
  ابتدائية». In the narrative: nothing is printed for a part or group that lacks its role; a
  hidden pronoun is "inside the verb" only where its clause has a verb, else inside the word
  beside it; a role is said even when the class name begins with it («صفة (صفة مشبهة)»);
  qualifiers follow the role without brackets; a sentence with a stored structure is named
  «جملة» + structure + خبرية or إنشائية (the top of the modality tree), else by its
  construction's label («جملة القسم»).
- **Running text uses `proseLabel`** (`registry/index.ts`): a label without the bracketed
  explanation menus show, and with one name only. A role with two names («فعل الشرط / جملة
  الشرط») takes the clause's name on a clause line.
- **`rel/dalil` runs from the elided word to its evidence** (as `relations.yaml` says). ex07 and
  ex08 and the note on `qual/naib_an_fiil` had it the other way and were corrected. The iʿrāb
  says it on the elided word («دلّ عليه «…»») whichever way a saved analysis drew it, so nothing
  stored needs migrating. A رابط or عائد reads «وهو الرابط، يعود على «…»» (was «والرابط «…»»,
  which named the antecedent as the link).
- **Follow-up, not done here:** the diagram still labels a command «جملة فعلية أمر»
  (`constructionLabel` in `diagram/scene.ts`); the diagram is out of this work's scope.
- **The wording is data; the generators are two layers (stage 2, no text change).**
  `project/facts.ts` works out what there is to say (reading order, the role each word or group
  carries, position, relations); `irab.ts` and `narrative.ts` choose templates from
  `registry/projections.yaml` and fill them with `project/fill.ts`. No wording is left in code;
  a registry test checks that each projection has exactly the templates its renderer fills,
  with only the slots it supplies. The narrative still walks the tree itself; it moves onto the
  facts when its fuller formulas need them (stage 3).
- **The narrative follows Solving Tarkeeb's full formulas (stage 3)**; the list with pages is in
  SPEC §10.6. Changes to decided defaults:
  - *Glosses*: every term has an English gloss. The ARAB1 course's term where it has one
    (Possessed, Deputy Doer, Imperfect Verb, Connecting Phrase), else the book's, with its
    double uses untangled: Condition is the شرط only (the حال is a State), Connection the
    متعلِّق only (the معطوف is Coupled); نداء is a Call, not an Exclamation. The table with
    pages: `packages/core/test/corpus/glosses.json`. ARAB1's terms were taken from the research
    notes, not from a fresh reading of the slides.
  - *The class in brackets is gone* («الطَّالِبُ = فاعل (اسم)»): the book never prints it. A
    verb is named by its tense; an attached pronoun has two labels.
  - *The narrative names words in their restored form* (was: written text, because narrate.py
    did): the book writes اِسْمِ for بسم (p. 6). Groups are still quoted as written.
  - *The حرف الجر is named in its join* («The جر along with its مجرور…»), as the book does; other
    particles stay out of joins.
  - *A join no longer ends with its surface in brackets*; it says whose part it becomes («of the
    فعل (Verb, which is “قَرَأَ”)»). A group with one named part keeps «surface» = role.
  - *The other ways of analysing a part* are noted at the end, one line per choice, with the
    alternatives' own labels.
  - *`Role.of`* (new, `roles.yaml`): the sibling roles a role is said to be "of". Wording only;
    governors stay uncomputed (G5).
- **A corpus of cited book lines** (`packages/core/test/corpus/`, spec §17.3/§18): a few lines
  per item, quoted exactly with the page, each matched by a generated line on its Arabic words
  in order (the book varies its own English frame). Lines not said yet are kept as gaps with
  the reason. Whole analyses stay out of the repo (`corpus-private/`, gitignored, G33).
- **Not done in stage 3:** an implied verb's tense and word form (the book gives them for أشرع);
  a fresh reading pass over the ARAB1 slides for more of its English terms.
- **The iʿrāb follows the iʿrāb books' formulas (stage 4)**; rules and examples in SPEC §10.5.
  This supersedes "The generated iʿrāb wording stays ours for now" above (G20). The reference
  is al-Jadwal for a word's line and the layout, Qabāwa for a sentence's line, Ibn Hishām for
  the rules of phrasing. Changes to decided defaults:
  - *Layout*: words first, then the sentences with their places, then the other ways of
    analysing a part (was: each sentence's line after its last word). A جار ومجرور or مصدر مؤول
    still follows its last word.
  - *A hidden pronoun has no line of its own*: it is said on the word it is inside («والفاعل
    ضمير مستتر جوازا تقديره «هو»»), as the books write it (user, 2026-11-27). It loses its own
    coloured dot.
  - *A state is said only when recorded; «في محل …» only for a word settled as built*: marked
    so, or of a class that always is (`mabni: true` on pronouns, particles, the past and the
    imperative). Was: «في محل» only when marked. Demonstratives and relatives are left out
    because some decline.
  - *The class is stated where the books state it*: an ordinary noun's class (اسم، علم، مصدر،
    اسم فاعل…) is left out («(الحمد) مبتدأ مرفوع»); pronouns, ظرف, verbs and particles keep it.
  - *«وعلامة الرفع»*, al-Jadwal's form, replaces «وعلامة رفعه»; an estimated sign gives its
    reason and a substitute sign its cause, both from attributes already recorded.
  - *A follower names what it follows* («نعت لـ«…»», «معطوف على «…»», «خبر المبتدأ «…»»); «وهو
    منعوت / معطوف عليه» is no longer said of the word followed.
  - *A جار ومجرور is «والجار والمجرور … متعلقان»*, with «بفعل محذوف تقديره» or «بمحذوف خبر
    تقديره» for an omitted target; without a drawn تعلق it attaches to the sibling its role is
    "of" (the verb of its clause).
  - *A sentence's line* says its type and كبرى or صغرى (`complexityOf`) and cuts a long extent
    to its first three words.
  - *Tarkīb-only groupings are not said in the iʿrāb* (قول, نداء, مفسَّر, ذو الحال); مقولة is
    «مقول القول». A full projection between the two traditions stays future work (G36).
  - *«لا محل له من الإعراب» on a particle* is said only with a recorded bināʾ, so a beginner's
    line stays «حرف جر».
- **Three additions the model lacked (stage 5).** No stored analysis changes shape.
  - *`attr/bina_reason`* (new attribute, 27 → 28; open list; offered in the Inspector): why a
    word is built on its ending, said after the bināʾ. Not said without a recorded bināʾ.
  - *`registry/particles.yaml`* (new): citation form, letter name and the books' formula for
    common particles (حروف الجر، لم، لن، إنْ الشرطية، سوف، السين). An entry applies only under
    the class or role the learner gave the word: it words a choice, it never classifies. Only
    formulas read in a source this session are listed (al-Jadwal, *Mughnī*); the usual school
    formula for إنّ («حرف توكيد ونصب») was not verified and is left out.
  - *Governors are said where the analysis shows them*: the حرف جر of a مجرور («اسم مجرور
    بـ«مِنْ»», «بالباء»), the جازم or ناصب beside a مضارع with a recorded jazm or naṣb, and a drawn
    `rel/amil` (a word, or an abstract governor: «مرفوع بالابتداء»). Default governors stay
    uncomputed (G5). A drawn governor is no longer printed as a relation of the governing word.
- **Corpus grown from three scanned books (stage 6).** *Tamrīn al-Ṭullāb* (al-Azharī) and
  *al-Naḥw al-Taṭbīqī* (Khālid ʿAbd al-ʿAzīz; supplied in place of al-Rājiḥī's *al-Taṭbīq
  al-Naḥwī*) are registered as sources and cited in `packages/core/test/corpus/`; "Ten Lessons"
  lesson 1 is a student's exercise sheet with no analysis. A corpus item may now record
  attributes on an example (`patch`), so formulas no spec example carries (an estimated sign,
  a jazm) are checked too. No wording changed: the books confirm the formulas in use, and where
  they differ («وعلامة رفعه», «على آخره», the singular «متعلق», «وفاعله مستتر فيه وجوباً») the
  difference is logged as a gap, to be decided by the user. A tarkeeb commentary on Qasas
  al-Nabiyyin was not available and is not used.
- **Four wording choices after the new books (user, 2026-11-28).**
  - *«وعلامة رفعه»* replaces «وعلامة الرفع» (was al-Jadwal's form): both teaching books and
    al-Azharī write the pronoun.
  - *A hidden pronoun takes al-Azharī's short form*: «وفاعله مستتر فيه وجوبا» (was al-Jadwal's
    «والفاعل ضمير مستتر وجوبا تقديره «…»»). The pronoun itself is no longer named in the iʿrāb;
    the narrative still names it. A hidden pronoun whose role has no such form keeps «وفيه ضمير
    مستتر … تقديره «…»».
  - *«والجار والمجرور … متعلقان» stays plural* (al-Azharī and al-Jadwal use the singular).
  - ~~**TODO: record where a sign sits, then say it.** The books say «الظاهرة على آخره», «المقدرة
    على الألف», «على ما قبل ياء المتكلم». Add a leaf attribute for the sign's place (a closed
    list: على آخره، على الألف، على الواو، على الياء، على ما قبل ياء المتكلم; offered in the
    Inspector beside the sign), then extend the iʿrāb's `sign` template with it and decide what
    the tarkīb narrative says of it, if anything. Three corpus gaps close with it
    (`nahw-tatbiqi-estimated-sign`, `nahw-tatbiqi-mudari`, `tamrin-estimated-sign`).~~
    *Done 2026-11-30 (ṣarf, text):* `attr/sign_place` (registry 0.3, with the deleted alif and
    ya) is said after the sign's kind, «…الضمة المقدرة على الألف المحذوفة لالتقاء الساكنين»;
    the narrative says nothing of it (Solving Tarkeeb names no sign). Two gaps closed; the third
    (`tamrin-estimated-sign`) keeps only the short «مجرور بكسرة مقدرة» form we do not write.
- **`research` in a worktree links to the main checkout** (`scripts/worktree-setup.sh`): workmux
  linked it to the worktree it was started from, and the chain broke when that one was removed.

## Ṣarf (user, 2026-11-30)

From `docs/sarf-research.md` (2026-11-29): record the class of the word once, and let the registry
word and check what follows. Built on branch `sarf-implmentation`; design spec in
`docs/HANDOFF-sarf.md`. The user's choices, each picked from two written-out plans:

- **A separate ṣarf pass** (`t`; ⋯ › Word forms on a phone), not a step in the labelling flow: the
  ~~type → role flow and its counts (49 keys, 31 clicks, 31 taps) stay as they are~~ (*changed
  2026-12-17*: the label menu of labelling flow v3; the pass stays, optional, and Form in a word's
  menu starts it there). Particles and
  words with nothing to ask are passed over; a skip is never stored; the pass never counts toward
  progress. Why: the course's own parsing asks for roles only (ARAB1 Pt.3 p. 156), and al-Jadwal
  keeps ṣarf in a section of its own.
- **Inspector: three registry-driven sections**, «الإعراب» / «الصرف» / «المعجم», each field shown
  only for the classes it `applies_to` (attributes.yaml). Replaces the hard-coded `LEAF_ATTRS`, as
  spec §12.6 asks. The expected sign is a suggestion (spec §10.2), so it shows only with
  Suggestions on; the advisory after the fact is always on.
- **The Grammar map gets a separate Ṣarf view** (`/grammar/sarf`), not more nodes in the Map.
- **Generated text: al-Jadwal's split.** The iʿrāb line says only what decides the sign; a
  «الصرف» section (a third tab, and in the text export) says kind, source verb and bāb, wazn and
  sound change.
- **Registry: a thin layer on the leaf.** New attributes and two table kinds (`decl/`, `bab/`);
  the 79-class tree is unchanged (a re-cut stays possible later as its own change). Why: the
  same facts either way, every tradition's grouping kept as data, nothing in role fit moves.
- **Substitute signs are derived from the word's facts** (number class with the ملحق values, ṣarf
  and its cause, the five nouns as a lexical group, a verb's ṣīgha), through `declensions.yaml`.
- **Vocab bank: one registry-keyed `facts` map per bank**, the same `attr/…` pairs a word carries.
- **Labels: the course's own pairs** («غير منصرف · Diptote», "#3 · They (M3+)", "(ن)") through
  `school/arab1` and each value's `en`; the registry's Arabic where the course is silent. The
  narrative keeps Solving Tarkeeb's names; the iʿrāb keeps al-Jadwal's («ممنوع من الصرف»).
- **Bank → word only**: "Use this entry" copies an entry's facts onto a word as one undoable step.
  The 2026-11-22 ruling (the Notes card fills in only the word as written) stands.
- **Conjugation tables on the bāb's model verb from the slides** (نَصَرَ يَنْصُرُ for (ن); the
  enhanced forms on their patterns), never on the learner's word.
- **«نيابة عن» only where a vowel stands for a vowel** (Darwish, al-Rajihi, al-Nahw al-Wadih); a
  style switch can change it.

Wording defaults of the generated text (branch `sarf-text`, 2026-11-30; HANDOFF-sarf §6).
*Reviewed 2026-12-17* against Tasheel al-Nahw by a council (`oracle`, `reviewer`, both on
`openai/gpt-6.3-astra`; one pass): the first two and the last two kept, the user confirmed; the
other four changed as each says (user).

- *The sign's line, in order*: «وعلامة جره الفتحة [الظاهرة] [على …] [نيابة عن الكسرة] [منع من
  ظهورها …] [لأنه …]». The place before the reason of estimation (al-Jadwal 2:2 «المقدّرة على
  الألف منع من ظهورها التعذّر»); «نيابة عن» before «لأنه» (Darwish 1:99). Why: the cited lines.
  **Confirmed**: Tasheel's Table 2.11 gives signs, not a rival sentence.
- *«نيابة عن» by default only where a vowel stands for a vowel* (`IrabStyle.niyaba`: 'vowel';
  'always' is Ibn Qāsim's, 'never' al-Jadwal's; no Settings switch yet). A sign that no
  declension class takes in that state (السكون for رفع) is said bare. Why: Darwish 1:64, al-Rājiḥī
  pp. 22–23; a slip should not read as a rule. **Confirmed**: Tasheel p. 53 says "fatḥa in place
  of a kasra" and does not repeat it for letters.
- *«لأنه …» only when the facts settle the class* (`declensionOf` certain) *and it allows the
  recorded sign*; the class worded as the books do: «مثنى», «جمع مذكر سالم», «جمع مؤنث سالم»
  (Darwish 1:64), «ملحق بجمع المذكر السالم» (al-Jadwal 1:29), «ممنوع من الصرف» (Darwish 1:99),
  «من الأسماء الخمسة», «من الأفعال الخمسة» (the forms `attr/niyaba` already said). «ملحق بالمثنى»
  and «ملحق بجمع المؤنث السالم» follow al-Jadwal's form for the masculine one (not seen in a
  book). The weak-ending مضارع, the sound مضارع, the singular and the broken plural are not
  explained (`{ar: null}`). Why: never a reason that contradicts the recorded sign.
  **Changed (2026-12-17)**: the words are registry 0.4's, «غير منصرف» and «من الأسماء الستة»
  (#8 below; the projection already said them, this entry and SPEC §10.5(11) did not); «ممنوع من
  الصرف» stays only in quotations. *And a diptote with أل or as مضاف gives no «لأنه»* for a fatḥa
  in جر: the kasra returns there (Tasheel pp. 58–60, Qaṭr p. 52), and the class row alone allows
  both signs.
- *The diptote's cause with «لـ»*: «للعلمية والعجمة» (Darwish 1:99, al-Jadwal 1:118), «للعلمية
  والتأنيث» (al-Jadwal 7:67), «للوصفية ووزن أفعل» (al-Jadwal 3:118); the other nine take the same
  «لـ» of cause («لصيغة منتهى الجموع», «لألف التأنيث الممدودة» …), not seen in a cited line. Why:
  one form for all twelve; al-Jadwal's own variants («فهو على صيغة منتهى الجموع», «صفة معدولة»)
  differ by verse. **Changed (2026-12-17)**: the plural cause is Tasheel's «جمع منتهى الجموع»
  (p. 53; «صيغة منتهى الجموع» an alias), said «لكونه جمع منتهى الجموع», since it names what the
  word is. The twelve values are combinations of Tasheel's nine causes, three of them attested
  in a cited line; the rest are the app's.
- *The deprecated `attr/niyaba` keeps today's wording* where the facts give no reason: «لأنه
  {niyaba}», and no «نيابة عن». A verb now says it too (the `verb` template had no slot).
  **Changed (2026-12-17)**: only where it explains something: a substitute sign is recorded, the
  old value's class allows it, and the word's facts do not rule that class out (a verb in cell #1
  is not one of الأفعال الخمسة). Was: said whenever the facts gave no reason, even with no sign.
  Saved data is still never rewritten.
- *«الصرف» lines* (`proj/sarf_word`): «الكلمة: النوع من الأصل، الباب، وزنه …، فيه …، أصله ….»
  The kind only for a derived noun, a maṣdar or a verb (al-Jadwal: «اسم فاعل من ملك يملك»); a
  plural noun of no stated kind by its singular, «جمع عالم» (110 of 178 sampled blocks open with
  «جمع»); else «من {lemma}». A simple bāb as «باب ضرب» (`school/tarkib`), an enhanced one by its
  pattern «على وزن أَفْعَلَ». The line keeps the iʿrāb's «word: …» form, not al-Jadwal's
  «(مالك)», so the two lists read alike. Why: HANDOFF-sarf §6. **Changed (2026-12-17)**: «جمع
  {lemma}» not for a collective (اسم جمع, اسم الجنس: قوم is a singular word, Tasheel p. 71), which
  takes «من {lemma}»; and an enhanced form's past pattern says whose it is on a word that is not
  that past, «ماضيه على وزن أَفْعَلَ» (a present or command verb) or «فعله على وزن أَفْعَلَ» (a
  noun), as al-Jadwal 2:3 names the past.
- *The narrative's bāb*: «on باب الإفعال» before the word form, enhanced forms only (ST p. 35).
  The «الصرف» section has no English counterpart. **Confirmed.**
- *On a phone the generated text's tabs stack their pair*, «الإعراب» over "I'rab" (the Arabic at
  the compact chip size, the English as a caption); was side by side (HANDOFF-mobile §3a). Why:
  three side-by-side pairs need 313 px, and the iPhone SE's row has 270. **Confirmed.**

Registry 0.3 (foundation), changes to decided defaults (rule 8):

- *`attr/niyaba` is deprecated, not removed*: «لأنه …» follows from the facts above. Why: an
  attribute id can never leave the registry (I1 runs after every op and would lock saved
  analyses), so it stays and is still read for analyses that recorded it.
- *`attr/tense` is deprecated*: the tense is the verb's class. Still read (a plain «فعل» with a
  recorded tense is said as that tense's class).
- *`setTypeOp` clears the attributes the new type does not take* (`staleAttrs`), in the same undo
  step; they come back with it. Was: kept, so a verb's facts survived on a noun. **Confirmed
  (user, 2026-12-17).**
- *`attr/number` gains `jam`*, a verb's or pronoun's plural (the ṣīgha table writes it), and every
  number value names its word-form number (`sigha`). Fixes the narrative's hard-coded plural.
- *Bāb ids are keyed by the vowel pair* (`bab/a_u` نصر …) and `bab/form_2`…`form_10`. Why: any
  number for the six simple forms is unsafe (the course orders سمع before فتح, patterns.json the
  other way round). **Confirmed (user, 2026-12-17).**
- *`attr/gender`'s unread `sub` is replaced by `attr/gender_kind`*, and `attr/derivation` gains
  `masdar`: the course's three kinds of noun (جامد / مصدر / مشتق, ARAB1 Pt.1 p. 35).
- *Class glosses follow the course*: past tense verb, present/future tense verb, command verb.
  "Imperfect" is dropped: the course uses it for الفعل الناقص (Pt.3 p. 163).
- *`role/amil_wasf` accepts `class/ism_masdar`* (Jāmiʿ 3:279: it governs, though rarely).
- *`pred/filler_lexgroup` also reads the word's own `attr/lexgroup`* (it read only the class).
- *Registry version 0.3.0* (a minor version adds terms, spec §12.5).

Checks that read the ṣarf layer (branch `sarf-advise`; SPEC §14 "Advisory families"):

- *`pred/governor_attr` is evaluated, on the governor the analysis shows*: a drawn, active
  `rel/amil` to the filler, else the role's `governor.default` when it is a selector
  (`sibling:role/fiil`). Was: always skipped. Why: role/naib_fail's condition on `attr/voice`
  needs it, and the role's own declaration is the learner's structure, not a computed governor;
  G5 stands for everything else (a school's governor, an abstract one, a cancelled one).
- *Values are checked by advisories, never by integrity*: `<attr>#value` (info) for a value off
  the attribute's list for the class, a heading, or an unresolved `values_from` id. Why: an
  integrity error blocks every edit, and a stray value (old data, a registry change) is advice.
  **Confirmed (user, 2026-12-17).**
- *Agreement warns only on what the books call واجب*, and stays silent on what they allow or
  where a fact is missing: number needs both numbers, a plural needs `attr/aql`; a مصدر, an
  اسم تفضيل without أل and a جامد خبر keep their own form; the نواسخ' pairs are checked through
  `derived_from`. Why: the treebank residue (Alkuhlani and Habash 2011) is figures of speech and
  special rules, which an override records better than a stricter check. **Confirmed (user,
  2026-12-17).**
- ~~*How many مفعول به a transitivity takes is a table in code*~~ *Moved into the registry
  (2026-11-30, integration): each attr/transitivity value says its `objects`.* Was: a table in
  code (`advise/agreement.ts`), keyed by
  the `attr/transitivity` value ids. Why: no registry field holds it yet; an `objects` field on
  each value would move it into the registry.

The Inspector's sections and the ṣīgha grid (branch `sarf-inspector`, HANDOFF-sarf §3–§4), choices
made inside the spec:

- *A command verb's absent cells come from core* (`absentCells(cls)` in `sarf/sigha.ts`: a
  `class/fiil_amr` has only the `amr` table's cells, #7–#12). Why: the grid's `disabled` for the
  Inspector and the pass alike, and the class → table link is grammar, so it lives in core.
- *The grid's course number sits in the cell's reading-start corner*, not above the pronoun. Why:
  at 64 px the pronoun's vowel marks ran into "#3"; the corner keeps the spec's cell size.
- *On a phone the grid's cells share the width beside a 56 px header* (at least 84 px a cell at 360
  wide). Why: §3's 3 × 92 + 76 does not fit in 360 − 2 × 16.
- *Row headers read "3rd M" from the registry* (the person's `en` up to its first space, the
  gender's initial), with "3rd person, Masculine" for screen readers. Why: nothing typed in the
  component.
- *`1` waits 600 ms (`DIGIT_WAIT`, ui/motion.ts) for 0–4 before it chooses #1*; any other key, or
  leaving the grid, chooses #1 at once. Why: one pick, one op (never #1 then #12), and the pass's
  advance must not fire on the `1` of `12`.
- *Field captions are the course's Arabic, then the attribute's `en`* («الصرف · triptote or
  diptote»); options are value pairs; verb forms read «نَصَرَ يَنْصُرُ · (ن)» under the registry's
  two kinds (`babKinds`) as option groups.
- *An open attribute that has values (سبب البناء، سبب التقدير، سبب الحذف) is a select*; a recorded
  value outside the list shows as an extra option. A field whose `when` no longer holds stays while
  it is recorded, so it can be cleared.
- *The root is recorded when focus leaves its boxes, or on Enter* (one undo step), not per letter;
  a letter moves focus to the next box.
- *«المعجم» opens by itself whenever something in it is recorded*, even if the learner last shut
  it; their "open" keeps it open for every word. «الإعراب» and «الصرف» follow the learner's last
  choice (open at first). Keys: `tarkeeb.inspector.<group>`.
- *"Use" records only the suggested facts not yet recorded*, as one batch; once all are, the
  suggestion goes.
- *A حرف shows العدد (ṣarf) and الجنس and المجموعة المعجمية (dictionary) besides its bināʾ
  fields*, because attributes.yaml gives `attr/number` and `attr/gender` no `applies_to`; §4's
  example lists only the bināʾ fields. The Inspector follows the registry; narrowing those two to
  nouns and verbs (and pronouns) is a registry change for its owner.

The Grammar map's Ṣarf view (branch `sarf-map`, 2026-11-30; HANDOFF-sarf §7), choices inside the
spec:

- *Each band is laid out on its own* (`elk.ts`: a graph that keeps its order and has groups takes
  `SEPARATE_CHILDREN`, its edges inside their group), *and ELK packs the three*: verbs on the
  right, nouns to their left, the declension classes below. Why: ELK refuses model order across a
  hierarchy (`INCLUDE_CHILDREN`), and the course's order matters (ن ض س ف ك ح, then II–X; رفع
  نصب جر جزم); its model-order packing runs left to right, against the reading.
- *The declension classes are blocks packed by ELK*, each class with its signs, not listed in
  the registry's order. Why: that order is the matching order (most specific first), not a
  reading order.
- *Four node kinds* (`bab`, `branch`, `decl`, `sign`) and a `band` group. A verb form reads
  «(ن) نَصَرَ يَنْصُرُ» (`babLabel` 'course' and the model verb) over the course's gloss; a sign
  names its state under it (rafʿ…), so colour is never the only signal, and the other signs a
  state allows (`also`) are in its card. The kinds' labels are the registry's (`babKinds`,
  `attr/derivation`'s values); the bands are titled by the attributes `verb_form`, `derivation`
  and `irab_sign`. A subclass sits under its parent (مصدر ميمي under مصدر), by the kind it
  inherits (`derivationOf`).
- *The verb form's panel sits under the search card*, in the column every view keeps clear, not
  at the right edge, where it covered the forms it was opened from; a full-height modal sheet on
  a phone. It is not in the address; a second click or Esc closes it. The model verb's tables
  are its `tables` prop (`BabPanel`), filled at integration by the vocab workstream's
  `vocab/BabTables.tsx`.
- *The tab is «الصرف» Sarf*, the attribute group's pair, as the editor's tab; on a phone the pair
  stacks so the three route tabs keep one row down to 320 px (the spec asks for 360). The Ṣarf
  view keeps its camera like the map and the overview; a walk from it comes back to it ("Back to
  Sarf").
- *A node's details card shows only under `(hover: hover)` or on a focus a key moved*, in every
  view of the map, and the map's `:hover` rules move under `(hover: hover)`. Was: a tap left a
  card up on a phone. Why: HANDOFF-sarf §7 and the media-query rule.
- *Every grammar-graph node is at least 42 px tall* (`metrics.ts` `MIN_H`, a one-line role
  chip's), its lines centred. Was: 39 px for a one-line class (مصدر ميمي, اسم مصدر have no
  English), 23 px at the reading zoom. Why: WCAG 2.2's 24 px in the canvas; the map's one-line
  classes grow by 3 px.
- *`npm run graph` writes `sarf.svg`*; the map's and the overview's files link to it ("Word
  forms"), and the files leave out links to focus views, which they never write. In the app's
  download a word class links to its focus view.

The vocab bank's facts (branch `sarf-vocab`, HANDOFF-sarf §5, §8), changes to decided defaults
(rule 8):

- *Migration 0010*: `facts jsonb not null default '{}'` on the three bank tables. A verb's form
  moves into it as `facts['attr/verb_form']` (backfilled: `simple_pattern` 1 نصر → `bab/a_u`,
  2 ضرب → `bab/a_i`, 3 فتح → `bab/a_a`, 4 سمع → `bab/i_a`, 5 كرم → `bab/u_u`, 6 حسب →
  `bab/i_i`, as patterns.json numbered them; `complex_form` n → `bab/form_n`); `form_kind`,
  `simple_pattern`, `complex_form` and their four CHECKs are dropped. Why: one registry-keyed map
  per bank, the same pairs a word carries. Entries saved before this at the old default (باب 1)
  now read (ن): nothing tells a chosen 1 from the default.
- *A new entry records no verb form* ("Not set" in the picker), superseding "starts at باب 1
  because the schema needs one" (2026-11-22). Why: a default bāb is a fact nobody recorded.
- *A noun's root takes up to five letters* (was 3–4 for every bank). Why: attr/root (Shāfiya
  p. 6); a verb's stays three or four.
- *The root keeps its own field*; the facts map never holds `attr/root` (the API refuses it).
  "Use this entry" copies both. Why: one place for the letters the boxes edit.
- *The vocab JSON export carries each entry's `facts`* (it is the API's list as served).
- *The Word facts each form asks for are HANDOFF-sarf §8a's*, kept to what the registry lets the
  bank hold (`entryAttributes`): a noun's gender, real or figurative, human or non-human, the
  diptote's cause, its pattern; a verb's transitivity, conjugability and lexical group. The verb
  bank never asks a gender (a verb's comes from its ṣīgha), though attr/gender applies to every
  class. ~~Not asked, because registry 0.3 does not mark them `lexical`: triptote or diptote
  itself (`attr/sarf`; only its cause is) and the ending (`attr/ending`).~~ *Asked since the
  integration (2026-11-30): both are now `lexical`, a fact of the word itself.*
- *English names*: "root", "form", "pattern" and "transitivity" are the vocab surfaces' short
  names (§5's own wording) in core `vocab/facts.ts` (`factName`); every other name, gender,
  conjugability and lexical group included (their `en` was added at the integration), and every
  value label is the registry's.
- *"Use this entry" stays on the card after it is used* (marked unavailable, "The word has its
  entry's facts."), until the card closes or something differs again. Why: §5 keeps focus on the
  button. The toast is the Notes card's own (the editor's lives in EditorView, outside this
  workstream), and its Undo undoes the step only while it is still the last one.
- *BabTables offers only the tables the slides give*: Command is the positive, literal one
  (`amr`); an enhanced form has no Command or Passive tab, (ك) no Passive.

The ṣarf pass (branch `sarf-pass`, HANDOFF-sarf §2), choices made inside the spec:

- *Who is visited*: a written word with rows from `passRows` that is in ṣarf's scope
  (`isMutamakkin`); implied words never. Why: `passRows` alone still gives a جامد verb its ṣīgha
  and voice rows, and §2a passes it over.
- *The advance goes to the next word in reading order (wrapping) the pass has not been on*; with
  none left it ends («Word forms: done.»). Why: started mid-sentence it still visits every word
  once, and after ‹ or a click on another word it carries on where the learner left off.
- *A key for a row during the advance brings the next word at once and acts there* (a digit picks
  on it, Space skips it, Enter only arrives), as the label flow's rule 16c; Esc only stops the
  advance (16b); a click, ×, undo stop it, then act (16). §2c read "cancels, then handles it".
  Why: a digit after a cancel would edit the word just left.
- *Choosing the chosen tense (or kind) again sets the class back to its root* (فعل, اسم), never
  clears the type; a subclass is `class.set` alone, as the Inspector's class select: facts the
  new subclass does not take stay, under "Not for this class". Why: the pass never touches the
  labelling, and one pick is one undo step.
- *Long rows*: a flat list of more than six values shows the registry's first five and keeps the
  rest behind More… (the noun's number: §2b's five, then the attached classes and collectives);
  the noun's kind is grouped by `derivation` (through the class's ancestors), the classes without
  one behind Other kinds…, a search (core `searchTerms`); a recorded value behind either still
  shows. Why: no list typed in the app, and the registry's order already puts the common first.
- *Row captions*: the card's own English name (Tense, Ṣīgha, Voice, Ending, Form; Kind, Number,
  Ṣarf, Cause), then the registry's Arabic; the subclass row's Arabic is `attr/tense`'s for a
  verb and `attr/derivation`'s for a noun. A `pass` attribute the card does not name shows its
  `en`. Digits (1–9) show on the focused row only.
- *On a phone the counter is the sheet's kicker* ("Word forms · 3 of 7"), not a chip: the pass's
  sheet is up for the whole pass and covers the chip's place above the action bar. The pill reads
  «الصرف» · WORD FORMS 3/7 on the desktop and the iPad.
- *What else ends the pass*: a tool (Split, Group…), a label menu opening (the type switch, a role
  chip), ⋯ or Contents on a phone (one sheet at a time). A click on a word with no form says so
  and the pass stays; a click on a group's label and press-and-hold do nothing while it runs; `t`
  in its own mode stops it. Why: the pass never opens the labelling (§2c).
- *The card is its own Floating UI card in the label popover's look*, not `Anchored`: it needs
  the glide to the next word, a pinned footer and a body that scrolls past the room under the
  word. `SheetContent` gains an optional pinned footer, a key handler and a back icon.
- *On a phone the action bar, and its Undo, is under the sheet for the whole pass* (mobile §4a, as
  during labelling); a second tap on the chosen chip clears it, and Ctrl/⌘+Z works with a
  keyboard. §2c's "the action bar's Undo" holds once the sheet is down.
- *The toolbar's Vocab link is an icon button on the desktop too* (as on the iPad), named
  "Vocab". Was: icon and text. Why: with Word forms beside Notes and Inspector the bar needed
  about 50 px more than its one row at 1440 had.

## Solving Tarkeeb, chapter one, built (user, 2026-11-30)

Thirty sentences of *Solving Tarkeeb* chapter one (pp. 15–45) are built as tests in
`packages/core/test/solving-tarkeeb/`, with the editor's builders and from the tarkīb the book
gives. All thirty label fully (ṣarf aside) with the registry as it is: no integrity error, no
missing role, construction or class the book needs. `GAPS.md` there lists what they showed, with
pages; each gap is pinned by a test (a cited line in `gaps`, or a "gap:" test) that fails once
the gap closes and is then turned round. How each is dealt with:

- **The model stays as it is.**
  - *Two متعلق joined by لا* (الدنيا بالوسائل لا بالفضائل, p. 33) stay one coupled متعلق (a
    مركب عطفي in the role متعلق). Why: it is the iʿrāb books' analysis (the second is معطوف على
    the first), and a حرف عطف between two edges of a clause would need a conjunction slot in
    every clause's content model. The book's «متعلقان» is wording (below).
  - *An elided word given as "X or Y"* (ثَابِتٌ أو كَائِنٌ, p. 16) keeps one text; the other goes in
    the implicit node's `notes`, as ex06 does for أشرع أو أقرأ. Why: a choice would copy the whole
    خبر to vary one word.
- **To add to the registry: a class for ما/مَن النكرة الموصوفة** (p. 34: «the صفة of the
  موصوفة»), under `class/ism`, tarkīb label موصوفة. Why: it is a word class the books name and
  there is nothing to put it in; recorded today as اسم.
- **Bugs to fix in the projections** (pinned as "gap:" tests):
  - The narrative prints «which is “∅”» for a pronoun recorded without text; it should say «The
    ضمير (Pronoun) inside it is the فاعل (Doer).», and the iʿrāb's quoted sentences should leave
    out «(∅)».
  - The iʿrāb says «وفاعله مستتر فيه» of a `contained` pronoun, whose suffix is written (جَهِلُوْا،
    شِئْتَ، the elided يُعْرَفُوْنَ). It should say the فاعل is a ضمير متصل في محل رفع; the letter
    (الواو، التاء) only when the learner has cut the suffix as its own part.
  - A coupled متعلق's iʿrāb line ends «… متعلِّق.»: the group's تعلق should be said on the
    first conjunct («متعلقان بفعل محذوف تقديره «يُحْصَلُ»»), the second staying «معطوف على …».
  - A relative noun that is a مجرور is named twice («مَا: اسم موصول، اسم مجرور باللام، وهو اسم
    موصول»): the inner head role is dropped when it repeats the class.
- **Narrative wording to change** (stage 3's formulas, following the book):
  - *Tarkīb labels where ARAB1 has none* (the rule of 2026-11-25): حرف الشرط for a حرف شرط
    filling أداة شرط, and جزائية for the فاء of a جواب (now رابط الجواب), as `school/tarkib`
    names; حرف مشبهة بالفعل (on `role/harf_nasikh` already, unmarked) and نائب الفاعل likewise,
    unless ARAB1's slides have their own.
  - *An elided noun gets a line*, as an elided verb does: «“كَائِنًا” is an اسم فاعل, and is
    محذوف (Omitted).»
  - *Two coupled متعلق are «متعلقان (Two Connections)»* in the narrative's join line. The iʿrāb
    keeps «متعلقان» for every جار ومجرور (the 2026-11-28 choice).
- **Narrative wording that stays**: parts in reading order, then the construction's order (the
  book puts the فاعل before an earlier مفعول به, the تمييز before the مميز and usually the معطوف
  before the معطوف عليه, but not always: p. 16 has it the other way); a part named by its label
  and gloss, not by its word in brackets; «Connected with “نَظَرَ”», not «the متعلق of the
  فعل»; no «of the شرط» after a جزاء. Why: the book itself varies, and reading order matches the
  diagram. A derived noun's «Word form of …» beside every role waits for ṣarf to be recorded.
- **The advisories stay; the book is terse.** The book never draws the رابط of a خبر or نعت
  clause or the عائد of a صلة; the registry asks for them, and a learner draws the link or
  overrides. Three صلات in the book have no عائد (لما جهلوا، كما أحسن الله إليك، ما شئت) and keep
  `role/sila#requires[0]`. To consider: the advisory offering the link to draw (from the hidden
  pronoun to the مبتدأ) as a one-step fix.
- **The book's slips**: its roles are followed (the pronoun of the passive مُنِعَ as فاعل, p. 34);
  its ṣarf slips are not (تُعْمِيْ and يَقِيْسُ, called ماضٍ, are recorded as مضارع).

## Tasheel al-Nahw is the view the app takes (user, 2026-12-17)

Registry 0.4. The audit, the term table and the book's examples: `docs/tasheel-audit.md`; the
book's 43 worked analyses, built with the editor's ops: `packages/core/test/tasheel/`.

- **One book's view, not a blend.** The label shown for a term is the word of *Tasheel al-Nahw*
  (ver. 2.2), and its chapters are the grouping; other books extend it only where it is silent.
  *Was: the ARAB1 course's label where one had to be chosen (2026-11-25, G4), over a synthesis of
  all sources.* Why: the user's instruction; the book is the one the course follows.
- **A term's `ar` is the book's word; the old word moves to `alt`**, which search reads, so the
  old word still finds the term and is never shown. `courseLabel` no longer prefers
  `school/arab1`. About 60 labels changed (the table in the audit, section 4).
- **صفة / موصوف**, not نعت / منعوت (user). The book uses both; نعت and منعوت are aliases.
- **Six nouns, not five** (user): الأسماء الستة المكبرة, with هَنٌ.
- **Number (council)**: واحد / تثنية / جمع for a word's number, nouns included (the book's section
  3.5); المفرد / المثنى stay only as the names of declension kinds («لأنه مثنى», Table 2.11).
  *Was: مفرد / مثنى for nouns.*
- **النهي is not a fourth word class (council)**: the book's own example is two words (لا تضرب),
  so the verb stays a مضارع in جزم after لاء النهي. النهي is listed under the kinds of فعل as a form
  (its table already exists in patterns.yaml).
- **The exception is a group (council)**: `cx/murakkab_istithnai` (مستثنى منه + حرف الاستثناء +
  مستثنى, head `role/mustathna_minh`), taking the role of the مستثنى منه, as the book boxes it
  (p. 92). The book gives the group no name, so it is shown by its parts. With no مستثنى منه
  (مفرغ) there is no group: the noun takes its عامل's role and may carry `qual/mustathna_mufarragh`.
- **مخصوص بالمدح / بالذم is a qualifier on the مبتدأ (council)**, beside مؤخر, with the praise
  clause as خبر مقدم (p. 122). No second role on an edge: I3 stands. A خبر that is a praise or
  blame clause is not asked for a رابط.
- **Role families are the book's chapters**: المرفوعات (`fam/umda`), المنصوبات (`fam/fudla`),
  المجرورات (`fam/majrurat`, new), التوابع, العوامل (`fam/nawasikh`). The ids are older than the
  grouping and are kept. Particle classes carry `amil` (الحروف العاملة, p. 110).
- **Retired terms are hidden, not migrated (user)**: `role/makhsus`, `rel/sahib_hal`,
  `rel/mustathna_minh`, `rel/coref`, `qual/zarf_zaman`, `qual/zarf_makan` are `deprecated` with
  `replacedBy`: read and drawn where old work has them, not offered in menus or search
  (`stillOffered`). No stored analysis is rewritten.
- **A qualifier agrees with a feminine role label**: «صفة أولى», not «صفة أول» (`fem` on the role
  and on the ordinal).
- **Two cited lines of other books became gaps**: Darwish's «ممنوع من الصرف» and al-Naḥw
  al-Taṭbīqī's «اسم مجرور» are now said as «غير منصرف» and «مجرور». Two lines of *Solving Tarkeeb*
  (حرف الشرط, نائب الفاعل) are now said and left the gaps.
- **Not done yet** (audit sections 2a, 3.3, 3.4, 3.5): showing a particle's role and class as one
  entry, the governing-noun and built-noun groupings on the map, and the smaller terms the book
  has and the registry lacks (حروف الإيجاب as separate words, التنوين, ظرف محدود / مبهم, جمع قلة /
  كثرة, المؤنث القياسي / السماعي, الاسم المنسوب, الاسم المصغر).
- **The council** (2026-12-17): `oracle` and `reviewer`, fresh context, one pass each; they agreed
  on all three questions, so no cross-examination was run. The forked oracle could not be
  launched (a harness error), so both advisors read the evidence cold.

## Labelling flow v3: what a box says (user, 2026-12-17)

The user: with the registry following *Tasheel al-Nahw*, rework the flow so that a word can carry
its نحو, its صرف, both, or neither, as the book's boxes do, while full labelling stays possible.
The book counted (`docs/tasheel-labelling.md`: 156 boxes in 50 analyses): a role alone 64 %, a
class alone 24 %, both 12 %; a few parts get no box; form facts only when they are the lesson.
Three plans with flow charts (`docs/labelling-flow-v3.md`): A one label menu, B a labelling depth,
C two rows walked in turn. The council (`oracle`, `reviewer`, `openai/gpt-6.3-astra`, one pass,
fresh reads) ranked A first (8; B 6 and 4; C 4 and 5) and both chose **A with B's type → role
sequence only as an "Ask both" switch**; built as they amended it. Was: every part a type, then
a role, before Complete (2026-11-22, v2 2026-11-27), and ṣarf a separate pass (2026-11-30).

- **One label menu**: a click (or Enter) on a part not done opens one search with roles and word
  types (`LabelStep.tsx`); one pick finishes the part and the next part not done opens by itself
  (the advance's timing unchanged: 100 + 80, then 200).
- **The two kinds are always told apart**: separate groups, each headed TYPE or ROLE (a tag, not
  only colour), word types drawn as the diagram's class chip (paper, square-ish), roles in their
  case colours; every option's name says its kind ("حرف جر, word type", "حرف جر, role"). A pick
  writes one id. Why: «فعل» and «حرف جر» are both a role and a class.
- ~~**Empty field order**: the three types (1 2 3 as the type step had them), then the roles that
  fit here, then the subclasses of the part's type, then roles by family. With a query, one group
  of types and one of roles, the better first match leading; **on a tie the word type leads**.~~
  **Changed (user, 2026-12-17): the role is the primary label.** Empty field: the roles that fit
  here, then roles by family (digits 1–9 pick them), then the three types, then the subclasses of
  the part's type. With a query, roles first unless a word type matches strictly better; on a tie
  («حرف جر», «فعل») the role leads. A digit typed during the advance picks the next menu's nth
  option (a role), no longer a type. 1 2 3 on the cursor, outside the menu, still label a part by
  its type, and Ask both still asks the type before the role (the type ranks the roles by fit).
  Why: the user: roles should be the easiest to label; 64 % of the book's boxes are roles.
- **A role with no class recorded is neutral**: no fit mark, nothing "unlisted" (fit needs the
  class; unknown is not wrong).
- **Ask both** (`+` in the empty field, or the footer's Switch): asks each part's type, then its
  role, exactly as v2's steps (dialogs "Choose the type of …", "… role of …"), skipping parts left
  out; on until the menu closes (a walk, never a saved setting). Why: the council: no hidden
  depth, no stored mode; a visible switch before the pick, never a timed "add the other half".
- **Leave out** (Space in the empty field, or the footer button): `attr/unlabelled` = "yes", a new
  registry attribute (no schema change, never shown as a fact), only on a part with no class and
  no role, cleared in the same undo step by any later label. Closing or skipping records nothing.
  Why: done-with-nothing-to-say must differ from not-done (the book's silent تاء of جاءتْ).
- **One "done" test** (core `isPartDone`: a class, a role, or left out) for progress, status, the
  advance, `n`/`N`, split, the tile's dashed outline and the SVG export. "Ask both" uses `hasBoth`.
  Holes, constructions and a group's role still count as before.
- **A first type keeps a role given alone** (`setTypeOp`; was: any type change cleared the role);
  a change of type still clears it. `setPartClassOp` sets a class picked by name the same way.
- **A finished part's menu opens on a second click or Enter** on it once it is the cursor (a first
  click only selects it, as before). Why: adding the other half or changing a label must not race
  the advance (the council: no timed choice).
- **The role chip and `r` open the role step directly**, typed or not (was: needed a type).
- **No «الدور؟» placeholder** on a classified part without a role (a class alone is a finished
  label); an untyped group's bracket shows once any of its parts is done.
- **Footer**: Split, Ask both, Form (the ṣarf pass on this part; only when it has rows), Leave
  out; pinned as the sheet's footer on a phone. Split has no key in the menu (`S` is ص in Latin
  search); `s` on the cursor still splits.
- **The label popover is sized to its room** (Floating UI `size`): the options scroll, header,
  field and footer stay. Why: on an iPad on its side the footer was off-screen.
- **A missing required slot is said only when every child has a role** (advisories): a part with
  no role may be the one that fills it (a «حرف جر» box labelled by its type).
- **A part left out says "left out"** in its tile's accessible name.
- **The ṣarf pass is unchanged** and never required; Form in a word's menu starts it on that word.
- **A sheet dragged and snapped back keeps its place** (`data-dragged`): it no longer replayed its
  entrance when the drag ended (found by the phone e2e).
- **Counts** (`npm run e2e`, `benchmark.spec.ts`): the full analysis, with Ask both, 51 keys
  (was 49) / 32 clicks (was 31); phone taps 31 on both engines (cap kept); the book's way (one
  label per part, `حرف جر` typed in the search twice), 27 clicks and 12 letters.
- **e2e side by side in one worktree**: the learner's session file follows `E2E_WEB_PORT`, so
  parallel runs (each with its own ports and `…_test` database) never share a session.
- **Not changed**: the cursor, keys, groups, relations, holes, Esc order, motion tokens, the
  phone's one sheet. `keyboard.spec.ts` "keys only: Library → … vocab" failed once in four runs on
  this branch and passed three of three on the commit before v3; it does not touch labelling
  (the Contents panel's focus), so it is recorded as flaky, not fixed.
- **A verb's ṣīgha brings its pronoun** (user, 2026-12-17): picking a cell on a verb (the
  Inspector's grid or the ṣarf pass) also adds the cell's pronoun as an implied word after it,
  «(هُوَ)», a ضمير مستتر in the verb's group with no role, in the same undo step; another cell
  renames it, clearing the cell removes it. **Every one of the fourteen cells gives one** (user's
  choice; so كتبوا split into كتب + وا may show «(هُمْ)» too). Only the pronoun the ṣīgha added is
  touched (marked by a new attribute `attr/sigha_of`, the verb's id); a pronoun added by hand, or
  one already after the verb, is left alone. Why: the user asked for the ṣīgha to show as its
  pronoun beside the verb; real data (rather than a drawn hint) so it can take its role (فاعل) and
  appear in the iʿrāb.
- **A term is found by the names of the lexical groups it stands for** (user, 2026-12-17: «الحروف
  المشبهة بالفعل» found nothing): a class's own `lexgroup` (class/harf_nasikh ← «الحروف المشبهة
  بالفعل», «إن وأخواتها»), and the groups a role accepts only from (role/fiil_naqis ← «كان
  وأخواتها», «الأفعال الناقصة», «كاد وأخواتها»). Search reads them (`arabicLabels` in core);
  nothing else does. role/harf_nasikh also gains the two as `alt`. A sweep found every term's own
  Arabic label already finds it. And a lowercase `d z s t h` may open a word of a label (after
  ال) as a close match from three letters: `huruf` finds «الحروف …».
- **Not done**: a box for a verb with its subject («فعل مع فاعله»), and the book's small tags
  (مقدم، نكرة، خبر 1) in the flow; the Inspector still edits both halves as before.

## Labelling flow v3 after the Playwright audit (2026-12-18)

The eight blank spec examples exposed problems with reaching controls and telling the steps apart
(`docs/labelling-ux-audit.md`). These were the first fixes; the picker and structure prompts were
then revised in [Type first, then optional labels](#type-first-then-optional-labels-2026-12-18).

- **Empty field: seven roles, then the three roots**. Use roles that fit the construction first,
  then roles the learner uses, then common roles across families. A slice of the old order
  showed mostly governing words and hid even مجرور. **All roles** opens the full browse;
  **Word type** opens the three roots and exact-class search. Matching role/type spellings also
  say their kind on the option itself. Search still covers both full lists, role first on ties.
- **Show the grammar choices in Arabic only** (user). Group headings appear once, the three types
  need no English gloss, and only same-spelling role/type choices add a short «دور» or «نوع» cue.
  The menu controls and Arabic/Latin/English search are unchanged.
- **Ask both asks what's missing**. The Type step searches exact classes; a first type takes
  no role away and does not ask again for a preserved role. Both steps name the walk and its
  step, show what's left, and offer Stop asking both. Review labels can edit an earlier part
  and return to the same question, even over a covered diagram. Selecting a part with only
  one half offers a direct Add role / Add word type action.
- **Early search text goes to the next search** when another part is coming. A digit,
  Enter or Space during the gap opens the picker without taking an unseen option. Once it is
  open, its numbered picks work as shown. Undo last label is available after a pick; a type
  change that clears a role or facts says so. Ctrl/⌘+Z in an empty, untouched search can
  undo the last label; editing a query keeps native text undo.
- **Split stays in the viewport while the diagram pans** (the same floating placement as the
  other cards). On a phone, entering Group after finishing a bracket brings its adjacent
  words back under the app bar; it doesn't pick any for you. The key hints distinguish a
  range (`v`) from individual picks (`Space`).
- **Part labels and structure are separate**: after the parts, the card counts unnamed
  groups and open roles/slots and offers buttons for the next actions. Complete still only
  reports structural completion. The relation count is for explicit links in the current
  reading, not links mentioned in generated text.
- **Group and reading follow-ups**: browse all constructions even if the member roles don't
  appear to fit, or review those roles without ungrouping. The branch marker opens the
  Alternatives section. A manually implied word can go Before or After its anchor (After
  remains the default); the cursor selects the word just added.

## Type first, then optional labels (2026-12-18)

- **Start with اسم / فعل / حرف** (user), replacing Ask both and the role-first entry. A basic
  type orients the learner and narrows the next list. **Leave out** is still an explicit
  choice on a blank part; **Split** stays beside it when the part can split.
- **One search next: الإعراب and الصرف.** A precise type replaces the basic one and opens
  roles; picking a role opens precise types. **Skip** moves on from either question without
  changing what's already recorded, and also works from the mixed menu (basic type alone).
  A type refinement stays in the chosen family and keeps a compatible role. **Back** changes
  the question, not the document; undo reverses the actual pick.
- **Keep the shortlists and Arabic-only choices**; Browse all and Arabic/English/Latin-keyboard
  search still reach the full role list and the types in the chosen family. Same-spelling
  results get one short kind cue. Review returns to the same question and query. Word forms
  remains a separate tool.
- **One panel and one step transition**, not staggered chips or a second walking mode. The
  next part still opens after the existing 180 ms interval (no intentional delay with
  reduced motion). A key arrives early only to reveal the picker, not to pick an unseen
  type or fire a diagram shortcut. Touch keeps one non-modal sheet and 44 px targets.
- **Grouping is learner-initiated** (user). Remove the count-and-action strip and its
  grouping nudges; keep the Group tool, range and individual picking, and the clickable
  sentence bracket. Progress and Complete still mean what they did before.

## Sentence editor visual hierarchy (2026-12-18)

- **Keep the gold workspace** (user). The editor uses the original dotted Gold-400 backdrop;
  keep its visual identity while quieting the chrome.
- **One editor bar on wide screens** (user). Keep sentence navigation, Split, Group, Undo/Redo,
  Library and Settings visible. Put less-used diagram and study actions, Vocab and help in More.
  Basic and detailed types belong to the word's picker, not a duplicate switch in the bar. The
  shorter visual count keeps the Contents button readable near 640 px; its accessible name still
  describes the place in full. On phones, keep the top bar, bottom tools and ⋯ in their places.
- **Group by purpose.** Sentence counts, progress and save status read together. The diagram is
  the main layer. **Generated text is off by default** (user), so the editor opens on the work.
  Turn it on in Settings (⋯ → Settings on a phone); the browser remembers it at
  `tarkeeb.generated-text`. The reading panel appears once it has content; exports are unchanged.
- **Lead with the Arabic word.** The label header uses one right-to-left line when it fits, with a
  smaller current-label caption, outlined controls and the existing focus cues and 44 px targets.
  The visual pass changes neither the label flow nor what counts as Complete.

## Gold & Graphite editor (2026-12-18)

- **Apply direction A** (user; [colour audit](editor-colour-audit.md)). Keep dotted Gold-400
  and paper. Give word types square graphite tags, constructions bracket edges and relations
  dashed graphite lines so none of them reads as a grammatical case. Keep the case colours,
  including inherited case and the neutral gold role. Export those same distinctions to SVG.
- **State follows the mark, not a repaint.** Brackets mark the cursor, giving way to the
  outline when it has visible keyboard focus so there is only one cue. A tick marks a group
  member; a hollow endpoint marks a pending relation. The menu's field outline, Enter underline
  and recorded tick answer three different questions. Pressed tools and active reading tabs get
  an underline; filled Next no longer has a permanent focus-like ring.
- **Fit diagram labels to the font.** Keep the Arabic type size, give the ink room inside the
  box in the editor and SVG, and stagger relation captions by measured width so none hides another.
- **Complete describes structure; Saved describes persistence.** Distinct icons accompany the
  text. A failed save uses a dedicated warm alert and a retry, never a grammatical case colour
  or a verdict on the analysis. These diagram and status colours are editor-only.

## Shared page headers (2026-12-18)

- **Match the editor's paper header, not its tools** (user request; council agreed in one pass).
  A single surface and 16 px viewport gutters align navigation across the site without bringing
  back the editor's second bar. The user chose screen-edge alignment over a centred frame so the
  controls sit at the ends even on wide screens. Library keeps its destinations and account;
  browse pages keep Back, their heading and only their own search or tabs. The 320 px layouts keep named
  destinations and 44 px targets. Navigation state, the phone editing tools, gold workspace
  and case colours stay as they were.

## Worktrees with herdr (user, 2026-12-17)

- **`scripts/worktree-new.sh` and `scripts/worktree-remove.sh` replace workmux**; `.workmux.yaml`
  is gone. *Was: `workmux add` / `workmux remove`, one tmux window per worktree (2026-11-25).* Why:
  the user works in herdr; workmux needs a running tmux and could not make a worktree from a
  herdr terminal.
- **`devenv.nix` no longer brings workmux, tmux or Claude Code** (user): they are the machine's.
- **`flake.nix` drops the `llm-agents` input and Numtide's cache; `.claude/settings.json` (the
  workmux status hooks, 7a059d3 on master) is deleted** (user, 2026-12-17). Both served workmux
  only. `flake.lock` loses llm-agents' inputs; nixpkgs and devenv keep their revisions.
- **The setup script starts Postgres** in the main checkout when it is down (`devenv up postgres`,
  herdr terminal `tk-postgres`), and now fails loudly if it still cannot reach it. *Was: it
  printed a note and left the worktree without databases*, which is how the Latin-search agent
  ended up unable to run the API tests or e2e. Why: an agent in a branch must be able to test its
  own work on its own database.
- Tried once end to end (a throwaway worktree: created, API tests run on its own database,
  removed, databases dropped), and used to remove `latin-search`.
- **Skills live in `skills/` at the root** (user, 2026-12-17; was `.claude/skills/`):
  `.claude/skills` links to it for Claude Code, `.pi/settings.json` loads it for pi.

## Reading aids in the diagram (proposal, branch `ux-enhancements`, 2026-12-20)

Changes to make the diagram easier to read, for the author to review. The second round follows
how students mark up a sentence by hand.

- **Bracket ends.** Each bracket line ends in a short upturned cap at both ends (⎣ … ⎦), so where
  a group starts and stops is plain at a glance. In the export too.
- **Colour by construction, on by default** (replaces the first version's soft boxes, which the
  user found no easier to read). Each group has one colour, worn by its bracket line, its type
  label and its parts; a group's role chip wears the colour of the group it is a part of. So كان,
  اسم كان and the خبر كان chip share one colour while each keeps its own bracket, and the clause
  inside the خبر stands out in another (`render/studyView.ts`, `--group-1…6`). Two groups that
  overlap (one inside the other, or under the same words) never share a colour, so an unrelated
  pair cannot look related; past six, the least used colour is reused. This replaces the case
  colours in that view, as a learner's hand-coloured sheet does. Settings → Colour by construction
  turns it off and brings the case colours back.
- **One label per word, on by default.** The study view drops the class row: a word shows its most
  specific label (its role, or its type while it has none: حرف استئناف, not حرف and then حرف
  استئناف), with a small bracket right under it. Groups keep both labels: what the group is
  (جملة اسمية، مركب إضافي) and what it is in the larger one (خبر كان، مفعول به). Modelled on
  students' hand tarkīb of Qiṣaṣ an-Nabiyyīn. The full analysis is one switch away (Settings → One
  label per word), and the test setup pins it, so the existing suites still describe it. The
  export still draws the full analysis.
- **A shortlist that reads the neighbours.** The label shortlist used to start with the same five
  roles for every اسم (فاعل، مبتدأ، خبر، مفعول به، مجرور). Now `editor/label/contextRoles.ts` ranks
  first what the words around it suggest: مجرور after a حرف جر, مشار إليه after هذا, فاعل then
  مفعول به after a verb, تأكيد for a repeated word, صفة / موصوف for two nouns alike in
  definiteness, مضاف / مضاف إليه for an indefinite noun before a definite one, مفعول مطلق for جدًّا,
  حرف جر / استئناف / عطف / نفي… for particles by form; then the اسم and خبر of a كان or إنّ a few
  parts back (none past an ordinary verb, none right after a حرف جر); مبتدأ for a sentence's first
  noun. Roles a sentence has once are not offered again once given. A suggestion only: nothing
  is set without the learner, every role stays one search away.
- **Transliteration, off by default.** Settings → Transliteration adds a Latin line under the
  diagram's labels and the label picker's choices (مبتدأ / mubtadaʾ). Off by default because the
  editor is Arabic-first (the picker tests assert Arabic-only choices). Readings come from a hand
  dictionary (`render/translit.ts`), because labels are unvowelled; a test fails when a registry
  label uses a word it lacks, and an unknown word shows no reading. With it on, the diagram uses a
  taller geometry (`render/translitLayout.ts`); core layout is unchanged.
- **Hover to trace.** A mouse over a word or group label fades everything not on its chain (itself
  and what is inside it, its partners in a group smaller than the sentence, the groups above).
  Not on touch, during a drag, in the overview or while a label popover is open.

## For review, first thing (2026-12-17)

Everything below was decided or left open by the assistant in one long session, without the
user seeing it first. Reviewed by the user the same day: each item now says **Confirmed**,
**Done** or what changed.

**Choices made without asking**
1. **حرف تحقيق is shown as حرف التوقع** (role and class). The book names قد so (p. 139) and lists
   تحقيق as one of its uses. **Confirmed (user).**
2. **«صفة أولى», not «صفة أول»**: an ordinal now takes a feminine form after a feminine role label.
   **Confirmed (user).**
3. **العوامل is the first role family in menus**, though it is the book's last chapter. With the
   book's order, a verb's first suggestion became معطوف عليه (التوابع came first) and Enter took
   it; the e2e benchmark caught this. **Confirmed (user).**
4. **فعل sits in العوامل; متعلق moved to أجزاء المركبات; جملة الطلب and جواب الطلب to الأساليب.** The
   book's chapters have no place for them, so these are judgement calls. **Confirmed (user)**:
   فعل governs its فاعل and مفعول (beside فعل ناقص); a متعلق has no case of its own (beside مضاف،
   حرف جر); the طلب pair are clauses, kin to شرط / جزاء.
5. **The exception group is named by its parts** («المستثنى منه والمستثنى»), with «مركب استثنائي»
   as a coined alias. The book gives it no name. **Confirmed (council, 2026-12-17)**: a
   description in the book's own terms, like its neighbours ذو الحال وحاله and المفسَّر والتفسير,
   not an invented term shown as the book's; «جملة / أسلوب الاستثناء» name a clause or the whole
   topic. Revisit if a book names the group, or the label is seen to clip on a phone (not tested).
   The council (`oracle`, `reviewer`, both on `openai/gpt-6.3-astra`: the Claude runs failed with
   "claude-opus-5-5:high not found") also agreed with every placement in #4; one pass, no dispute.
6. **Lexical groups renamed to the book's headings**: الأفعال الناقصة (كان وأخواتها), الحروف
   المشبهة بالفعل (إن وأخواتها), أفعال المدح والذم, أفعال التعجب, أفعال المقاربة والرجاء والشروع.
   **Confirmed (user).**
7. **A خبر that is a praise or blame clause is not asked for a رابط** (it fired on نعم الرجل زيد).
   **Confirmed (user).**
8. **Two quoted lines of other books are now gaps**, not matches: Darwish's «ممنوع من الصرف» and
   al-Naḥw al-Taṭbīqī's «اسم مجرور». **Confirmed (user)**: it follows from one book's view.
9. **An older What's new entry was reworded** (2026-11-30-3): its quoted iʿrāb sentence was one
   unbreakable 72-character line that made the page wider than a phone. That failure was already
   there before this session (checked at 83ae099); the fix is here. **Confirmed (user).**
10. **The What's new entry for this work is dated 2026-12-17**; change the id and date if it
    deploys on another day. **Confirmed (user)**; re-date it at the merge if the day differs.
11. **`flake.nix` still has the `llm-agents` input and Numtide's cache**, now unused. **Done
    (user): removed**, see "Worktrees with herdr".
12. **`master` has a commit this branch lacks** (7a059d3, "Claude: workmux status hooks for this
    project only", `.claude/settings.json`). **Done (user): master merged in and the file
    deleted.**

**Latin-keyboard search** (merged from `latin-search`; design in `docs/latin-search.md`, the
agent's own report in `docs/latin-search-REPORT.md`, which can be deleted once read)
13. **3 and 7 type once a query has begun; in an empty field every digit still picks.** This
    changes "1–9 are never typed" (`docs/HANDOFF-labelling-flow.md` §3c). A query cannot open
    with 3 or 7: use `e` or `H`. **Confirmed (user)**; §3c now says so.
14. **Latin text is stored as typed** in the implied-word field and in the "Add it to my terms"
    prefill. Converting it would store something the learner did not type. **Confirmed (user).**
15. The agent's other rules (a reading must earn its tier; a word-final `a` is read both ways;
    case is strict; an automaton, not a regex) are in `docs/latin-search.md`.
    *Changed (user's report, 2026-12-17):* case is strict except in the close tier, where a
    lowercase `d z s t h` also finds ض ظ ص ط ح. Why: `mawsoof` did not find موصوف (its id is
    `role/manut`, its gloss English, and `s` was only س); the right case still ranks first.
    *And (2026-12-17):* a word-final `a` may be a ة (`Sifa` → صفة, the role; `jumla` → جملة,
    now exact). Why: the label menu showed only the word type صفة for `Sifa`, the role (id
    `role/naat`) being reachable by no Latin spelling but `Sfh`.
16. The agent printed `.env` into its own session output, which showed `OR_API_KEY`. Nothing was
    committed. **The user rotates the key** (owner's task, 2026-12-17).

**Not verified**
17. The Arabic of the 43 Tasheel sentences was typed from page images and is not proofread.
18. About 75 of the book's 169 pages were read as images; the term table covers what was seen.
19. The Latin search on a real phone keyboard (autocapitalize off is set, not observed).

**Not done**
20. ~~The ṣarf labelling flow (three ideas, council, build): paused by the user.~~ **Done
    (user, 2026-12-17)**: "Labelling flow v3" above.
21. The audit items listed under "Not done yet" in the Tasheel section above.

## Android and iOS (2026-12-18)

- Use Capacitor 9 and OkHttp 5 to reuse the web editor and keep session cookies out of JavaScript.
  [Mobile app guide and rationale](mobile-app.md).
- 2026-12-19: Run mobile builds and tests on demand to avoid using native runners on every change.
  Web and API deployments still run on pushes to `master`.

## Major versions at init (2026-11-20)

Node 24 · npm 11 · TypeScript 7 · React 19 · React Router 8 · Vite 8 · @vitejs/plugin-react 6 ·
Vitest 5 · TanStack Query 5 · Zustand 5 · Immer 11 · zundo 2 · Zod 4 · nanoid 6 · Hono 4 ·
@hono/node-server 2 · drizzle-orm 0.45 · drizzle-kit 0.31 · postgres.js 4 · Biome 2 ·
Playwright 1.64 (pinned to nixpkgs) · lucide-react 1 · @floating-ui/react 0.27 · jsdom 31 · Testing Library React 16 · Fontsource 5 · PostgreSQL 17.
