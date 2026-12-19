# Tarkeeb — phones and touch handoff

> **For the coding agent.** Read this whole file before writing code for phases 2–5 of
> `docs/mobile-plan.md`. It specifies the app on a phone and by touch: the layout, the bottom
> sheet, labelling by taps, and the motion added on top of `docs/HANDOFF-labelling-flow.md` §5.
>
> Where this file and `docs/HANDOFF.md` or `docs/HANDOFF-labelling-flow.md` disagree, **this file
> wins** at compact widths and on touch. At 640 px and wider with a mouse, nothing here changes
> the app.
>
> **Answers to the open questions (user, 2026-11-27):** all six as suggested; they are folded into
> §2a (items 6–11), §4d and §4h below, and §8 records them.
>
> **Labelling today:** choose اسم / فعل / حرف, then a role or precise type in the mixed
> menu. The other label is optional; Skip moves on. See
> [Type first, then optional labels](decisions.md#type-first-then-optional-labels-2026-12-18).
> Review stays in the sheet and returns to the same question. Group is a manual tool:
> starting it after a group-role pick brings nearby parts back below the app bar, without
> suggesting a group. The branch marker opens the readings at Alternatives. The one sheet,
> Arabic-only choices, 44 px controls and tap-to-focus search still apply.

---

## Links

The design canvas is private to the user until they share it. If you can't open it, this file is
the full spec.

| What | Link | Look at |
|---|---|---|
| **Phones and touch** page | https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4#page-mobile | Everything here |
| A · Try it (press Play) | https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4#play-MobTry | The practice sentence by touch, with a tap counter |
| Layout and rules | `#artboard-MobMap` | The zones of the phone editor, breakpoints, tap count |
| Motion on phones | `#artboard-MobMotion` | Rows 43–53, timeline M1 |
| B–K · the prototype in other states | `#artboard-MobType`, `-MobSplit`, `-MobRole`, `-MobSearch`, `-MobVisual`, `-MobGroup`, `-MobWaits`, `-MobComplete`, `-MobOverview`, `-MobMore` | Each sheet and mode |
| Other screens | `#artboard-MobContents`, `-MobInspector`, `-MobNotes`, `-MobVocab`, `-MobTerms` | Full-height sheets, cards, forms |
| L · iPad · M · on its side | `#artboard-MobTablet`, `#artboard-MobLandscape` | Wide layout with touch rules; the rail and side sheet |

**Where the prototype is simpler than the build** (build it as this file says):

- Only ذَهَبْتُ splits, and only into ذَهَبْ + تُ. Relate, Implicit, Contents, Preset… and the ⋯
  items show a message instead of opening.
- Dragging a lifted word only says what it would do (§4f).
- The phone's Back button, the keyboard and `visualViewport` can't be shown in a canvas frame.
- The prototype measures nothing: its diagram positions are fixed numbers from §3c. The app
  measures text as it does now (`core/diagram/scene.ts`, with the compact geometry set).

---

## 1. Goal

The whole app, labelling included, works on a 360 px phone with a finger, and as well with a
keyboard and mouse as before. On a phone the practice sentence takes **31 taps** from blank to
Complete (the desktop takes 31 clicks or 49 keys). No page is ever wider than the screen, nothing
the learner taps is under 44 px, no field is under 16 px, and Arabic is never under 16 px except in
the overview (§4h).

## 2. Decisions

### 2a. Decided by the user (2026-11-27, `docs/decisions.md` "Phones and touch")

1. Phones get full labelling.
2. The diagram scrolls and follows the cursor, with smaller tiles and an overview; it doesn't
   shrink to fit.
3. On touch, a menu's search field is focused only when tapped.
4. Following the cursor animates (300 ms), an exception to the labelling handoff's §5g.
5. Phases 2 and 3 are built in parallel worktrees from `mobile-ui`; phase 4 needs both.
6. **Make part goes straight on** to the type step of the word's first part; there is no Done.
   The type step offers Split while a part has two or more letters, so a third part costs one
   more tap (§4d). The practice sentence: 31 taps.
7. **Every menu is a bottom sheet on compact**, one at a time, and it **covers the action bar**
   (the bar slides away under it): room for the diagram beats Undo in reach mid-menu. The label
   sheet is non-modal (§4a).
8. **Press and hold does two jobs** (resolves plan items 4f and 4g): after 500 ms the word lifts;
   let go and picking starts with that word; drag and it moves into the group under the finger
   (today's drag-to-move). A swipe without the hold scrolls.
9. **Notes and Inspector stay behind ⋯**: at 360 px the app bar has no room for more.
10. **On its side** (`short`): a 48 px app bar, the action bar becomes a rail at the right edge,
    and sheets dock beside the rail, 360 px wide, so Undo stays in reach (frame M).
11. **The overview stays**, built last in phase 3 (3e), and dropped if it doesn't earn its place
    in use.

### 2b. Decided in this handoff (change them if you disagree, and log the change)

1. **Contents, Inspector and Notes are full-height sheets** with a scrim (modal: they replace the
   cards), one column, at 12 px from the top. Notes keeps Save to vocab bank pinned at the bottom.
2. **⋯ holds everything that left the bar**: Notes, Inspector, Relations, readings (when the
   analysis has them), Export, Vocab bank, Library, How it works, Settings. The title opens
   Contents. The type switch and Role ▾ are gone on compact: the sheet does their job.
3. **On touch at any width** (an iPad too): role chips and menu rows are at least 44 px tall, key
   chips are hidden, the hint line speaks taps.
4. **iPad** (wide and coarse): the single wide editor bar and its popovers stay. Split, Group,
   undo/redo, Library and Settings stay visible; less-used actions live in More. Tapping a word
   opens its menus.

---

## 3. Layout on compact (`(width < 640px)`)

### 3a. The editor, top to bottom (frame A; zones in `#artboard-MobMap`)

| Zone | Spec |
|---|---|
| App bar | 56 px, paper, with a subtle bottom edge. Outlined 44 px controls: ‹ · title button (place over "Sentence n of m ▾"; opens Contents) · › (filled ink when complete, no permanent ring) · ⋯ |
| Workspace | Dotted gold backdrop; scrolls vertically under the bar with 8 px padding and extra bottom room for the action bar or sheet |
| Card | Full width; radius `--radius-panel`; `--shadow-card`. Keep "Sentence n", the word and part count, progress and save status together, beside the 44 px overview button. A subtle divider separates the diagram. The non-normal mode is shown by the chip |
| Diagram | Horizontal scroller, no scrollbar, height = the scene's height (transition 300, standard). 32 px faded edges in paper on a side that can scroll (§5 row 52) |
| Hint line | 14/20 `--gold-900`, padding 10 16 12, top border `--border-subtle`, `aria-live="polite"`. Texts in §4i |
| Generated text | Optional reading panel, off by default (⋯ → Settings → Generated text). The I'rab, Tarkib and Sarf tabs are 44 px tall with Arabic above English; the list is Amiri 20/32 |
| Picking chip | Only while picking: 56 px, ink, radius 16, 8 px from the sides, 8 px above the action bar. "PICKING (n)" caption · Preset… · Cancel (underlined text) · Group them (paper button, disabled below 2 picks) |
| Action bar | 72 px (4 px padding, 12 px bottom, plus `env(safe-area-inset-bottom)`), paper, subtle top edge. Seven equal buttons, 56 px tall: icon 20 over a 12/16 500 label: Split · Group · Relate · Implicit · Erase · Undo · Redo. The pressed tool has a graphite fill and an underlined label. Still one-shot |
| Toast | Ink, radius 12, 16 px from the sides; 8 px above the action bar (above the chip while picking); under the app bar (top 64) while a sheet is up |

The wide-screen workspace shortcuts (Library, Vocab, Info, Settings) are in ⋯ on a phone.

`viewport-fit=cover` goes into `index.html` with the action bar (phase 2b); the bar and the sheets
pad by `env(safe-area-inset-bottom)`.

### 3b. Other pages on compact

The browse pages share the editor's paper header and outlined controls, not its sticky layout.
A short Back label keeps its full accessible destination.

- **Library:** brand and account on the first row; What's new, Vocab and Grammar on one row below
  them, even at 320 px.
- **Vocab bank** (frame `MobVocab`): Back and title; then a 44 px search with 16 px text alongside
  Export. The bank tabs stay below the header. The table becomes one card per entry: English and
  the word (Amiri 32 700), then a definition list (plural kind, root, seen in).
- **My terms** (frame `MobTerms`): the header puts search on its own row. In the body, the list
  and then the form make one column; the kind picker wraps; selects and form fields are 48 px tall
  with 16 px text.
- **Grammar map:** Back and title, then the three route tabs in one 44 px row. Map search remains
  on the canvas. **What's new:** Back and title only. Sign-in is unchanged.

### 3c. The diagram's compact geometry (phase 3b; `core` gets a second geometry set)

| | Standard (today) | Compact |
|---|---|---|
| Side margin | 80 | 16 |
| Gap between words | 48 | 32 |
| Gap between parts of a word | 8 | 8 |
| Tile | y16, h80, Amiri 40/56, radius 16 | y12, h64, Amiri 32/44, radius 14 |
| Class chip | y112, h34, Amiri 16 | y88, h34, Amiri 16 |
| Role chip | y154, h44, Amiri 20 700 | y128, h38, Amiri 18 700 |
| Bar | y208, h8 | y176, h6 |
| First bracket row | y248, +108 per row | y204, +102 per row |
| Construction, slot and relation labels | 34 px, Amiri 16 700 | same |
| Minimum width | 960 (`hostMinWidth`) | the scroller's width (phase 3a, both sets) |

The practice sentence is 664 px wide in the compact set: about half of it shows at 390 px. Tile
widths follow the same formula with the compact sizes; Arabic never goes under 16 px. Heights
leave room for Amiri's descenders and marks. The editor and SVG use the same label boxes. Relation
captions sit on their arc crests, with at least 8 px between tiers when their widths collide.

### 3d. On its side (`(height < 500px)`, frame M)

App bar 48 px. The card header is one 44 px row. The action bar is a 72 px rail at the right edge,
seven 46 px buttons. A sheet docks beside the rail (360 px wide, full height under the bar, left
border and a −8 px shadow) instead of rising from the bottom; the diagram keeps the rest and follows
the cursor in it.

### 3e. iPad (wide and coarse, frame L)

The wide layout: sentence navigation, common analysis tools and workspace shortcuts in one row,
with word-anchored popovers. The touch rules of §2b.3 apply.

---

## 4. Components and interaction

### 4a. `ui/Sheet` (phase 4a)

- Rendered when `useCompact()` (or `useShort()`, docked); the same menus render as today's popover
  otherwise. One sheet at a time.
- **Non-modal** for the label flow's menus (type, role, construction, relation, preset, implied
  word, split): no scrim, the diagram stays tappable, a tap on another node swaps the sheet's
  content (rule 11 of the label flow). **Modal** with a 32 % ink scrim for Contents, Inspector,
  Notes and ⋯.
- Anatomy: handle 36×4 (`--border-default`) in a 24 px drag zone; header row: Back (44, only where
  the step has one), a caption kicker over the word in Amiri 24 700, Close (44). Body scrolls;
  padding 0 16 24. Max height 780 px (phone height minus the bar); its height is its content's.
- Closing: ×, a drag down (§4g), the phone's Back (push a history entry when it opens; `popstate`
  closes it, like Esc), Esc with a keyboard. Focus follows `ui/focus.ts`: in on open (not into the
  search field on touch), back to the cursor on close.
