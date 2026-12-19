# Labelling flow v3: what a box says (three plans)

> Status: **plans for the council** (2026-12-17). The chosen plan's spec replaces the type → role
> flow of `docs/HANDOFF-labelling-flow.md` §3b and the separate ṣarf pass of `docs/HANDOFF-sarf.md`
> §2. Evidence: `docs/tasheel-labelling.md` (every worked analysis in *Tasheel al-Nahw*, counted);
> the code paths: §6 below.

## 1. The problem

Today every part must get a type (اسم / فعل / حرف) **and** a role before the sentence is
Complete, and ṣarf is a second walk (`t`, Word forms) that asks every declinable word for its
subclass, ṣīgha, voice, number, ṣarf and form.

*Tasheel al-Nahw*, the book the app follows since registry 0.4, does not label that way. Of the
156 labelled boxes in its 50 worked analyses (`docs/tasheel-labelling.md`):

| A box carries | Count | Typically |
|---|---|---|
| a role only (R) | 100 (64 %) | nouns, names, pronouns, modifiers: «مبتدأ», «فاعل», «مضاف إليه» |
| a class only (C) | 38 (24 %) | verbs (18 plain «فعل»), particles («حرف جر», «حرف الاستفهام»), and a noun whose class is the point («اسم الإشارة», «اسم الفاعل») |
| both (RC) | 18 (12 %) | a verb with its subject in one box («فعل مع فاعله»), «حرف جر + مجرور», a pronoun lesson («ضمير متصل مجرور بالإضافة») |
| nothing | a few parts | the تاء of جاءتْ, the نون of جاءني, the واو of وحميدا |
| a form fact | 2 boxes | «فعل مجهول» (the passive chapter, p. 75), «نكرة» (p. 96) |

Form facts (tense, voice, number, diptote, bāb, root) appear in a box only when they are the
lesson; a plural direct object is just «مفعول به». Braces (groups) always end in a role; a
construction name is printed only sometimes.

So the learner must be able to:

1. give a part **its role, its class, both, or neither**, and add **form facts** only where they
   matter;
2. still **label everything** when they want to (the full analysis, as today);
3. know when a sentence is **done**, without being nagged for labels the book never asks.

What stays: the tarkīb spec's model (roles on edges, classes on nodes, facts as attributes; no
schema change), the cursor and its keys, groups, relations, holes, the registry as the only
source of words, undo for every step, the motion tokens, the phone sheets, 44 px targets, RTL.

## 2. One thing all three plans share: "left out" is recorded

The data can already hold a part with no class or no role. What it cannot tell is *left out on
purpose* from *not done yet*. Every plan adds one registry attribute, so nothing in the document
schema changes:

```yaml
- id: attr/unlabelled            # attributes.yaml, on: node, no group (not shown as a fact)
  ar: بلا وسم
  en: left unlabelled on purpose
  list: true
  values:
    - {id: nahw, ar: بلا إعراب, en: no role}      # the part's role is left out
    - {id: sarf, ar: بلا نوع,   en: no word type}  # the part's class is left out
```

It is set and cleared by an `attr.set` op (one undo step), never inferred, and cleared by itself
when the learner later records what it says is left out (the same op batch). One predicate in
core, `partDone(view, id, scope)`, decides what "done" means for a part; `progress`, `docStatus`,
`nextUnlabelled`, the cursor's `n` / `N`, the advance, the tile's dashed border and the header's
"4 of 6" all read it (today they each test `class && role`).

The diagram draws what is recorded: a part with only a role shows only its role chip (no
"الدور؟" placeholder when the role is left out); a part left out entirely keeps a solid outline
and no chips, as the book's silent تاء.

## 3. Plan A · One label menu (the book's box)

**Idea.** Clicking a part opens *one* search menu that holds both roles and word types. The
learner picks what the book would write in that box. One pick finishes the part; adding the
other kind is one more key. Form facts are a fold-out inside the same card. There is no type
step and no separate ṣarf pass.

```mermaid
flowchart TD
  click([click / Enter on a part]) --> menu["Label menu<br/>search field + ranked list<br/>roles and word types, mixed"]
  menu -->|pick a role| R[role recorded]
  menu -->|pick a word type| C[class recorded]
  menu -->|Space: leave it out| S["attr/unlabelled = nahw, sarf"]
  menu -->|Tab: 'Form ▸'| F["Form drawer<br/>(ṣīgha grid, voice, number…)"]
  R --> also{"+ also a word type?<br/>(the pinned 'Add type' row)"}
  C --> also2{"+ also a role?"}
  also -->|no: Enter / advance| adv[[advance 380 ms]]
  also2 -->|no| adv
  also -->|yes| menu2[menu filtered to word types] --> adv
  also2 -->|yes| menu3[menu filtered to roles] --> adv
  F --> adv
  S --> adv
  adv -->|next part not done| menu
  adv -->|none left| wait([cursor waits on the sentence's label])
```

