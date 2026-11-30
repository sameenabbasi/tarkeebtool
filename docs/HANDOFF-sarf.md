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
| `sighaCells`, `cellOf(attrs)`, `cellOps(nodeId, cell)`, `numberSigha` | The fourteen cells; one batch op writes person, gender, number |
| `declensionOf(view, id, state?)` → `{decl, certain}`, `expectedSign`, `allowsSign`, `originalSign`, `isSubstitute`, `estimateFor`, `signSuggestion` | Signs from facts: wording, advisories, the suggestion |
| `abwab`, `babOf`, `babLabel(id, 'course' \| school)`, `conjugate(babId, paradigmId)` | Verb forms and their model-verb tables |
| `passRows(view, id)` | The ṣarf pass's rows for a part, from the registry |
| `entryAttributes(bank)`, `entryFactsErrors(bank, facts)`, `entryOps(nodeId, cls, have, facts)`, `entryDifferences`, `factLabel` | The vocab bank's facts map and "Use this entry" |

## 2. The ṣarf pass

*Written in the design phase.* Entry (`t`; the toolbar's «الصرف · Word forms»; ⋯ on a phone),
rows per class from `passRows`, keys and taps, a state table, hint texts, the counter, the
auto-advance; desktop popover, phone sheet (`docs/HANDOFF-mobile.md` §4a–4c), on its side, iPad.

## 3. The ṣīgha grid

*Written in the design phase.* The course's table, cell labels, the APG layout grid, keys, sizes
(44 px; 360 px wide), disabled cells for the literal command.

## 4. Inspector sections

*Written in the design phase.* The three sections in the card and in the phone's full-height
sheet; which fields show for which class; field kinds; deprecated and stale fields; the
expected-sign hint behind Suggestions.

## 5. "Use this entry"

*Written in the design phase.* On the Notes card and sheet: the preview, one undo step, the
toast, the note when a word differs from its entry.

## 6. The «الصرف» section of the generated text

*Written in the design phase.* The third tab (desktop; the phone's 44 px row) and the export
section.

## 7. The Ṣarf view of the Grammar map

*Written in the design phase.* Layout, node kinds, legend, links to focus views, the bāb table
panel; phones.

## 8. Vocab

*Written in the design phase.* The bāb picker, the facts fields, the model-verb table; phone
cards and forms.

## 9. Motion

*Written in the design phase.* Rows S1… (the prefix keeps clear of rows 43–47, which the
labelling and phone handoffs both number), timelines, reduced motion, what never animates.
Existing tokens only (`--dur-*`, `--ease-*`, `--advance-pause`, `--dur-brisk`).