- The action bar hides while a sheet is up (§5 row 49). While a sheet is up, the node it is about
  is scrolled above it (§4h).

### 4b. The label sheet (frames B, D, E, G)

The title shows the Arabic word first, with the current label beside it in smaller type and a
line wrap if needed. Back, Close, Browse all and footer actions are outlined and at least 44 px.

- **Type**: three Arabic buttons, right to left, with no key badges or search. The footer offers
  Split when possible and Leave out when the part has no labels.
- **Mixed search**: roles and precise types, short groups headed الإعراب and الصرف. Picking one
  opens a single-kind follow-up; Skip works from either list. Review and undo appear only when
  there is something to review or undo. Options and group headings omit English glosses.
- **Group role and construction**: separate from the word flow; role chips and right-aligned
  Arabic construction rows are still at least 44 px high. Best fit first.
- Search is **not focused** on touch. Tapping the field brings up the keyboard (§4j); typing
  ranks as on desktop.

### 4c. The advance in the sheet

Picking the second label, skipping or leaving out moves on. The same sheet stays docked between
parts; the next question opens after the 180 ms interval, without waiting for a chip animation.
Reduced motion skips the interval and the step slide. With nothing left the sheet closes, without
a grouping prompt. Finishing a group's role can still open another group or slot; otherwise the
cursor waits on the sentence's label.

