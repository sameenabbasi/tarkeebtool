# Handoff: Grammar map search (Focus view)

Search the Grammar map (`/grammar`) for one term and see only its links: **what uses it** and
**what can fill it**. Then ask **"Can X be a Y?"** and get Yes, Only when or No, with the path
that proves it.

- Design canvas, page "Grammar map search":
  https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4#page-grammar-search. It holds a clickable
  prototype on the real registry, the flow, the state machine, the anatomy, keys and motion.
- This file is the source of truth for wording, keys and timings. The canvas boards draw it.
- Motion rules and tokens are the app's own (`docs/HANDOFF-labelling-flow.md` §5). This feature
  adds rows 48–58 to its §5d table and timelines K–M to its §5e.

## 1. Goal

A learner reads the map to answer questions such as "what uses مجرور?" or "can a clause be a
مفعول به?". Today they have to trace lines across 236 terms by hand. Core has no reverse index
either.

## 2. Decisions (2026-11-29)

1. **Focus view (concept A) over lighting in place (B).** A picked term gets a small map of its
   own: what uses it on the right, what fills it on the left. B kept the learner on the full map,
   but for 166 of the 236 terms it couldn't show all the links at reading zoom (0.6).
2. **Search finds terms only:** roles, constructions, categories and word classes. It doesn't
   find families (الفضلات) or case names (genitive, جر). Those would need an alias list the
   registry doesn't have.
3. **Forgiving search.** A fifth tier, "close", goes into core `rankTerms`, below substring. It
   matches on the consonant skeleton of a Latin query: the folded key with a e i o u dropped and
   doubled letters collapsed again, at least 3 consonants long. A term matches when the skeleton
   of one of its Latin labels (id slug, English glosses) starts with the query's.
   - "majoor" finds مجرور, and "mafool bihi" finds مفعول به.
   - Every search menu in the app gains it. Close matches always come after the other tiers.
4. **In the focus view, a click on any node walks to it,** constructions included. "Open its
   diagram" is in the heading. The details card is a tooltip and can't hold a button.
5. **مفعول به ← جملة stays "Yes"**, with the registry's note. Answers report the registry as
   written. SPEC.md §371 calls the case conditional; that gap is logged in the findings (§13),
   not fixed here.
6. **The search card is in every view** of the grammar page: map, overview, a construction and
   focus.
7. **`f` opens a node's focus view** from a node that is hovered or has keyboard focus, on the
   map, the overview or a construction. Its details card says "f · show its links". In the focus
   view, `f` on a category or word-class toggle walks to that term; a click opens it in place.
8. **The question is part of the address,** `?can=<id>`, so an answer can be shared. It doesn't
   change the layout; it only lights the path. If a path term is inside a closed category or
   family, that toggle opens first.
9. **A lit path dims everything else to `--opacity-dim` (25%),** the same as hover. Path links go
   to 2.5 px. It holds while the answer shows.
10. **Walks keep the question when it still fits.** For example, in جملة's focus view with
    "Can جملة be a مفعول به?", walking to جملة فعلية keeps it, as "Can جملة فعلية be a مفعول
    به?". If the new centre is on the same side as the asked term, the question drops.
11. **An empty side shows a dashed placeholder node** (dashed means empty, everywhere): "Used in
    no construction" or "Takes nothing". In today's registry only نص's right side is empty: a
    word class's left side always holds its parent ("a kind of").

## 3. Flow

```
ENTRY                         SEARCH                          FOCUS VIEW                       EXIT
/ (anywhere on /grammar) ─┐
click the search field ───┼─▶ Searching ─type─▶ Results ─pick─▶ Focus(id) ◀─walk (click node)─┐
f on a node (map, over-   │   (4 suggestions)   │  ↑↓ 1–9     │   │  ▲                         │
  view, construction) ────┼─────────────────────┼─────────────┘   │  └──── same state ─────────┘
/grammar/focus/<id>       │                     └─▶ No match       ├─ c / Tab ─▶ Asking ─pick─▶ Answered
  [?can=<id>] (a link) ───┘                         (hint text)    │                           (Yes · Only when ·
                                                                    │                            Some kinds · No)
                                                                    └─ Esc · Backspace in the empty field ·
                                                                       the Map crumb · Back ──▶ the map as it was left
```

- **Main path (keyboard):** `/` `maj` Enter, then Tab `jumla` Enter. That reads "No. جملة
  can't be a مجرور.", with what مجرور is filled by.
