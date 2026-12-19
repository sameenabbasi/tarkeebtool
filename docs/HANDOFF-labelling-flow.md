# Tarkeeb — labelling flow and motion handoff

> **For the coding agent.** Read this whole file before writing code. It adds two things to the app that `docs/HANDOFF.md` set up:
> 1. A **new labelling flow**: clicking a word that isn't labelled asks for its type, then its role, then moves on to the next word by itself.
> 2. A **motion system**: one set of durations and curves, and an exact animation spec for every menu and state change.
>
> Where this file and `docs/HANDOFF.md` disagree, **this file wins** for the topics it covers (§9 lists every change). The ground rules in `docs/HANDOFF.md` §0 still apply. Stop and ask the user wherever it says **ASK**.
>
> Save this file as `docs/HANDOFF-labelling-flow.md` and add a pointer to it in `CLAUDE.md`.

> **Answers to §10 (user, 2026-11-22):** 1 — jump to the next unlabelled part (default). 2 — don't
> switch to Connect; only announce it (default). 3 — **a search field** in the role step for the full
> role list, instead of the All roles toggle. Where §2b, §4d and §7 mention "All roles", read
> "search field".

---

## Links

The design canvas is private to the user until they share it. If you can't open it, this file is the full spec: every number you need is written here.

| What | Link | Look at |
|---|---|---|
| Canvas | https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4 | All pages |
| **Labelling flow** page | https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4#page-flow | Everything in this handoff |
| Working prototype (press Play) | https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4#play-FlowPrototype | The flow and its timing, end to end |
| A · Click a word: pick its type | https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4#artboard-FlowType | Type step, exact layout |
| B · Pick its role | https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4#artboard-FlowRole | Role step for a verb, toolbar mirroring |
| C · The next part opens by itself | https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4#artboard-FlowNext | State right after a role is picked |
| Labelling flow · states | https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4#artboard-FlowStates | State diagram (§3b is the full table) |
| Every menu, animated | https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4#artboard-MotionGallery | 12 looping demos at the real timings |
| Motion spec | https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4#artboard-MotionSpec | Tokens, curves, component table |
| Editor frames (existing) | `#artboard-Labelling`, `#artboard-Split`, `#artboard-Hidden`, `#artboard-Settings`, `#artboard-Info`, `#artboard-Notes`, `#artboard-Vocab`, `#artboard-Tokens`, `#artboard-ColourKey` (append to the canvas link) | Screens the motion spec also covers |

**Where the prototype is simpler than the build** (build it as this file says, not as the prototype behaves):

- Keys 1 / 2 / 3, S, Backspace and Esc are not wired in the prototype; the canvas forbids page-wide key handlers.
- "Split into parts" does nothing there; the sample word ذَهَبْتُ is already split.
- The prototype says "Complete" once every part has a role. In the app a sentence is complete only when links are done too (`docs/HANDOFF.md` §5b). See §3d.
- The toolbar's type switch only mirrors the choice there; in the app it also edits.
- The popover jumps between two fixed heights there; in the app it follows its word (§4b).

---

## 1. Goal

**Before:** select a word, set its type in the toolbar, open Role ▾, pick a role, click the next word, repeat. Four or five clicks per part, half of them on the toolbar.

**After:** click a word that isn't labelled → pick its type → pick its role → the next unlabelled part's type picker is already open. Labelling the sample sentence is 13 clicks with the pointer never leaving the sentence. The toolbar stays for **changes**: split, connect, hidden word, phrase, erase, and re-typing a part.

Why it works (design-skills rationale):

- **Hick's law** (`skills/hicks-law`): asking for the type first cuts the role list from 23 to at most 13 (اسم) or 5 (فعل, حرف).
- **Doherty threshold** (`skills/doherty-threshold`): the next picker is ready 380 ms after a role is picked, under the 400 ms threshold.
- **State machine** (`skills/state-machine`): one explicit machine with guards (§3b), so no click lands in an undefined state.

---

## 2. Decisions

### 2a. Decided by the user / in the design

| Area | Decision |
|---|---|
| Trigger | Clicking a part with **no role** opens the label popover. A part with no type opens on the **type** step; a part with a type but no role opens on the **role** step |
| Steps | Type (اسم / فعل / حرف) → role menu filtered to that type, in **one popover** that changes step |
| Advance | After a role is picked, the **next unlabelled part** (reading order, wrapping) opens by itself |
| Labelled parts | Clicking a labelled part only **selects** it. Clicking its **role chip** reopens the role step |
| Toolbar | Still there for specific changes; its type switch mirrors the popover |
| Motion | Every menu and state change animates, following the designer-skills motion guidance (`motion-system`, `animation-principles`, `micro-interaction-spec`) |
| Suggestions | Off by default (Settings switch, remembered per browser). When on, the role step starts with a Suggested row |

### 2b. Decided in this handoff (change them if you disagree, and log the change in `docs/decisions.md`)

| Area | Default | Why |
|---|---|---|
| Animation tech | **CSS keyframes and transitions + one small React hook** (`usePresence`, §5c). No animation library | Tokens stay in CSS; reduced motion is handled in one media query; nothing here needs physics or gestures |
| Popover positioning | **`@floating-ui/react`** (`offset`, `flip`, `shift`, `arrow`, `autoUpdate`, `transform: false`) | Handles viewport flipping and the caret; `transform: false` positions with `left/top`, which CSS can transition for the glide |
| Popover state | UI-only Zustand slice, **not** in zundo history | Undo should undo grammar, not menus |
| Undo granularity | Picking a type is one undo step; picking a role is another | Matches "every edit is a pure graph transform" |
| Role list | Show roles marked `common: true` (the ones on the canvas). An **All roles** text button at the bottom reveals the rest | The canvas shows the common set; the full `roles.json` set needs a way in. Replaces the old "search field" idea |
| Toolbar Role ▾ | Opens the **same popover** on the role step, under the selected part | One role menu in the app, not two |
| All labelled, not linked | No popover; the last part stays selected; announce "All parts labelled. Next: connect them (C)" | A sentence isn't complete until it's linked; don't jump tools on the user |
| Sentence change, route change | Content fades (§5d rows 27–28) | Not drawn on the canvas; kept deliberately plain |
| Links | **Fade**, never draw on; hidden while words move (§5e F) | The diagram never shows a wrong in-between state |

---