### 4d. Split (frame C)

The sheet shows one 64×72 key per grapheme (Amiri 32), in reading order. Tap the first letter of a
part, then its last (a second tap on another letter makes the range; a tap on a selected single
letter, or a third tap, starts again); dragging across the keys works too. Selected keys: 2.5 px ink
edge, `--gold-100`. **Make part** (filled) cuts and goes straight on: the sheet's content steps
forward to the type step of the word's first part (§5 row 46's motion). That type step offers
Split again while the part has two or more letters, for a third part.

### 4e. Picking several words (frame F)

Group in the action bar, or press and hold a part, starts picking. Taps add or remove top-level
parts. A check marks a picked member and brackets mark the current word; neither changes its
case edge. The chip offers Group them (≥ 2), Preset… and Cancel; Group again, or Cancel, leaves. Group them opens the construction step in the sheet.

### 4f. Press and hold

500 ms without moving more than 8 px lifts the word: scale 1.04, `--shadow-pop`, a 10 ms vibration
where `navigator.vibrate` exists. Then:

- let go → picking starts with that word (or adds it when already picking);
- move → today's drag-to-move (`render/useDragMove.ts`): the word follows the finger and drops into
  the group under it.

The tile needs `touch-action: pan-x pan-y` until the hold fires, then the drag takes over
(`setPointerCapture`); `-webkit-touch-callout: none` and `user-select: none` on tiles; the
context menu is suppressed on tiles only.

