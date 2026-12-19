# Tarkeeb on phones and tablets: the plan

For the Android and iOS projects, see [Test and release Tarkeeb on Android and iOS](mobile-app.md).

Branch `mobile-ui` (2026-11-27). Make the whole app, labelling included, work on a phone and with
touch. Decisions and why: `docs/decisions.md`, "Phones and touch". UI rules: the `tarkeeb-ui`
skill; motion: `docs/HANDOFF-labelling-flow.md` §5. **The spec for phases 2–5:
`docs/HANDOFF-mobile.md`**, designed on the canvas's "Phones and touch" page. Each phase ends with
its "Built" screenshots back on that page.

## Decided (user, 2026-11-27)

1. Phones get **full labelling**.
2. The diagram on a phone **scrolls and follows the cursor**, with smaller tiles and an overview,
   rather than shrinking to fit.
3. On touch, a menu's **search field is focused only when tapped**.
4. Following the cursor **animates the scroll** (300 ms), an exception to §5g.
5. Phases 2 and 3 run in **parallel worktrees branched from `mobile-ui`**; phase 4 needs both.

## How it responds

| Name | Query (`ui/breakpoints.ts` `MEDIA`) | Changes |
|---|---|---|
| `compact` | `(width < 640px)` | Layout: app bar, bottom action bar, bottom sheets, smaller tiles |
| `short` | `(height < 500px)` | A phone on its side: a 48 px bar, the action bar as a rail, sheets docked beside it |
| `touch` | `(pointer: coarse)` | Behaviour: no key hints, search focused on tap, long-press to drag |
| `hover` | `(hover: hover)` | Hover styles only here |

Layout follows the width; behaviour follows the input. An iPad (820–1024px, coarse) keeps the wide
layout and popovers but gets the touch rules. In React: `useCompact()`, `useShort()`, `useTouch()`.

## What broke at phone width (measured 2026-11-27, before phase 0)

- Toolbar wraps to five rows: 265 px of an 844 px screen. On its side, only the tiles show.
- Diagram: at least 960 px wide (`hostMinWidth`, `core/diagram/scene.ts`) with short sentences
  centred in it, and it opens scrolled to the far right: a 2-word Qiṣaṣ sentence shows no tiles
  at 390 px; ex01 shows one word of four. At 820 px, ex03's construction labels sit mid-bracket,
  out of view.
- Popovers have fixed widths from core (role 400/456, split 520, implied word 432): the role menu
  makes the page 543 px wide and the phone zooms out.
- Keyboard assumptions: search fields focus on open (the phone keyboard covers half the screen on
  every advance), key chips everywhere, Shift/Ctrl-click to pick several words, drag-to-move fights
  scrolling.
- The corner buttons (Library, Info, Settings) are fixed bottom-left over the diagram.
- Fine already: sign-in, the Library, the Contents panel, the type step (336 px).

## Phases

S/M/L is rough size. Every phase ends with its canvas frames updated and `npm run e2e:phone`
passing.

### Phase 0: Groundwork (S) — done

- [x] **0a** Decisions logged (decisions.md, "Phones and touch"); HANDOFF §1 and §12.4 updated.
- [x] **0b** `ui/breakpoints.ts`: `MEDIA` and `useMedia` / `useCompact` / `useShort` /
  `useTouch`; `styles/breakpoints.test.ts` rejects any `@media` feature not in `MEDIA`.
  `ui/motion.ts` takes its reduced-motion query from there.
- [x] **0c** Playwright projects `phone` (Galaxy S8, 360 px, Chromium) and `iphone` (iPhone 14,
  WebKit) run `e2e/phone/`: no page wider than the screen, no field under 16 px, every page at
  rest and the sign-in page. `SHOTS=<dir>` screenshots every page at 390×844, 820×1180 and
  844×390 (`e2e/phone/screens.spec.ts`).
- [x] **0d** Quick fixes: hover styles under `(hover: hover)`; no tap flash; `touch-action:
  manipulation` on controls and diagram nodes; `100dvh`; the card header's actions wrap (ex03 was
  765 px wide); the Library bar's buttons and the term form's kind picker wrap; vocab and My terms
  search at 16 px on touch. `viewport-fit=cover` moved to phase 2.

### Phase 1: Design on the canvas (M) — done

- [x] **1a** The canvas's "Phones and touch" page: the prototype in eleven states at 390×844 (blank,
  type, split, role, search, picking, a new group, waiting on the sentence, complete, overview, ⋯),
  Contents, Inspector, Notes, vocab, My terms, an iPad (820×1180) and a phone on its side (844×390).
- [x] **1b** Prototype A: the practice sentence by touch, with a tap counter: **31 taps** (the
  desktop: 31 clicks, 49 keys).
