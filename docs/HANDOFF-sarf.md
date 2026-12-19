# Tarkeeb — ṣarf handoff

> **For the coding agents of the ṣarf workstreams.** The research is `docs/sarf-research.md`;
> the decisions are `docs/decisions.md` "Ṣarf (user, 2026-11-30)". This file is the design spec:
> the registry contract (§1, built), then one section per surface (§2–§9, written in the design
> phase and reviewed by the user before any UI code). Where this file and `docs/HANDOFF.md`,
> `docs/HANDOFF-labelling-flow.md` or `docs/HANDOFF-mobile.md` disagree, this file wins for
> ṣarf surfaces only; everything else keeps their rules (tokens, RTL, 44 px targets, one filled
> button per view, sheets on phones, motion tokens only).

## 1. The contract (registry 0.3, built)

The learner records facts on a word; the registry words and checks them. Nothing is inferred
(spec §1, §14): every helper below reads what was recorded and is silent where a fact is
missing.

**Registry** (`docs/tarkib-spec/registry/`)

| File | What it holds |
|---|---|
| `attributes.yaml` | `groups` (irab / sarf / mujam: the Inspector's sections); per attribute `group`, `applies_to`, `mutamakkin`, `when`, `pass`, `lexical`, `list`, `values_from`, `cells` (attr/sigha), `deprecated`/`replacedBy` (header of the file) |
| `declensions.yaml` | kind `decl/`: the 13 declension classes with their signs per state, `estimates` for hidden vowels |
| `patterns.yaml` | kind `bab/`: the six simple forms (by vowel pair) and II–X, with the slides' model verbs; `paradigms`, the course's tables |
| `word_classes.yaml` | `derivation` (jamid / masdar / mushtaqq) and `acts` on classes; `lex/asma_khamsa` |
| `meta.yaml` | kinds `decl`, `bab`, `lex`; `school/arab1` (the course's labels); version 0.3.0 |

**Core** (`packages/core/src/sarf/`, exported from `@tarkeeb/core`)

| Helper | Use |
|---|---|
| `attributesFor(cls, {group, on, deprecated, attrs})`, `appliesTo`, `valuesFor`, `choosableValues`, `staleAttrs`, `isMutamakkin`, `attributeGroups` | Which fields a part shows, with which values (Inspector, pass, `setTypeOp`) |
| `sighaCells`, `cellOf(attrs)`, `cellOps(nodeId, cell)`, `numberSigha`, `absentCells(cls)` | The fourteen cells; one batch op writes person, gender, number; the cells a class cannot take (a command verb: only #7–#12) |
| `declensionOf(view, id, state?)` → `{decl, certain}`, `expectedSign`, `allowsSign`, `originalSign`, `isSubstitute`, `estimateFor`, `signSuggestion` | Signs from facts: wording, advisories, the suggestion |
| `abwab`, `babOf`, `babLabel(id, 'course' \| school)`, `conjugate(babId, paradigmId)` | Verb forms and their model-verb tables |
| `passRows(view, id)` | The ṣarf pass's rows for a part, from the registry |
| `entryAttributes(bank)`, `entryFactsErrors(bank, facts)`, `entryOps(nodeId, cls, have, facts)`, `entryDifferences`, `factLabel` | The vocab bank's facts map and "Use this entry" |

## 2. The ṣarf pass

> **Since labelling flow v3 (2026-12-17, `docs/labelling-flow-v3.md`)**: labelling asks one
> label per part (a role or a word type, as *Tasheel al-Nahw*), with Ask both for the full
> analysis; the pass is unchanged and still optional, and is also started on one word by Form
> in its label menu. Where this section says "the type → role flow", read the label menu.

A second walk through the sentence, separate from labelling (decided 2026-11-30): the type → role
flow, its auto-advance and its counts (49 keys, 31 clicks, 31 taps) do not change. The pass asks
each word for its form, the way the course's tables and *Solving Tarkeeb*'s word lines do, and
goes on by itself. Al-Jadwal keeps ṣarf in a section of its own; so does the pass.

### 2a. Entry, exit, and who it visits

| | Desktop (mouse and keys) | iPad (wide, touch) | Phone (compact; on its side) |
|---|---|---|---|
| Start | `t` on the cursor or More → **Word forms** (`aria-pressed` while the pass runs) | the same More action | ⋯ › **Word forms** (a `MoreMenu` row; the action bar keeps its seven buttons, `docs/HANDOFF-mobile.md` §2a.9) |
| Starts on | the cursor's word if it has rows, else the next one in reading order (wrapping) | same | same |
| Surface | an `Anchored` card under the word, like the label popover | same, with the touch rules (§10) | the shared non-modal label sheet: the pass renders `SheetContent` into it (mobile §4a); on its side, docked beside the rail |
| Ends | Esc; the toggle; Close (×); after the last word | the toggle; × | ×, a drag down, the phone's Back (one history entry), after the last word |

**Who it visits** (`passRows`, core): every part with rows, in reading order. A particle, a noun of
a built class (ضمير) and a verb recorded as جامد have none and are passed over without a stop
(the user's choice); a part with no type yet is passed over too (the labelling flow gives it one).
Implicit words (هو) are not visited: they have no form of their own to record.

### 2b. Rows

All from the registry: the subclass row from the class tree, then the attributes marked `pass` in
`attributes.yaml`, in their `order`, each shown only while its `applies_to` and `when` hold. A row
appears or goes as soon as an earlier pick changes what applies (pick مضارع and the ending row
appears; pick Diptote and the cause row appears).

| The word | Rows, in order |
|---|---|
| فعل (any tense) | **Tense**, the subclass: ماضي · past tense verb, مضارع · present/future tense verb, أمر · command verb · **Ṣīgha**, the grid (§3) · **Voice**: المعروف · active voice, المجهول · passive voice · **Ending** (a مضارع only): صحيح الآخر, معتل بالألف / بالواو / بالياء · **Form**: the six simple forms and II–X (§8b's chips) |
| اسم (declinable) | **Kind**, the subclass, grouped as the course teaches the three kinds of noun: جامد · underived (اسم جنس), مصدر · source noun (مصدر، مصدر ميمي، اسم مصدر), مشتق · derived (اسم فاعل، اسم مفعول، صفة مشبهة، صيغة مبالغة، اسم تفضيل، اسم زمان أو مكان، اسم آلة); **Other kinds…** opens the rest as a search menu (علم، ظرف، اسم إشارة …) · **Number**: مفرد · Singular, مثنى · Dual, جمع مذكر سالم, جمع مؤنث سالم, جمع تكسير; **More…** shows the attached classes and collectives · **Ṣarf**: منصرف · Triptote, غير منصرف · Diptote · **Cause** (once Diptote is recorded): the twelve causes under their three headings · **Ending**: صحيح، مقصور، منقوص، ممدود |

Chips are the course's pairs: the Arabic (Amiri 20/28·700) over the English (12/16, muted), as
the label sheet's type buttons are. A recorded value shows as chosen; nothing is ever chosen for
the learner (no default, no inference). Each row is a single choice; choosing the chosen chip
again clears it.

Why these rows and in this order: the verb's rows are *Solving Tarkeeb*'s word line (tense, voice,
bāb, word form; ST p. 35) with the word form first, because the course drills it first (the
fourteen tables); the noun's rows are the facts that decide its signs (`declensions.yaml`), the
kind first because it changes what follows. Long lists stay short on screen (Hick, Miller): the
kind and the number show the common choices and keep the rest one tap away.

### 2c. The walk (state machine)

The pass is a pure reducer beside the label flow's (`editor/sarf/sarfPass.ts`), with effects run
by the same runtime (commit an op, announce, focus a tile, start the advance timer).

| State | What shows | Ways out |
|---|---|---|
| **off** | nothing | `START` → *asking* (or stays *off* and announces "No word here has a form to record.") |
| **asking** (word *w*, row *r*) | the card or sheet on *w*, row *r* focused | `PICK` → commit; next row, or *advancing* after the last row · `NEXT_ROW` / `PREV_ROW` · `CLEAR` · `NEXT_WORD` → *advancing* · `SKIP_WORD` → *advancing* (nothing committed) · `PREV_WORD` → *asking* (previous word, no animation but the glide) · `CLICK_PART` *p* → *asking* (*p*, glide) if *p* has rows · `END` → *closing* |
| **advancing** (from *w*) | *w*'s content fading out, then nothing for 80 ms | timer → *asking* (next word with rows) or *closing* ("Word forms: done.") · any key or tap → cancels the advance first (as rule 16 of the label flow), then handles it |
| **closing** | the card or sheet leaving | exit done → *off*; focus returns to the cursor's tile |

Guards and rules:

- **Rows can change under the learner's feet.** After every commit (and every undo or redo) the
  rows are computed again from the document. The focused row stays the same attribute if it is
  still there, else the next row in order. If the word itself has no rows any more (its type
  changed), the pass moves on as after `SKIP_WORD`.
- **Undo** (Ctrl/⌘+Z, the action bar's Undo) works inside the pass: every pick is one undo step
  (a ṣīgha cell is one batch op). The pass stays on its word.
- **A word removed** (undo of a split, Erase) while the pass is on it: the pass moves to the next
  word with rows, or ends.
- **Counter**: *n of m*, where *m* is the words the pass visits and *n* the current one's place. It
  shows in the mode pill on desktop («الصرف · Word forms 3/7») and in the chip on a phone; it is
  never part of the sentence's progress or status.
- **Labelling is untouched**: `t` does nothing while the label popover is open; starting the pass
  closes any open label menu; the pass never opens the label flow.

### 2d. Keys and taps

Inside the card (`data-own-keys`; only Ctrl/⌘ undo/redo reach through):

| Key | Does |
|---|---|
| 1–9 | choose the row's nth chip (in the grid: the cell numbers #1–#9; type `1` then `0`–`4` within 600 ms for #10–#14) |
| ← → / h l | move between the row's chips in reading order (RTL: ← is the next) |
| ↑ ↓ / k j, Tab, Shift+Tab | the previous or next row (the grid uses ↑ ↓ inside itself; Tab leaves it) |
| Enter | choose the focused chip; on a chosen chip, the next word |
| Delete / Backspace | clear the row |
| Space | skip the word |
| Shift+Enter, PageUp | the previous word |
| Esc | end the pass (as the label flow's Esc order: an advance first, then the pass) |

The footer of the card and sheet: **Skip** (tertiary, underlined; Space) at the start, **Next ›**
(outlined; Enter) at the end, both 44 px; on touch the key chips hide (`ui/Kbd`). No filled
button: the pass has no single "done" moment. The card's header: the kicker "Word forms · 3 of 7"
over the word (Amiri 24/32·700), ‹ previous word (44, outlined icon), and Close (44).

### 2e. What it says (the hint line and the live region)

| When | Hint line (keys) | Hint line (taps) |
|---|---|---|
| The pass is on a word | Pick its form: 1–9, Tab next row, Enter next word, Space skip, Esc stop. | Tap its form, or Skip. |
| A row the word does not need (e.g. Cause before Diptote) | — (the row is not shown) | — |
| Done | Word forms: done. t starts again. | Word forms: done. |

The live region (`aria-live="polite"`) says on start "Word forms: يَكْتُبُونَ, 1 of 7. Tense.",
on each advance "يَكْتُبُونَ: 3 recorded. Next: الطُّلَّابُ.", on a skip "Skipped. Next: …", at
the end "Word forms: done."

### 2f. Size and placement

- **Desktop card**: 456 wide (core `G.labelPopover.roleIsm`, the role step's width), placed as
  the label popover (under the word, flip and shift, the caret). Rows stack with 16 px between
  them; each row: a caption (12/16·600, uppercase, its course pair: "TENSE · زمن الفعل") over its
  chips, which wrap. The grid (§3) fits the width. Taller than the viewport: the card's body
  scrolls; header and footer stay.
- **Phone sheet**: the label sheet's anatomy (handle, header row, body, 16 px sides). Rows as on
  desktop, chips 44 px tall; Skip and Next pinned at the sheet's foot, in thumb reach (Fitts). The
  sheet's height is its content's (max 780); the word stays 12 px above it
  (`setBottomInset`). On its side the sheet docks beside the rail, 360 wide.
- **iPad**: the desktop card with the touch rules.

**As built** (`apps/web/src/editor/sarf/`: `sarfPass.ts` the reducer, `passModel.ts` its rows,
`passRuntime.ts` its effects, `SarfPassCard.tsx` the card and the sheet's content; keys in
`keymap.ts`, section "Word forms", mode `form`). The rules, numbered as the code and
`sarfPass.test.ts` cite them:

| # | From | Event | Guard | Action | To |
|---|---|---|---|---|---|
| P1 | off, closing | `START` | a word with rows: the cursor's, else the next in reading order (wrapping) | close any label menu; the cursor to it; announce | asking (its first row) |
| P2 | off | `START` | none | announce "No word here has a form to record." | off |
| P3 | asking | `PICK(row, v)` | `v` not recorded | commit (one undo step); remember the row | asking |
| P4 | asking | `PICK` of the chosen value, `CLEAR` | something recorded | commit the clear (a tense or kind goes back to فعل / اسم) | asking |
| P5 | asking | `SYNC` after a pick | a row after it | that row (a row the pick brought comes right after it) | asking |
| P6 | asking | `SYNC` after a pick | it was the last row | as `NEXT_WORD`; a refused pick moves nothing | advancing |
| P7 | asking | `SYNC` | the word is gone | the next word not visited (glide), else as P16 | asking, closing |
| P8 | asking | `SYNC` | the word has no rows now | as `SKIP_WORD` ("no form to record") | advancing |
| P9 | asking | `SYNC` | otherwise | the focused row stays, else the next one in the old order | asking |
| P10 | asking | `NEXT_ROW` `PREV_ROW` `FOCUS_ROW` | — | the row moves (no wrap; Tab is native) | asking |
| P11 | asking | `NEXT_WORD` | — | announce "w: n recorded. Next: x."; the advance (exit 100 + 80) | advancing |
| P12 | asking | `SKIP_WORD` | — | announce "Skipped. Next: x."; the advance; nothing committed | advancing |
| P13 | asking | `PREV_WORD` | — | the previous word with rows (wrapping); the glide only | asking |
| P14 | asking, advancing | `CLICK_PART(p)` | `p` has rows | the glide to `p`; a word without says so and the pass stays | asking |
| P15 | advancing | `ADVANCE` (timer, or a key typed ahead) | a word not visited, after `w` (wrapping) | the cursor to it; its rows fade in | asking |
| P16 | advancing | `ADVANCE` | none left | "Word forms: done."; focus to the tile | closing |
| P17 | advancing | `CLICK_PART`, `END`, `UNDO`, `CANCEL_ADVANCE` (Esc) | — | stop the advance first (Esc: only that) | per event |
| P18 | asking, advancing | `END` | — | focus to the tile; the exit (100; 150 on a phone) | closing |
| P19 | asking, advancing | `UNDO` (undo, redo) | — | stay on the word; its rows again (P9) | asking |
| P20 | closing | `CLOSED` | — | — | off |

Departures, each with its reason in decisions.md ("The ṣarf pass"): the advance goes to the next
word the pass has *not been on*, so it visits every word once however it started or wandered; a
key for a row during the advance brings the next word at once and acts there (the label flow's
rule 16c), Esc only stops it; a long flat row keeps its first five values and the rest behind
More…, a noun's kind is grouped by `derivation` with Other kinds… a search; on a phone the counter
is the sheet's kicker (the sheet covers the chip's place for the whole pass). A tool or label menu
ends the pass, as does opening ⋯ or Contents on a phone. The wide editor's More flyout stays above
the pass card so Word forms can turn the pass off.

## 3. The ṣīgha grid (component)

**Overview.** One control for the fourteen conjugations, laid out as the course's tables are
(ARAB1 Pt.2, Command Verb pp. 2–4: PERSON / GENDER / PLURALITY, #1–#14). Choosing a cell records
person, gender and number in one step (`cellOps`); the grid never chooses for the learner. Used
by the ṣarf pass's Ṣīgha row and the Inspector's «الصرف» section, for verbs and for pronouns.

**Anatomy.** A table, `dir="rtl"`: three column headers (Singular · Dual (2) · Plural (3+), the
course's words) and five row headers (3rd M · 3rd F · 2nd M · 2nd F · 1st), the first person's row
holding #13 (singular) and #14 (dual and plural, spanning two columns: "Dual (2)+Plural (3+)").
Each cell: the course number "#3" (12/16·600) over the pronoun هُمْ (Amiri 20/28·700) and the
English "They (M3+)" (12/16, muted). From `attr/sigha` `cells`; nothing typed in the component.

**Props.** `value?: number` (the recorded cell, from `cellOf`), `disabled?: number[]` (cells
that do not exist for the word: #1–#6 and #13–#14 for a literal command), `onPick(n)`,
`onClear()`, `label` (the row's or field's accessible name), `compact?` (the phone's sizes).

**States.** Each cell: default; focused (the focus ring); chosen (2.5 px ink edge, `--gold-100`
fill, `aria-selected="true"`); disabled (muted, dashed edge, skipped by the arrows); hover only
inside `(hover: hover)`. The whole grid: empty (no cell chosen: every cell default, which is the
honest "not recorded"), chosen, disabled (read-only views).

**Behaviour.** A click, tap or Enter chooses; choosing the chosen cell, or Delete, clears. Focus
never chooses. A partial record (person and number, no gender) shows no cell chosen and a note
under the grid: "Recorded: 3rd person, plural; the gender is not." A first-person cell clears the
gender ("Irrelevant").

**Accessibility.** The ARIA layout grid (APG): `role="grid"`, `role="rowheader"` and
`role="columnheader"`, `role="gridcell"` with `aria-selected`; one Tab stop, roving tabindex.
← → move in reading order (RTL), ↑ ↓ between persons, Home End to the row's ends, Enter chooses,
Delete clears; digits choose by course number (#1–#9 at once, #10–#14 as `1` then `0`–`4`). Each
cell's name: "#3, They (M3+), هُمْ" (the course's number and English first, then the Arabic).

**Sizes.** Desktop: cells 112 × 64 within the 456 card. Phone: three columns of at least 92 px at
360 wide (16 px sides, 76 px row headers), cells 56 tall; nothing under 44 × 44.

**Usage.** For a verb or a pronoun only (`attr/sigha` `applies_to`). Never pre-fill it from the
word's ending (that would be analysis). The pass shows it as its second row for a verb; the
Inspector shows it in place of the three person/gender/number selects.

**As built** (`apps/web/src/editor/sarf/SighaGrid.tsx`; decisions.md "Ṣarf", the Inspector's
lines): props as above plus `note?` (the line under the grid; `partialNote(attrs)` from the same
module writes the partial-record one); `disabled` from core `absentCells(cls)`. Departures: the
course number sits in the cell's reading-start corner (above the pronoun it ran into the vowel
marks at 64 px); on a phone the header is 56 px and the cells share the rest (§3's 92 + 76 does
not fit at 360); `1` waits 600 ms for 0–4 before choosing #1, so a pick is always one op.

## 4. Inspector sections

The Word section's collapsed "Attributes" list (16 hard-coded selects, the same for every word)
gives way to three sections from the registry (`attributes.yaml` `groups`), each showing only the
fields the part's class takes (`attributesFor`).

- **Sections.** «الإعراب · I'rab», «الصرف · Sarf», «المعجم · Dictionary»: a disclosure each, the
  title in the caption style. Open by default: الإعراب and الصرف; المعجم opens by itself when one
  of its fields has a value. Open or shut is remembered per section (localStorage).
- **Which fields** (from `applies_to`, `mutamakkin`, `when`): a part shows the fields of its class
  and its ancestors; choosing a subclass shows its own (فعل → مضارع adds the sign, the place, the
  ending); a part with no class shows only the fields every class takes. Examples: a مضارع shows
  state, kind, sign, place, reason, the ṣīgha grid, voice, ending, form, root, lemma,
  transitivity; a ماضي shows no state or sign (it is built); a حرف shows only الإعراب's bināʾ
  fields; a ضمير shows the ṣīgha grid and no ṣarf.
- **Field kinds.** A closed list is a native `<select>` (the OS picker on a phone), its options the
  course's pairs ("غير منصرف · Diptote"), headings as `<optgroup>` (the twelve causes), and the
  verb forms grouped Simple / Enhanced. An open attribute without values is a text field (lemma,
  wazn, sound change, its original form) that commits on Enter or blur, as Restored form does.
  The root is the vocab form's letter boxes (3 to 5). The ṣīgha is the grid (§3), replacing the
  three person / gender / number selects.
- **Deprecated and stale.** A deprecated field (`attr/niyaba`, `attr/tense`) shows only where it
  is recorded, with a note "No longer asked: …" and Clear. A fact the class does not take
  (`staleAttrs`) shows at the end of its section under "Not for this class", with Clear.
- **The expected sign.** With Suggestions on (Settings), beside the sign: "Suggested: الواو
  (جمع مذكر سالم) · Use", from `signSuggestion`; Use records the sign (and, for a hidden vowel,
  the kind, reason and place) as one undo step. With Suggestions off, nothing is suggested; the
  advisory (`attr/irab_sign#declension`) speaks only after a sign is recorded that the word's
  facts do not allow. This is the spec's rule: suggestions off by default, never applied.
- **Phone** (the Inspector's full-height sheet, mobile §2b.1): one column; selects and fields 48 px
  tall with 16 px text; the ṣīgha grid at its compact size; a focused field scrolls above the
  keyboard (`ui/keyboard.ts`). **iPad**: the card, with the touch rules.

**As built** (`apps/web/src/editor/sarf/`): `sections.ts` (the model: `sectionsFor`, options,
`signUse`), `PartSections.tsx` (the disclosures and fields). One departure: a حرف also shows العدد
(ṣarf) and الجنس and المجموعة المعجمية (dictionary), because attributes.yaml gives `attr/number` and
`attr/gender` no `applies_to`; the Inspector follows the registry, and narrowing them is a registry
change. The other choices made inside this section are in decisions.md ("Ṣarf").

## 5. "Use this entry"

The learner's own vocab bank is the lexicon (decided 2026-11-30): an entry's facts (`facts`, the
same `attr/…` pairs a word carries) can be copied onto a word by the learner's own action. The
2026-11-22 ruling stands: the Notes card still drafts only the word as written; nothing goes from
the word back to the bank.

- **Trigger.** The Notes card (and its phone sheet) of a word linked to an entry: an outlined
  button **Use this entry** (secondary; Save to vocab bank stays the one filled button) under the
  entry's summary line.
- **Rules.** Shown only when the entry has facts the word's class takes (`entryAttributes`,
  `appliesTo`) and at least one differs from the word. Above the button, the preview: "Sets: root
  ب ي ع · form (ض) · Transitive; replaces: Intransitive." Using it applies `entryOps` (one batch,
  one undo step); facts the word already has with the same value are left alone.
- **Feedback.** The toast: "Applied 3 facts · Undo" (the editor's toast, `ui/Toast` `place`;
  Undo is the undo step). The Inspector, if open, shows the new values with the ordinary state
  change. Afterwards, while the word differs from its entry on a fact the entry holds, the
  Notes card says so in one muted line: "Differs from its entry: gender." (`entryDifferences`;
  information only, never a block).
- **Loops.** Nothing repeats; nothing is applied on open, on save, or on linking.
- **Accessibility.** The button's name says what it does ("Use this entry: set 3 facts"); the
  toast is announced; focus stays on the button.

> **As built (branch `sarf-vocab`).** So that focus can stay on it, the button stays on the card
> after it is used, marked unavailable (`aria-disabled`, "Use this entry: nothing to set") with
> "The word has its entry's facts." in place of the preview, until the card closes or the word
> differs again (the toast's Undo brings the preview back). The entry's root, kept in its own
> field, is copied with its facts. The toast is the Notes card's own `ui/Toast` (`place="bar"`
> in the phone sheet).

## 6. The «الصرف» section of the generated text

Al-Jadwal's layout (decided 2026-11-30): the iʿrāb line says only what decides the sign
(«…وعلامة جره الياء لأنه ملحق بجمع المذكر السالم»); everything else about a word's form goes in a
section of its own, one line per word that has something to say.

- **Tab.** A third tab after I'rab and Tarkib, in the same `Tabs`: `{id: 'sarf', label: 'Sarf',
  labelAr: «الصرف»}` (the Arabic from `projectionOf('proj/sarf_word').ar`). The tab is always
  there once the generated text is; it does not appear and disappear with its lines. The panel
  is off by default; enable it in Settings. Export and Copy still include these lines when hidden.
- **Lines.** `proj/sarf_word`, one line per word in reading order that records any of: the verb
  form (`attr/verb_form`), the source verb or lemma (`attr/lemma`), the pattern (`attr/wazn`),
  sound change (`attr/ilal`, `attr/asl`). The shape is al-Jadwal's: «(مالك) اسم فاعل من ملك يملك،
  باب ضرب، وزنه فاعل»; «(نستعين) فيه إعلال … أصله نستعون». The kind is the word's class where the
  books state it (اسم فاعل، مصدر، فعل ماض …); the bāb is named as the books do (simple forms
  «باب نصر»; enhanced forms by pattern, «على وزن أَفْعَلَ»), never the course's letter: this is
  the iʿrāb's register. A line says only recorded facts; nothing is inferred.
- **Look and behaviour.** Exactly the I'rab list's: Amiri, RTL, the same row component, the same
  hover and selection (a line selects its word), the same enter and exit motion (`useExitList`,
  rows 1–58 of the labelling handoff; no new motion).
- **Empty.** A muted line: "No word has its form recorded yet: add it in the Inspector's Sarf
  section." (English UI chrome; the section's name in the course's pair.)
- **Phone.** The three tabs share the one 44 px row (`docs/HANDOFF-mobile.md` §3a); each tab at
  least 44 px wide; the heading is visible above the tabs; lines at Amiri 20/32.
- **Export.** `render/exportText.ts` writes a «الصرف» section after Tarkib and before Notes, only
  when there are lines; Copy includes it. JSON and SVG exports are unchanged.

## 7. The Ṣarf view of the Grammar map

A third view beside Map and Overview (decided 2026-11-30), not more nodes in the Map: morphology
is a different graph (a class, its kinds, their signs) from the syntax map.

- **Address and tab.** `/grammar/sarf`; the page's route tabs read Map · Overview · Sarf
  («الصرف»). Search and focus views work as in the other views (`docs/HANDOFF-grammar-search.md`);
  the view is drawn by core (`grammar-graph`, a new `GraphView` `{kind: 'sarf'}`), laid out by ELK
  in the worker, and exported by `npm run graph -- --only sarf` and Download SVG.
- **What it draws**, right to left in three bands:
  1. **فعل** → مجرد / مزيد → the fifteen forms: each node the model verb (نَصَرَ يَنْصُرُ) with
     its letter or numeral ("(ن)", "(IV)").
  2. **اسم** → جامد / مصدر / مشتق (classes' `derivation`) → the classes under each.
  3. **Declension classes** (`declensions.yaml`): each class → its sign in each state, one small
     node per state in the state's case colour, labelled with the sign (الألف، الياء …); an
     attached class (ملحق) joins its model class with a dashed `like` edge instead.
- **Links.** A class node opens its focus view (as everywhere in the map). A verb-form node opens
  a side panel with its model verb's tables (§8c), on a phone a sheet.
- **Legend.** The case colours (as the Map's), and "dashed: attached to" for `like`.
- **Phone.** The three route tabs fit at 360 px (each at least 44 wide); pinch to zoom; a tap opens
  a focus view or the verb-form sheet; no hover cards outside `(hover: hover)`.

## 8. Vocab

The bank keeps one registry-keyed facts map per entry (decided 2026-11-30); its forms ask for the
facts a word of that bank takes (`entryAttributes`).

### 8a. The facts fields

Under the existing fields, a **Word facts** group: for a noun, gender, real or figurative, human
or non-human, triptote or diptote and its cause, ending, pattern; for a verb, transitivity,
conjugability, lexical group. Native selects with the course's pairs; nothing pre-filled; every
fact optional.

> **As built.** Registry 0.3 marks only the diptote's cause `lexical`, not triptote or diptote
> itself (`attr/sarf`) nor the ending (`attr/ending`), so the noun form cannot ask those two
> (`entryFactsErrors` would refuse them); it asks the cause, under its registry name. A
> registry change marking them `lexical` would bring them in with no UI work. The verb form
> never asks a gender (a verb's is its ṣīgha's). Particles have no Word facts.

### 8b. The verb form (bāb) picker

Replaces the "starts at باب 1" radio grid: two chip groups, **Simple** (the six letters in the
course's order, each over its model verb: "(ن) نَصَرَ يَنْصُرُ") and **Enhanced** (II–X, each over
its pattern), plus **Not set**, the default for a new entry. A radio group (`role="radiogroup"`),
arrows within it, 44 px chips; on a phone the chips wrap in three columns.

### 8c. The model verb's tables

In a verb entry with a form set (and in the Ṣarf view's side panel): "Conjugation of (ن): نَصَرَ
يَنْصُرُ", a segmented control for the table (Past · Present · Command, the course's words) and
one for the voice (Active · Passive, where the slides table it), then fourteen rows: "#3 · They
(M3+) · نَصَرُوْا", in the course's order. Built only on the form's own model verb
(`conjugate`), never on the entry's word; a form the slides do not table (Form IX's later cells,
an enhanced form's passive) shows only what they do. Opened from a word, the word's recorded cell
is marked (the ṣīgha grid's chosen style).

### 8d. Phone

The bank's entry cards (mobile §3b) add the form ("(ن)") and the recorded facts to their
definition list; the forms are one column, selects 48 px with 16 px text; the table is a list.

## 9. Motion

Rows S1… (the prefix keeps clear of rows 43–58, which the labelling, grammar-search and phone
handoffs number twice). The four principles hold (purposeful; quick: nothing over 300 ms; physical:
arrive decelerating, leave twice as fast; still text: Arabic never moves on its own). **No new
token**: only `--dur-*`, `--ease-*`, `--stagger`, `--advance-pause` and `--dur-brisk`.

| # | Element | Trigger | Appears | Leaves | Notes |
|---|---|---|---|---|---|
| S1 | Pass card (desktop, iPad) | `START` | `pop` · 200 · enter | `pop` · 100 · exit | As the label popover (row 1) |
| S2 | Pass card to the next word (desktop) | the advance | the card glides (`.m-glide`, 300, standard); new rows fade in · 200 · enter after the 80 ms pause | old rows fade · 100 · exit | Timeline S-A |
| S3 | A chip or a grid cell chosen | `PICK` | `.m-state` · 100 · standard (edge, fill, colour) | same | The chip never moves or scales |
| S4 | A row appears or goes (Cause after Diptote; Ending after مضارع) | a pick changes the rows | `.m-rise` · 200 · enter | `.m-fade-out` · 100 · exit | Desktop: the card's height follows (`.m-grow`, 300, standard) |
| S5 | Focus to the next row | a pick, Tab | the focus ring (`.m-state`, 100) | — | Scrolling the card to the row is instant |
| S6 | Pass in the phone sheet | `START` / end | the sheet as row 43 (300 enter; 150 exit, `--dur-brisk`) | — | The action bar as row 49 |
| S7 | Pass advance in the phone sheet | the advance | as row 45: new content fades in · 200 · enter after the 80 ms pause | old content fades · 100 · exit | Timeline S-B; the diagram follows the cursor (row 47) |
| S8 | Inspector section open or shut | its title | `.m-collapse` (fade 100, then height 200) | same | As the cards (row 22) |
| S9 | An Inspector field appears or goes | the class changes | `.m-rise` · 200 · enter | `.m-fade-out` · 100 · exit | Stagger 30, at most 4 |
| S10 | "Applied n facts" toast | Use this entry | as row 53 (rise from +8 px · 200) | fade · 100 | |
| S11 | Ṣarf view | its tab | as map row 44 (nodes glide by key, links fade) | — | |
| S12 | The table's segmented controls (vocab, side panel) | a tab | the tabs' own (200) | — | The rows swap without motion |

**Timeline S-A · the pass's advance on desktop** (Voice picked on يَكْتُبُونَ; الطُّلَّابُ next):
0 the chip's state (100); the rows fade out (100, exit) · 100–180 the pause · 180 the card glides to
الطُّلَّابُ (300, standard) while its rows fade in (200, enter), stagger 30 · 380 ready (inside the
labelling flow's 400 ms) · 480 the glide settles.

**Timeline S-B · the same on a phone**: 0 the chip's state; the cursor moves and the diagram starts
following (300); the content fades out (100) · 100–180 the pause · 180 الطُّلَّابُ's rows fade in
(200) · 380 settled. The sheet never closes between words, and its height changes at once.

**Reduced motion**: every duration is zero by the root override; appearing things still fade over
100 ms; the glide and the diagram's following jump.

**Never animates**: the Arabic in chips, cells and rows; the grid's layout when a cell is chosen;
the sheet's height while its content swaps; scrolling the learner does.

## 10. Phones and touch: what every ṣarf surface keeps

From `docs/HANDOFF-mobile.md`, for every surface above: the named media queries only
(`ui/breakpoints.ts`); 44 × 44 targets (24 × 24 inside the diagram); text fields 16 px on touch;
no key chips on touch (`ui/Kbd`); search fields wait for a tap; the hint line speaks taps
(`keymap.ts` `tapHint`, `TAPS`); outside taps count on their click; sheets close by ×, a drag down,
Back or Esc, never by a tap outside; one sheet at a time; the keyboard inset (`ui/keyboard.ts`).

**Acceptance** (each workstream adds its states to `e2e/phone/states.ts`): `npm run e2e:phone`
passes (no page wider than the screen, no field under 16 px); `a11y.spec.ts` walks the new states
(every control named, 44 × 44, the sheets' dialog roles); `touch.spec.ts` drives the pass (taps,
the drag down, Back); `perf.spec.ts` keeps the pass's advance inside 400 ms at 4× CPU;
`devices.spec.ts` sweeps them; the phone benchmark stays at 31 taps.