### 4g. Dragging a sheet

The drag zone (handle and header, not its buttons) has `touch-action: none` and captures the
pointer. The sheet follows the finger 1:1, never above its resting place. On release: past ⅓ of
its height, or a flick faster than 0.5 px/ms, it closes (150, exit) from where it is; else it
snaps back (200, standard).

### 4h. Following the cursor, and the overview

- Every cursor move (a tap, the advance, `n`, zooming back) scrolls the diagram so the node is in
  the middle, clamped to the ends (300, standard; a jump with reduced motion). When a sheet is up,
  the workspace also scrolls so the node's box is 12 px above the sheet's top.
- A new analysis opens scrolled to its first word (the right end in RTL), or to the cursor.
- **Overview** (the magnifier): the scene scales to the scroller's width (`transform: scale(k)`,
  origin top left), the scroller stops scrolling, its height follows. The current scroll becomes
  the starting transform (`translateX(−scrollLeft)`) so nothing jumps. A tap on a word zooms back
  to it with the cursor there. Chips are about 9 px in the overview: it shows the sentence's shape,
  not its labels. Built last in phase 3; dropped if it doesn't earn its place in use (§2a.11).

### 4i. The hint line on touch (phase 4h)

From the keymap's same conditions; the first that applies:

| Condition | Text |
|---|---|
The menus show the available choices directly, without a second hint under the diagram. Hints
still explain active tools such as Split, picking and Overview. Reaching the end of the word
labels does not show a grouping prompt; grouping starts from the Group tool or a deliberate pick.

### 4j. The phone keyboard (phase 5d)