- **Ranking (Hick).** With an empty field the menu shows at most nine rows, in two blocks: the
  roles that fit the part's group, then word types, ordered by the book's habit for what the part
  already is: a word with no class yet shows the three roots (اسم / فعل / حرف) first only if its
  group gives no fitting role. Typing searches all 113 roles and 81 classes together
  (`rankTerms`), each row tagged `دور · role` or `نوع · type`.
- **"Both".** After a pick, the card stays for 380 ms with one pinned row, *Add a word type* (or
  *Add a role*), and Enter/Space/any click moves on. `+` opens the other half at once.
- **Form.** A *Form ▸* row at the bottom opens the drawer with the current ṣarf rows
  (`passRows`), the grid included; it is never asked by itself.
- **Done** = the part has a role or a class, or is left out.
- **Keys**: type to search, 1–9 pick, `+` add the other half, Space leave out, Tab form, Esc.
- **Taps**: the same sheet; *Leave out* and *Form* are footer buttons.
- **Cost**: practice sentence (6 parts) as the book labels it: 6 picks, plus split and groups ≈
  **20 taps** (today 30). Full labelling: 12 picks + 6 `+` ≈ 36 taps.
- **Risks**: a mixed list is harder to scan than two short ones (two kinds of term look alike:
  «فعل» is both a class and a role); the role menu's fit needs the class, so before a class is
  recorded fit is weaker (the menu must fall back to roles by family).

## 4. Plan B · Say how deep, then the flow asks only that

**Idea.** The sentence has a **labelling depth**, picked once in the card header and remembered
per learner, and the flow asks exactly what the depth needs, word kind by word kind. A
per-part switch overrides it. The type → role steps stay as they are, so today's muscle memory
and benchmark hold for "Full".

