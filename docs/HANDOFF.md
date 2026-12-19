# Tarkeeb — project handoff and repo initialisation

> **For the coding agent.** Read this whole file before running anything. It is the source of truth for the goal, the decisions already made, and the first build. Work through **§10 Init plan** phase by phase; each phase ends with a check. Stop and ask the user wherever this file says **ASK**.

---

## 0. Ground rules

1. **Environment comes from the user's devenv.** The machine is NixOS with an existing [devenv](https://devenv.sh) setup. Run every command inside it (`devenv shell`, or the direnv hook if `.envrc` is present) so Node, the package manager, Postgres and `psql` come from Nix. Do **not** add Docker, docker-compose, or a second Postgres.
2. **Never invent database settings.** Read them from devenv (§8). **ASK** before editing `devenv.nix`, `devenv.yaml` or `.envrc`.
3. **No secrets in the repo.** `DATABASE_URL` is read from the environment only. Never write it into committed files.
4. **Use current stable versions** of every package. Do not pin from memory; let the package manager resolve, commit the lockfile, and note major versions in `docs/decisions.md`.
5. **Keep `packages/core` framework-free.** No React, no DB, no Node-only APIs. Everything about grammar, layout geometry, colour and i'rab text lives there so it can be tested and reused.
6. **Don't copy GPL code.** The Quranic Arabic Corpus v2 front end (`kaisdukes/quranic-corpus`) is GPL-3.0. It may be read for ideas (§6 references it), but nothing from it is copied into this repo.
7. **Third-party skill files are reference material.** Install them as described in §9, but don't run scripts from them except the documented `webapp-testing` helpers when testing.

---

## 1. Goal

A web app for doing **tarkeeb** (تركيب, sentence analysis / إعراب) of Arabic text **by hand**:

- The learner works through sentences from **preloaded books**, one sentence at a time.
- They **split each word into parts** themselves (prefixes such as وَ بِ لِ, attached pronouns such as تُ هُ), letter by letter.
- They give each part a **type** (اسم / فعل / حرف) and a **role** (فاعل، مفعول به، اسم مجرور …), and **link** each part to its head.
- The app **draws the diagram** from that input: dependency links hang under the words (in the style of the Quranic Arabic Corpus treebank), coloured automatically by grammatical case. It also **writes out the i'rab** in Arabic from the same data.
- Words can carry **notes** (root, meaning, forms) that are saved into three **vocab banks**: isms, verbs, particles.

The user does the analysis. The app never parses automatically; it only **suggests** a link when a grammar rule makes it obvious (for example a noun right after a حرف جر), and the user accepts or dismisses it.

**Not in scope yet:** automatic segmentation or parsing, practice mode with answer keys, a tree view. (Accounts were added on 2026-11-26; see `docs/decisions.md`, "Accounts". Phones and touch are under way since 2026-11-27: `docs/mobile-plan.md`.)

---

## 2. Decisions

### 2a. Decided by the user / in the design

| Area | Decision |
|---|---|
| Frontend | React + TypeScript |
| Database | PostgreSQL through **Drizzle ORM**, migrations with **drizzle-kit** |
| Environment | Existing NixOS **devenv** provides Postgres and the toolchain |
| Content | Preloaded books; the user analyses one sentence at a time and moves between sentences with arrows at the top |
| Word splitting | **Manual, letter by letter**, by drag-selecting letters (no automatic segmentation) |
| Layout | Sentence card at the centre that **grows downward** as layers are added; wide screens use one editor bar for sentence navigation, core tools and More |
| Labelling | Type (اسم / فعل / حرف), role, links between parts, hidden words, phrases |
| Colour | Gold workspace and paper page headers with graphite control edges. **Gold & Graphite** in the editor: graphite types and structure, roles and case marks coloured by grammatical position (text ≥ 7:1, outlines ≥ 3:1). Other page bodies keep Gold & Parchment. |
| Notes → vocab | Three separate banks. **Ism**: singular, sound plural and/or broken plural (either, both, several), English, root. **Verb**: past, present/future, source noun (مصدر), form (one of the six simple patterns, or a complex form II–X), English, root. **Particle**: the particle (a word or a single letter) and its meaning |
| Design rules | Follow the `owl-listener/designer-skills` guidance (installed in §9) |

### 2b. Decided in the planning conversation

| Area | Decision | Why |
|---|---|---|
| Graph model | Parts (segments) are nodes; phrases are nodes; hidden words are nodes; **edges point dependent → head**, one head per node | Same shape as the Quranic Arabic Corpus treebank, which matches traditional i'rab |
| IDs | String IDs (nanoid), never array indexes | Indexes shift whenever a word is split or a hidden word is inserted |
| Tagsets | JSON config files, not TypeScript enums | Lets us ship smaller beginner tagsets later without code changes |
| Rendering | **Custom SVG**, not React Flow or a graph library | Words have a fixed right-to-left order; generic node editors fight that |
| Source of truth | The analysis graph as JSON (validated with Zod) | Exports (SVG, CoNLL-U) are derived; CoNLL-U cannot hold phrase nodes, so it is lossy |
| Undo / redo | Zustand + Immer + zundo | Every edit is a pure graph transform; history is free |

### 2c. Defaults chosen for this handoff (change them if you disagree)