`visualViewport`: while it is smaller than the layout viewport, the sheet sits on top of the
keyboard (its bottom = the visual viewport's bottom) and the focused field is scrolled into the
part that shows. The action bar stays hidden while the keyboard is up. The toast sits above both.

### 4k. Screen readers

The sheet is `role="dialog"` with `aria-modal="false"` (label menus) or `"true"` (full-height
sheets) and the menu's label. The chip is `role="toolbar"` "Picking words"; tiles keep
`aria-pressed` for the cursor and add ", picked". Phase 6a tests VoiceOver and TalkBack.

---

## 5. Motion (rows numbered on from the labelling handoff's §5d)

The rules hold: nothing over 300 ms, leaving twice as fast as arriving, the spring only for a role
chip landing, Arabic letters never move on their own. New keyframes go into `styles/motion.css`
(`m-sheet-in`, `m-sheet-out`, `m-fade-out`, `m-toast`) with their `ui/motion.ts` mirrors.

| # | Element | Trigger | Appears | Leaves | Notes |
|---|---|---|---|---|---|
| 43 | Sheet | A menu opens on compact | translateY 100 % → 0 · 300 · enter | → 100 % · 150 · exit | Docked (short): translateX from the rail's side, same timings |
| 44 | Dragging a sheet | Drag zone pulled down | follows the finger 1:1 | past ⅓ or a flick > 0.5 px/ms: closes · 150 · exit from where it is; else snaps back · 200 · standard | Content never moves inside it |
| 45 | The advance in the sheet | A role is set and another part needs one | new content fades in · 200 · enter, after the 80 ms pause | old content fades · 100 · exit | Timeline M1; the sheet stays |
| 46 | Type → role in the sheet | A type is tapped | roles step in from +16 px · 200 · enter, stagger 30 | types out at once | As rows 3–4 |
| 47 | Following the cursor | The cursor moves | scrollLeft · 300 · standard | — | Exception to §5g (user). Reduced motion: jumps |
| 48 | Press-and-hold lift | 500 ms held on a word | scale 1 → 1.04, `--shadow-pop` · 200 · enter | back · 200 · standard | The Arabic scales with its tile |
| 49 | Action bar | A sheet or the keyboard comes up / goes | back up · 200 · enter | slides down · 150 · exit | The rail (short) stays |
| 50 | Picking chip | Picking starts / ends | rise · 200 · enter | fade · 100 · exit | The count changes in place |
| 51 | Overview | The magnifier; a tap on a word | scale to the width · 300 · standard; scroller height · 300 | back to the word · 300 · standard | Starts from the scroll position |
| 52 | Faded edges | The diagram can scroll that way | opacity · 200 · standard | same | 32 px paper gradients |
| 53 | Toast | A message | rise from +8 px · 200 · enter | fade · 100 · exit | Position in §3a |

**Timeline M1 · the advance inside the sheet** (a role tapped on تُ; مِنَ is next)

| t (ms) | What happens |
|---|---|
| 0 | Role chip lands on the tile (300, spring). The cursor brackets move immediately. The diagram starts following (300, standard). The sheet's content fades out (100, exit) |
| 100–180 | The 80 ms pause; the sheet stays, empty |
| 180 | The type step for مِنَ fades in (200, enter), its buttons rising 30 ms apart |
| 380 | Settled: inside timeline C's 400 ms. A tap during the swap goes to the new content |

**Timeline M2 · a tap on a dashed word, no sheet up**

| t (ms) | What happens |
|---|---|
| 0 | Cursor brackets appear immediately. The diagram follows (300). The sheet slides up (300, enter); the action bar slides down (150, exit) |
| 0 / 30 / 60 | The type buttons rise (200 each) |
| 300 | Settled |

**Reduced motion**: sheets fade in over 100 ms without sliding and fade out; following, zooming and
the overview jump; the lift shows its shadow without scaling; a dragged sheet still follows the
finger.

**Never animates on phones**: scrolling the learner does, pinch zoom, the sheet's height while its
content swaps (it changes at once, so options never slide under a finger), and the keyboard's
arrival (the sheet sits on the visual viewport, no extra motion).

---

## 6. Build map

| Phase | Builds | Main files |
|---|---|---|
| 2a–2c | App bar, ⋯ sheet content, the action bar, `viewport-fit=cover`, corner controls folded into ⋯ | `editor/Toolbar.tsx`, a new `editor/ActionBar.tsx`, `editor/CornerControls.tsx`, `index.html` |
| 2d | Card header reflow, the picking chip | `editor/SentenceCard.tsx`, `editor/ModePill.tsx` |
| 2e | Vocab cards, My terms, Library / What's new / sign-in at 360 | `vocab/`, `terms/`, `library/` |
| 3a–3b | Minimum width = scroller width; the compact geometry set; scene tests at both sizes | `packages/core/src/diagram/scene.ts` |
| 3c–3e | Follow the cursor, bracket labels kept on screen, overview, faded edges | `render/Diagram.tsx` |
| 4a–4e | `ui/Sheet`; the label, group, construction, relation, preset and implied-word menus in it; split by taps | `ui/Sheet.tsx`, `editor/label/`, `editor/SplitPopover.tsx` |
| 4f–4g | Picking by touch, press and hold, drag | `editor/vimRuntime.ts`, `render/useDragMove.ts` |
| 4h–4i | Hint line in taps; the phone benchmark | `editor/nav.ts` hints, `e2e/phone/benchmark.spec.ts` |
| 5a–5d | Full-height Contents, Inspector, Notes; Info and `?` taps first; the keyboard | `library/ContentsPanel.tsx`, `editor/Inspector.tsx`, `editor/NotesCard.tsx`, `editor/InfoModal.tsx` |

## 7. Tests and acceptance

- `npm run e2e:phone` (Chromium 360, WebKit 390) stays green: no page wider than the screen, no
  field under 16 px. Add: every tap target in the editor at least 44 × 44; no visible key chip on
  touch; the sheet opens on a tap and closes with ×, a drag and Back.
- **Benchmark**: the practice sentence from `/preview/blank` to Complete by taps only, in at most
  31 taps, in both phone projects.
- Following: after each advance the cursor's node is fully inside the scroller and above the sheet.
- Reduced motion: no transform animations run (`prefers-reduced-motion` emulated).
- The desktop suite (`npm run e2e`) is unchanged.

## 8. Answered questions (user, 2026-11-27: "do your suggestions")

1. Skip the split's Done? **Yes**: Make part goes straight on; Split stays in the type step (§2a.6).
2. Keep the action bar above the sheet? **No**: the sheet covers it (§2a.7).
3. One press and hold for picking and moving? **Yes** (§2a.8).
4. Notes or Inspector in the app bar? **No**, behind ⋯ (§2a.9).
5. On its side: the rail and side sheet? **Yes** (§2a.10).
6. Keep the overview? **Yes, built last**, dropped if it doesn't earn its place (§2a.11).