| Depth | Verb | Particle | Noun / pronoun | Form facts |
|---|---|---|---|---|
| **As the book** (default) | class | class | role | never asked |
| **Iʿrāb** | role | role | role | never asked |
| **Full** | class + role | class + role | class + role | never asked |
| **Full + forms** | class + role | class + role | class + role | asked after the role (today's pass rows) |

```mermaid
flowchart TD
  start([open a sentence]) --> depth{"Depth chip in the header<br/>As the book · Iʿrāb · Full · Full + forms"}
  depth --> click([click / Enter on a part])
  click --> type["Type step: اسم / فعل / حرف<br/>(skipped when the class is known)"]
  type --> need{what does the depth ask<br/>for this kind of word?}
  need -->|class only| sub["Subclass step<br/>(فعل ماض · فعل مجهول · حرف جر …)"]
  need -->|role only| role[Role step]
  need -->|class + role| sub2[Subclass step] --> role
  role --> forms{Full + forms?}
  forms -->|yes| rows["Form rows<br/>(ṣīgha, voice, number…)"]
  forms -->|no| adv[[advance]]
  sub --> adv
  rows --> adv
  adv -->|next part the depth still needs| type
  adv -->|none| wait([sentence label])
  click -. "per-part chips in the popover head:<br/>[نحو ✓] [صرف ✓]" .-> need
```

- **Per part.** The popover's head carries two toggles, *نحو* and *صرف*; turning one off records
  `attr/unlabelled` for that part and skips its step (the book's silent تاء; a noun whose class
  is the point gets *صرف* on).
- **Done** = every step the depth (and the part's toggles) asks is answered.
- **Keys**: as today (1 2 3, role search), plus `d` cycles the depth, `[`… unchanged.
- **Cost**: "As the book" on the practice sentence: type + one step per part ≈ **24 taps**;
  "Full" = today's 30.
- **Risks**: a mode the learner must understand before starting (Tesler: complexity moves into a
  setting); the type step stays even where the book never names a type (a noun in "As the
  book" still answers اسم first, unless the type is skipped by a guess, which the app may not
  make); four depths to explain.

## 5. Plan C · Two rows, two walks

**Idea.** The diagram shows two label rows under the words, **النحو** (roles) and **الصرف**
(word types and forms), and the flow walks **one row at a time**. The learner switches rows with a
tab in the header (or `Tab` on the cursor). In either row a cell can be filled or left out
(Space). Today's label flow becomes the walk of the نحو row (its type step only when the row needs
it for the role menu), today's ṣarf pass the walk of the صرف row, so the two walkers become one.

```mermaid
flowchart TD
  start([sentence]) --> row{"Row tab: النحو | الصرف | both"}
  row -->|النحو| nwalk["walk the role cells<br/>(role menu; type asked first only if<br/>the role menu needs it)"]
  row -->|الصرف| swalk["walk the type cells<br/>(class menu, then form rows<br/>while 'Forms' is on)"]
  nwalk --> pick1{pick / Space}
  swalk --> pick2{pick / Space}
  pick1 -->|pick| r1[role] --> adv1[[advance to the next empty role cell]]
  pick1 -->|Space| o1["leave out (nahw)"] --> adv1
  pick2 -->|pick| c1[class / facts] --> adv2[[advance to the next empty type cell]]
  pick2 -->|Space| o2["leave out (sarf)"] --> adv2
  adv1 -->|row done| next1([offer the other row, or groups])
  adv2 -->|row done| next2([offer the other row])
```

- **Diagram.** The class chip row becomes the صرف row, the role chip row the نحو row; an empty
  cell is a dashed chip only in the row being walked; a left-out cell is drawn as nothing.
- **Done** = the rows the learner has turned on are filled or left out. The header shows one
  count per row ("نحو 4/6 · صرف 2/6").
- **Keys**: `Tab` switches the row on the cursor, Space leaves a cell out, digits pick, `t` is
  retired (the صرف row replaces the pass).
- **Cost**: practice sentence by the book (roles for nouns, types for verbs and particles): walk
  نحو (2 roles + 4 Space) and صرف (4 types + 2 Space) ≈ **26 taps**; Full ≈ 30.
- **Risks**: two walks for what the book writes in one box; many Space presses to leave cells
  out (the book's normal case is one label per box, so every part costs a Space in one row);
  the diagram's two rows are always both visible.

## 6. Where the code changes (any plan)

From the code map (`/tmp/labelling-code-map.md`, scout run `ba55b377`):

| Concern | Files |
|---|---|
| "done" for a part | `packages/core/src/model/status.ts` (`progress`, `docStatus`), `ops/edit.ts` (`isLabelled`, `nextUnlabelled`), `apps/web/src/editor/nav.ts` (`nodeNeedsWork`), `EditorView.tsx` (`cursorKind`, hints) |
| the flow | `editor/label/labelFlow.ts` (+ tests), `runtime.ts`, `LabelPopover.tsx`, `TypeStep.tsx`, `RoleStep.tsx` (`roleMenu` without a class), `ui/SearchMenu.tsx` |
| ṣarf rows | `editor/sarf/passModel.ts`, `SarfPassCard.tsx`, `sarfPass.ts`, `passRuntime.ts`; core `sarf/pass.ts` |
| diagram | `core/diagram/scene.ts` (placeholder, widths), `render/Diagram.tsx`, `ui/Tile.tsx`, `render/exportSvg.ts` |
| keys, modes, phone | `keymap.ts`, `vim.ts`, `vimRuntime.ts`, `ModePill.tsx`, `MoreMenu.tsx`, `ActionBar.tsx`, `ui/Sheet.tsx`, `InfoModal.tsx` |
| stored status | `apps/api/src/routes/analyses.ts` (computed on save), `packages/db/src/books.ts` (seed) |
| tests | `labelFlow.test.ts`, `sarfPass.test.ts`, `nav.test.ts`, `edit.test.ts`, `scene.test.ts`; e2e `benchmark`, `labelling`, `building`, `sarf`, `phone/*` |

## 7. The council's choice (2026-12-17)

> This section records the earlier decision. The shipped interaction was revised after
> [the Playwright audit](labelling-ux-audit.md): see
> [Type first, then optional labels](decisions.md#type-first-then-optional-labels-2026-12-18).

`oracle` and `reviewer` (both `openai/gpt-6.3-astra`, fresh reads, one pass; runs `d1961e02`,
`8f4cc7a9`) ranked **A 8 · B 6/4 · C 4/5** and chose the same thing: **Plan A, with B's full
type → role sequence only as a visible "Ask both" switch**. No saved depth, no per-part toggles,
no row walks. Amendments, all taken:

1. **No timed choice.** One pick commits and advances (the 380 ms is animation, not decision
   time). "Ask both" is pressed *before* picking (a footer toggle, `+` in an empty field), stays
   pressed for the walk, and asks the missing half of each part (type → role, as today), skipping
   parts left out. A click on the *selected* finished part, or Enter on it, reopens its menu to
   change it or add the other half.
2. **One search, two kinds, always tagged.** Word types and roles are separate groups in one
   menu; «فعل», «حرف جر» exist as both and each option says which it is (visibly and in its name).
   A pick writes one id, never both. The three roots keep digits 1–3.
3. **Roles without a class**: the parent's roles, then core roles by family, ranked by use, with
   no fit mark (fit needs a class; unknown is not "unlisted").
4. **"Left out" is one scalar attribute** (`attr/unlabelled`), recorded only by the explicit
   Leave out (Space in an empty field), only on a part with nothing recorded, and cleared in the
   same step as any later label. Closing or skipping records nothing.
5. **One predicate**: a part is done when it has a class, or a role, or is left out. Progress,
   status, `n`/`N`, the advance, split, tile outlines and the SVG read it. Holes and groups keep
   their checks. Ask both changes the prompts, not what is saved or what counts as done.
6. **The diagram draws what is recorded**: no «الدور؟» placeholder, solid finished tiles, the
   sentence's bracket shown once its words are labelled even with no roles.
7. **Form opens in place** (the ṣarf pass, from the menu, on this part), never required; `t`
   stays as a shortcut. First classification keeps an existing role; retyping still clears it.
8. Motion: today's tokens (100 exit + 80 pause + 200 entrance; the role chip's spring only for
   roles). Phone: the one non-modal sheet, 44 px, no autofocus on touch.