> **Labelling today (2026-12-18):** Start on an untyped part with اسم / فعل / حرف. The same
> panel then offers a mixed search with الإعراب (roles) and الصرف (precise types under the chosen
> root). Picking either offers the other; Skip keeps the labels already recorded and advances.
> There is no Ask both switch or post-labelling grouping strip. Back changes the question and
> Undo changes the document. The choices and headings are Arabic-only; the search accepts
> Arabic, English and the Latin keyboard scheme. The header leads with the Arabic word in a
> compact right-to-left line; its current label is smaller, and Back, Close and the optional
> actions use outlined controls. See [Type first, then optional labels](decisions.md#type-first-then-optional-labels-2026-12-18).
> These decisions supersede the older prompts below. The cursor, token-based motion, reduced
> motion and next-part advance still apply.

## 3. Interaction spec — v2 · A · Vim ("cursor + verbs", 2026-11-27)

> **The ṣarf pass** (`t`, ⋯ › Word forms; word forms, word by word) is not part of this flow: its
> own state machine, keys and motion are in `docs/HANDOFF-sarf.md` §2 (rows S1–S7 in §9). Nothing
> here changes for it, and `t` does nothing while the label popover is open.

> **This section was rewritten for labelling flow v2, variant A · Vim**, the flow the user chose
> on 2026-11-27 over B · Guided and C · Palette (the record, with the benchmark and the three
> flows compared: `docs/labelling-flow-v2.md`). You decide **on the word** (anchored popovers),
> **you** pick what's next, and you learn a vim-style set of verbs. Decisions and why:
> `docs/decisions.md` "Labelling flow v2 — A · Vim". Every key is in one table,
> `apps/web/src/editor/keymap.ts`; this section never lists a key the table doesn't. The same
> rules hold on every screen (§3g).

### 3a. Terms

- **Part**: a leaf or implicit node (one tile). **Group**: a composition, drawn as a bracket with
  its construction label. **Hole**: an empty slot edge (dashed chip beside a group label).
- **Needs work**: a part without a class or a role; a group without a construction, or without a
  role when it has a parent; a hole (always).
- **Reading order** (`nav.ts`): parts right to left, then group labels bottom row first (each
  followed by its holes), then relation labels.
- **The cursor**: the one node that has DOM focus. The diagram is one Tab stop (roving tabindex:
  the cursor's node has `tabindex="0"`, every other node `-1`; role chips, fold buttons and the
  alternatives marker are never Tab stops). `useUi.selected` *is* the cursor: a node id,
  `hole:<edge>` or `rel:<relation>`. A key pressed on a focused node with no selection (after Esc
  cleared it) takes that node back as the cursor.

### 3b. State machines

**Label popover** (`label/labelFlow.ts`, a pure reducer; table-driven tests in
`labelFlow.test.ts`). The rules of v1 hold, with these changes:

| # | From | Event | Guard | Action | To |
|---|---|---|---|---|---|
| 1 | Idle, Selected | `CLICK_PART(p)` / Enter | `!p.type && !p.role` | select p; open `step: 'type'` | Type step |
| 2 | Idle, Selected | `CLICK_PART(p)` / Enter | `p.type && !p.role` | select p; open `step: 'role'` | Role step |
| 3 | Idle, Selected | `CLICK_PART(p)` / Enter | `p.role` | select p | Selected |
| 4 | any | `CLICK_ROLE_CHIP(p)`, `OPEN_ROLE` (r) | — | open `step: 'role'` (type step if p has no type) | Role / Type step |
| 5 | Type step | `PICK_TYPE(t)` (1 2 3, click) | — | commit `setType`; `step: 'role'`, `dir: 'fwd'` | Role step |
| 5b | Selected | `TOOLBAR_TYPE(t, open)` (1 2 3 on the cursor) | — | commit `setType`; open `step: 'role'` (even if the type is unchanged) | Role step |
| 6 | Role step | `BACK` (Back, Backspace in the empty field) | — | `step: 'type'`, `dir: 'back'` | Type step |
| 7 | Role step | `PICK_ROLE(r)` (Enter, 1–9, click) | — | commit `setRole`; `phase: 'exit'`; start the advance | Advancing |
| 8 | Advancing | timer (180 ms) | next part needs work | select it; open its popover | Type / Role step |
| 9 | Advancing | timer | none left | close; keep p; announce "All parts labelled — v to select a group, then g." | Selected |
| 10 | Type, Role step | Esc, Close, click outside | — | `phase: 'exit'`; focus → the cursor (synchronously) | Selected |
| 11 | Type, Role step | `CLICK_PART(q)` | `!q.role` | glide to q | Type / Role step |
| 12 | Type, Role step | `CLICK_PART(q)` | `q.role` | close; select q | Selected |
| 13–15 | | split | | as v1 (S on the type step; closing after a cut opens the first new part) | |
| 16 | Advancing | click, tool, undo, any key but those below | — | cancel the advance first, then handle the event | per event |
| 16b | Advancing | Esc (`CANCEL_ADVANCE`) | — | **only** cancel the advance; the part stays selected and focused | Selected |
| 16c | Advancing | 1 2 3, Enter (type-ahead) | — | finish the advance now (rule 8), then the key acts on the part that opened (1 2 3 = `PICK_TYPE`) | Type / Role step |
| 17 | any | a toolbar tool waits for a click | — | close the popover | the tool |
| 18 | any | undo, redo | — | close at once; keep the selection if it still exists | Selected |

**Cursor modes** (`vim.ts`, pure; `vimRuntime.ts` carries them out). The mode pill in the card
header shows which one is on.

| Mode | Pill | Entered by | Motions | Enter / verbs | Left by |
|---|---|---|---|---|---|
| Normal | `NORMAL` | default | move the cursor | Enter = what a click does; verbs act on the cursor | — |
| Visual | `VISUAL (n)` | `v` (range from the cursor), `Space`, Shift+←/→, Shift/Ctrl/⌘-click | extend the range (contiguous, reading order, same family: parts or groups) | `Space` toggles one node (gaps are fine); `g` or Enter groups → construction menu → role menu | Esc, `v`, grouping |
| Relate | `RELATE ذَهَبْ → ?` | `a` on a node, or More → Relate | move the cursor to the target | Enter or `a` opens the relation menu (source → cursor) | Esc, a relation picked |
| Fill | `FILL مجرور` | Enter or a click on a hole | move to the filler | Enter or a click fills the slot | Esc, filled |
| Hints | `HINTS` | `f` | — | letters typed pick the node with that hint (home row first: a s d f g h j k l ; then q w e r …, two letters when there are more nodes). Only nodes whose hint would be on screen get one (a wide diagram scrolls sideways), so the shortest letters go to what you see | Esc, a pick, a miss; returns to the mode it came from |

**Esc** steps back one thing at a time: a pending advance (only that) → the open menu → hints,
fill, relate or visual → a waiting tool → the selection. Pure function `escAction`, tested.

**One-shot tools.** Split and Group stay on the bar; Relate, Add an implied word and Erase live in
More on wide screens. Each acts once on the cursor or selection or waits for a target, then
springs back. Group with picks groups at once; with none it waits for clicks. Relate marks its
source; Implicit opens the implied-word menu on the cursor's part; Erase erases the cursor's node.
Esc or More → Cancel tool puts down a waiting tool.

### 3c. Keyboard

Every key: `apps/web/src/editor/keymap.ts` (one table: id, keys, label, when, modes). It feeds the
global handler, `aria-keyshortcuts`, the `<Kbd>` hints, the Info modal's key list, the `?` key
sheet and the which-key hint line. Summary:

| Keys | Does |
|---|---|
| `h` `l` / `←` `→` | Neighbour on screen (RTL: `←` / `h` is the next word in reading order) |
| `w` `b` | Next / previous in reading order |
| `j` / `↓` · `k` / `↑` | Down to the parent bracket · up to the child you came from, else the head child, else the first |
| `0` `$` · `n` `N` | First / last part · next / previous node that needs work |
| `f` + letters | Jump hints |
| `Enter` | What a click does on the cursor (part: type → role; group: construction → role; hole: fill) |
| `1` `2` `3` · `r` · `c` | Type اسم / فعل / حرف then the role menu · role menu · construction menu |
| `s` · `o` · `a` · `v` `Space` `g` · `x` · `.` | Split · implied word · relate · visual, toggle, group · erase · repeat the last labelling, then move on |
| `u` / Ctrl+Z · Ctrl+R / Ctrl+Shift+Z | Undo · redo |
| `i` · `m` · `-` · `[` `]` · `?` · `Esc` | Inspector · notes · collapse · previous / next sentence · key sheet · step back |

Rules: letters and digits match `e.code` (KeyH, Digit1, Numpad1), symbols their character or
usual key, so an Arabic layout works. No single key fires while typing in a field or while a
modal is open (`dialog[open]`, `[aria-modal="true"]`). Verbs ignore key repeat; motions repeat.
Inside a popover, a menu (`role="menu"`) or a card (the inspector and notes, `data-own-keys`) its
own keys win (1 2 3, S, Esc); only Ctrl/⌘ undo and redo reach through. Enter and Space are the
diagram's only when focus is in it (a focused button or link keeps its own).

**Menus are search first** (`ui/SearchMenu.tsx`, shared by role, construction, relation, preset
and implied-word menus): the field has focus from the first paint; ↑ ↓, Ctrl+J/K, Ctrl+N/P move a
highlight (`aria-activedescendant`; options `role="option"` in `role="group"`s), ← → too with an
empty field (RTL); Enter picks the highlight, which starts on the top result and returns there
whenever the query changes; 1–9 pick the first nine options (small key hints) and are never
typed, except 3 and 7 once a query has begun (ع and ح in Latin search, `docs/latin-search.md`;
the hints then drop them); Backspace in the empty field steps back (role → type, a group's role → its construction);
Esc closes and focus returns to the cursor, or to the control the menu was opened from (Role ▾
in the toolbar). Popovers keep Tab inside themselves (`ui/focus.ts` `keepTabInside`, non-modal):
the label, group, relation, preset and implied-word menus, and `ui/Popover` (the split popover,
Settings, the account menu), which also moves focus in when it opens. The type step has no field:
1 2 3, ← → and S as before. Search is the core's ranked search (`rankTerms`): فاعل, fa'il, faa'il,
fail and subject all find فاعل first.

### 3d. Next step, completion, status

- **After a part's role** the next part that needs work (reading order, wrapping) opens 180 ms
  later (exit 100 + pause 80), its menu fully in by 380 ms. Grouping never starts by itself: after
  the last part the live region and the hint line say "All parts labelled — v to select a group,
  then g".
- **After a group's role** (or a root's construction) the next *other* group or hole that needs
  work opens the same way (`nav.nextTodo(…, 'inner')`), but **never the sentence's own group**
  (the one under the text root, `nav.isTopGroup`): grouping may still be under way, and the app
  can't know it is finished without analysing. With nothing else left, the cursor moves to the
  sentence's label without opening anything (`nav.sentenceTodo`), and the hint line and the live
  region say "Grouping done? Enter labels the sentence. More to group? Go to a word, then v." The
  which-key line on that label reads Enter "label the sentence", k "into it", f "jump to a word".
- **`.`** repeats the last labelling (type and role, or construction and role) on the cursor —
  each its own undo step — then moves the cursor (no menu) to the next node of that kind that
  needs work, so `.` can be pressed again.
- **Completion** (from any edit, not only the advance): when the status turns Complete, Next
  becomes the toolbar's one filled button, focus moves to it and "Sentence complete." is
  announced.
- **Focus is never lost.** Leaving popovers hand focus to the cursor in the same render; a focus
  keeper puts it back on the cursor whenever an edit, undo or redo leaves it on `<body>`; modals
  return it to their opener once their exit has played.
- The header's status and Saved are unchanged (§3d of v1).

### 3e. Screen reader

- The diagram host is `role="group"` named "Diagram. Arrow keys or h j k l move; Enter labels;
  ? lists the keys."; each node's accessible name is its text plus its labels.
- The mode pill is `role="status"` (a mode change is announced). One polite live region carries
  the flow's announcements ("ذَهَبْ: فعل. Next: تُ, choose its type.", "All parts labelled — …",
  "Grouping done? Enter labels the sentence. …", "Sentence complete.").
