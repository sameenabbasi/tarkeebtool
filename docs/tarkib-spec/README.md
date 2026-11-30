# Tarkib editor — grammar registry and model (draft v0.2.0)

Companion files to the doc *Arabic Tarkīb Editor — Grammatical Specification & Implementation Plan*.
Everything here is plain YAML / JSON / TypeScript so people and coding agents can read it directly.

## Layout

| Path | What it is |
| --- | --- |
| `SPEC.md` | The full specification (Summary and Sections 1–21) as portable Markdown, exported from the doc |
| `registry/meta.yaml` | ID scheme, schools, authorities, bibliographic sources |
| `registry/roles.yaml` | 112 roles (edge labels) with accepted fillers, conditions, case, QAC tag mapping |
| `registry/constructions.yaml` | 38 constructions with content models, heads, facet defaults; 8 presets (macros) |
| `registry/categories.yaml` | External categories used for role-to-structure compatibility (مفرد / جملة / شبه جملة ...) |
| `registry/word_classes.yaml` | 79 word classes (ism / fiʿl / ḥarf subclasses) with QAC tags, kind of noun (جامد / مصدر / مشتق) and whether they govern; 10 lexical groups |
| `registry/attributes.yaml` | 37 attributes: inflection state vs position vs sign, morphology (the ṣarf layer of v0.3), implicit kinds, the fourteen word-form cells; each with its Inspector section and the classes it is for |
| `registry/relations.yaml` | 13 non-structural relation types + abstract governors (الابتداء ...) |
| `registry/facets.yaml` | 7 independent sentence/clause classification facets |
| `registry/qualifiers.yaml` | 40 edge qualifiers (مقدم، مؤخر، على المحل، بدل اشتمال، نائب عن فعل محذوف ...) |
| `registry/predicates.yaml` | Condition vocabulary + content-model grammar |
| `registry/projections.yaml` | Analysis-to-text projections: word-by-word i'rab and the tarkib narrative, with their wording (templates, word tables, glosses) |
| `registry/particles.yaml` | Particles the i'rab can name in full: citation form and the books' formula |
| `registry/declensions.yaml` | Declension classes (`decl/`): the sign of each state from facts the learner recorded; hidden vowels by the kind of last letter |
| `registry/patterns.yaml` | Verb forms (`bab/`): the six simple forms and II–X with the course's model verbs; the course's conjugation tables |
| `schema/model.ts` | Analysis document model, edit operations, integrity invariants |
| `schema/registry.ts` | Types of the compiled registry and its derived indexes |
| `schema/db.ts` | PostgreSQL + Drizzle persistence sketch |
| `schema/analysis.schema.json` | JSON Schema generated from `model.ts` (`AnalysisDoc`) |
| `examples/ex01..ex08.json` | Worked analyses (see below) |
| `tools/build_examples.py` | Builds the examples from compact specs (offsets computed, never typed) |
| `tools/validate.py` | Registry cross-reference checks + example integrity (I1–I7) + advisories |

## Examples

| File | Text | Shows |
| --- | --- | --- |
| ex01 | قَرَأَ الطَّالِبُ كِتَابَ النَّحْوِ | Basic recursion: an iḍāfa composition filling مفعول به |
| ex02 | زَيْدٌ قَامَ | Two school analyses as a choice node; shared leaves; hidden pronoun as رابط |
| ex03 | Q 56:75–77 | Parenthetical inside parenthetical; discontinuous na't phrase; role-only alternatives; elided jawāb with a دليل |
| ex04 | Q 2:127 | Coordinated فاعل split by the object and a PP (discontinuous); clause as مضاف إليه; elided governor of إذ |
| ex05 | زَيْدٌ فِي الدَّارِ | Three analyses of a shibh-jumla khabar sharing one PP node |
| ex06 | بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ | Tarkib reading (Solving Tarkeeb p. 6) beside the Kufan and Basran readings Qabawa reports (p. 25) |
| ex07 | حَامِدًا وَمُصَلِّيًا | Hal grouped with its owner (a hidden pronoun) under heavy ellipsis (pp. 7-8) |
| ex08 | قَالَ لُقْمَانُ لِابْنِهِ يَا بُنَيَّ ... | Qawl + maqula, call + content, nested explanations, condition with لم (pp. 112-115) |

## Check it

```bash
pip install pyyaml
python3 -I tools/validate.py --outline   # 0 errors expected; discontinuity is reported as a warning
```

JSON Schema check (Node): generate with `ts-json-schema-generator --type AnalysisDoc` and validate with Ajv; all eight examples pass.

## Conventions

- IDs are `<kind>/<slug>` ASCII and never reused. Labels are data. Custom terms live under `user/`.
- `verify: true` marks entries resting on general knowledge rather than a source opened during research.
- `origin` on constructions: `T` traditional category, `P` pedagogical (tarkīb) category or grouping attested in Solving Tarkeeb, `E` engineering group added by this spec.
- `school/tarkib` tags labels and groupings of the Indo-Pakistani tarkib tradition; `alt` labels with it are preferred by the narrative projection.
- Page numbers: Solving Tarkeeb pages are the PDF's; Qabawa pages are printed pages (scan page minus one).
- Content models and conditions are advisory: they rank menu options and raise warnings; they never block an edit.
- Status: **draft**. Coverage is broad but not exhaustive; see the gap register (SPEC.md, Section 19). The grammatical content is provisional until the Priority 1 sources in Section 20 are checked.
