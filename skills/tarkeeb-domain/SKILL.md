---
name: tarkeeb-domain
description: Use when touching the tarkeeb grammar model in packages/core — the tarkīb spec's analysis document, the grammar registry (roles, constructions, classes, relations, facets…), views and readings, integrity invariants, ops and their inverses, advisories, the iʿrāb and tarkīb-narrative projections, or the bracket diagram scene.
---

# Tarkeeb domain model (the tarkīb spec, v0.2)

**Source of truth: `docs/tarkib-spec/`** — `SPEC.md` (read §10 Data model, §12 Registry, §13
Editing, §14 Validation, §15 Rendering), `registry/*.yaml`, `schema/model.ts`, `examples/`,
`tools/validate.py`. Where the spec and code disagree, the spec wins;
departures are logged in `docs/decisions.md` ("Tarkīb spec").

## Hard rules

- `packages/core` is framework-free: no React, DB, DOM or Node-only APIs (no `structuredClone`).
- The app never analyses grammar: no parsing, tagging or inference; nothing changes without a
  user action. The only suggestions are مقدم/مؤخر from word order and the expected sign from
  recorded facts (`signSuggestion`), both off by default (§10.2).
- **An attribute (or any registry) id never leaves the registry**: I1 runs after every op, so a
  removed id would lock every saved analysis that uses it. Deprecate (`deprecated`, `replacedBy`)
  and keep reading it.
- **Only the integrity invariants I1–I8 may block an edit** (`model/integrity.ts`). Grammar fit
  is advice: `advise/advisories.ts`, overridable with `{rule, reason}`, never stored itself.
- **Every label, menu and advisory comes from the registry** (`registry/index.ts`). Never
  hard-code a grammatical term. The projections' connecting words (مرفوع، وعلامة رفعه…, "join up
  to become") are data too: templates and word tables in `registry/projections.yaml`, filled by
  `project/fill.ts`. Renderers choose which template applies; they hold no wording. Running
  text uses `proseLabel` (no bracketed menu note, one name).

## Layout of `packages/core/src`