- [x] **1c** "Motion on phones": rows 43–53 and timeline M1.
- [x] **1d** `docs/HANDOFF-mobile.md`. The user's answers to its six questions are in its §2a
  (items 6–11).

### Phase 2: Chrome on phones (M) — worktree from `mobile-ui` — done (branch `mobile-chrome`)

The phone chrome shows when the screen is compact, or short with touch (`usePhone()`, decisions.md).

- [x] **2a** A slim top bar (`AppBar` in `editor/Toolbar.tsx`; 56 px, 48 on its side): ‹ · title ▾
  (Contents) · › (filled with a ring when complete) · ⋯ (`editor/MoreMenu.tsx`: Notes, Inspector,
  Relations, Reading, Export, Vocab bank, Library, How it works, Settings; a popover across the
  width until phase 4's sheet). The type switch and Role ▾ leave the bar; the sheet does their job.
- [x] **2b** A bottom action bar in thumb reach (`editor/ActionBar.tsx`): Split · Group · Relate ·
  Implicit · Erase · Undo · Redo, 56 px buttons, still one-shot (a second tap puts a waiting tool
  down). It slides away while a menu is open (row 49; `--dur-brisk`). On its side (short + touch) it
  is a rail at the right edge and stays. `viewport-fit=cover` and safe-area padding arrived with it.
- [x] **2c** The corner buttons fold into ⋯ on a phone (`CornerControls` draws nothing there;
  `SettingsPanel` is shared).
- [x] **2d** The card header reflows (title and counts, then the status; one row on its side); the
  pill, readings, notes on fit, Relations and Export leave it. Outside NORMAL the pill becomes the
  chip above the action bar (`ModeChip` in `editor/ModePill.tsx`): "PICKING (2) · Preset… · Cancel
  · Group them", or the mode's text and Cancel in relate, fill and hints.
- [x] **2e** Vocab (table → cards, the banks as three segments, an entry opens under its card), My
  terms (one column, rows stacked), the Library's bar (two rows), What's new and sign-in at 360 px;
  every tap target on them at least 44 px (`e2e/phone/pages.spec.ts`).
- [x] The iPad (wide and coarse): the toolbar in two rows (§3e); Role ▾ and the Vocab label go.

### Phase 3: The diagram at phone width (L, `packages/core`) — done (worktree `mobile-diagram`)

- [x] **3a** No more empty diagram: the scene's minimum width is a parameter (`minWidth`: the
  scroller's width), not 960 (the SVG export keeps 960). A sentence opens at its first word (the
  right end) or centred on the cursor; a relayout keeps the cursor's word still instead of jumping
  to the far right.
- [x] **3b** `GEOMETRY.compact` in core (tile y12 h64, Amiri 32, gaps 32, side margin 16, class
  chip y88, role chip y120 h28, bar y158 h6, brackets from y184 +88, no row captions); the scene
  carries its geometry (`Scene.geo`). Picked with `usePhone()`, as the phone chrome (frame M draws
  it on its side); text measured at the compact
  sizes (tokens `--ar-sentence-compact`, `--ar-chip-compact`); Arabic never under 16 px. The eight
  examples' scene tests run at both sizes.
