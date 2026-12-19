---
name: tarkeeb-ui
description: Use when building or changing any tarkeeb screen or component in apps/web — the editor (toolbar, sentence card, popovers, notes card), the SVG diagram renderer, vocab bank pages, ui/ primitives, design tokens, fonts, RTL handling or colour contrast.
---

# Tarkeeb UI

Depth: `docs/HANDOFF.md` §3 (structure), §6 (layout geometry), §7 (tokens).
Design canvas (private): https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4 (artifact slug
`02028cf0-17b3-4bdf-95a4-f5d6962122a3`). **Every UI change must also be made in its frames**
(`project/*.dc.html`); read the type's `SKILL.md` before editing them.
Related third-party skills: `frontend-design`, `color-system`, `accessibility-audit`,
`localization-design`, `design-token`, `typography-scale`, `visual-hierarchy`.

## Hard rules

- **Tokens are the only source of values.** Colours, spacing, radii, shadows and fonts
  come from `apps/web/src/styles/tokens.css` (mirrored in `packages/core/src/colour/tokens.ts`).
  No hard-coded values in components. Diagram geometry numbers come from `core/layout`.
- CSS Modules + CSS custom properties. No Tailwind.
- **One filled (ink) primary button per view.** Secondary = outlined `--border-default`.
  Tertiary = underlined text.
- Hit targets ≥ 44px.
- **Media queries: only the named ones in `ui/breakpoints.ts`** (`MEDIA`: `compact`
  `(width < 640px)`, `short` `(height < 500px)`, `touch` `(pointer: coarse)`, `hover`, reduced
  motion), written out in the stylesheet; `styles/breakpoints.test.ts` rejects any other. Layout
  follows the width, behaviour follows the input (`useCompact`, `useShort`, `useTouch`). Hover
  styles only inside `@media (hover: hover)`. Text fields ≥ 16px on touch (iOS zooms in on a
  smaller one). Phones and touch: `docs/mobile-plan.md`; the spec (sheets, action bar, compact
  geometry, press and hold, motion rows 43–53): `docs/HANDOFF-mobile.md`.
- Arabic content: `dir="rtl" lang="ar"`. UI chrome is LTR. Use logical properties
  (`margin-inline-start`, `text-align: start`).
- Never fake-bold Arabic: Amiri ships a real 700 (`@fontsource/amiri/700.css`).
- Contrast: text ≥ 7:1, outlines/chip edges/links/focus ring ≥ 3:1 against paper.
- نصب is red, جزم is teal (not green) — red/green colour-blind safety.
- Colour is never the only signal; every chip names its role.
- Dashed outline = empty / not analysed / add, everywhere.

## Routes

`/` → the Library (`library/LibraryPage.tsx`: Continue, books, vocab tiles, account menu) ·
`/books/:bookSlug/:position` editor (position runs through the whole book) ·
`/vocab/isms|verbs|particles` banks · `/terms` My terms · `/grammar`, `/grammar/overview`,
`/grammar/sarf`, `/grammar/<cx id>`, `/grammar/focus/<term id>` the Grammar map (`grammar/`: React
Flow over core `grammar-graph`, ELK in a worker; **public**, outside the sign-in gate; motion rows
43–47 of the labelling handoff). Its search card and focus view (what uses a term, what fills it,
"Can X be a Y?"): `docs/HANDOFF-grammar-search.md`, motion rows 48–58. `/grammar/sarf` is word
forms (the «الصرف» Sarf tab; `docs/HANDOFF-sarf.md` §7, core `grammar-graph/sarf.ts`): verb forms,
kinds of noun, declension classes and their signs; a word class opens its focus view, a verb form
its principal parts (`grammar/BabPanel.tsx`, under the search card; a sheet on a phone). Back on the banks and My terms goes to
the Library when opened from there (router state `{ from: 'library' }`), else to the last
sentence. Pages open at their top (`ScrollRestoration` in the root layout route).