- Menus: `role="dialog" aria-modal="false"`, a combobox field with `aria-activedescendant`, a
  listbox of options; an option's name says "current" when it is the node's value.
- Toolbar tools, Undo/Redo, Notes, Inspector and ‹ › carry `aria-keyshortcuts` from the keymap.

### 3f. Suggestions (setting on)

Unchanged from v1 (the Settings switch, `tarkeeb.suggestions`; the inspector's مقدم/مؤخر).

### 3g. Outside the diagram: the same rules on every screen

The keymap's last section, "Contents, vocab and terms" (mode `list`), carries the flow's rules to
the rest of the app; `ui/roving.ts` applies it (`rovingKey`, `gridStep`, `useSlashToSearch`,
`searchFieldKey`) and `ui/focus.ts` gives focus back (`useOpener`, `giveBack`, `panelEscape`). The
`?` sheet and the Info modal list it with the editor's keys.

| Keys | Does |
|---|---|
| `h` `l` / `←` `→` | Previous / next square or tab (the particles grid is right to left) |
| `k` `j` / `↑` `↓` | The square or row above / below; `↓` from a search goes to its first result; `↑` from the first result goes back to the search |
| `Home` `End` | First / last square, tab or row |
| `Enter` | Open the focused sentence, book, tab or entry |
| `/` | Go to the search (vocab bank, My terms), from anywhere on the page |
| `Esc` | In a search: clear it, then leave it for the list. In a field: leave it. In a panel, card or menu: close it, and focus goes back to what opened it |

Never while typing in a field (there only ↑ ↓ move, and only out of a search), never behind a
modal, never with Ctrl, ⌘ or Alt. Letters match `e.code`, so an Arabic layout works.

- **Contents panel** (`library/ContentsPanel.tsx`): on open, the chapter filter has focus when
  there is one (search first), else the current sentence's square. The squares, the tabs
  (Contents ↔ Books) and the book list are each **one Tab stop** with a roving tabindex (the
  square you last focused keeps it). ← → step through the shown squares in sentence order; ↑ ↓
  go to the square above or below in the same block, and past a block's edge to the chapter or
  section row before or after it; rows step up and down in reading order (an open row's contents
  follow it). This is structural, not measured across blocks, so it holds while a row is still
  opening. ↓ from the filter goes to the first chapter. Enter opens (a square goes there; a row
  opens or closes; a book shows its contents with focus on its square). Tab stays inside; Esc
  closes it from anywhere in it and focus goes back to the toolbar's title.
- **Tabs** (`ui/Tabs.tsx`: Contents/Books, I'rab/Tarkib, the vocab banks): one Tab stop on the
  chosen tab; ← → (h l), Home, End move focus along them; Enter or Space picks (manual
  activation, so arrowing never switches the view on its own).
- **Library**: the header links, Continue, every book card and the vocab tiles are links in page
  order, each with the global `:focus-visible` ring; Enter opens. (No search or filter there.)
- **Vocab bank and My terms**: the search has focus on open (My terms: the English field when a
  role menu's "Add as my term" sent the Arabic name); `/` comes back to it; Esc clears it, a
  second Esc leaves it for the list (the open entry's row, else the first); ↓ goes to the first
  result; ↑ ↓ (j k) move along the entries (h j k l in the particles grid), and up from the first
  goes back to the search. My terms' search is the core's ranked search (Arabic, English or id).
- **Panels and cards** (the inspector, notes, a vocab entry, the term form): Esc in a field leaves
  the field (focus goes to the panel, and the field commits as on blur); Esc again (or ×) closes
  it, and focus goes back to what opened it: the toolbar button, or the cursor for `i` / `m`; a
  vocab entry's row, or Add; a term's Edit button. A new vocab entry and Edit on a term put focus
  in the form's first field.
- **Menus**: More, Settings and the account menu (`ui/Popover`) take focus when they open, keep Tab
  inside, and Esc gives focus back to their button. Export ▾ focuses its first item; ↑ ↓ move;
  Esc or Tab close it and focus goes back to Export. The Info modal and the key sheet (native
  `<dialog>`, `aria-modal`) give focus back to their opener after their exit.

---

## 4. Components (visual spec)

Values are tokens from `docs/HANDOFF.md` §7. For the current editor palette, see
[Gold & Graphite](decisions.md#gold--graphite-editor-2026-12-18). Px are on the 8 px grid.

### 4a. Word tile states

| State | Border | Text | Extra |
|---|---|---|---|
| Unlabelled | 2px **dashed** graphite edge | `--text-ink` | — |
| Typed, no grammatical case or role | 2px solid graphite edge | ink | Square type tag below |
| Has a role or grammatical case | 2px solid `--case-<case>-edge` | `--case-<case>-text` (`none` → ink) | Round role tag and case bar; case can be inherited or overridden |
| Current word | unchanged | unchanged | Outer ink brackets, separate from the true keyboard focus outline |
| Picked / relation source | unchanged | unchanged | Small check for a group pick; hollow endpoint for a pending relation |

Tile: height 80, radius 16, `--surface-paper`, Amiri 40/56. Parts of one word sit 8 px apart on a `--fill-subtle` group background, radius 20.

### 4b. Label popover (container)

| Property | Value |
|---|---|
| Surface | `--surface-paper`, 1px `--border-subtle`, radius 16, padding 16, gap 16, `--shadow-pop` |
| Width | Type step **336**. Role step **400** for فعل and حرف, **456** for اسم |
| Anchor | The part's **column** (tile + chips + bar), so it rides down when layers are added |
| Placement | `bottom`, `offset(8)`; centred on the part; `shift` inside the 960 px card host; `flip` to `top` with 16 px padding when it doesn't fit below |
| Caret | 18×10 svg, top −9 px, fill paper, 1px `--border-subtle` stroke; x from Floating UI `arrow`. Flipped: at the bottom, rotated 180° |
| Layer | Portal to `document.body`, above the card and toolbar |
| Close | 44×44 icon button (Lucide `x`, 18 px, stroke 1.75), `aria-label="Close"` |

### 4c. Type step

- **Header:** "TYPE OF" (Inter 12/16, 600, uppercase, +0.05em, `--text-muted`) over the part (Amiri 24/32, 700). Close button on the right.
- **Options:** grid of 3, gap 8, `dir="rtl"` so اسم is on the right. Each is a `<button>`: height 88, 1.5px `--border-default`, radius 12, paper. Arabic only, Amiri 32/40, 700. Key chip in the top-left corner: 20 px tall, padding 0 6, 1.5px border with a 2.5px bottom, radius 4, Inter 12/14, 600: **1**, **2**, **3**.
- Hover: background `--fill-subtle`. Focus: 2.5px ink outline, offset 2.
- **Footer:** 1.5px `--border-subtle` top rule, padding-top 8. On the left, a 44 px text button: Lucide `scissors` 16 + "Split into parts" + key chip **S**. On the right, muted 12/16: key chip **Esc** + "later".

### 4d. Role step

- **Header:** Back button (44×44, 1.5px `--border-default`, radius 8, Lucide `arrow-left` 18), then "ROLE · فعل" (caps; the type in Amiri, no caps) over the part (Amiri 24/32, 700). Close on the right.
- **Groups** (gap 16). Each heading shows the Arabic name (Amiri 16, 700) once. Then the chips:
  `dir="rtl"`, wrap, gap 8. English glosses remain searchable.
- **Chips:** `<button>`, height 44, radius 22, padding 0 16, Amiri 20/28, 700, 1.5px border in the case edge colour, case fill, case text colour. Followers are drawn in `none` colours until linked (they take the head's colour, `docs/HANDOFF.md` §5c).
- **All roles:** a text button under the last group (Inter 14/20, 500, underlined, 44 px tall). It reveals the non-common roles in their case groups, and changes to "Common roles".

**Role menu by type** (ids from `roles.json`; add `common: true` to each of these):

| Type | Group (label · English) | Case | Roles, in order: id · Arabic |
|---|---|---|---|
| اسم | مرفوع · raf' · nominative | raf | `fail` فاعل · `naib_fail` نائب فاعل · `mubtada` مبتدأ · `khabar` خبر |
| اسم | منصوب · nasb · accusative | nasb | `maful_bihi` مفعول به · `hal` حال · `tamyiz` تمييز |
| اسم | مجرور · jarr · genitive | jarr | `ism_majrur` اسم مجرور · `mudaf_ilayh` مضاف إليه |
| اسم | تابع · follower · takes its head's colour | follow | `naat` نعت · `badal` بدل · `matuf` معطوف · `tawkid` توكيد |
| فعل | فعل · verb · case shown where it has one | per role | `fil_madi` فعل ماضٍ (none) · `fil_mudari_marfu` فعل مضارع مرفوع (raf) · `fil_mudari_mansub` فعل مضارع منصوب (nasb) · `fil_mudari_majzum` فعل مضارع مجزوم (jazm) · `fil_amr` فعل أمر (none) |
| حرف | حرف · particle · no case of its own | none | `harf_jarr` حرف جر · `harf_atf` حرف عطف · `harf_nasb` حرف نصب · `harf_jazm` حرف جزم · `harf_nafy` حرف نفي |

Behind **All roles**: every other role whose `types` includes the part's type (اسم: `ism_kana`, `khabar_inna`, `maful_mutlaq`, `maful_lahu`, `maful_maahu`, `khabar_kana`, `ism_inna`, `zarf`), in its case group.

`roles.json` entry shape: `{ "id", "ar", "en", "types": ["ism"], "case": "raf" | … | "follow", "relation": "subj" | null, "common": true }`.

### 4e. Editing a label from the bar

The word's picker replaces the old type switch. More → Edit role (or `r`) opens the role step for
the selected part. The role chip in the diagram opens the same step.

---

## 5. Motion system

### 5a. Principles

1. **Purposeful.** Motion shows where a thing came from or went: a menu grows from its word, a label lands under it.
2. **Quick.** Nothing waits on animation. Most moves are 200 ms. No single animation is longer than 300 ms.
3. **Physical.** Arrivals decelerate, departures accelerate, and leaving is twice as fast as arriving. The spring is used for one moment only: a role chip landing.
4. **Still text.** Arabic letters and harakat never move or fade on their own. Containers move; the script stays put.

### 5b. Tokens — `apps/web/src/styles/motion.css`

This file and `motion.ts` (§5c) are the **only** places a duration, delay or easing may be written. Import it after `tokens.css`.

```css
:root {
  /* durations */
  --dur-instant: 50ms;   /* press feedback */
  --dur-fast: 100ms;     /* exits, selection ring, switch, key selection */
  --dur-normal: 200ms;   /* most enters, step changes, chips, lines, tabs */
  --dur-moderate: 300ms; /* label landing, card growth, glide, notes card, modal */

  /* easing */
  --ease-standard: cubic-bezier(0.2, 0, 0, 1);     /* moving between states */
  --ease-enter: cubic-bezier(0, 0, 0.2, 1);        /* arriving (decelerate) */
  --ease-exit: cubic-bezier(0.3, 0, 1, 0.3);       /* leaving (accelerate) */
  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1); /* role chip landing only */

  /* choreography */
  --stagger: 30ms;        /* per item; capped at 4 steps (120ms) */
  --advance-pause: 80ms;  /* between closing one picker and opening the next */
}

/* ---------- keyframes (a missing "to" means: the element's own style) ---------- */
@keyframes pop-in        { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }
@keyframes pop-out       { to   { opacity: 0; transform: translateY(-4px) scale(0.98); } }
@keyframes pop-up-in     { from { opacity: 0; transform: translateY(4px) scale(0.98); } }  /* opens upward */
@keyframes pop-up-out    { to   { opacity: 0; transform: translateY(4px) scale(0.98); } }
@keyframes step-in-fwd   { from { opacity: 0; transform: translateX(16px); } }
@keyframes step-out-fwd  { to   { opacity: 0; transform: translateX(-16px); } }
@keyframes step-in-back  { from { opacity: 0; transform: translateX(-16px); } }
@keyframes step-out-back { to   { opacity: 0; transform: translateX(16px); } }
@keyframes land          { from { opacity: 0; transform: scale(0.6); } }
@keyframes rise          { from { opacity: 0; transform: translateY(-4px); } }
@keyframes line-in       { from { opacity: 0; transform: translateY(8px); } }
@keyframes toast-in      { from { opacity: 0; transform: translateY(16px); } }
@keyframes modal-in      { from { opacity: 0; transform: scale(0.96); } }
@keyframes modal-out     { to   { opacity: 0; transform: scale(0.96); } }
@keyframes fade-in       { from { opacity: 0; } }
@keyframes fade-out      { to   { opacity: 0; } }

/* ---------- presence: usePresence sets data-state="enter" | "exit" ---------- */
[data-motion="pop"][data-state="enter"]    { animation: pop-in var(--dur-normal) var(--ease-enter) both; }
[data-motion="pop"][data-state="exit"]     { animation: pop-out var(--dur-fast) var(--ease-exit) both; }
[data-motion="pop-up"][data-state="enter"] { animation: pop-up-in var(--dur-normal) var(--ease-enter) both; }
[data-motion="pop-up"][data-state="exit"]  { animation: pop-up-out var(--dur-fast) var(--ease-exit) both; }
[data-motion="modal"][data-state="enter"]  { animation: modal-in var(--dur-moderate) var(--ease-enter) both; }
[data-motion="modal"][data-state="exit"]   { animation: modal-out var(--dur-normal) var(--ease-exit) both; }
[data-motion="scrim"][data-state="enter"]  { animation: fade-in var(--dur-normal) var(--ease-enter) both; }
[data-motion="scrim"][data-state="exit"]   { animation: fade-out var(--dur-normal) var(--ease-exit) both; }
[data-motion="toast"][data-state="enter"]  { animation: toast-in var(--dur-normal) var(--ease-enter) both; }
[data-motion="toast"][data-state="exit"]   { animation: fade-out var(--dur-fast) var(--ease-exit) both; }

/* ---------- popover steps (dir from the label-flow state) ---------- */
[data-step-dir="fwd"][data-state="enter"]  { animation: step-in-fwd var(--dur-normal) var(--ease-enter) both; }
[data-step-dir="fwd"][data-state="exit"]   { animation: step-out-fwd var(--dur-fast) var(--ease-exit) both; }
[data-step-dir="back"][data-state="enter"] { animation: step-in-back var(--dur-normal) var(--ease-enter) both; }
[data-step-dir="back"][data-state="exit"]  { animation: step-out-back var(--dur-fast) var(--ease-exit) both; }

/* ---------- one-shot entrances ---------- */
.m-land { animation: land var(--dur-moderate) var(--ease-spring) both; transform-origin: 50% 0; }
.m-rise { animation: rise var(--dur-normal) var(--ease-enter) both; }
.m-line { animation: line-in var(--dur-normal) var(--ease-enter) both; }
.m-fade { animation: fade-in var(--dur-normal) var(--ease-enter) both; }

/* stagger: children carry style="--i: <index>" */
[data-stagger] > * {
  animation: rise var(--dur-normal) var(--ease-enter) both;
  animation-delay: calc(min(var(--i, 0), 4) * var(--stagger));
}

/* ---------- transitions ---------- */
.m-glide { transition: left var(--dur-moderate) var(--ease-standard), top var(--dur-moderate) var(--ease-standard), width var(--dur-normal) var(--ease-standard); }
.m-grow  { transition: height var(--dur-moderate) var(--ease-standard); }
.m-fill  { transition: width var(--dur-normal) var(--ease-standard); }
.m-move  { transition: transform var(--dur-moderate) var(--ease-standard); }
.m-tile  { transition: color var(--dur-normal) var(--ease-standard), border-color var(--dur-normal) var(--ease-standard), box-shadow var(--dur-fast) var(--ease-standard); }
.m-state { transition: background-color var(--dur-fast) var(--ease-standard), color var(--dur-fast) var(--ease-standard), border-color var(--dur-fast) var(--ease-standard); }
.m-press:active { transform: scale(0.97); transition: transform var(--dur-instant) var(--ease-standard); }

/* ---------- reduced motion: one switch, at the root ---------- */
@media (prefers-reduced-motion: reduce) {
  :root {
    --dur-instant: 0ms; --dur-fast: 0ms; --dur-normal: 0ms; --dur-moderate: 0ms;
    --stagger: 0ms; --advance-pause: 0ms;
  }
  /* things that appear still fade in briefly so the change is visible */
  [data-state="enter"], [data-stagger] > *, .m-land, .m-rise, .m-line, .m-fade {
    animation: fade-in 100ms var(--ease-enter) both !important;
  }
  .m-press:active { transform: none; }
}
```

### 5c. TypeScript side — `apps/web/src/ui/motion.ts`

```ts
// Mirrors motion.css. A Vitest test parses motion.css and fails if these drift.
export const DUR = { instant: 50, fast: 100, normal: 200, moderate: 300 } as const;
export const STAGGER = 30;
export const STAGGER_CAP = 4;
export const ADVANCE_PAUSE = 80;
export const TOAST_HOLD = 5000;

export function useReducedMotion(): boolean {
  const q = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const on = () => setReduced(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return reduced;
}

/** Keeps an element mounted through its exit animation. Interruptible:
 *  reopening during the exit cancels the unmount and goes back to "enter".
 *  (v2) The state follows `open` in the same render, not one effect later: a reopened popover is
 *  never inert while its new content mounts, and a closed one goes inert at once. */
export function usePresence(open: boolean, exitMs: number) {
  const [mounted, setMounted] = useState(open);
  const [state, setState] = useState<'enter' | 'exit'>('enter');
  useEffect(() => {
    if (open) { setMounted(true); setState('enter'); return; }
    if (exitMs <= 0) { setMounted(false); return; }
    setState('exit');
    const t = window.setTimeout(() => setMounted(false), exitMs);
    return () => window.clearTimeout(t);
  }, [open, exitMs]);
  return {
    mounted: mounted || open,
    state: open ? 'enter' : mounted ? 'exit' : state,
  };
}
// usage: const reduced = useReducedMotion();
//        const p = usePresence(open, reduced ? 0 : DUR.fast);
//        {p.mounted && <div data-motion="pop" data-state={p.state}>…</div>}
```

Auto-advance (effect of rule 7 in §3b):

```ts
const exitMs = reduced ? 0 : DUR.fast;
const pauseMs = reduced ? 0 : ADVANCE_PAUSE;
commit(setRole(partId, roleId));                 // one undo step
ui.setPopoverPhase('exit');                      // popover plays pop-out
ui.cancelAdvance();
ui.advanceTimer = window.setTimeout(() => {
  const next = nextUnlabelled(store.analysis, partId);
  next ? ui.open(next) : ui.allLabelled();
}, exitMs + pauseMs);                            // 180ms, or 0 with reduced motion
```

Step change inside the popover (v2): the incoming step mounts **at once** (keyed by `step`) with `data-step-dir={dir} data-state="enter"` and `animation-delay: var(--dur-fast)`, so its field has focus and keys typed mid-animation reach it; the outgoing step is drawn over it, absolutely positioned, `inert` and `aria-hidden`, with `data-state="exit"` for `DUR.fast`, then removed. The popover container itself does **not** replay `pop-in` on a step change or a glide.

Groups' auto-advance (v2, `vimRuntime.groupLabelled`): the same exit + pause (180 ms, 0 with reduced motion) after a group's role, then the next *other* group or hole that needs work opens (`nav.nextTodo(…, 'inner')`, never the sentence's own group); with none left the cursor moves to the sentence's label (`nav.sentenceTodo`) and nothing opens.

### 5d. Every animation

Property changes are written *from → to*. "enter / exit / standard / spring" are the easing tokens. Delays are from the trigger.

| # | Element | Trigger | Enter | Exit | Notes |
|---|---|---|---|---|---|
| 1 | Label popover | Click an unlabelled part; auto-advance | opacity 0→1, translateY −4→0, scale 0.98→1 · 200 · enter · origin at the caret tip (x = caret centre, y = 0) | to opacity 0, translateY −4, scale 0.98 · 100 · exit | Flipped above the word: use `pop-up`, origin at the bottom |
| 2 | Type options | Type step mounts | each: opacity 0→1, translateY −4→0 · 200 · enter · delay 0 / 30 / 60 ms | with the popover | `data-stagger`, `--i` = 0, 1, 2 in reading order |
| 3 | Type → role | Pick a type | Roles: translateX +16→0, opacity 0→1 · 200 · enter, starting at 100 ms | Types: translateX 0→−16, opacity →0 · 100 · exit | Container width 336→400/456 and height · 200 · standard, starting at 100 ms. Back mirrors it (types in from −16, roles out to +16) |
| 4 | Role chips | Role step mounts | each: rise · 200 · enter · delay `min(i, 4) × 30` ms, counted **per group** | with the popover | Suggested row (if on) has `--i: 0` and comes first |
| 5 | Popover glide | Click another unlabelled part while open; the anchor moves (card grows) | `left`, `top` · 300 · standard; caret x · 300 · standard; width · 200 · standard | — | Content swaps with no step animation. `.m-glide` on the container and caret |
| 6 | Selection mark | Selection changes | Ink brackets appear immediately outside the node | at once | Never animate or repaint the case edge to indicate selection |
| 7 | Tile colour | Type or role set | border-color, color → case colours · 200 · standard | — | Border style dashed → solid switches instantly at 0 ms |
| 8 | Type chip | Type set | opacity 0→1, translateY −4→0 · 200 · enter | fade · 100 · exit (type cleared) | `.m-rise` |
| 9 | Role chip lands | Role set | opacity 0→1, scale 0.6→1 · **300 · spring** · origin 50% 0 | fade · 100 · exit | `.m-land`. A changed role re-keys the chip, so it lands again |
| 10 | Case bar | Role set | opacity 0→1, translateY −4→0 · 200 · enter; later colour changes · 200 · standard | fade · 100 · exit | Under the role chip, 8 px tall |
| 11 | Card grows | First type, first role, first link, first phrase | layer host `height` → new value from core layout · 300 · standard | shrinks the same way on undo | `.m-grow` with an explicit px height (core layout knows it; no measuring) |
| 12 | Row labels | A layer first appears | rise · 200 · enter | fade · 100 · exit | Words, Type, Role, Links, Phrases |
| 13 | I'rab line | A role is set | opacity 0→1, translateY +8→0 · 200 · enter | opacity →0 · 100 · exit, then height collapses · 200 · standard | `.m-line`. Text change on a role change: crossfade, out 100 · exit, in 200 · enter. No animation on first page load |
| 14 | I'rab section | First line appears | rise · 200 · enter | — | Heading and rule |
| 15 | Status bar | Count changes | fill `width` · 200 · standard | — | `.m-fill` |
| 16 | "Saved" | Autosave succeeds | fade in · 200 · enter | — | Stays until the next edit |
| 17 | Next sentence turns primary | Sentence complete | background, text, border colours → ink / paper · 200 · standard | reverse · 200 · standard | Complete pill: fade in · 200 · enter |
| 18 | Link (arc + label) | Link created, suggestion shown | opacity 0→1 · 200 · enter | opacity →0 · 100 · exit | Never draw the path on. Accepting a suggestion: dashed → solid instantly, colour · 200 · standard |
| 19 | Relayout | Split, hidden word inserted, erase, and their undo | words, chips, brackets: `transform: translateX` to the new x · 300 · standard; a new tile: opacity 0→1, scale 0.96→1 · 300 · standard | removed tile: fade · 100 · exit | Links hide during the move: see §5e F. Render x as `transform` with `.m-move` |
| 20 | Split popover | S, or Split into parts | container as row 1 | as row 1 | Letter keys: rise, stagger 30 ms (cap 120). Drag selection fill: background, colour · 100 · standard. New part in the preview: land · 300 · spring. Undo cut: the part fades out · 100 · exit |
| 21 | Hidden-word popover | Hidden tool, click a word | container as row 1 | as row 1 | The five common-word chips: stagger 30 ms |
| 22 | Notes card | Notes | height 0 → content height · 300 · standard; content opacity 0→1 · 200 · enter, delay 100 | content fade · 100 · exit, then height → 0 · 200 · exit | Opens below the card; nothing moves sideways |
| 23 | Settings popover | Settings button | opacity 0→1, translateY +4→0, scale 0.98→1 · 200 · enter · origin bottom-left at the button's centre | to opacity 0, translateY +4, scale 0.98 · 100 · exit | `data-motion="pop-up"` |
| 24 | Switch | Toggle | thumb translateX 0 ↔ 24px; track #FCEFCB ↔ ink; thumb #B08519 ↔ paper · 100 · standard | same | `role="switch"`, 48×24 track, 17 px thumb |
| 25 | How it works (info modal) | Info button | scrim opacity 0→1 · 200 · enter; dialog opacity 0→1, scale 0.96→1 · 300 · enter; both start at 0 | both · 200 · exit | Focus moves into the dialog at 0 ms, not after the animation |
| 26 | Removed · Undo toast | Remove in a vocab bank | opacity 0→1, translateY +16→0 · 200 · enter | opacity →0 · 100 · exit | Holds 5000 ms, **paused while hovered or focused**. Undo: toast exits at once and the row comes back (row 30) |
| 27 | Sentence change | ‹ / › | new card content opacity 0→1 · 200 · enter | old content opacity →0 · 100 · exit | No slide |
| 28 | Route change | Vocab ↔ editor | page content opacity 0→1 · 200 · enter | none | |
| 29 | Vocab tabs | Pick a tab | paper pill `transform` and `width` to the chosen tab · 200 · standard | — | One pill element that moves; it doesn't fade between tabs |
| 30 | Bank row | Add / remove / undo | add: height 0→row height, opacity 0→1 · 200 · enter | opacity →0 · 100 · exit, then height → 0 · 200 · standard | |
| 31 | Buttons | Press | `:active` scale 0.97 · 50 · standard | back · 50 | `.m-press` on every button |
| 32 | Button colours | Hover, tool or segment selected, enabled | background, colour, border · 100 · standard | same | `.m-state`. Toolbar tools, type switch, chips, Next |
| 33 | Group popover (v2) | A group made (`g`), Enter/click on a label, the groups' advance | as row 1 | as row 1 (`useLinger`, inert while leaving) | Construction → role swaps content in place (no step slide) |
| 34 | Relation popover (v2) | Enter or `a` in relate mode, the second Relate click | as row 1 | as row 1 | |
| 35 | Preset popover (v2) | Preset… | as row 1 | as row 1 | |
| 36 | Menu options (v2) | A search menu opens | rise · 200 · enter · stagger 30 per group (cap 4) | with the popover | Results of a query appear at once (no stagger per keystroke) |
| 37 | Enter target | ↑ ↓, Ctrl+J/K/N/P, a new query, pointer move | short ink underline at once while the field is focused | at once | Focus outlines the field; a tick marks the recorded value |
| 38 | Type → role step (v2) | Pick a type | roles: step-in-fwd · 200 · enter · **delay 100** (`--dur-fast`); mounted at 0 | types: step-out-fwd · 100 · exit, drawn over the roles, inert | Back mirrors it. Replaces row 3's "starting at 100 ms" mount |
| 39 | Cursor and focus | Any motion, click, Tab | as row 6 on tiles, group labels, holes and relation labels | at once | Global `:focus-visible` adds a separate outline only at the true keyboard destination |
| 40 | Jump hints (v2) | `f` | fade · 200 · enter (`.m-fade`), all at once | removed at once on a pick, a miss or Esc | Ink keycaps at each node's top-start corner, only where that corner is on screen; the Arabic under them never moves |
| 41 | Mode pill (v2) | Mode change | background, colour, border · 100 · standard (`.m-state`) | same | NORMAL is quiet (paper); other modes ink |
| 42 | Key sheet (v2) | `?` | as row 25 | as row 25 | Focus returns to the cursor after its exit |
| 43 | Grammar map: open or close in place | Click a folded family or word class, or an open family's title | the family's chip becomes its box: `transform`, `width`, `height` · 300 · standard; new roles glide from the chip's centre to their place · 300 · standard while fading in · 200 · enter, stagger 30 ms (cap 4) | closing: the roles fade · 100 · exit as they move back into the chip | The clicked node stays exactly still on screen: the new layout is shifted to keep its coordinates, so the camera doesn't move. Old links fade out · 100 · exit as a layer of their own; the new ones fade in · 200 · enter at 300 ms (§5e F) |
| 44 | Grammar map: open a construction, Back | Click a construction; Back / Forward | nodes in both views glide to their new place · 300 · standard; the rest grow out of the clicked node, fading in · 200 · enter; the camera frames the new view · 300 · standard | the others fade · 100 · exit (Back: into the construction) | Links as row 43. Coming back finds the map as it was left (open families, camera) |
| 45 | Grammar map: hover | Pointer or keyboard focus on a node | what isn't linked to it → 25% opacity · 100 · standard; details card `pop` · 200 · enter | back · 100 · standard; card · 100 · exit | Off while a change is running |
| 46 | Grammar map: key | Hide or show the key | `pop` · 200 · enter | · 100 · exit | Shown from the start, without an entrance (it pops only when toggled) |
| 47 | Grammar map: zoom buttons | Zoom in, zoom out, fit | viewport · 300 · standard | — | The learner's own panning and zooming never animate. Full screen and leaving it don't animate either: the camera keeps its place at once |
| 48–58 | Grammar map search (Focus view) | Search, pick, walk, ask | See `docs/HANDOFF-grammar-search.md` §9: results list, term chip, question row, answer, entering, walking and leaving the focus view, column captions, crumbs, the lit path, toggles in place | | The same tokens and principles; the role chip landing is still the only spring |

### 5e. Choreography timelines

**A. Click an unlabelled part (popover closed)**

| t (ms) | What happens |
|---|---|
| 0 | Selection ring in (100, standard). Popover mounts: pop-in (200, enter). Focus → first option |
| 0 / 30 / 60 | Type options rise (200 each) |
| 260 | Settled |

**B. Pick a type** (v2: the role step mounts at 0, its field focused; it slides in at 100)

| t (ms) | What happens |
|---|---|
| 0 | `setType` committed. Tile border → none-edge, dashed → solid (200). Type chip rises (200). If this is the sentence's first type: card grows 40 px (300) and the popover glides down with its anchor (300). Role step mounts (invisible, entrance delayed by `--dur-fast`); **focus → its search field**. Types slide out over it (100, exit, inert) |
| 100 | Roles slide in (200, enter); width changes (200, standard); options stagger 30 ms per group (cap 120) |
| 300 | First options readable |
| 420 | Last staggered option settled |

**C. Pick a role → the next part opens** (the core of the flow)

| t (ms) | What happens |
|---|---|
| 0 | `setRole` committed (one undo step). Popover pop-out (100, exit). Role chip lands (300, spring). Case bar rises (200). Tile colour → case (200). I'rab line rises (200). Status bar fills (200). Card grows if a new row appeared (300). Live region announces |
| 100 | Popover unmounted |
| 180 | (= 100 exit + 80 pause) Ring moves to the next part (100). Next popover pops in (200, enter). Focus → its first option |
| 180 / 210 / 240 | Its type options rise |
| 380 | Next picker fully in. **Under the 400 ms threshold** |

If there is no next part: at 100 ms nothing else opens. If the sentence is complete, Next sentence turns primary (200) and the Complete pill fades in (200), focus → Next.

**D. Esc / close / click outside**: pop-out (100, exit) at 0; focus → the cursor at 0 (in the same render, before the next key); the selection ring stays.

**E. Click another unlabelled part while the popover is open**: ring moves (100); popover glides to the new anchor (300, standard), switching content at 0 with no step animation; width animates if the step changes (200). If an advance timer was pending, it is cancelled first.

**F. Relayout (split, insert, erase, and undo of those)**

| t (ms) | What happens |
|---|---|
| 0 | Links layer fades out (100, exit). Words, chips and brackets move to their new x (300, standard). New tile scales in (300); removed tile fades (100) |
| 300 | Links redrawn at their final positions while hidden |
| 300–500 | Links layer fades in (200, enter) |

The whole sequence is 500 ms, the skills' upper limit for a sequence. Links are never visible in a stretched or detached in-between state.

**G. Type-ahead: 1 2 3 (or Enter) during the advance (v2)**

| t (ms) | What happens |
|---|---|
| 0 | Role picked (timeline C at 0) |
| 0–180 | The learner presses `1`: the advance finishes **now** (C's 180 ms step happens at once): ring to the next part (100), its popover pops in (200, enter) on the type step, and `PICK_TYPE` runs at once: the role step mounts with its field focused (timeline B at 0) |
| +100 | Roles slide in (200) |
| +300 | Role menu readable, under 400 ms from the key |

**H. A group's role → the next group or slot opens (v2)**

| t (ms) | What happens |
|---|---|
| 0 | `role.set` committed. Group popover pop-out (100, exit, inert); focus → the group's label at once. Role chip appears under the label; i'rab line rises (200) |
| 100 | Popover unmounted |
| 180 | (100 + 80) The next group or hole that needs work: ring moves (100); its construction (or role) menu pops in (200, enter), field focused; a hole enters fill mode (pill FILL) |
| 380 | Next menu fully in |

The sentence's own group is never the next one: it opens only from Enter or a click. If no other group or hole is left, at 180 the ring moves to the sentence's label (100), focus with it, nothing opens, and the hint line and live region say "Grouping done? Enter labels the sentence. …". If the sentence is complete, timeline C's completion runs instead (Next turns primary, focus → Next, "Sentence complete.").

**I. Esc during an advance (v2)**: at 0 the timer is cancelled; nothing else changes (the popover was already leaving, the ring stays, focus stays on the part). A second Esc deselects.

**J. Jump (v2)**: `f` at 0: hints fade in on the nodes whose hint would be on screen (200, enter), pill → HINTS (100). A letter that names one node: hints removed at once, ring moves to it (100), focus with it. Esc: hints removed at once.

**K–M. Grammar map search** (enter the focus view, walk, ask): `docs/HANDOFF-grammar-search.md` §9.

### 5f. Reduced motion

- All durations, the stagger and the advance pause become 0 through the one `:root` override in §5b. Exits are instant; moves and height changes jump to their end value.
- Things that **appear** still fade in over 100 ms so the change is noticeable.
- JS reads `useReducedMotion()` for its timeouts (exit 0, pause 0). Focus moves, announcements and the flow itself are unchanged.

### 5g. Never animates

- Arabic letters, harakat and word order.
- Links during a relayout (§5e F), and the grammar map's links while its nodes move (rows 43–44).
- Panning and zooming the grammar map by hand (only its buttons glide, row 47).
- Scrolling, the toolbar's position and the page layout outside the card.
- Nothing loops in the app, and nothing runs longer than 300 ms (the toast's 5 s is a hold, not motion).

---

## 6. Build plan

Do this as the **first editor milestone** (it replaces milestone 1 in `docs/HANDOFF.md` §10, "Selection plus the type and role tools"). Each step ends with a check.

1. **Tokens.** Add `motion.css` and `motion.ts` (§5b–5c). Apply the `--case-none-edge` change (§9). **Check:** the drift test passes; `prefers-reduced-motion` emulation sets every `--dur-*` to 0ms.
2. **Core.** Add `nextUnlabelled` (§3d), `common` on roles, `rolesFor(type)` returning groups as in §4d. **Check:** unit tests in §7.
3. **Label flow state.** `labelFlow.ts`: the reducer and effects from §3b, the advance timer, cancellation. **Check:** table-driven tests cover all 18 rows.
4. **Popover.** `ui/Popover.tsx` (Floating UI + `usePresence` + caret) and `editor/label/LabelPopover.tsx`, `TypeStep.tsx`, `RoleStep.tsx`. **Check:** matches frames A and B at 1440 px (screenshot with the `webapp-testing` skill).
5. **Tile, chips, card motion.** Rows 6–17 of §5d. **Check:** frame C at 1440 px; timeline C measured in Playwright (§7).
6. **Keyboard and screen reader.** §3c, §3e. **Check:** the sample sentence can be labelled with the keyboard only.
7. **Apply motion to the existing screens.** Rows 18–32 (split, hidden word, notes, settings, info, toast, tabs, rows, buttons). **Check:** compare against the gallery frame's loops.
8. **Skill.** Add a "Motion" section to `skills/tarkeeb-ui/SKILL.md`: the four principles, the token names, "never hard-code ms or curves", and a pointer to this file.

---

## 7. Tests and acceptance

**Vitest (core and state):**

- `nextUnlabelled`: next in order; wraps to the start; skips labelled parts; includes hidden-word segments; returns `null` when all are labelled.
- `rolesFor('fil')` returns the five verb roles in order with their cases; `rolesFor('ism')` returns four groups; `showAll` adds the non-common roles to the right groups.
- Label flow reducer: one test per row of §3b, including the cancel in row 16 and the instant close in row 18.
- `setType` with a different type clears `role`; with the same type keeps it.
- Motion drift: parse `motion.css` and compare `--dur-*`, `--stagger` and `--advance-pause` with `motion.ts`.

**Playwright (fixture: the sample sentence split into its six parts, no types or roles):**

1. **Flow, 13 clicks.** Click ذَهَبْ → فعل → فعل ماضٍ → (auto) اسم → فاعل → حرف → حرف جر → اسم → اسم مجرور → حرف → حرف جر → اسم → اسم مجرور. After each role pick, `expect(getByRole('dialog', { name: 'Choose the type of <next>' })).toBeVisible({ timeout: 400 })`. At the end: no dialog, status "6 of 6 parts labelled", live region says "All parts labelled".
2. **I'rab.** The six lines match `docs/HANDOFF.md` §11, in order.
3. **Esc.** Opens on مِنَ, Esc → dialog gone, مِنَ still dashed, focus on its tile.
4. **Back.** Type → role → Back → the type step shows; the part's type is unchanged by Back.
5. **Labelled part.** Clicking a labelled tile opens no dialog; clicking its role chip opens "Choose the role of …".
6. **Undo.** After a role pick, Ctrl/Cmd+Z removes the role, keeps the type, and closes any dialog.
7. **Interrupt.** Pick a role, then within 150 ms click a different unlabelled part: that part's dialog opens, not the auto-advance target.
8. **Keyboard.** Label the whole sentence using only Tab, Enter, 1/2/3 and arrows.
9. **Reduced motion.** `page.emulateMedia({ reducedMotion: 'reduce' })`. Open a popover: computed `animation-name` is `fade-in` with `0.1s` duration. Press Esc: the dialog is detached within 50 ms. Pick a role: the next dialog is visible within 150 ms.
10. **Visual.** Screenshots at 1440 px compared by eye against frames A, B and C (links above).

**Done when:** all of the above pass, Biome is clean, and the phase report includes the three screenshots.

---

## 8. Files touched

```
apps/web/src/styles/motion.css            new (§5b)
apps/web/src/styles/tokens.css            --case-none-edge → #AC8218
apps/web/src/ui/motion.ts                 new (§5c)
apps/web/src/ui/Popover.tsx               new or reworked: Floating UI + presence + caret
apps/web/src/editor/label/labelFlow.ts    new: UI slice, reducer, effects
apps/web/src/editor/label/LabelPopover.tsx, TypeStep.tsx, RoleStep.tsx   new
apps/web/src/editor/…                     tiles, chips, i'rab list, status: motion classes
packages/core/src/graph/next.ts           new
packages/core/src/tagsets/roles.json      add "types", "common"
packages/core/src/colour/tokens.ts        none edge → #AC8218
skills/tarkeeb-ui/SKILL.md        add a Motion section
docs/decisions.md                         log §2b
```

---

## 9. Changes to `docs/HANDOFF.md` and the earlier design

These happened on the canvas after `docs/HANDOFF.md` was written. Apply them:

1. **§7 token:** `--case-none-edge: #AC8218` (was `#B08519`). Same in `packages/core/src/colour/tokens.ts` and the contrast test.
2. **§3b "Popovers → Role":** replaced by the label popover in §3–§4 of this file. The Suggested row appears only when the Suggestions setting is on.
3. **§3b Suggestions:** off by default; a Settings switch turns them on (stored per browser). Off means no dashed links, no Suggested row, and Enter does nothing outside a popover.
4. **Icons:** Lucide (`lucide-react`) everywhere, stroke 1.75 at 18 px (chevrons stroke 2 at 20 px). Toolbar: Select `mouse-pointer-2`, Split `scissors`, Connect `spline`, Hidden `square-dashed`, Phrase `brackets`, Erase `eraser`, Undo `undo-2`, Redo `redo-2`. Others: `chevron-left`, `chevron-right`, `chevron-down`, `notebook-pen` (Notes), `book` (Vocab), `download` (Export), `info`, `settings`, `x`, `check` (Saved), `arrow-left` (Back), `rotate-ccw`.
5. **Corner buttons:** Info and Settings sit in the bottom-left corner of every editor screen: 48 px round, 1.5px `--border-default`, paper, `--shadow-pop`, 24 px from the edges, 8 px apart. Info opens the "How Tarkeeb works" modal; Settings opens a popover above the button.
6. **Header:** "Saved" with a check icon next to the status after each autosave.
7. **Hidden-word popover:** five one-click chips (هُوَ، هِيَ، أَنْتَ، أَنَا، نَحْنُ) and an "Another word" field; the word goes in after the clicked word, in brackets.
8. **Vocab banks:** removing an entry shows "Removed … · Undo" for a few seconds (§5d row 26).
9. **Info modal keys:** add `1 2 3` (pick a type), `Backspace` (back to types), and change the Label step to "Click a dashed word, pick its type, then its role. The next word opens by itself."

---

## 10. Open questions (ask; don't decide silently)

1. After changing the role of a part that was already labelled, should the flow jump to the next unlabelled part (default) or stay on the edited part?
2. When every part is labelled but not linked, should the app switch to the Connect tool by itself? Default: no, it only says so.
3. **All roles** toggle (default) or a search field in the role step for the full role list?

---

## 11. Sources

- Design canvas (private to the user): https://claude.ai/artifact/1FPwZndm87cAjMB7rDmYj4, page "Labelling flow"
- Designer skills, installed in `skills/` (Owl-Listener/designer-skills @ `9a6930cf84a822eb458624bd11c61aac5bbdf224`): `motion-system`, `animation-principles`, `micro-interaction-spec`, `state-machine`, `doherty-threshold`, `hicks-law`, `feedback-patterns`
- Floating UI — https://floating-ui.com/docs/react
- Lucide icons — https://lucide.dev/icons/
- MDN, `prefers-reduced-motion` — https://developer.mozilla.org/docs/Web/CSS/@media/prefers-reduced-motion