- [x] **3c** Follow the cursor (`render/useDiagramScroll.ts`): every cursor move centres the node,
  clamped, 300 ms `--ease-standard` (`ui/motion.ts` `EASE`, `cubicBezier`), a jump with reduced
  motion; on compact and touch. The bottom inset is `useDiagramView.bottomInset`
  (`setBottomInset`, 0 until phase 4's sheet feeds it): the node is kept 12 px above it.
- [x] **3d** Bracket labels stay on screen: a group's labels slide into the part of its bracket
  that shows (`follow.ts` `keepIn`, one CSS custom property per bracket, set in the scroll event).
- [x] **3e** Faded edges (32 px of paper, on compact and touch). The overview: kept; its button
  (`render/OverviewToggle`) sits at the card header's end, as frame A draws it.

### Phase 4: Labelling by touch (L) — done (worktree `mobile-touch`)

- [x] **4a** `ui/Sheet.tsx`: `Sheet` (the frame: grip, 1:1 drag that closes past ⅓ or on a flick
  faster than 0.5 px/ms and else snaps back, the phone's Back through one history entry, a scrim
  and focus kept inside when modal, docked beside the rail on its side), `SheetHead`, and for the label
  flow `SheetSlot` + `SheetContent`: the editor keeps one non-modal sheet up and each menu
  renders its content into it, so a tap on another word or the advance swaps the content in
  place. The label, group, relation, preset, implied-word and split menus render there under
  `usePhone()` (`label/Anchored.tsx`, `label/LabelPopover.tsx`, `SplitPopover.tsx`), as popovers
  everywhere else. Closing: ×, a drag, Back, Esc (no tap-outside on a phone). ⋯ is a modal sheet.
- [x] **4b** Type and role steps in the sheet (80 px types, Split under them); on touch, at any
  width, the search field shows but takes focus only on a tap (the menu's dialog takes it), the
  field is 16 px, and no key chip shows (`ui/Kbd` hides itself on touch; the key lists keep theirs).
  Constructions are 56 px rows, English then Arabic.
- [x] **4c** The advance in the sheet: the sheet stays up while the next part (or group) is
  coming (`flow.advancing`, `flow.groupNext`); the old content stays, fading, holding the height,
  until the next fades in; the action bar stays away; `setBottomInset` keeps the cursor 12 px
  above the sheet, which stops 160 px under the bar so the word shows. Measured: the next part's
  content arrives at about 195 ms and fades in over 200 (designed 180 + 200).
- [x] **4d** Group, construction, relation, preset and implied-word menus in the same sheet.
- [x] **4e** Split: letter keys wrap (64 × 72); tap the first letter, then the last (a third tap,
  or a tap on the one marked letter, starts again); dragging works (the finger's capture is let
  go); Make part goes straight on to the type step; Split stays there while the part has two or
  more letters.
- [x] **4f** Picking by touch: Group in the action bar, or press and hold a word and let go
  (`vimRuntime.holdToPick`); taps toggle; the chip offers Group them · Preset… · Cancel.
- [x] **4g** Press and hold (500 ms, 8 px slop) lifts a word (1.04, `--shadow-pop`, a 10 ms
  vibration); then a drag moves it into a group; without the hold the finger scrolls
  (`render/useDragMove.ts`). A tap on the diagram's background counts on its click on touch, so a
  swipe never deselects.
- [x] **4h** The hint line speaks taps on touch (`keymap.ts` `tapHint`, §4i's table).
- [x] **4i** `e2e/phone/benchmark.spec.ts`: the practice sentence by taps only, **30 taps** in
  both phone projects (the design's 31 counted a tap on the last letter, which the split marks
  already). `e2e/phone/sheet.spec.ts`: the sheet's ways to close, no key chips, 44 px targets with
  it open, the cursor above it after each advance, split by taps, press and hold, reduced motion.

### Phase 5: Cards and pages (M) — done (worktree `mobile-cards`)

- [x] **5a** Inspector and Notes on a phone (`usePhone()`): full-height modal sheets (`ui/Sheet`
  `full`: 12 px from the top, a scrim, one column, docked beside the rail on its side) instead of
  cards below the sentence card; the iPad keeps the cards. Their header is the sheet's: "Inspector
  · Part" over the word, "Notes" over the word and its class chip; Notes pins Save to vocab bank
  in a footer (`SheetFooter`), above the keyboard when it is up. Opened from ⋯ (or `i` / `m`),
  closed by ×, a drag, Back, Esc or the scrim; focus goes back to the opener (`ui/focus.ts`).
  `data-own-keys` and Esc (a field first) hold inside, Ctrl/⌘ undo and redo reach through.
- [x] **5b** Contents (`library/ContentsPanel.tsx`) is a full-height sheet on a phone: tabs, book,
  list and legend scroll as one, the list down to the legend (no 440 px stop), Library and Vocab
  bank in the footer. Keys and Tab stops as before; on touch the filter waits for a tap (the
  current square has focus).
- [x] **5c** The I'rab | Tarkib tabs side by side in one 44 px row on a phone (the "Generated
  text" heading kept for screen readers), the lines at Amiri 20/32. On touch, How it works has its
  steps in taps and a Taps list (`keymap.ts` `TAPS`, `KeyList.tsx` `TapList`) before the colours,
  the keys last under "With a keyboard"; the `?` sheet is "Taps and keys", the same way. Key chips
  `keep` only under "With a keyboard". On a phone both are full-height sheets (`ui/Modal` renders
  one there), so Back closes them instead of leaving the page.
- [x] **5d** The phone keyboard (`ui/keyboard.ts`, started in `main.tsx`): while a field has focus
  and the visual viewport is 80 px or more shorter than the layout viewport, the root carries
  `data-keyboard`, `--keyboard-inset`, `--visible-top` and `--visible-height`; every sheet's bottom
  sits on the keyboard and it fits what shows; the focused field in a sheet is scrolled into view;
  the action bar stays hidden (the rail stays). The label flow's sheet reports the keyboard in its
  cover, so the cursor stays above both (the one change to phase 4's code for 5d). The editor's
  toast (⋯'s "Copied the text.", "Export failed: …"; before, only read out) sits 8 px above the
  action bar or the chip, under the app bar over any sheet, and above the keyboard.
- [x] `e2e/phone/cards.spec.ts`: Inspector, Notes, Contents and How it works open full height and
  close by ×, a drag and Back with focus back; Save to vocab bank on screen; no key chip on touch
  outside "With a keyboard"; with a simulated keyboard (a smaller visual viewport) the sheet's
  bottom and the focused field are above it and the action bar is hidden; the toast's places; the
  side sheet beside the rail. `cards-screens.spec.ts` takes the screenshots.

### Phase 6: Check and ship (S) — checked by machine (on `mobile-ui`, with `master` merged in)

What a person with a phone would check, done as far as a machine can (the user asked for it);
what is left needs the phone itself.

- [x] **6a** Screen readers, through the tree they read: `e2e/phone/a11y.spec.ts` walks every
  phone state (`phone/states.ts`: the pages, each label sheet, split, picking, ⋯, Inspector,
  Notes, Contents, How it works) in both engines: every control has a name, the label sheet is a
  non-modal dialog named for its step with the diagram still reachable, a full-height sheet is
  modal and the app behind it hidden (checked in Chromium's own accessibility tree, as TalkBack
  gets it), with focus back on its opener, picking is a "Picking words" toolbar and picked tiles say so. Targets: 44 × 44
  outside the diagram, 24 × 24 inside it and in the grammar map's canvas. An axe-core audit (WCAG
  2.2 AA and AAA contrast) ran once over the same states. Fixed on the way: the page behind a
  modal sheet was not hidden (TalkBack ignores aria-modal); the diagram's fold toggles were 20 px;
  the diagram's name spoke keys on touch; the map's attribution link was 15 px and the vocab
  bank's "Seen in" link 17; names without their visible text; How it works not scrollable by
  keyboard; the action bar outside a landmark. Left: the grammar map's subtitle contrast (6.58:1)
  and its nodes' names, from `master`.
- [x] **6b** Phones, emulated: `touch.spec.ts` drives Chromium's own touch input (a long press
  lifts and buzzes once with no selection or menu; a swipe scrolls natively and lifts nothing; a
  lifted word drags without the diagram or page scrolling; a swipe leaves the sheet up; the
  handle snaps back or closes). `perf.spec.ts` runs the practice sentence with the CPU slowed 4×:
  median tap 160–176 ms, p75 200–216, the slowest (INP) 256–304 ("needs improvement", not
  "poor"); the advance's next content at 242–260 ms, settled by 510–526 (designed 180 / 380),
  measured on a busy laptop. Worth a look if real phones feel slow: the scene relayout behind
  the slowest taps. `devices.spec.ts` sweeps iPhone SE (320 px), iPhone 15 Pro Max,
  Pixel 7 and iPad Mini, upright and on their side, in both engines. Fixed on the way: 320 px
  (the Library's Continue card, the action bar's buttons at 43 px) and the iPad's 36 px type
  switch and 28 px readings picker.
- [x] **6c** The canvas's Built rows (phases 2–5, and "Built (2026-11-29): checked by machine"
  for phase 6), the `tarkeeb-ui` skill (phones throughout,
  the phase 6 checks under Testing), decisions.md, and the What's new entry (`2026-11-29`, to be
  re-dated if it ships another day).
- [ ] **By hand, on a phone** (what no emulator gives): VoiceOver and TalkBack speaking; iOS
  Safari's own keyboard and the page panning under it; a real vibration; Back from the browser's
  own gesture. The user tried phases 4 and 5 on their phone and reported them working.

## Motion additions (designed in 1c; the full table, rows 43–53: `docs/HANDOFF-mobile.md` §5)

The rules hold: nothing over 300 ms, leaving twice as fast as arriving, the spring only for a role
chip landing, Arabic letters never move on their own.

| What | Appears | Leaves |
|---|---|---|
| Sheet | slides up · 300 · enter | slides down · 150 · exit |
| Dragging the sheet | follows the finger 1:1 | a flick or past ⅓ closes it (150); else it snaps back (200, standard) |
| The advance in the sheet | new content fades in · 200 · enter, after the 80 ms pause | old content fades · 100 · exit; the sheet stays put |
| Following the cursor | scroll · 300 · standard | — |
| Long-press lift | tile to 1.04 and `--shadow-pop` · 200 · enter | drops as today |
| Action bar | back up · 200 · enter | slides down · 150 · exit, under a sheet or the keyboard |
| Overview | scale · 300 · standard | same |

Reduced motion: sheets fade in over 100 ms without sliding; scrolling jumps.

## Checking

- `npm run e2e:phone -w @tarkeeb/web`: the phone checks on Chromium and WebKit (with phase 6's
  `a11y`, `touch` (Chromium only), `perf` (Chromium only, CPU 4× slower) and `devices` specs).
- `SHOTS=<dir> npm run e2e:phone -w @tarkeeb/web -- screens`: screenshots (taken in the `phone`
  project only).
- `npm test`: includes the media-query check.