All of them but `/grammar` sit behind the sign-in gate (a layout route in `app/App.tsx`:
`SignedIn`, `app/SignInPage.tsx`): signed out, any address shows the sign-in card and opens once
signed in. Signing in or out goes through
`app/auth.ts` (it drops cached data; sign-out saves a pending edit first). Data is per learner, so
never cache a query across accounts. e2e specs run signed in as `e2e_learner`; a spec that needs a
signed-out browser sets `test.use({ storageState: { cookies: [], origins: [] } })`.

Page headers share `ui/PageHeader.module.css` (paper, thin bottom rule, 16 px viewport
gutters and a 56 px wide-screen row). Don't cap the row to the content width. Use
`PageHeader` for brand/actions and
`BackPageHeader` for a Back link and page title with optional local controls. Use the ordinary
outlined buttons; don't restyle the global gold toolbar variant or move search and tabs away
from their page. On compact browse pages an extra row holds the local controls if needed.

## Editor

- **Top bar**: one paper row on wide screens. Previous, Contents and Next share it with
  Split (s), Group (v … g), Undo/Redo, More, Library and Settings. More holds Relate (a),
  Implicit (o), Erase (x), Notes, Inspector, Word forms, Vocab and Help. Tools act on the cursor
  or wait for a click. A waiting tool uses a graphite fill and an active mark; Next can be
  filled without a permanent focus ring. Contents opens on the filter or the current square;
  its book list, tabs and squares each take one roving Tab stop: arrows / h j k l, Enter, Esc
  back to the title. Navigation fades the sentence out first (`editor/goTo.ts`). On a phone
  Contents is a full-height modal sheet; its filter waits for a tap and the square takes focus.