- **Main path (pointer):** click the field, then a suggestion, then a node on the canvas. The
  node becomes the centre (a walk), and the crumbs grow.
- **Back** undoes one walk. From the first focus it goes back to where the learner came from:
  the map, the overview or a construction.

## 4. What the links mean (core `usesOf`)

| Picked | Right side: USED IN (used in, taken by) | Left side: FILLED BY (filled by, made of) |
|---|---|---|
| Role | Constructions whose content model names it (solid). Constructions that list it as a parent outside the model (dashed). `any` / `any_clause` | What it accepts: categories, constructions, classes. Dashed when conditional. A category is a closed toggle, "جملة · 20 clauses", that opens in place |
| Category | Roles that accept it, folded by family past 8. Roles that accept its parent, shown "via اسم" | Constructions that fill it, its subcategories, and classes whose defaults include it |
| Construction | Roles that accept it directly. Roles that accept its category, folded as "via شبه جملة · 13 roles". `by_children` shows as "whatever its parts fill" | Its slots (the content model), plus extra parents |
| Word class | Roles that accept it or an ancestor class. Roles that take it through its default category, folded | Its subclasses. Its parent class, shown as "a kind of" |

Counts on a result row and in the heading come from the same index. "in 1 · takes 4" means
used in 1, filled by 4.

## 5. State machine

The **view** comes from the address. The **field** and the **question** are UI state; the
question exists only in the focus view.