| Area | Default | Note |
|---|---|---|
| Repo shape | pnpm workspace: `apps/web`, `apps/api`, `packages/core`, `packages/db` | Shared Zod schemas between client and server. If devenv provides npm or bun instead of pnpm, use that and keep the same layout |
| Web | Vite SPA, React Router (library mode), TanStack Query | |
| API | Hono on Node (`@hono/node-server`), validated with `@hono/zod-validator` | Thin REST over Drizzle |
| DB driver | `postgres` (postgres.js) with `drizzle-orm/postgres-js` | |
| Storage of analyses | One `analyses` row per sentence with the graph in **JSONB**; vocab in normal tables | Edits are per-sentence and atomic; the JSON maps 1:1 to the Zod schema |
| Styling | CSS custom properties from the tokens (§7) + CSS Modules | No Tailwind; tokens are the only source of values |
| Fonts | Self-hosted via `@fontsource/amiri` and `@fontsource/inter` | Amiri ships a real bold; never fake-bold Arabic |
| Tests | Vitest (core, components), Playwright (end-to-end) | |
| Lint / format | Biome | |
| Users | ~~Single local user, no auth~~ Accounts (2026-11-26) | Username + password; each learner's own work. See decisions.md, "Accounts" |

Record any change to these in `docs/decisions.md` with one line of reasoning.

---

## 3. Product structure

Design canvas (private to the user; if you cannot open it, this section is the spec): https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4 — Editor page frames 1–8, plus "Colour and state key" and "Design tokens".

### 3a. Routes

| Route | Screen |
|---|---|
| `/` | The Library: Continue, books, vocab bank, account menu (Book flow page of the canvas; *was a redirect to the first unfinished sentence, changed 2026-11-27*) |
| `/books/:bookSlug/:position` | Editor for one sentence (`position` runs through the whole book) |
| `/vocab/isms`, `/vocab/verbs`, `/vocab/particles` | Vocab bank, one tab each |
| `/terms` | My terms: the learner's own roles, constructions and word classes |
| `/whats-new` | What's new: each deploy learners would notice, newest first (`whats-new/deploys.ts`); linked from the Library, with a dot until this browser has seen the newest (*added 2026-11-27*) |
| `/grammar`, `/grammar/overview`, `/grammar/<construction id>`, `/grammar/focus/<term id>[?can=<term id>]` | The Grammar map: the registry as an interactive graph (`grammar/`, React Flow on core `grammar-graph`); **public**, no sign-in. Families and word classes open in place, a construction opens its own view, Download SVG gives the original drawing of the whole view; the key shows from the start and a Full screen button sits with the zoom controls; linked from the Library (*added 2026-11-27*). A search card on the canvas finds any role, construction, category or word class; picking one opens its focus view (what uses it, what can fill it) and asks "Can X be a Y?" (`docs/HANDOFF-grammar-search.md`, *added 2026-11-29*) |

The Library, editor, Vocab, My terms, Grammar map and What's new share a full-width paper header
and a thin bottom rule (`apps/web/src/ui/PageHeader.module.css`). The wide row runs between
16 px viewport gutters even where the content below is centred. The row is at least 56 px and
its controls at least 44 px. Pages keep
their own navigation: the Library has links and account, and leaf pages put Back next to the
title, with search or route tabs only where needed. Compact browse pages can use an accessory row;
the editor keeps its sticky phone bar and separate tools.

### 3b. Editor