- **Sentence card**: paper, centred, max 1056px, grows downward; a layer appears only
  when it has content: Words → Class → Role → Groups → generated text (I'rab | Tarkib | Sarf
  tabs, Sarf being the «الصرف» section of `docs/HANDOFF-sarf.md` §6; on a phone in one 44 px row,
  each tab's pair stacked (Arabic over English) so three fit 320 px, lines at Amiri 20/32).
  Keep the sentence title, word/part counts, progress and save status together. Reading,
  advisories, Relations, mode and Export sit apart on wide layouts. A divider leads into the
  diagram. The generated text is off by default. Settings turns on its lightly tinted reading
  panel, with a visible active tab; this browser preference does not affect export.
  The which-key hint line uses the keys that apply now (from the keymap).
- **Gold & Graphite**: keep the dotted gold surround and paper. A square graphite tag is a
  type; a bracketed tag is a construction; the round role tag and case marks keep their case
  colours. Cursor brackets, a check for picked members, and a hollow pending relation endpoint
  do not repaint the case. The keyboard focus outline replaces cursor brackets when visible.
  The Enter underline and recorded tick are separate cues in menus.
  Structural Complete and operational Saved have their own marks and text; failures use an
  alert and recovery, not a case colour. See `docs/editor-colour-audit.md`.
- **The model is the tarkīb spec** (`docs/tarkib-spec`, `tarkeeb-domain` skill): parts are leaf
  and implicit nodes; roles sit on the edge to the parent group; groups are compositions with a
  construction; relations are arcs; choices + readings make views. The editor shows one view.
- **The cursor** (labelling flow v2 · A · Vim, handoff §3): one diagram node (part, group label,
  hole, relation label) has DOM focus; the diagram is one Tab stop (roving tabindex) and
  `useUi.selected` is the cursor. Pure pieces: `editor/nav.ts` (node graph from the scene,
  motions, next node needing work, hints), `editor/vim.ts` (visual picks, Esc order, mode pill,
  `.` ops), `editor/keymap.ts` (every key once); `editor/vimRuntime.ts` runs keys, clicks and the
  one-shot tools.
- **Labelling is type first** (`docs/decisions.md`, Type first, then optional labels): an untyped
  part starts with اسم / فعل / حرف (`1` / `2` / `3`). The same panel then offers one search with
  الإعراب (roles) and الصرف (precise types in that family). A precise type replaces the basic
  one and offers roles; a role offers precise types. Skip (Space in an empty search) moves on
  without another label. Choices and group headings are Arabic-only; same-spelling options add
  «دور» or «نوع» and accessible names distinguish the kinds. Arabic, English and Latin search
  still work. The shared desktop/sheet header leads with the Arabic word and a smaller context
  label, with outlined controls. Split and Leave out stay with the basic question. The separate Word forms tool
  handles morphological facts. A part is done with a class, a role, or left out (`isPartDone`);
  a second click or Enter on a selected part reopens it and its role chip or `r` edits the role.
  After a group's role, the cursor moves to another group or hole, or waits on the sentence's
  label. No grouping prompt is shown. The pure reducer is `label/labelFlow.ts`; placement uses
  Floating UI and the phone uses one non-modal sheet.
- **Menus are search first** (`ui/SearchMenu.tsx`): role, construction, relation, preset and
  implied-word menus focus their field on open for the keyboard; ↑↓ / Ctrl+J K N P move the
  Enter underline. Enter or 1–9 picks; Esc returns focus to the cursor or the opener. Search is core's
  ranked `rankTerms` (fa'il, mafool, subject…). Popovers keep Tab inside (`ui/focus.ts`).
- **Split popover**: one key per grapheme via `Intl.Segmenter({granularity:'grapheme'})`, drag or
  Shift+←/→, Enter = Make part; closing after a cut opens the label menu on the word's first part.
  It is a `ui/Popover` (as Settings and the account menu): focus moves in, Tab stays inside.
- **Group**: `v` + motions (Space adds across gaps; Shift/Ctrl-click adds) then `g`, or the
  toolbar's Group (with picks: at once; without: click parts, then Group them / Enter) → its popover
  (`label/GroupPopover.tsx`): construction ranked by `constructionsFor` (content-model fit) or
  untyped → the group's role (same `RoleStep` as parts). Clicking a bracket label reopens it.
- **Presets**: with picks, "Preset…" (`label/PresetPopover.tsx`) applies a registry macro to them.
- **Slots (top-down)**: the inspector adds holes (dashed role chips beside a group's label);
  click a hole, then the part or group that fills it (`ui.filling`). Erase removes a hole.
- **Relate**: two clicks → `label/RelationPopover.tsx` (the role's `expects_relation` first).
  **Implicit**: `ImplicitPopover.tsx` (مستتر presets, or محذوف/مقدر/في الفعل + optional text).
- **The ṣarf pass** (`editor/sarf/`: `sarfPass.ts` the pure reducer, `passModel.ts` its rows,
  `passRuntime.ts` its effects, `SarfPassCard.tsx`; docs/HANDOFF-sarf.md §2, state table "As
  built"): a second walk, never a step of the labelling flow. `t` (Normal mode; nothing while the
  label popover is open), More → Word forms, ⋯ → Word forms on a phone. It visits each
  written word with rows (`passRows`, in ṣarf's scope) in reading order, asks its rows (the
  subclass, then the `pass` attributes: chips of the course's pairs, the ṣīgha grid for a verb),
  commits each pick at once (one undo step) and goes on by itself after the last row (exit 100 +
  80, as the label flow's advance). Desktop and iPad: a card under the word in the label popover's
  look, gliding to the next; a phone: the shared label sheet (EditorView keeps it up while the
  pass runs). Its keys are the keymap's section "Word forms" (mode `form`: 1–9, h l, j k, Enter,
  Delete, Space skip, Shift+Enter / PageUp, Esc). While it runs a click on a word goes to it; a
  tool or a label menu ends it. It never counts toward progress.
- **Inspector card** (`Inspector.tsx`, More → Inspector or I): class, the part's facts, facets (derived
  ones read-only), role/qualifiers/position override, relations, alternatives (role-only or a copy
  of a group) and readings, advisories with "I mean this" overrides. Every list is from the
  registry. A part's facts are the registry's three sections (`editor/sarf/PartSections.tsx` over the
  pure `sections.ts`; docs/HANDOFF-sarf.md §4): «الإعراب» «الصرف» «المعجم», disclosures (S8,
  `.m-collapse`; open or shut kept per section in localStorage, المعجم opens by itself with a
  value) listing `attributesFor(class)` whose `when` holds (fields rise in and fade out, S9).
  Closed lists are native selects with the course's pairs (optgroups for headings and the verb
  forms' two kinds), open facts text fields (Enter or blur), the root letter boxes (3–5), and a
  verb's or pronoun's person, gender and number the ṣīgha grid (`editor/sarf/SighaGrid.tsx`, §3:
  an ARIA layout grid, one Tab stop, `cellOps` in one undo step; shared with the ṣarf pass).
  Deprecated facts show only where recorded, stale ones under "Not for this class", both with
  Clear. With Suggestions on, "Suggested: … · Use" beside the sign (`signSuggestion`, one batch).
  On a phone: one column, the grid `compact`.
- **Notes card** opens below the sentence card; primary = Save to vocab bank. The part ↔ entry
  link is `vocab_occurrences` (leaf node id), returned with the analysis as `vocab`.
- **On a phone the inspector and notes are full-height modal sheets** (their `sheet` prop, from
  EditorView under `usePhone()`; mobile §2b.1): one column, the sheet's header ("Inspector · Part"
  over the word; "Notes" over the word and its class chip), Notes' Save to vocab bank pinned in a
  `SheetFooter`. Opened from ⋯ or `i` / `m`; the iPad keeps the cards.
- **Cards and panels** (inspector, notes, a vocab entry, the term form): `data-own-keys` (no
  editor shortcut fires inside, only Ctrl/⌘ undo/redo); Esc leaves a field, then closes, and focus
  goes back to the opener (`ui/focus.ts` `useOpener` / `giveBack` / `panelEscape`).
- **On a phone** (`usePhone()`: compact, or short with touch; `docs/HANDOFF-mobile.md` §3a): the
  toolbar is the app bar (`AppBar` in `Toolbar.tsx`: ‹ · title ▾ · › · ⋯ `MoreMenu.tsx`), the tools
  are the action bar (`ActionBar.tsx`, a rail at the right edge on its side), the pill is the chip
  above it (`ModeChip`), and workspace shortcuts are in ⋯. ⋯ has a Word forms
  row (the ṣarf pass, in the label sheet; its kicker carries the counter, since the sheet covers
  the chip's place); the action bar keeps its seven buttons. Wide screens, including iPad, use one
  row: sentence navigation, Split, Group, Undo/Redo, More, Library and Settings.
- **Sheets on a phone** (`ui/Sheet.tsx`, mobile §4a–4g): every menu is a sheet over the action
  bar (which slides away), one at a time; on its side, docked beside the rail. Contents, the
  inspector, notes, How it works and the `?` sheet are full-height modal sheets (`Sheet modal full`
  with `SheetHead`, `sheetPanel`, `SheetScroll`, `SheetFooter`; `ui/Modal` renders one on a phone),
  12 px from the top. The label flow's
  menus share one non-modal sheet: EditorView keeps `Sheet` + `SheetSlot` up while a menu is open
  or the advance is coming (`flow.advancing`, `flow.groupNext`), and each menu renders
  `SheetContent` into it under `usePhone()` (`label/Anchored.tsx` does it for the group, relation,
  preset and implied-word menus; `LabelPopover` and `SplitPopover sheet` for theirs), so content
  swaps in place. It closes by ×, a drag down, the phone's Back (one history entry) or Esc, never
  by a tap outside. ⋯ is a modal `Sheet` with `SheetHead`. The sheet's height (and the keyboard's
  under it) goes to `setBottomInset` (the cursor stays 12 px above it).
- **The phone keyboard** (`ui/keyboard.ts`, mobile §4j): while a field has focus and the visual
  viewport is shorter, `:root[data-keyboard]` with `--keyboard-inset`, `--visible-top`,
  `--visible-height`: sheets sit on it, the focused field in a sheet scrolls into view, the action
  bar hides (`useKeyboard()`), the toast rises above it. The editor's toast (`ui/Toast` `place`)
  carries ⋯'s messages: 8 px above the action bar or chip, under the app bar over any sheet.
- **Touch, at any width** (`useTouch()`, mobile §2b.3, §4e–4i): no key chips (`ui/Kbd` hides
  itself; `keep` only under "With a keyboard"), menus' search fields wait for a tap (the dialog
  takes focus),
  the hint line speaks taps (`keymap.ts` `tapHint`), press and hold (500 ms) lifts a word: let go
  to start picking (`vimRuntime.holdToPick`), drag to move it (`render/useDragMove.ts`); without
  the hold the finger scrolls. Outside taps count on their click (`ui/outside.ts`), never on
  pointerdown, so a swipe closes nothing. Split by taps: the first letter, then the last; on a
  phone Make part goes straight on to the label menu.
- **Workspace shortcuts**: Library, Vocab, Info (`InfoModal`: steps, keys, colour key) and
  Settings. The Settings popover is anchored at the gear; on phones, use ⋯. Suggestions (position
  qualifiers in the Inspector) and Generated text (the reading panel) are off by default and kept
  in localStorage. My terms and the account follow the switches.
- Icons: Lucide via `ui/Icon` names only. Modals: `ui/Modal` (native `<dialog>`).

## Diagram (spec §15; computed in `core/diagram/scene.ts`, drawn by `render/Diagram.tsx`)

The host is at least the scroller's width (`scene` `minWidth`; the SVG export: 960), 8px grid.
On phones: the compact set (`GEOMETRY.compact`, carried as `Scene.geo`; `docs/HANDOFF-mobile.md`
§3c); on phones and touch the scroller follows the cursor and fades its edges
(`render/useDiagramScroll.ts`); bracket labels slide into the visible part of their bracket.
Tile width = ceil8(max(text + 16 + max(0, 16·letters − 40), chips + 16, 56)). Words right-to-left, 48px gap; parts of one word 8px apart on a shared tint. Per part:
tile y16 h80 · class chip y112 h34 · role chip y154 h44 · bar y208 h8 in the colour of its
position (a head word shows its group's). Chip heights fit Amiri's ink, not just the line box.
Implicit nodes: dashed ghost tiles "(هو)" at their anchor. Groups: bracket rows from y248,
+108 per row; level = 1 + tallest child, labels that collide take extra rows; a discontinuous
group's bracket is dashed over non-members and sits below what it overlaps. Under each bracket:
construction label (template filled from facets, dashed when untyped) then the group's role chip.
The text root (cx/nass) is not drawn. Relations: arcs above the words, off until toggled or just
drawn, with 34 px captions staggered if their widths collide. Alternatives: a marker that opens
the inspector. Text widths are measured in the browser (core stays DOM-free).

## Editor state and interaction

- `editor/store.ts`: `useDoc` (the spec document, reading/picks, op history of {op, inverse},
  vocab marks; `loadDoc` resets history), `useView()` (the current view), and `useUi` (tool,
  selection, Group picks, Relate source, popover, notes/inspector, relation arcs, refusal).
- Every edit is a spec `Op` through `apply(op)` (refused, with a message, if it would break an
  integrity invariant). Build ops with the pure helpers in `packages/core/src/ops/edit.ts`
  (with a test), never by mutating state.
- Keys (one table, `editor/keymap.ts`; letters/digits by `e.code`, so an Arabic layout works):
  h l ← → neighbours (RTL: ← is the next word), w b reading order, j ↓ parent, k ↑ child, 0 $,
  n N next/previous needing work, f hints, Enter = click, 1 2 3 type, r role, c construction,
  s split, o implied word, a relate, v visual (Space, g), x erase, . repeat, u / Ctrl+R undo/redo
  (Ctrl/Cmd+Z too), i inspector, m notes, t word forms (the ṣarf pass), - collapse, [ ] sentences,
  ? key sheet. Esc: the advance only → the menu → the ṣarf pass → hints/fill/relate/visual → a
  waiting tool → the selection. No single key fires
  while typing, behind a modal, or inside a popover, menu or card. f hints only nodes on screen.
- Keys outside the diagram (same table, section "Contents, vocab and terms", mode `list`;
  `ui/roving.ts`): h l ← → / k j ↑ ↓ / Home End through squares, tabs and rows (each list one
  roving Tab stop, `ui/Tabs` included), Enter opens, `/` to the search (vocab, My terms), Esc in a
  search clears it then leaves it for the list, ↓ from a search to the first result. Handoff
  §3g.
- Previews (never save): `/preview/blank`, `/preview/split`, `/preview/examples/ex01…ex08`.
- History: every do/undo/redo is a log entry (`useDoc.unsaved`); autosave sends `{doc, log}`;
  `loadDoc` restores the stacks from the API's `history`. Opening a sentence saves it as the
  learner's place in the book (`PUT /api/books/:slug/position`).

## Motion

Full spec: `docs/HANDOFF-labelling-flow.md` §5. Principles: purposeful (show where things come
from), quick (≤ 300 ms each, most 200), physical (arrive decelerating, leave accelerating and twice
as fast; the spring only for a role chip landing), still text (Arabic letters never move on their
own; containers do).

- **Never hard-code a duration, delay or easing.** Tokens and primitives live only in
  `styles/motion.css` (`--dur-instant|fast|normal|moderate`, `--ease-standard|enter|exit|spring`,
  `--stagger`, `--advance-pause`) and mirror in `ui/motion.ts` (`DUR`, `ADVANCE_PAUSE`,
  `TOAST_HOLD`); a drift test keeps them equal.
- Presence: `usePresence(open, exitMs)` + `data-motion="pop|pop-up|modal|toast"` and
  `data-state`. One-shots: `.m-land .m-rise .m-line .m-fade`; staggered children: `data-stagger` +
  `staggerIndex(i)`. Transitions: `.m-glide .m-grow .m-fill .m-move .m-tile .m-state .m-press`
  (every button gets `m-state m-press` from `buttonClass`).
- `render/appear.tsx`: `<Appear as cls>` animates only elements that mount after the first
  paint — nothing animates on page load, and a re-render never replays an entrance.
- Brackets and arcs fade, never draw on, and hide while words move. Reduced motion: one `:root` override
  zeroes every duration; appearing things still fade over 100 ms; JS timers use
  `useReducedMotion()`.

## Type scale

caption Inter 12/16·600 uppercase +0.05em · small 14/20 · body 16/24 · subhead 20/28·600 ·
title 32/40·600 · ar.label Amiri 16/24 (Arabic minimum) · ar.chip 20/28·700 ·
ar.body 24/40 · ar.heading 32/48·700 · ar.sentence 40/56 · ar.display 56/72·700.

## Testing

Vitest + Testing Library for components. Playwright for e2e and screenshots (see the
`webapp-testing` skill; this repo uses the Node `@playwright/test` API rather than Python;
browsers come from devenv).
E2E covers all eight spec examples (`e2e/examples.spec.ts`) and building an analysis in the UI
(`e2e/building.spec.ts`). Phones: `npm run e2e:phone -w @tarkeeb/web` runs `e2e/phone/` on a
360px Android (Chromium) and an iPhone (WebKit): no page wider than the screen, no field under
16px. `e2e/phone/cards.spec.ts` checks the full-height sheets (×, drag, Back, focus back), Save to
vocab bank on screen, key chips only under "With a keyboard", the simulated keyboard (a smaller
visual viewport) and the toast. With `SHOTS=<dir>`, `-- screens` saves every page at 390×844,
820×1180 and 844×390, and each sheet.
Phase 6 checks (`docs/mobile-plan.md`, "Checking"): `phone/states.ts` lists every phone state
(pages, each sheet and menu); `a11y.spec.ts` walks them (every control named in the ARIA tree,
44 × 44 outside the diagram, 24 × 24 in it, the sheets' dialog roles, picking); `touch.spec.ts`
drives Chromium's own touch input over CDP (long press, swipe, hold and drag, the sheet's
handle), which the pointer-event specs skip; `perf.spec.ts` runs the practice sentence
(`phone/practice.ts`, shared with `benchmark.spec.ts`) with the CPU 4× slower (Event Timing INP,
long frames, the advance); `devices.spec.ts` sweeps iPhone SE, iPhone 15 Pro Max, Pixel 7 and
iPad Mini, upright and on their side, in both engines.