| State | Shown | Events → next state (actions) |
|---|---|---|
| **Idle** | The card: field with placeholder and `/` keycap | `/` or click → Searching · `f` on a node → Focus(node) (push) |
| **Searching** | Field focused, empty; 4 suggestions under the caption "Try", digits 1–4, the first highlighted (also with a term picked: the field is empty) | type → Results / No match · ↑ ↓ · Enter, 1–4 or click → Focus(term) · Esc → Idle (leave the field; the list closes with it) |
| **Results** | Grouped results, best first, the first highlighted | ↑ ↓ Ctrl+J/K/N/P (highlight; the highlighted term's layout is computed ahead) · Enter, 1–9 or click → Focus(term) (push; field keeps focus, showing the chip) · Esc → clear the text (Searching) |
| **No match** | "Nothing called “xyz”. Try Arabic (مجرور), a transliteration (majrur) or English (direct object)." | type → Results · Esc → clear the text |
| **Focus(id)** | The focus heading and canvas, the chip in the field, the question row | click / Enter on a node → Focus(node) (push; walk) · a toggle → opens in place · `c` or Tab from the field → Asking · Backspace in the empty field, Esc (outside a field, nothing else to close), the Map crumb → the view it came from (push) · Back → the previous address |
| **Asking** | The question field focused, its own results (only the other side's kinds) | type, ↑ ↓, Enter … as Results → Answered (`?can=` replaces the address) · Esc → clear the text; in the empty field, back to Focus (focus to the centre node) |
| **Answered(verdict)** | The answer under the question; the path lit on the canvas | × on the asked chip, or Esc outside a field → Focus (drop `?can`, replacing the address) · a walk → Focus(new) with the question kept if it still fits (§2.10) · pick another → Answered |

**Guards**
- `c` only in the focus view.
- `f` only on a node that stands for a term (not a family chip, `any` or a placeholder).
- The question field lists roles when the centre is a filler, and fillers when the centre is a
  role. When the centre is a role that accepts nothing, the question row says "Nothing can fill
  a … in the registry" and has no field. No role in today's registry does, and the "n/a" verdict
  can't be reached from the UI: both are defensive.

**Esc order, outside a field:** leave full screen → drop the answer → leave the focus view.
**Esc order, in a field:** clear the text → leave the field; the list closes with it (focus goes
to the centre node in the focus view, else to the canvas).

**Addresses**
- `/grammar/focus/<term id>` — `role/majrur`, `cat/jumla`, `cx/jar_majrur`, `class/damir_muttasil`.
- Add `?can=<term id>` for a question.
- An unknown id says "There is no term at this address", with a link to the map.
- The walk trail (the crumbs) lives in the history entry's state, so Back and Forward restore it.

## 6. Components

All values come from `styles/tokens.css`.

### 6a. The search card
- **Position:** a React Flow `<Panel position="top-left">` inside the canvas, so it stays in
  full screen. Width `min(var(--width-graph-card) + 40px, 100% − 32px)` (360 at desktop).
- **Look:** paper, `--radius-panel`, `--shadow-pop`, padding `--space-xs`.
- **Field:** height `--size-input` (48), with a search icon (`--icon-md`) and `--text-body`.
  - Placeholder: "مجرور, majrur, direct object…". Its accessible name is "Search the grammar".
    The longer wording didn't fit 360 px. The field's font stack is Inter, then Amiri, so Arabic
    in it and in the placeholder is Amiri.
  - The `/` keycap (`--size-kbd`) shows until the field has focus.
  - It is a combobox: `role="combobox"`, `aria-expanded`, `aria-controls` → the listbox,
    `aria-activedescendant`.
- **Suggestions** (empty field, focused): caption "Try", then four term rows: مجرور, مفعول به,
  جملة, ضمير متصل.
- **Results:** a listbox under the field, at most 8 rows visible, then it scrolls.
  - Group captions (`--text-caption`, uppercase): "Roles · 3", "Constructions · 1",
    "Categories", "Word classes". When every hit is close, one caption reads "Close matches
    for “majoor”".
  - A row is `--size-row` tall with a ≥ 44 px hit target. It shows:
    - the Arabic: a role is a case-coloured chip (`--ar-chip`, as in RoleStep), any other kind
      is plain `--ar-label`;
    - the English (`--text-small`);
    - the counts at the end ("in 1 · takes 4", `--text-caption`, muted).
  - The highlighted row has the 2.5 px ink outline (row 37). Digits 1–9 are shown on the
    first 9 rows, as in the editor's menus.
- **Picked:** the term becomes a chip in the field, with a × button (`aria-label` "Clear
  مجرور"). The text is empty and a new query searches again; picking from it walks.
- **The question row** sits under the field once a term is picked.
  - For a role: "Can [field] be a مجرور?". For a filler: "Can جملة be a [field]?".
  - The inline field is 40 px tall, with its own listbox.
  - The asked term becomes a chip with ×.
- **The answer**, under the question. Its wording comes from core `canFill` (§10).
  - Head line with an icon (Lucide): **Yes** `check`, ink on case-none fill; **Only when** and
    **Some kinds** `circle-help`; **No** `x`, nasb text colour; **n/a** none.
  - Body (`--text-small`): the condition, the exception, or what the role is filled by.
  - Note (`--text-small`, muted): "Registry note: …".
  - Path: chips joined by "←", reading right to left, e.g. مفعول به ← جملة ← جملة فعلية.
- **Narrow screens (< 600 px):** the card spans the canvas less 16 px a side. The results cover
  the canvas.

### 6b. The focus heading (replaces "The whole grammar")
- **Crumbs:** "Map" (or "Overview", or the construction it came from) › up to 3 previous terms ›
  the current term (not a link). Earlier ones fold into "…".
- **Title:** the Arabic (`--ar-title`) · the English (`--text-subhead`), the same sizes as the
  map's own heading.
- **Summary** (`--text-small`), core `focusSummary`, per kind:
  - role: "Used in 1 construction · filled by 4 kinds of filler · case jarr · family أجزاء
    المركبات";
  - category: "Taken by 38 roles · filled by 20 clauses";
  - construction: "Taken by 14 roles · fills شبه جملة · made of 2 roles · phrase";
  - word class: "Taken by 35 roles · fills مفرد / اسم · a kind of ضمير".

  What doesn't apply is left out.
- **Definition line,** if the term has one.
- **Actions:** "Back to the map" (secondary; it names the origin: "Back to the overview"), "Open
  its diagram" (constructions only, secondary) and "Download SVG" (tertiary). The origin crumb
  names the origin the same way. There is no primary button: nothing here is the one main
  action.

### 6c. The focus canvas
- **Layout:** the same ELK engine and the same direction (LEFT, read right to left). USED IN is
  on the right, the centre term in the middle, FILLED BY on the left.
- **Camera:** every grammar view fits to the right of the search card. A focus view too big to
  show whole at reading zoom opens centred on its term (جملة, اسم). An answer's path is framed
  whenever part of it would be off screen: on arrival, on a walk and after a reveal.
- **Folding:**
  - Right-side roles fold into family nodes past 8.
  - Left-side categories are closed toggles showing their count ("جملة · 20 clauses").
  - Word-class subclasses fold as on the map.
- **Column captions,** "USED IN" and "FILLED BY" (`--text-caption`), sit above each column.
  `GNode.side` says which column a node is in.
- **Node styles:** the map's own (`Graph.module.css`).
  - The centre wears the selected ring (`--border-selected` + `--glow-ring`).
  - A via-node ("via اسم · 45 roles") is dashed.
  - A placeholder is dashed and muted, and can't be clicked.
- **Hover:** as on the map (row 45). The details card says "Click to walk to it" on any node,
  "Click to open or close" on a toggle.
- **A lit path:** what is off the path → `--opacity-dim`; path links `--stroke-graph` (1.3 px) →
  2.5 px. The asked term gets the selected ring, dashed.

## 7. Keys (the grammar page; a new keymap section "Grammar map")

| Key | Where | Does |
|---|---|---|
| `/` | anywhere outside a field | Focus the search |
| ↑ ↓, Ctrl+J/K, Ctrl+N/P | in a search field | Move the highlight |
| 1–9 | in a search field with results | Pick that result |
| Enter | in a search field | Pick the highlighted result |
| Tab | in the search field, a term picked | Go to the "Can …?" field |
| Esc | in a field | Clear the text → leave the field (the list closes with it) |
| Backspace | in the empty search field with a term picked | Drop the term, back to where you came from (the map, the overview or a construction) |
| `c` | focus view, outside a field | The "Can …?" field |
| `f` | a node hovered or focused (map, overview, construction) | Show its links (focus view) |
| Enter / Space | a node focused | Focus view: walk (a toggle: open or close). Elsewhere: as today |
| Esc | outside a field | Leave full screen → drop the answer → leave the focus view |
| Alt+← / Alt+→ | anywhere | Browser Back / Forward: one walk |

No single-letter key fires while typing. Letters go by `e.code`, so an Arabic layout works.

## 8. Screen reader

- **On a pick or walk,** a polite live region says: "مجرور, object of a preposition: used in 1
  construction, filled by 4 kinds of filler."
- **On an answer,** it says the head line: "No. جملة can't be a مجرور."
- **The results count** is announced 300 ms after typing stops ("8 results", "No results").
- **Canvas nodes** keep the map's accessible names, plus the action: "…; Enter walks to it".

## 9. Motion (rows 48–58 of `HANDOFF-labelling-flow.md` §5d)

Principles as §5a: nothing over 300 ms, sequences ≤ 500 ms, leaving is twice as fast as
arriving, the spring only for a role chip landing, links fade (never drawn on), and Arabic never
moves on its own.

| # | Element | Trigger | Enter | Exit | Notes |
|---|---|---|---|---|---|
| 48 | Search results list | Focus in the empty field, typing | `pop` · 200 · enter. Options rise · 200 · enter, stagger 30 ms per group (cap 4), only when the list first opens | `pop` out · 100 · exit | The results of a new query appear at once (row 36). The highlight moves at once (row 37) |
| 49 | Term chip in a field | A pick, in the search or the question | A role: `land` · 300 · spring (a role chip landing, row 9). Any other kind: `rise` · 200 · enter | fade · 100 · exit | The field's text clears at 0 |
| 50 | Question row | A term picked | `.m-collapse`: rows 0fr→1fr · 300 · standard; content fades in · 200 · enter at 100 | Content fades · 100 · exit, then rows → 0 · 200 · exit | |
| 51 | Answer | A pick in the question | `rise` · 200 · enter. Path chips stagger 30 ms (cap 4). A changed answer crossfades (`.m-xfade`: out 100 · exit, in 200 · enter at 100) | fade · 100 · exit | The verdict icon rises with its line: no spring, no bounce |
| 52 | Focus view: enter | A pick from the map, overview or a construction; `f`; an address | Timeline K | | |
| 53 | Focus view: walk | Click or Enter on a node; a pick while in focus; Back, Forward | Timeline L | | |
| 54 | Focus view: leave | Esc, Backspace in the empty field, a crumb, Back | As row 44's Back: nodes in both views glide · 300 · standard; the map's own nodes fade in · 200 · enter; camera to the saved viewport · 300 · standard | The focus-only nodes fade · 100 · exit | Links as row 43. The map comes back as it was left. The heading swaps at 0 and the map's fades in (200 · enter); within the focus view its lines crossfade |
| 55 | Column captions | A focus layout settles | fade · 200 · enter at 300 | fade · 100 · exit at 0 | Hidden while nodes move, like links |
| 56 | Crumbs and heading | Enter, walk, leave | New crumb: `rise` · 200 · enter. Heading lines crossfade (`.m-xfade`) | Removed crumbs fade · 100 · exit | The Arabic title crossfades; it never slides |
| 57 | Path lit | An answer with a path | Off-path → `--opacity-dim` · 100 · standard. Path links `--stroke-graph` → 2.5 px · 200 · standard | back · 100 · standard | If a path term is in a closed toggle, the toggle opens first (row 43) and the path lights at 300 |
| 58 | Focus view: a category or family in place | Click a toggle | As row 43 | As row 43 | The clicked toggle stays still on screen |

**K. Enter the focus view** (from the map, a pick or `f`)

| t (ms) | What happens |
|---|---|
| 0 | The list pops out (100, exit). The chip lands (row 49). The old links fade out (100, exit). The heading crossfades (out 100). Live region announces |
| 0 | **If the term is a node on screen:** it is the anchor, and the focus layout is shifted to keep its place. Nodes in both views glide to their new place (300, standard). The rest of the map fades (100, exit). New nodes grow out of the anchor, fading in (200, enter, stagger 30, cap 4). If the focus layout doesn't fit, the camera frames it during the same 300 ms (standard) |
| 0 | **If it is not on screen** (folded, or off camera): the map fades (100, exit). The focus layout fades in (200, enter) at 100, and the camera is set at once |
| 100 | The heading's new lines fade in (200, enter) |
| 300–500 | Links fade in (200, enter). Column captions fade in (200, enter) |
| 500 | Settled. Focus stays in the search field, which shows the chip |

**L. Walk** (click or Enter on a node in the focus view)

| t (ms) | What happens |
|---|---|
| 0 | The clicked node is the anchor (it is on screen). Timeline K's anchored branch runs. A new crumb rises (200). The chip in the field crossfades to the new term (row 49 at 0). DOM focus moves to the new centre node if a node had it |
| 0 | A kept question re-asks: the answer crossfades (row 51) |
| 300–500 | Links and captions fade in. A kept path lights at 300 (row 57) |

**M. Ask** (a pick in the question field)

| t (ms) | What happens |
|---|---|
| 0 | The question list pops out (100, exit). The asked chip lands (row 49). The answer rises (200, enter). `?can=` replaces the address |
| 0 | If every path term is shown: off-path dims (100), path links thicken (200). Settled at 200 |
| 0 | If a path term is inside a closed toggle: the toggle opens in place (row 43, 300). The path lights at 300 (100 + 200). Settled at 500 |
| 0 | If a path term would then sit off screen: the camera frames the whole path during the same 300 ms (standard). Nothing was clicked, so no node has to hold still |

**Never animates:** typing; the list's contents changing per keystroke; the highlight; the
learner's own panning and zooming; Arabic letters.

**Reduced motion:** as §5f. Every duration is 0. Things that appear (the list, chips, answer,
nodes, links, captions) fade in over 100 ms. The camera jumps.

## 10. Core API (`packages/core/src/grammar-graph/uses.ts`)

The rules in §4 and the answers come from here, pure and framework-free. They are exported from
`grammar-graph/index.ts` and core's root. The first drafts live in
`scratchpad/gs/data.mts` (`neighbours`) and `gs-lib.js` (`gsAsk`, `gsAnswer`).

```ts
export type GraphTermKind = 'role' | 'cx' | 'cat' | 'class';
export interface GraphTerm extends TermBase {     // TermBase: id, ar, alt?, en?
  kind: GraphTermKind;
  colour: Case;                                   // a role's case colour; 'none' otherwise
  family?: string;                                // a role's family id
  usedIn: number;                                 // distinct terms on the right side
  takes: number;                                  // distinct terms on the left side
  definition?: string;
}
export function graphTerms(): readonly GraphTerm[];          // memoised, registry order by kind
export function graphTermOf(id: string): GraphTerm | undefined;

export interface UseLink {
  id: string;                                     // a term id, or 'any' / 'any_clause'
  line: GraphLine;                                // solid | dashed (conditional or outside the model)
  note?: string;                                  // the condition, in words
  via?: string;                                   // reached through this term (a category or class)
  count?: number;                                 // a category toggle: how many it holds
}
export interface Uses { usedIn: UseLink[]; filledBy: UseLink[] }
export function usesOf(id: string): Uses;

/** rankTerms over graphTerms(), optionally only some kinds (the question field). */
export function searchGraph(query: string, kinds?: readonly GraphTermKind[]): SearchHit<GraphTerm>[];

export type FillVerdict = 'yes' | 'only' | 'some' | 'no' | 'n/a';
export interface FillAnswer {
  verdict: FillVerdict;
  role: string;
  filler: string;
  paths: string[][];                              // term ids, role first; shortest first
  head: string;                                   // "Yes. مفعول به takes جملة (any of 20 clause constructions)."
  body: string;                                   // condition, exception, or "مجرور is filled by …"
  note: string;                                   // "Registry note: …" or ''
}
/** Either order: canFill('cat/jumla', 'role/maful_bih') = canFill('role/maful_bih', 'cat/jumla'). */
export function canFill(a: string, b: string): FillAnswer;

/** "Used in 1 construction · filled by 4 kinds of filler · case jarr · family أجزاء المركبات". */
export function focusSummary(id: string): string;
```

**Model changes (`model.ts`, `views.ts`):**
- `GraphView` gains `{ kind: 'focus'; id: string }`. `viewGraph` handles it with
  `focusGraph(id, open)`, and `viewText` (title, summary, definition) and `viewFile`
  (`focus/<slug>.svg`) handle it too.
- `MapOpen` gains `cats?: ReadonlySet<string> | 'all'`, the focus view's open categories.
  `GNode.toggle.kind` gains `'cat'`.
- `GNode` gains `side?: 'used' | 'centre' | 'fills'` (focus only).
- `focusReveal(id, termIds, open): MapOpen` returns `open` plus whatever families and categories
  must open for every term in `termIds` to be drawn (for a lit path).
- `rankTerms` gains the `close` tier (§2.3). `SearchTier` gains `'close'`.

## 11. Web build

- `grammar/GraphSearch.tsx` + `.module.css`: the card (§6a), on `ui/SearchMenu.tsx`'s listbox
  pattern, with `useSlashToSearch` and `searchFieldKey` from `ui/roving.ts`. It sits in a
  `<Panel position="top-left">` in `GraphCanvas.tsx`.
- `routes.ts`: `/grammar/focus/<id>` ↔ `{ kind: 'focus', id }`, plus `?can=`. The trail goes in
  history state.
- `GrammarPage.tsx`: the focus heading (§6b) and the open state for the focus view (families and
  categories, reset on each walk). The motion runs through the existing anchor / grow / hold
  machinery (`flow.ts`) for timelines K–L. `mapState.ts` keeps the map's own open state and
  camera, which the focus view never changes.
- **Path lighting:** a pinned lit set beside hover's, in `GraphUi` (`lit`, `data-dim`). Hover
  overrides it while the pointer is on a node, then the pin returns.
- **Keys:** a "Grammar map" section in `editor/keymap.ts`, with `/`, `c`, `f` and Esc, as §7.
- **The details card** gains "f · show its links" (and "Click to walk to it" in the focus view).
- **Prefetch:** the highlighted result's focus layout is computed in the ELK worker ahead of
  time, as `intent` does on hover, so Enter feels instant (< 400 ms).

## 12. Tests and acceptance

**Core (`packages/core/test/grammar-uses.test.ts`):**
- مجرور is used only in جار ومجرور and filled by 4 kinds of filler.
- `canFill('cat/jumla', 'role/maful_bih')` is "yes", with the note.
- `canFill('cat/jumla', 'role/majrur')` is "no".
- `canFill('class/damir_munfasil', 'role/majrur')` is "no", with the reason.
- An attached pronoun reaches roles through its class ancestry.
- A `by_children` construction gives "some".
- `searchGraph('majoor')[0]` is مجرور, and `searchGraph('mafool bihi')[0]` is مفعول به.
- The close tier never outranks a substring hit, and existing search tests still pass.
- `focusGraph` folds past 8 and puts every node on a side.
- The counts are 113 roles, 39 constructions, 7 categories and 81 word classes, 240 terms (registry 0.4) in
  all.

**Web unit:** `routes.test.ts` (the focus address and `?can`) and the open and reveal logic.

**e2e (`apps/web/e2e/grammar-search.spec.ts`):**
1. `/` then "majoor" shows مجرور under "Close matches"; Enter goes to `/grammar/focus/role/majrur`.
   The heading and USED IN show جار ومجرور.
2. Tab, "jumla", Enter: the answer starts "No." and the URL has `?can=cat/jumla`.
3. A click on a node walks: the URL and the crumbs change. Back restores both.
4. Esc twice: the answer drops, then the map comes back as it was left.
5. Opening `/grammar/focus/role/maful_bih?can=cat/jumla` directly answers "Yes." and lights the
   path.
6. `f` on a hovered map node opens its focus view.

## 13. Found on the way (not fixed here)

- **SPEC.md §371 vs `roles.yaml:234`:** the spec calls مفعول به ← جملة conditional, but the
  registry writes no condition (§2.5).
- **`roles.yaml:510`:** `role/nida`'s `en` has an unquoted comma that garbles its label.