| Path | What |
| --- | --- |
| `registry/` | `registry.json` compiled from the YAML (`npm run registry`; a test fails on drift); typed lookups, `labelOf(term, TARKIB)`, `searchTerms` (harakat/alif folding) |
| `model/doc.ts` | `AnalysisDoc` and friends; Zod mirror of `analysis.schema.json` (`checkSchema` = I8). Never use Zod's output: key order must survive |
| `model/view.ts` | `makeView(doc, {readingId, select})`: choices resolved; alternative roles override the edge role; alternative-scoped relations |
| `model/derive.ts` | spans, `isDiscontinuous`, `surfaceText`, `positionOf` (edge override → role case → followers via their group), `headChild`, `complexityOf` |
| `model/integrity.ts` | I1–I8 on every view (port of validate.py) |
| `model/create.ts` / `status.ts` | `newDoc(text)`: a segment + leaf per word in an untyped sentence group under `cx/nass`; `docStatus`, `progress` |
| `ops/ops.ts` | `applyOp(doc, op) → {doc, inverse}` with Immer; the spec's Op union plus engine extensions `class.set`, `put` (restore / shared-children copies), `slot.remove`, `reading.remove`, `group.parentEdgeId`, `reparent.index` |
| `ops/edit.ts` | editor builders: `partsInOrder`, `isPartDone` (a class, a role, or `attr/unlabelled`: the one test of a part's "done"), `setTypeOp` (a first type keeps the role), `setPartClassOp`, `leaveOutOp`, `setRoleOp`, `splitWordOps`, `addImplicitOps`, `groupOp`, `eraseOp`, `addAlternativeOps`, `nextUnlabelled`, slots (`slotsOf`, `addSlotsOps`, `fillSlotOp`) |
| `ops/presets.ts` | the registry's preset macros: `parsePreset` (`expands_to`), `expandPresetOps` |
| `ops/history.ts` | the op log (do/undo/redo) → undo/redo stacks (`historyFromLog`); persisted in `analysis_ops` |
| `text/importCheck.ts` | `checkImportText`: G31 import check run by the seed on every sentence |
| `advise/` | content-model parser, `roleFit` (fits / notes / school / unlisted), `constructionsFor`, `orderSuggestion`, advisories |
| `project/facts.ts` | `analysisFacts(view)`: what there is to say, before wording: reading order, the edge whose role each word or group *carries* (its own, or its group's when it is the head), inner head roles, position, relations said on the node they start from, a group's last word and drawn تعلق |
| `project/fill.ts`, `wording.ts` | `fill(template, slots)` (`{slot}`; `[…]` kept only if every slot in it has a value) and `styleOf(projId)`: a projection's templates, word tables, labels and silent roles |
| `project/narrative.ts` | tarkīb narrative, the reference (golden: `test/fixtures/narrative/*.txt`); templates in `proj/tarkib_narrative_en` |
| `project/irab.ts` | word-by-word iʿrāb in the books' formulas (SPEC §10.5): group roles percolate to head words; a hidden pronoun is said on its word; a جار ومجرور's sentence follows its last word; the sentences and their places come after the words, then the other readings. Says a state or sign only when recorded, «في محل» only for a word settled as built (marked, or a `mabni` class). Governors only where the analysis shows them (a مجرور's حرف جر, the جازم/ناصب beside a مضارع, a drawn `rel/amil`); listed particles (`particles.yaml`, matched by letters plus the learner's own class or role) get the books' formula. Templates in `proj/irab_word` |
| `project/sarf.ts` | the «الصرف» section (`proj/sarf_word`, HANDOFF-sarf §6): one line per word that records its verb form, lemma, wazn or a sound change, in al-Jadwal's shape. What decides a sign (its place, «نيابة عن» by `IrabStyle`, «لأنه …» from `declensionOf`) stays on the iʿrāb line |
| `sarf/` | the ṣarf layer (registry 0.3, `docs/HANDOFF-sarf.md` §1): which attributes a part shows (`attributesFor`, `appliesTo` from attributes.yaml `applies_to`/`group`/`mutamakkin`), the fourteen cells (`cellOf`, `cellOps`, `absentCells`), declension classes from recorded facts (`declensionOf` → `{decl, certain}`, `expectedSign`, `estimateFor`, `signSuggestion`: declensions.yaml), verb forms (`babOf`, `babLabel`, `conjugate` on the model verb: patterns.yaml), the ṣarf pass's rows (`passRows`), bank facts (`entryFactsErrors`, `entryOps`). Words and checks recorded facts only; silent where one is missing |
| `diagram/scene.ts` | bracket layout (§15.3) → `Scene` for `apps/web/src/render/Diagram.tsx`; `G` = editor geometry |

## Model in one paragraph

Text → stand-off **segments** (grapheme-aligned; `restored` for fused letters) → nodes: **leaf**
(segment + word class + attrs), **implicit** (مستتر/محذوف/مقدر/contained, optional text, anchor),
**composition** (construction or null, ordered **role edges**; a null child is a hole), **choice**
(alternatives, optionally overriding the edge role) → typed **relations** beside the tree →
**readings** select alternatives. Roles live on edges, never on nodes. Groups may be
discontinuous. A word's case **state** (leaf attr) ≠ its **position** (edge, derived) ≠ its sign.

## Testing

`test/model.test.ts` (examples: I1–I8, byte-stable round trip, validator parity),
`narrative.test.ts` (golden text, every reading), `ops.test.ts` (random op sequences keep
integrity; inverse restores; ex01 built bottom-up), `edit.test.ts`, `irab.test.ts`,
`scene.test.ts`, `registry.test.ts`, `corpus.test.ts` (lines quoted from the books in
`test/corpus/`, with the gaps; add an item when a new source is read). `irab.test.ts` and
`narrative.test.ts` hold golden text
for every example and reading (`test/fixtures/{irab,narrative}/`): after an intended wording
change run `npm run test -w @tarkeeb/core -- -u` and review the diff line by line.