**Top bar** (wide screens; phones use the app bar and action bar in [the mobile handoff](HANDOFF-mobile.md#3a-the-editor-top-to-bottom-frame-a-zones-in-artboard-mobmap)):

- **One paper row:** previous · place / n/m ▾ · next, then Split, Group, Undo, Redo and More, with Library and Settings at the end. The place opens Contents: Contents | Books, chapters › sections › sentence squares. The squares, tabs and book list each take one Tab stop; arrows or h j k l move, Enter opens, Esc returns focus to the title. When the sentence is complete, Next fills with ink and takes focus; `[` and `]` go to the previous and next sentences.
- **More** groups less-used actions into Build the diagram (Relate, Add an implied word, Erase), Study the words (Edit role, Notes and Inspector when applicable; Word forms), and Workspace (Vocab banks, How Tarkeeb works). Waiting tools are marked; Cancel tool puts one down. The flyout keeps focus inside until closed, then returns it to More. The word's picker handles type changes; all keys come from `apps/web/src/editor/keymap.ts`.

**Sentence card** (paper surface, centred, max 1056px). It grows downward, and each layer appears only once it has content:

1. Words (right-to-left tiles). Dashed outline = not analysed yet.
2. Square graphite type tags.
3. Round role chips, coloured by case.
4. Relations (dashed graphite arcs and labels above the words).
5. Phrase brackets (شبه جملة …): case-coloured lines, with graphite-edged construction names.
6. **Generated text**, off by default: one line per part in the i'rab, coloured dot per case, Arabic at 24/40.

Small uppercase row labels on the left (Words, Type, Role, Links, Phrases) name each layer. The card header keeps "Sentence n", counts, labelling progress and save status together, apart from the reading, relations and export controls. A light divider leads into the diagram. **Settings → Generated text** shows the reading panel once a line exists (I'rab, Tarkib or Sarf). This browser preference does not change text export.

**Popovers** (anchored under the word, caret pointing at it):

- **Split:** the selected word laid out as one key per letter (a base letter plus its harakat; use `Intl.Segmenter` with `granularity: 'grapheme'`). Drag across keys, or Shift+←/→, to select a run; Enter makes it a part; repeat until every letter belongs to a part. "Undo cut" merges the last two parts. A preview shows the resulting parts. The only filled button is **Make part**. Tab stays inside it; Esc closes it and focus goes back to the cursor.
- **Role:** *superseded by the label popover* (`docs/HANDOFF-labelling-flow.md` §3–§4): a search-first menu (the field has focus; ↑ ↓ move the highlight, Enter or 1–9 pick, Backspace steps back to the type, Esc closes).

**Suggestions:** *superseded by the tarkīb spec*: the only suggestions are مقدم / مؤخر from word order, shown in the inspector, behind the Settings switch (off by default). (The v1 rule, a dashed "suggested · Enter" link from a `harf_jarr` to the next `ism_majrur`, is gone.)

**Relate** (was the Connect tool): `a` on a node (or More → Relate) marks the source; move the cursor to the target and press Enter or `a` (or click it): the relation menu opens, the role's expected relation first.

**Notes card:** opens **below** the sentence card for the selected part (`m`, or More → Notes). Its fields follow the part's type (§5d). The one filled button is **Save to vocab bank**. Tiles of parts already in a bank show a small ink dot (top-left). In it (and in the inspector card), Esc leaves a field, then closes the card, and focus goes back to what opened it; no editor shortcut fires while focus is inside.

**Keyboard and focus** (labelling flow v2, `docs/HANDOFF-labelling-flow.md` §3c and §3g): the diagram is one Tab stop and its focused node is the cursor; every key is in one table (`apps/web/src/editor/keymap.ts`), which also feeds `aria-keyshortcuts`, the `<Kbd>` hints, the `?` key sheet and the Info modal. Keys match the physical key (`e.code`), so an Arabic layout works. No single key fires while typing in a field, behind a modal, or inside a popover, menu or card (only Ctrl/⌘ undo and redo reach through). Every menu, popover and modal gives focus back to its opener when it closes.

### 3c. Vocab bank

- **Top bar:** "Back to sentence n", centred title, search (word, root or English), Export. The search has focus when the page opens; `/` comes back to it from anywhere; Esc clears it, a second Esc leaves it for the list; ↓ goes to the first entry, ↑ ↓ (j k) move along the entries, Enter opens one; Esc in the entry's panel leaves a field, then closes it, and focus goes back to its row. My terms (`/terms`) follows the same rules.
- **Tabs (pills):** أسماء Isms · أفعال Verbs · حروف Particles, each with a count badge.
- **Isms and Verbs:** a table on the left, a detail panel on the right. The verb detail shows past / present / masdar as three large tiles, then form, root, English, and "Seen in" (links back to the sentence, with the word underlined).
- **Particles:** a grid of cards (large particle, meaning, "Seen in n sentences"), plus a dashed "Add particle" card. The detail panel has just two fields: particle and meaning.
- **Dashed outline** = empty / add, everywhere.

---

## 4. Repo layout

```
tarkeeb/
├─ CLAUDE.md                     # short: what this is, commands, rules, pointers (Phase 2)
├─ docs/
│  ├─ HANDOFF.md                 # this file
│  └─ decisions.md               # running decision log
├─ .claude/
│  └─ skills/                    # project-local skills (§9)
├─ apps/
│  ├─ web/                       # Vite + React + TS
│  │  └─ src/
│  │     ├─ app/                 # router, providers, shell
│  │     ├─ editor/              # toolbar, sentence card, popovers, notes card
│  │     ├─ render/              # SVG pieces that draw core's layout output
│  │     ├─ vocab/               # bank pages
│  │     ├─ ui/                  # Button, Chip, Tile, Popover, Kbd, Tabs, Field …
│  │     └─ styles/tokens.css    # §7, the only place values live
│  └─ api/                       # Hono
│     └─ src/routes/             # books, sentences, analyses, vocab
├─ packages/
│  ├─ core/                      # framework-free domain logic
│  │  ├─ src/schema/             # Zod: Analysis, Word, Segment, Phrase, Edge, vocab entries
│  │  ├─ src/tagsets/            # pos.json, relations.json, phrases.json, roles.json
│  │  ├─ src/graph/              # split, label, link, erase, validate (pure functions)
│  │  ├─ src/layout/             # graph → geometry (positions, arcs, labels)
│  │  ├─ src/colour/             # case → token, follower inheritance, contrast()
│  │  ├─ src/irab/               # templates + generator
│  │  ├─ src/export/             # json, svg, conllu
│  │  └─ test/fixtures/          # golden fixture (§11)
│  └─ db/
│     ├─ drizzle.config.ts
│     ├─ src/schema.ts
│     ├─ src/client.ts
│     ├─ src/seed.ts
│     └─ migrations/
├─ data/books/practice-sentences.json
├─ pnpm-workspace.yaml
├─ tsconfig.base.json
└─ biome.json
```

---

## 5. Domain model (`packages/core`)

### 5a. Glossary

| Term | Meaning here |
|---|---|
| Word | Whitespace-separated token of the sentence text, as printed |
| Part / segment | A user-made piece of a word (e.g. ذَهَبْ + تُ). The concatenation of a word's parts must equal the word |
| Type | اسم `ism` · فعل `fil` · حرف `harf` |
| Role | What the part does (فاعل, مفعول به …). Each role has a **case** or is a **follower** |
| Case | `raf` رفع · `nasb` نصب · `jarr` جر · `jazm` جزم · `none` (no case of its own) |
| Follower (تابع) | نعت، بدل، معطوف، توكيد: takes the case **and colour** of its head |
| Edge / link | Dependent → head, with a relation tag |
| Phrase | A contiguous run of parts that links on as one unit (e.g. PP شبه جملة) |
| Hidden word | An implied word (e.g. ضمير مستتر هُوَ), shown in brackets, with no letters in the text |
| متعلق | The relation from a شبه جملة (PP) to the verb or noun it attaches to (relation `link`) |

### 5b. Types (sketch; implement as Zod schemas and infer the types)

```ts
type Id = string;
type WordType = 'ism' | 'fil' | 'harf';
type Case = 'raf' | 'nasb' | 'jarr' | 'jazm' | 'none';

interface Segment { id: Id; text: string; type?: WordType; pos?: string; role?: string }
interface Word    { id: Id; kind: 'token' | 'hidden'; text: string; segments: Segment[] }
interface Phrase  { id: Id; tag: 'S' | 'NS' | 'VS' | 'CS' | 'PP' | 'SC'; from: Id; to: Id } // segment ids, contiguous
interface Edge    { id: Id; dep: Id; head: Id; relation: string; status: 'confirmed' | 'suggested' }
interface Analysis {
  schemaVersion: 1;
  sentence: string;                 // canonical, fully vocalised
  words: Word[];                    // reading order (right to left on screen)
  phrases: Phrase[];
  edges: Edge[];
  notes: Record<Id, { bank: 'ism' | 'fil' | 'harf'; entryId: Id }>; // segment id → vocab entry
}
```

**Invariants** (implement in `graph/validate.ts`; violations show as inline warnings, not blocking errors):

- Each word's segments concatenate exactly to the word's text.
- Every node (segment, phrase, hidden word) has at most one head; there are no cycles.
- Edges reference existing nodes; phrase spans are contiguous and don't partially overlap.
- A sentence is **complete** when every segment has a type and role, and every node except the root of each independent clause has a head. Usually there is one root; clauses joined by a resumption particle can each have their own.

### 5c. Tagsets (`src/tagsets/*.json`)

- **POS** (`pos.json`): the Quranic Arabic Corpus tagset. Nominals: N, PN, ADJ, IMPN, PRON, DEM, REL, T, LOC. Verb: V. Particles: P, EMPH, IMPV, PRP, CONJ, SUB, ACC, AMD, ANS, AVR, CAUS, CERT, CIRC, COM, COND, EQ, EXH, EXL, EXP, FUT, INC, INT, INTG, NEG, PREV, PRO, REM, RES, RET, RSLT, SUP, SUR, VOC, INL. Keep the Arabic name with each (source: corpus.quran.com/documentation/tagset.jsp).
- **Phrases** (`phrases.json`): S جملة, NS جملة اسمية, VS جملة فعلية, CS جملة شرطية, PP جار ومجرور, SC تأويل مصدر.
- **Relations** (`relations.json`): the corpus's 45 dependency tags with the Arabic label drawn on the link:

```json
{"adj":"صفة","amd":"استدراك","ans":"جواب","app":"بدل","avr":"ردع","caus":"سببية","cert":"تحقيق","circ":"حال","cog":"مفعول مطلق","com":"مفعول معه","cond":"شرط","conj":"معطوف","cpnd":"مركب","emph":"توكيد","eq":"تسوية","exh":"تحضيض","exl":"تفصيل","exp":"مستثنى","fut":"استقبال","gen":"مجرور","impv":"أمر","imrs":"جواب أمر","inc":"ابتداء","int":"تفسير","intg":"استفهام","link":"متعلق","neg":"نفي","obj":"مفعول به","pass":"نائب فاعل","poss":"مضاف إليه","pred":"خبر","predx":"خبر كان","prev":"كافة","pro":"نهي","prp":"مفعول لأجله","res":"حصر","ret":"إضراب","rslt":"جواب شرط","spec":"تمييز","sub":"صلة","subj":"فاعل","subjx":"اسم كان","sup":"زائد","sur":"فجاءة","voc":"منادى"}
```

- **Roles** (`roles.json`): what appears on role chips. Each has `id`, Arabic, English, allowed types, `case` (or `"follow"`), and the default relation used by Connect. Starter set:

| Case | Roles (id → Arabic → default relation) |
|---|---|
| raf | fail فاعل → subj · naib_fail نائب فاعل → pass · mubtada مبتدأ → — (root) · khabar خبر → pred · ism_kana اسم كان → subjx · khabar_inna خبر إنّ → predx · fil_mudari_marfu فعل مضارع مرفوع → — |
| nasb | maful_bihi مفعول به → obj · hal حال → circ · tamyiz تمييز → spec · maful_mutlaq مفعول مطلق → cog · maful_lahu مفعول لأجله → prp · maful_maahu مفعول معه → com · khabar_kana خبر كان → predx · ism_inna اسم إنّ → subjx · zarf ظرف → link · fil_mudari_mansub فعل مضارع منصوب → — |
| jarr | ism_majrur اسم مجرور → gen · mudaf_ilayh مضاف إليه → poss |
| jazm | fil_mudari_majzum فعل مضارع مجزوم → — |
| none | fil_madi فعل ماضٍ · fil_amr فعل أمر · harf_jarr حرف جر · harf_atf حرف عطف · harf_nasb حرف نصب · harf_jazm حرف جزم · harf_nafy حرف نفي (extend from the POS particle list) |
| follow | naat نعت → adj · badal بدل → app · matuf معطوف → conj · tawkid توكيد → emph |

**Colour rule:** `caseOf(node)` is the role's case. For a follower, it is `caseOf(head)`, resolved through the edge. A phrase's case is `none`. A link's colour is the colour of its **dependent**. Colour is never the only signal: every chip names its role.

### 5d. Vocab entries

| Bank | Fields |
|---|---|
| Ism | singular; soundPlurals: string[]; brokenPlurals: string[] (either, both or several); english; root: string[] (3–5 letters); facts?; note? |
| Verb | past; present; masdars: string[]; english; root (3–4 letters); facts? (the verb form is `facts['attr/verb_form']`, a bāb id; unset until chosen); note? |
| Particle | particle (a word or a single letter); meaning; facts?; note? |

`facts` (since the ṣarf layer, migration 0010): the registry's `attr/…` → value pairs a word
carries, checked by core `entryFactsErrors` (`docs/HANDOFF-sarf.md` §8, decisions "Ṣarf").

**The six simple patterns** (as first written; the verb forms are now the registry's `bab/` ids in
the course's order, `patterns.yaml`, and none is suggested from the vowels):

1. نَصَرَ يَنْصُرُ (فَعَلَ يَفْعُلُ)
2. ضَرَبَ يَضْرِبُ (فَعَلَ يَفْعِلُ)
3. فَتَحَ يَفْتَحُ (فَعَلَ يَفْعَلُ)
4. سَمِعَ يَسْمَعُ (فَعِلَ يَفْعَلُ)
5. كَرُمَ يَكْرُمُ (فَعُلَ يَفْعُلُ)
6. حَسِبَ يَحْسِبُ (فَعِلَ يَفْعِلُ)

Suggest the pattern from the middle-radical vowels of past and present. Complex forms: II فَعَّلَ, III فَاعَلَ, IV أَفْعَلَ, V تَفَعَّلَ, VI تَفَاعَلَ, VII اِنْفَعَلَ, VIII اِفْتَعَلَ, IX اِفْعَلَّ, X اِسْتَفْعَلَ.

### 5e. I'rab generator

Templates live in JSON, keyed by role (+ case + sign), and are filled from the graph. v1 assumes the visible sign (الظاهرة), with a per-part override. The golden fixture (§11) fixes the expected output for the sample sentence; extend the templates by adding fixtures, not by special-casing code.

---

## 6. Diagram layout (`packages/core/src/diagram/scene.ts`)

The layout is a pure function of the current analysis view and measured text widths. Measure with
Amiri in the browser so core stays DOM-free. The editor's host is at least as wide as the scroller;
the standalone SVG is at least 960 px. Phones use the compact set in [the mobile handoff](HANDOFF-mobile.md).

- Words run right to left with a 48 px gap. Parts of one word sit 8 px apart on a shared tint.
- In standard geometry, the tile is at y16, h80; the type at y112, h34; the role at y154, h44;
  and the case bar at y208, h8. Leave room for Amiri's ink, including descenders and marks.
- Groups use bracket rows from y248, 108 px apart. A parent's drop joins below the child's last
  label. Construction labels and empty slots are 34 px high; group roles match word roles.
- Relations are arcs above the words. Their 34 px captions sit on the arc crests; colliding
  spans or captions get separate tiers. Export uses the same label boxes.

---

## 7. Design tokens (Gold & Parchment; Gold & Graphite in the editor)

Values live in `apps/web/src/styles/tokens.css`, with colours mirrored in `packages/core/src/colour/tokens.ts` (for exports and tests). Nothing else may hard-code a colour, size or spacing value. The editor scopes its control edges to `--structure-edge`, including its portalled menus and sheets. Navigation outside the editor keeps the gold defaults.

```css
:root {
  /* gold ramp */
  --gold-50:#FFF9EB; --gold-100:#FCEFCB; --gold-200:#F8E19A; --gold-300:#F1CF68; --gold-400:#E8BE45;
  --gold-500:#D4A72C; --gold-600:#B08519; --gold-700:#8A6512; --gold-800:#634810; --gold-900:#3D2C0B;
  --ink:#2A1A0B;
  --graphite-100:#EEF0EF; --graphite-500:#73787B; --graphite-800:#344046;

  /* semantic */
  --surface-workspace: var(--gold-400);   /* around the card */
  --surface-toolbar:   var(--gold-500);
  --surface-paper:     var(--gold-50);    /* sentence card, panels, popovers */
  --fill-subtle:       var(--gold-100);   /* warm hover, rows, word groups */
  --border-subtle:     var(--gold-200);
  --border-default:    var(--gold-600);   /* inputs, outlines, unlabelled dashed */
  --text-ink:          var(--ink);
  --text-muted:        var(--gold-800);
  --link-neutral:      var(--gold-800);   /* neutral case marks, other surfaces */
  --structure-text:    var(--graphite-800);
  --structure-edge:    var(--graphite-500);
  --structure-fill:    var(--graphite-100);
  --failure-text:#733400; --failure-fill:#FFEBDB; /* a real save error, not a case colour */
  --selected-ring:     var(--ink);
  --selected-glow:     rgba(42,26,11,.18); /* outside the editor */
  --toolbar-control-bg:   rgba(255,249,235,.45);
  --toolbar-control-edge: rgba(42,26,11,.45);

  /* case: text / fill / edge */
  --case-raf-text:#1A3592;  --case-raf-fill:#DDE4FA;  --case-raf-edge:#5C78D6;
  --case-nasb-text:#861B12; --case-nasb-fill:#FADCD5; --case-nasb-edge:#C2584B;
  --case-jarr-text:#5C2170; --case-jarr-fill:#EEDDF4; --case-jarr-edge:#9A5BB0;
  --case-jazm-text:#084651; --case-jazm-fill:#D3ECEF; --case-jazm-edge:#3E8A96;
  --case-none-text:#3D2C0B; --case-none-fill:#FCEFCB; --case-none-edge:#AC8218;

  /* spacing (only these) */
  --space-2xs:2px; --space-xs:4px; --space-sm:8px; --space-md:16px;
  --space-lg:24px; --space-xl:32px; --space-2xl:48px; --space-3xl:64px;

  /* radius */
  --radius-control:8px; --radius-chip:12px; --radius-panel:16px; --radius-card:20px;

  /* elevation */
  --shadow-card: 0 1px 2px rgba(42,26,11,.08), 0 8px 24px rgba(42,26,11,.14);
  --shadow-pop:  0 16px 40px rgba(42,26,11,.22), 0 2px 6px rgba(42,26,11,.10);

  /* fonts */
  --font-ui: Inter, system-ui, sans-serif;
  --font-ar: Amiri, "Noto Naskh Arabic", serif;
}
```

**Type scale** (size / line height · weight):

| Token | Spec | Use |
|---|---|---|
| text.caption | Inter 12/16 · 600, uppercase, +0.05em | Row labels, small captions |
| text.small | Inter 14/20 · 400–600 | Buttons, helper text |
| text.body | Inter 16/24 · 400 | Inputs, English values |
| text.subhead | Inter 20/28 · 600 | Section and dialog titles |
| text.title | Inter 32/40 · 600 | Page titles |
| ar.label | Amiri 16/24 | Type chips, link labels. **Arabic minimum** |
| ar.chip | Amiri 20/28 · 700 | Role chips, word-type control |
| ar.body | Amiri 24/40 | I'rab, Arabic inputs, bank rows |
| ar.heading | Amiri 32/48 · 700 | Entry titles, verb forms |
| ar.sentence | Amiri 40/56 | The sentence |
| ar.display | Amiri 56/72 · 700 | Particle cards |

**Component rules:**

- One filled (ink) primary button per view; secondary buttons are outlined in `--border-default`; tertiary actions are underlined text.
- Hit targets are at least 44px.
- Arabic content is `dir="rtl" lang="ar"`; UI chrome is LTR. Use logical properties (`margin-inline-start`, `text-align: start`).
- Contrast targets: text ≥ 7:1, outlines, chip edges, links and the focus ring ≥ 3:1 on adjacent surfaces. [`contrast.test.ts`](../packages/core/test/contrast.test.ts) checks text and non-text token pairs on paper, graphite and warm fills. Geometry and text carry meaning without colour: cursor brackets (replaced by the focus outline on keyboard focus), a pick check, a relation endpoint, Enter underline, recorded tick and separately labelled Complete and Saved.
- نصب is red and جزم is teal (not green), to keep them apart for red–green colour blindness.

---

## 8. Database (devenv + Drizzle)

### 8a. Read the environment first (Phase 0)

1. Read `devenv.nix`, `devenv.yaml`, `.envrc` and `devenv.lock` if present, and run `devenv info`. Report:
   - `services.postgres`: enabled? package/version, `port`, `listen_addresses`, `initialDatabases`, `initialScript`, extensions
   - any `env.DATABASE_URL` (or `env.PG*`)
   - `languages.javascript` / `languages.typescript`: Node version and package manager (pnpm / npm / bun)
   - `processes` / `services` that `devenv up` starts
2. **`DATABASE_URL`:**
   - If devenv defines it, use it exactly.
   - If not, derive it from `services.postgres` (database name from `initialDatabases`, host from `listen_addresses` or the socket directory in `$PGHOST`, `port`), then **ASK** the user before adding `env.DATABASE_URL = "…";` to `devenv.nix`.
   - Never commit it anywhere else.
3. Make sure Postgres is running. Start it with `devenv up` in its own terminal (or detached, if the installed devenv supports it), or **ASK** the user to start it. Check with `psql "$DATABASE_URL" -c 'select version();'`.

### 8b. Drizzle setup (`packages/db`)

- `drizzle.config.ts`: `defineConfig({ dialect: 'postgresql', schema: './src/schema.ts', out: './migrations', dbCredentials: { url: process.env.DATABASE_URL! } })`. Fail with a clear message if the variable is missing.
- `src/client.ts`: postgres.js client + `drizzle()`, also reading `process.env.DATABASE_URL`.
- Workflow: edit `schema.ts` → `drizzle-kit generate` → review the SQL → `drizzle-kit migrate`. Commit migrations. Never edit an applied migration. `drizzle-kit push` is allowed only on a throwaway local database.

### 8c. Tables

UUID primary keys (`gen_random_uuid()`), plus `created_at` / `updated_at timestamptz` on all tables.

| Table | Columns |
|---|---|
| `books` | `slug` text unique, `title`, `title_ar`, `short_title`, `author`, `source`, `license`, `sort_order`, `contents` jsonb (outline with position ranges; `docs/book-format.md`) |
| `reading_positions` | `user_id`, `book_id`, `position`, `updated_at`; PK (user, book): where each learner is in each book |
| `sentences` | `book_id` → books, `position` int, `text` (fully vocalised), `reference` text null; unique (`book_id`, `position`) |
| `analyses` | `sentence_id` → sentences **unique**, `graph` jsonb not null (Zod `Analysis`), `schema_version` int, `status` text check in (`not_started`, `in_progress`, `complete`) |
| `vocab_isms` | `singular`, `sound_plurals` text[] default '{}', `broken_plurals` text[] default '{}', `english`, `root` text[], `facts` jsonb default '{}', `note` |
| `vocab_verbs` | `past`, `present`, `masdars` text[], `english`, `root` text[], `facts` jsonb default '{}' (the verb form is `facts['attr/verb_form']`; migration 0010 replaced `form_kind`/`simple_pattern`/`complex_form`), `note` |
| `vocab_particles` | `particle`, `meaning`, `facts` jsonb default '{}', `note` |
| `vocab_occurrences` | `sentence_id` → sentences, `segment_id` text, and exactly one of `ism_id` / `verb_id` / `particle_id` (check constraint); index on each FK |

**Seed** (`src/seed.ts`, idempotent): the book `practice-sentences` ("Practice sentences") from `data/books/practice-sentences.json`, with at least the sample sentence ذَهَبْتُ مِنَ البَيْتِ إِلَى المَسْجِدِ. **ASK** which other books to preload (§12).

---

## 9. Skills (project-local, `skills/`)

> *Moved 2026-12-17* from `.claude/skills/` to `skills/` at the repository root, so every agent
> harness finds them: `.claude/skills` is a link to it, and `.pi/settings.json` loads it for pi.
> The commands below are the original install and still name the old folder.

Install at the pinned commits, keep the licences, and list everything in `.claude/skills/THIRD_PARTY.md` (source, commit, licence, which folders).

### 9a. Design skills — `Owl-Listener/designer-skills` (MIT, © 2026 MC Dean)

Install the four collections whose rules this design follows. The other five (research, strategy, ops, toolkit, prototyping) are left out to keep the skill list short; add them the same way if the user wants them.

```bash
git clone https://github.com/Owl-Listener/designer-skills /tmp/designer-skills
git -C /tmp/designer-skills checkout 9a6930cf84a822eb458624bd11c61aac5bbdf224
mkdir -p .claude/skills
for plugin in ui-design visual-critique design-systems interaction-design; do
  for dir in /tmp/designer-skills/$plugin/skills/*/; do
    name=$(basename "$dir")
    [ -e ".claude/skills/$name" ] && { echo "collision: $name"; exit 1; }
    cp -R "$dir" ".claude/skills/$name"
  done
done
cp /tmp/designer-skills/LICENSE .claude/skills/LICENSE.designer-skills
```

That is 19 + 7 + 11 + 22 = 59 skills. The ones this design leaned on most: `color-system`, `critique-color`, `accessibility-audit`, `localization-design`, `theming-system`, `design-token`, `layout-grid`, `spacing-system`, `typography-scale`, `visual-hierarchy`, `readable-measure`, `von-restorff-effect`, `law-of-proximity`, `critique-information-density`.

### 9b. Anthropic skills — `anthropics/skills` (Apache-2.0, licence file inside each folder)

```bash
git clone https://github.com/anthropics/skills /tmp/anthropic-skills
git -C /tmp/anthropic-skills checkout e4bb5d960d87126ff3b3a8af1a104b7db67560ba
cp -R /tmp/anthropic-skills/skills/frontend-design .claude/skills/
cp -R /tmp/anthropic-skills/skills/webapp-testing  .claude/skills/
```

- `frontend-design`: craft guidance for building the UI.
- `webapp-testing`: Playwright-based checks of the running app (screenshots, console logs).

### 9c. Project skills to write (Phase 2)

Write these from this file. Each is a `SKILL.md` with frontmatter `name` and a `description` that says when to use it, under ~150 lines, linking back to `docs/HANDOFF.md` for depth.

| Skill | Use when | Contents |
|---|---|---|
| `tarkeeb-domain` | Touching the grammar model, tagsets, roles, colour rule, suggestions, i'rab text | §5 glossary, types, invariants, tagset files, colour rule, suggestion rules, golden-fixture location and the rule "extend templates via fixtures" |
| `tarkeeb-ui` | Building or changing any screen or component | §3 structure, §6 geometry, §7 tokens and component rules, RTL rules, contrast targets, "one primary action per view" |
| `tarkeeb-db` | Changing schema, migrations, seeds or the DB connection | §8: where `DATABASE_URL` comes from (devenv), ASK before touching `devenv.nix`, generate → review → migrate, never edit applied migrations, seed is idempotent |

---

## 10. Init plan

Do the phases in order. Commit at the end of each phase with a clear message.

### Phase 0 — Read and confirm

- Do §8a and post a short report: Postgres version, how `DATABASE_URL` is provided, Node version, package manager.
- **ASK** if `DATABASE_URL` is missing or Postgres isn't running. Don't continue past Phase 1 without a working database URL.

### Phase 1 — Scaffold

- `git init` (if needed). Create the workspace (§4), `tsconfig.base.json` (strict) and `biome.json`.
- `apps/web`: Vite React-TS template.
- `apps/api`, `packages/core`, `packages/db`: TS packages with build and test scripts.
- Install, at latest stable:
  - **web:** react, react-dom, react-router, @tanstack/react-query, zustand, immer, zundo, zod, nanoid, @fontsource/amiri, @fontsource/inter. Dev: vite, @vitejs/plugin-react, typescript, vitest, @testing-library/react, jsdom, @playwright/test
  - **api:** hono, @hono/node-server, @hono/zod-validator, zod. Dev: tsx, typescript
  - **db:** drizzle-orm, postgres. Dev: drizzle-kit, tsx
  - **core:** zod, nanoid. Dev: vitest
  - **root:** @biomejs/biome, typescript
- Root scripts: `dev` (web + api), `build`, `test`, `lint`, `db:generate`, `db:migrate`, `db:seed`, `db:studio`.
- **Check:** `build`, `lint` and `test` pass; the web dev server shows a placeholder page in Amiri and Inter.

### Phase 2 — Skills and docs

- Install skills (§9a, §9b) and write the project skills (§9c).
- Write `CLAUDE.md` (≤ 60 lines: what the app is, commands, the §0 rules, where things live, which skill to load for what).
- Write `docs/decisions.md` from §2, and copy this file to `docs/HANDOFF.md`.
- **Check:** 61 third-party skill folders plus 3 project skills under `.claude/skills/`, with no collisions; `THIRD_PARTY.md` lists sources, commits and licences.

### Phase 3 — Database

- Schema (§8c), config and client.
- `db:generate`, review the SQL, then `db:migrate` against the devenv Postgres.
- Seed the practice book.
- API: `GET /api/health` (runs `select 1`), `GET /api/books`, `GET /api/books/:slug/sentences/:position`, `GET|PUT /api/analyses/:sentenceId` (PUT validates with the core Zod schema).
- **Check:** migrations apply cleanly on an empty database; `GET /api/books` returns the practice book; a PUT with an invalid graph returns 400 and a readable error.

### Phase 4 — Core domain

- Zod schemas (§5b) and tagset JSON (§5c).
- `graph/validate.ts` (§5b invariants) and colour resolution (§5c).
- Contrast utility plus the token contrast test (§7).
- I'rab generator with the templates needed for the fixture.
- The golden fixture (§11) and tests that it validates, resolves the expected colours, and generates the expected i'rab lines **exactly**.
- **Check:** all core tests pass.

### Phase 5 — Design system and read-only render

- `tokens.css` and fonts.
- `ui/` primitives: Button (primary / secondary / text), Chip, Tile, Kbd, Popover, Tabs, Field.
- The editor shell: toolbar and sentence card with row labels, status and Export.
- Render the golden fixture **read-only** through `core/layout` → `render/`.
- **Check:** at 1440px, the page matches the "3 · Complete" frame (layout, colours, labels, i'rab). Capture a screenshot with the `webapp-testing` skill and attach it to the phase report.

**Stop here** and report. Next milestones, for later sessions:

1. Selection plus the type and role tools with suggestions.
2. The split popover.
3. Connect, Hidden, Phrase and Erase tools, with undo/redo.
4. Autosave to `/api/analyses`.
5. The notes card and the vocab bank pages.
6. Export (JSON / SVG / CoNLL-U).

---

## 11. Golden fixture (`packages/core/test/fixtures/sample-1.json`)

```json
{
  "schemaVersion": 1,
  "sentence": "ذَهَبْتُ مِنَ البَيْتِ إِلَى المَسْجِدِ",
  "words": [
    { "id": "w1", "kind": "token", "text": "ذَهَبْتُ", "segments": [
      { "id": "s1", "text": "ذَهَبْ", "type": "fil", "pos": "V", "role": "fil_madi" },
      { "id": "s2", "text": "تُ", "type": "ism", "pos": "PRON", "role": "fail" } ] },
    { "id": "w2", "kind": "token", "text": "مِنَ", "segments": [
      { "id": "s3", "text": "مِنَ", "type": "harf", "pos": "P", "role": "harf_jarr" } ] },
    { "id": "w3", "kind": "token", "text": "البَيْتِ", "segments": [
      { "id": "s4", "text": "البَيْتِ", "type": "ism", "pos": "N", "role": "ism_majrur" } ] },
    { "id": "w4", "kind": "token", "text": "إِلَى", "segments": [
      { "id": "s5", "text": "إِلَى", "type": "harf", "pos": "P", "role": "harf_jarr" } ] },
    { "id": "w5", "kind": "token", "text": "المَسْجِدِ", "segments": [
      { "id": "s6", "text": "المَسْجِدِ", "type": "ism", "pos": "N", "role": "ism_majrur" } ] }
  ],
  "phrases": [
    { "id": "p1", "tag": "PP", "from": "s3", "to": "s4" },
    { "id": "p2", "tag": "PP", "from": "s5", "to": "s6" }
  ],
  "edges": [
    { "id": "e1", "dep": "s2", "head": "s1", "relation": "subj", "status": "confirmed" },
    { "id": "e2", "dep": "s4", "head": "s3", "relation": "gen",  "status": "confirmed" },
    { "id": "e3", "dep": "s6", "head": "s5", "relation": "gen",  "status": "confirmed" },
    { "id": "e4", "dep": "p1", "head": "s1", "relation": "link", "status": "confirmed" },
    { "id": "e5", "dep": "p2", "head": "s1", "relation": "link", "status": "confirmed" }
  ],
  "notes": {}
}
```

**Expected:**

- Status `complete`, root `s1`.
- Case: s1 none, s2 raf, s3 none, s4 jarr, s5 none, s6 jarr, p1/p2 none.
- Link colours: e1 raf, e2/e3 jarr, e4/e5 neutral.
- Link labels: فاعل, مجرور, مجرور, متعلق, متعلق.
- I'rab lines, in order:

```
ذَهَبْ: فعل ماضٍ مبني على السكون لاتصاله بتاء الفاعل.
تُ: ضمير متصل مبني على الضم في محل رفع فاعل.
مِنَ: حرف جر مبني على السكون، وحُرِّك بالفتح لالتقاء الساكنين، لا محل له من الإعراب.
البَيْتِ: اسم مجرور بـ«مِن» وعلامة جره الكسرة الظاهرة على آخره.
إِلَى: حرف جر مبني على السكون، لا محل له من الإعراب.
المَسْجِدِ: اسم مجرور بـ«إلى» وعلامة جره الكسرة الظاهرة على آخره.
والجار والمجرور في الموضعين متعلقان بالفعل «ذَهَبَ».
```

**Layout check** (for the screenshot in Phase 5): word left edges in the 960px host are المسجد 80, إلى 288, البيت 416, من 592, تُ 720, ذهب 784. Links e4/e5 enter the head at separate ports (x 832 and 860), and labels sit at y256 (level 1), y408 and y464.

---

## 12. Open questions (ask; don't decide silently)

1. **Which books to preload** beyond "Practice sentences"? If the Qur'an is included, use the Tanzil Uthmani text (CC BY 3.0: attribution required, text must not be altered) and add its licence to `books.license`.
2. Accounts and multi-user: confirmed and built (user, 2026-11-26); see decisions.md, "Accounts".
3. Practice mode with answer keys (e.g. scoring against a reference analysis): later.
4. Phones: decided (user, 2026-11-27): full labelling on phones, bottom sheets, a diagram that scrolls and follows the cursor. Plan and phases: `docs/mobile-plan.md`; decisions.md, "Phones and touch".
5. I'rab sign variants (مقدرة, علامات فرعية): v1 uses visible signs plus a manual override. Confirm before building the full set.

---

## 13. Sources

- Quranic Arabic Corpus documentation: tagset, syntactic relations, phrase tags, dependency graphs — https://corpus.quran.com/documentation/
- Quranic Arabic Corpus v2 front end (GPL-3.0; ideas only, no copying) — https://github.com/kaisdukes/quranic-corpus
- Design skills — https://github.com/Owl-Listener/designer-skills @ `9a6930cf84a822eb458624bd11c61aac5bbdf224`
- Anthropic skills — https://github.com/anthropics/skills @ `e4bb5d960d87126ff3b3a8af1a104b7db67560ba`
- Design canvas (private to the user) — https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4
