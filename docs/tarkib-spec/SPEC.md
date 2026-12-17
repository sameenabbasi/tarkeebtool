# Arabic Tarkīb Editor — Grammatical Specification & Implementation Plan

Nov 25, 2026 · @chungus

## Summary

**Status: draft v0.2.** Two of the three Priority 1 sources have arrived and been read, the first in full and the second where it bears on the model: *Solving Tarkeeb*, the English translation of Nānotwī's *Ḥall-e-Tarkīb*, and Qabāwa's *Iʿrāb al-Jumal wa-Ashbāh al-Jumal*. A sample preload text (*Qiṣaṣ*, story 1) was also checked. They confirm the data model and change the registry: seven tarkīb groupings were added and two engineering groups became attested ones. The open items left are the Urdu original and any drawn tarkīb diagrams (Section 20).

### What the research found

- **No existing tool does this.** Nothing published lets a user build traditional tarkīb analyses by hand. The Quranic Arabic Corpus is the nearest model: a hybrid dependency–constituency graph with morpheme leaves, empty nodes and iʿrāb-named relations.
- **A tarkīb is a bottom-up sequence of joins, and that sequence is a tree.** *Solving Tarkeeb* labels every word, then writes statements such as "the مضاف along with its مضاف إليه join up to become the مجرور", ending with a sentence label (pp. 6–8). Each statement is one composition node with a role on its edge. The narrative projection regenerates this text from the stored tree (Section 10.6).
- **Tarkīb groups a dependent with the word it describes.** The ḥāl joins its ذو الحال, the tamyīz its مميَّز and the مشار إليه its demonstrative, and each group takes that word's role. Speech, vocatives, explanatory فاء and causal فاء form named pairs (Section 5). Arab-world iʿrāb attaches the same dependents to the clause instead. The editor supports both, because roles live on edges and groups may be discontinuous.
- **Your recursive hierarchy is the right backbone, but not enough.** It fails four of the eight assumptions tested outright and holds only partly for the other four (Section 8). Each failure has one repair: morpheme leaves, implicit nodes, government kept apart from grouping, typed relations, discontinuous groups, case position separate from role, faceted labels, alternatives and schools as data, a text root, and a ḥikāya wrapper.
- **One analysis at a time is a traditional rule, not just an engineering one.** Qabāwa: a clause may admit two analyses, but adopting one excludes the other (p. 96); a word cannot carry two iʿrābs from two governors at once (p. 320). This is invariant I3 plus choice nodes.
- **Labels depend on the authority.** Qabāwa classifies sentences by their *ṣadr* into nominal, verbal and conditional, and says the type can change with the reconstruction or the grammarian (pp. 21–23). Ibn Hishām and *Solving Tarkeeb* label كان/ليس clauses verbal. The model stores a construction plus seven facets, each attributable to an authority.
- **Grammar is never enforced.** Only eight data-integrity invariants are hard rules. Registry compatibility ranks menu options and raises notes the user can override.

### The recommended design

A multi-layer annotation graph (Section 10). It holds the source text; stand-off segments down to single letters; leaf, implicit, composition and choice nodes; roles on edges; a typed relation layer for government, linking pronouns and similar ties; and readings that select consistent alternatives. A declarative YAML registry (112 roles, 38 constructions, 13 relations, 28 attributes, 7 facets) compiles to versioned JSON and TypeScript types and drives every menu, note and label. Edits are operations with inverses, and incomplete structures keep holes, so analyses can be built bottom-up, top-down or both. The renderer uses its own bottom-up layout with four extra drawing primitives (gapped brackets, relation arcs, ghost implicit nodes, choice markers) and HarfBuzz shaping, so Arabic letters stay joined across colour changes.

**MVP:** phases 0–3 of Section 17. The full data model ships in phase 0, so later phases add interface, not migrations.

### How to read this document

| If you want | Read |
| --- | --- |
| What the editor must be able to express | 3 Sentence taxonomy, 4 Roles, 5 Constructions, 6 Attributes and relations |
| Where the simple model breaks | 7 Compatibility, 8 Counterexamples |
| What to build | 9 Representations, 10 Data model, 11 Schemas and examples, 12 Registry |
| How it behaves | 13 Editing, 14 Validation, 15 Rendering |
| Plan and risks | 16 Resources, 17 Roadmap, 18 Testing, 19 Gaps |
| Sources | 20 PDF request, [21 Bibliography](#21-bibliography) |

Origin codes in tables and the registry: **T** traditional, with a source; **P** pedagogical (tarkīb); **E** an engineering decision of this spec (Section 1).

**Companion files.** The `tarkib-spec` package holds the machine-readable parts. It contains `SPEC.md` (this document) and `registry/` (14 YAML files, including `projections.yaml`, `declensions.yaml` and `patterns.yaml`). `schema/` holds `model.ts`, `registry.ts`, the Drizzle tables in `db.ts` and a generated JSON Schema. `examples/` has eight worked analyses as JSON, three of them taken from *Solving Tarkeeb*. `tools/` has the example builder, the validator (0 errors) and the narrative projection.

## 1. Goal and scope

The product is a **manual structural editor for traditional Arabic grammatical analysis**. A knowledgeable user segments a text, groups constituents, names roles and constructions, adds implicit elements and extra relations, and gets a bottom-up Tarkīb diagram. The software never decides the grammar.

**The one evaluation question:** can a user who already knows the correct analysis of a sentence express it faithfully, including disputed, elliptical and discontinuous analyses, without the tool blocking or distorting it?

### In scope

- Arbitrary Arabic input (Qurʾānic, Classical, Modern Standard), with diacritics preserved exactly as typed.
- Manual segmentation of orthographic words into morphemes (clitics, attached pronouns, particles).
- Manual composition of constituents into constructions, recursively, with roles on each child.
- Implicit constituents: hidden pronouns (ضمير مستتر), elided words (محذوف), estimated governors (عامل مقدّر), estimated attachment heads (متعلَّق محذوف).
- Relations that are not parent–child: government (عامل ← معمول), linking pronouns (رابط / عائد), the owner of a ḥāl (صاحب الحال), antecedents, coordination onto a position (عطف على المحل).
- Grammatical attributes: case/mood state, case position (محل), sign of inflection, built/declinable status, morphology.
- Alternative analyses (وجوه الإعراب) and school-dependent analyses (Baṣran, Kūfan, later).
- A grammar registry: terminology, roles, constructions, conditional compatibility, sources.
- A renderer for traditional diagrams, plus export.

### Out of scope

- Automatic parsing, tagging, morphological analysis, grammatical inference, LLM or RAG features.
- Judging whether an analysis is correct. The editor may say "the registry does not list this combination"; it never says "this is wrong".
- Teaching. The registry carries definitions so it can be searched and shown, not to tutor.

### Decisions this spec builds on

- Stack: React front end, PostgreSQL with Drizzle for persistence.
- Users segment words themselves, down to single letters (prefixes, attached pronouns). Segment colours are assigned automatically.
- Per-word notes feed three vocabulary banks: nouns (singular, sound/broken plural, English), verbs (past, present, maṣdar, form, root, English) and particles (form, meaning).
- A sentence card grows downward as the analysis grows; arrows move between sentences; tools sit on both sides; preloaded books supply texts.

### Conventions used in this document

- **Origin codes**, used in tables and in the registry's `origin` field: **T** is a traditional category documented with a source; **P** is a pedagogical (tarkīb) category; **E** is an engineering decision of this spec. Disputed points are identified as such in the text, and every competing position is recorded rather than resolved.
- Registry IDs are stable ASCII slugs from a simplified transliteration, namespaced by kind: `role/fail`, `cx/jumla_fiiliyya`, `rel/raabit`, `attr/case`. Arabic labels are display data, never keys.
- "Construction" means a structure type (what a composition *is*). "Role" means the function a child has *inside its parent*. "Relation" means any typed link that is not the parent–child edge.

## 2. Literature review

No published tool lets a user build traditional tarkīb analyses by hand. The closest formal model is the Quranic Arabic Corpus (QAC). It uses a hybrid dependency–constituency graph with morpheme leaves, empty nodes and iʿrāb-labelled relations. This spec keeps those ideas and adds what tarkīb needs: explicit nesting, discontinuity, government as its own layer, and alternative analyses.

### 2.1 Classical theory: what the editor must be able to say

- **Sentence typology depends on the criterion.** Ibn Hishām's *Mughnī al-Labīb* classifies a jumla by its *ṣadr*. It puts كان زيد قائماً and ظننته قائماً under فعلية, and هيهات العقيق under اسمية ([quoted here](https://faculty.ksu.edu.sa/sites/default/files/ljml_lzrfy_0.doc)). Al-Zamakhsharī and al-Muṭarrizī add a fourth type, the conditional; Ibn Hishām folds it into the verbal ([Shamela](https://shamela.ws/book/10340/72)). A later lexicon entry instead counts أقائم الزيدان and هيهات الأمر as verbal ([s.v. الجملة](https://arabiclexicon.hawramani.com/%d8%a7%d9%84%d9%92%d8%ac%d9%8f%d9%85%d9%92%d9%84%d9%8e%d8%a9/)). The same sentence can therefore carry different type labels under different authorities.
- **Clauses have positions, or none.** Ibn Hishām lists seven clause types that have a case position and seven that do not ([Shamela](https://shamela.ws/book/5352/24)); Abū Ḥayyān counted twelve of the latter ([Mawdoo3](https://mawdoo3.com/أمثلة_على_الجمل_التي_ليس_لها_محل_من_الإعراب)). The كبرى/صغرى distinction is relative: a clause is صغرى because it is the khabar of something ([Dorar, citing *Mughnī* p. 497](https://dorar.net/arabia/251)).
- **Government (ʿamal) explains case, and is not the same as grouping.** Versteegh's rule that a governed element never has more than one governor is quoted in Dukes's thesis, §6.3.2 ([arXiv](https://arxiv.org/pdf/1510.07193)). Owens devotes whole sections to governance, non-dependency relations, constituency and ellipsis ([Benjamins TOC](https://benjamins.com/catalog/sihols.45)). Peled traces the theory of sentence types back to ʿamal ([catalogue](https://catalog.princeton.edu/catalog/9958692083506421)).
- **Schools disagree about structure, not just labels.** They disagree on what raises the mubtadaʾ ([IIUM](https://journals.iium.edu.my/jiasia/index.php/jia/article/view/1286)) and on which of two competing governors acts in tanāzuʿ: Baṣrans choose the second, Kūfans the first ([*Qaṭr al-Nadā*](https://usul.ai/ar/t/matn-qatr-nada/12); [*al-Inṣāf*](https://shamela.ws/book/7362/69)). Kūfans allow a fāʿil before its verb, so زيدٌ قام gets two different trees ([Shamela](https://shamela.ws/book/11539/494)). Ibn ʿĀmir's reading of 6:137 separates muḍāf from muḍāf ilayh with an object. Al-Naḥḥās rejected it ([al-Qurṭubī](https://quran.ksu.edu.sa/tafseer/ibn-baghawy-qortobi-tabary/sura6-aya137.html)); later grammarians defended it ([study](https://search.mandumah.com/Record/773433/Details)).
- **Case can follow something other than the role.** In جر الجوار (هذا جحرُ ضبٍّ خربٍ) an adjective takes its neighbour's case ([Dorar](https://dorar.net/arabia/4691)). In coordination onto a position or an imagined form (العطف على المحل / التوهم), case follows a slot rather than a word ([lecture](https://www.uomustansiriyah.edu.iq/media/lectures/9/9_2020_12_30!09_23_43_PM.docx); [study](https://audio.quranpedia.net/book-attachment/13717/72974)). A governor's effect can also be suspended (taʿlīq/ilghāʾ), which has its own EALL entry ([Brill](https://referenceworks.brillonline.com/browse/encyclopedia-of-arabic-language-and-linguistics/alphaRange/T%20-%20Tg/T)).
- **Terms differ by school.** For example, الخفض is the Kūfan term for the Baṣran الجر ([Dorar](https://dorar.net/arabia/4691)).

### 2.2 Reference works and dictionaries

- Arabic: al-Ghalāyīnī's *Jāmiʿ al-Durūs* and Qabāwa's *Iʿrāb al-Jumal wa-Ashbāh al-Jumal* are standard for clause iʿrāb ([survey](https://dspace.univ-guelma.dz/jspui/bitstream/123456789/10630/1/m813.755.pdf)). Term dictionaries include al-Daqr's *Muʿjam al-Qawāʿid al-ʿArabiyya* ([usul.ai](https://usul.ai/t/dictionary-of-arabic-grammar)), *al-Khalīl: Muʿjam Muṣṭalaḥāt al-Naḥw al-ʿArabī* (Maktabat Lubnān, 1990) ([CiNii](https://ci.nii.ac.jp/ncid/BA24654639?l=en)), Yāʿqūb's *Mawsūʿat al-Naḥw wa-l-Ṣarf wa-l-Iʿrāb* and Fāwāl Bābitī's *al-Muʿjam al-Mufaṣṣal* (both cited by [Dorar](https://dorar.net/arabia/4691)). A comparative study of these dictionaries exists ([AJSRP 2020](https://journals.ajsrp.com/index.php/jhss/article/download/2437/2311/4519)).
- Qurʾānic iʿrāb: the QAC's guidelines draw on Ṣāliḥ's *al-Iʿrāb al-Mufaṣṣal* ([QAC](https://corpus.quran.com/documentation/prepositionphrase.jsp)). Works such as al-Samīn al-Ḥalabī's *al-Durr al-Maṣūn* list alternative analyses (وجوه) per verse ([example, 56:75–77](https://quranpedia.net/ayahs/56/78/1/546)).
- English: Owens (1988) and Peled (2009) above; the Brill *Encyclopedia of Arabic Language and Linguistics* has entries on Taqdīr, Tanāzuʿ, Taʿlīq, Tamyīz, Fāʿil and others ([Brill index](https://referenceworks.brillonline.com/browse/encyclopedia-of-arabic-language-and-linguistics/alpha/t?s.rows=50)). These are paywalled (Section 20).

### 2.3 Tarkīb is a pedagogical layer over classical theory

- *Solving Tarkeeb* calls tarkīb "a purely Indian invention", unknown in the Arab world, studied after intermediate naḥw and ṣarf (preface, p. 2). It translates Nānotwī's Urdu *Ḥall-e-Tarkīb* and works through 161 sayings and passages from the reader *Mufīd al-Ṭālibīn* (pp. 6–145).
- **The method is textual.** Each item has the text, a translation and a tarkīb. The tarkīb lists every word with a label ("بِ = حرف الجر"), describes verbs by tense, voice and form ("فعل ماض معروف in the word form of الواحد المذكر الغائب"), then joins constituents bottom-up until a sentence label such as جملة اسمية خبرية or جملة شرطية جزائية (pp. 6, 20–21, 38). The book has no drawn diagrams; its only image is the cover.
- **Its vocabulary** comes from madrasa primers: murakkab tāmm (a sentence) versus murakkab nāqiṣ, with iḍāfī and tawṣīfī as the main nāqiṣ types ([primer](https://www.scribd.com/document/701220822/downloadfile-1); [Wikipedia](https://www.Wikipedia.org/wiki/Arabic_compound)). Arab-world grammars split murakkab differently: isnādī, taqyīdī (iḍāfī, naʿtī), and a residue (jār-majrūr, taḍammunī, mazjī, ṣawtī) ([ʿUbāda via Kuswardono](https://journal.unnes.ac.id/journals/laa/article/download/9586/2456/53941)).
- **Group versus head word.** Classical iʿrāb labels the *head word* ("كتابَ: مفعول به … وهو مضاف"). Tarkīb labels the *group*. The editor projects between the two (Sections 10.5–10.6).
- **Where the two traditions agree, explicitly.** Qabāwa, writing in the Arab-world tradition, makes the same structural choices as *Solving Tarkeeb* on three disputed points. Both estimate the elided governor of a prepositional khabar as a derived noun (كائن / ثابت), not a verb, and give the case position to that governor (Qabāwa pp. 9, 320; *Solving Tarkeeb* pp. 11–12, 90). Both treat a vocative as verbal, with يا standing for أدعو (Qabāwa p. 22; *Solving Tarkeeb* p. 113). Both make the basmala's phrase depend on an implied verb, the Kūfan reading (Qabāwa p. 25; *Solving Tarkeeb* p. 6).

### 2.4 Computational resources

| Resource | Representation | What it gives this project | Limits here |
| --- | --- | --- | --- |
| [QAC treebank](https://corpus.quran.com/documentation/dependencygraph.jsp) (Dukes et al.) | Hybrid dependency + phrase nodes; leaves are morphological segments; hidden, empty (\*) and cross-graph reference nodes | The best precedent: iʿrāb relations with Arabic names ([list](https://corpus.quran.com/documentation/syntaxrelation.jsp)), particle-function tagset ([tagset](https://corpus.quran.com/documentation/tagset.jsp)), PP attachment to hidden heads | Phrases have no phrase children and are contiguous spans ([thesis §6.4](https://arxiv.org/pdf/1510.07193)); one head per node; v0.4 covers 40% of the text ([release notes](https://corpus.quran.com/releasenotes.jsp)); GPL with a research-use request ([FAQ](https://Corpus.Quran.com/faq.jsp)) |
| [CATiB](https://preview.aclanthology.org/fix_video/P09-2056.pdf) | Dependency, eight relation labels inspired by traditional grammar | Label crosswalk; tokenization conventions | Coarse (MOD absorbs most adjuncts); no empty categories |
| [Camel Treebank](https://aclanthology.org/2022.lrec-1.286) | CATiB style, 188K words of MSA and Classical texts | Open Classical test sentences (poetry, Ḥadīth, prose) | Automatically parsed, then corrected; CATiB granularity |
| [MASAQ](https://aclanthology.org/2025.clrel-1.7.pdf) | Per-morpheme iʿrāb roles (71–72 tags), CC BY 3.0 | Cross-check for the role inventory | Favours the simplest reading where grammarians disagree; does not describe hidden elements or maḥall |
| [I3rab](https://arxiv.org/pdf/2007.05772) | Dependency, 34 iʿrāb-derived labels; covert pronouns inserted as tokens | Another label set to reconcile | 300 sentences; licence not stated |
| [UD enhanced](https://universaldependencies.org/u/overview/enhanced-syntax.html) | Graph, null nodes for elided predicates, propagated conjunct relations | Precedent for empty nodes and multiple heads | Universal labels, not iʿrāb |
| [TIGER/NEGRA](https://www.ims.uni-stuttgart.de/documents/ressourcen/korpora/tiger-corpus/annotation/tiger_introduction.pdf) | Trees with crossing branches plus secondary edges | Precedent for discontinuity and non-tree edges in one model | German-specific |
| [Annotation graphs](https://arxiv.org/abs/cs/0010033), [Salt](https://corpus-tools.org/archive-2015-2025/salt/) | General multi-layer annotation graphs | Layer separation, stand-off anchoring | No grammar content |
| [OLiA](https://github.com/acoli-repo/olia), [Al-Khalīl ontology](https://aclanthology.org/L10-1437/) | OWL models of tagsets; an Arabic linguistic ontology linked to GOLD | Terminology linking | No compositional syntax |

### 2.5 Structural editors and annotation tools

- [Hazelnut](https://www.doi.org/10.1145/3009837.3009900) shows how *holes* keep incomplete edit states meaningful. Without them an editor forces rigid outside-in construction.
- [Pantograph](https://popl25.sigplan.org/details/POPL-2025-popl-research-papers/28/Pantograph-A-Fluid-and-Typed-Structure-Editor) names the core problem, *viscosity*: changing a structure often requires breaking it temporarily.
- [Grove](https://thomasporter522.github.io/pdfs/Grove.pdf) derives patches from a log of edit actions that all commute, and represents conflicts explicitly in a graph instead of rejecting them.
- [ProseMirror](https://prosemirror.net/examples/schema) validates children with declarative *content expressions*, and its `findWrapping` computes which wrapper nodes would make a selection valid. This is the model for schema-driven menus here.
- [Palmyra](https://camel.abudhabi.nyu.edu/palmyra/) is a drag-and-drop dependency editor built for Arabic, including splitting and merging tokens during annotation.

### 2.6 Rendering

- Arabic must keep its letter joins when a segment changes colour. The W3C test suite expects joins to survive colour-only inline changes ([results](https://w3c.github.io/i18n-tests/results/css-text-shaping)); WebKit has failed this ([Mozilla bug 1777686](https://bugzilla.mozilla.org/show_bug.cgi?id=1777686); [WebKit 6148](https://bugs.webkit.org/show_bug.cgi?id=6148)). Shaping across SVG `tspan` boundaries has been debated in the SVG working group ([thread](https://lists.w3.org/Archives/Public/public-svg-issues/2020Sep/0017.html)).
- [Scheherazade New](https://en.wikipedia.org/wiki/Scheherazade_New) (SIL, OFL) positions diacritics dynamically, which matters for dense label stacks.
- [ELK](https://github.com/kieler/elkjs) provides layered (Sugiyama) layout for general graphs. A tarkīb diagram has a fixed leaf order and bracket semantics, so it needs its own layout (Section 15).

## 3. Sentence and clause taxonomy

Sentence classification is **multi-dimensional**. One enumeration cannot hold it, because the traditional labels answer different questions. The spec separates two things. The **construction** is the structural template: which roles exist (Section 5). The **facets** are seven independent classification dimensions a clause can carry at once. Full data: `registry/facets.yaml`.

| Facet | Values | Where the value comes from | Notes |
| --- | --- | --- | --- |
| `facet/structure` نوع الجملة باعتبار صدرها | اسمية، فعلية، ظرفية، شرطية | Default from the construction, editable per analysis | ظرفية is Ibn Hishām's; شرطية is al-Zamakhsharī's. Criteria disagree, so the value belongs to the analysis, not to the words |
| `facet/complexity` الكبرى والصغرى | كبرى، صغرى، both, neither | Derived from the graph | A middle clause in a chain is both |
| `facet/modality` الخبر والإنشاء | خبرية; إنشائية → طلبية (أمر، نهي، استفهام، تمن؍، نداء، عرض) / غير طلبية (تعجب، مدح وذم، قسم، عقود) | User | Semantic–pragmatic; the placement of ترجٍّ varies |
| `facet/polarity` | مثبتة، منفية | User | Independent attribute |
| `facet/kalam` | كلام مفيد، جملة غير مفيدة | User | Ibn Hishām's distinction: a protasis or a ṣila is a jumla but not kalām |
| `facet/mahall` المحل | رفع، نصب، جر، جزم، لا محل | Derived from the role edge, overridable | A property of the clause *in its host* |
| `facet/clause_function` | 7 with a position + 7 without (below) | Derived from the role edge | Abu Ḥayyān's longer list fits as extra values |

### What each traditional label really is

- **Structural types** become constructions: جملة اسمية, جملة فعلية, جملة شرطية and so on.
- **Subtypes and transformations** become constructions with a `derived_from` link. The abrogators (النواسخ) "enter upon" a nominal sentence, so `cx/jumla_kana` records the mapping mubtadaʾ → اسم كان and khabar → خبر كان. Inna, lā al-nāfiya lil-jins and mā al-ḥijāziyya work the same way. The iʿrāb projection uses the mapping for phrases like "أصله مبتدأ".
- **Grammatical functions** (الخبرية، الحالية، المعترضة …) are never stored on the clause. They are looked up from the role of the edge that attaches it.
- **Semantic classifications** (خبر/إنشاء) and **independent attributes** (polarity) are user facets.

### The labels disagree, so they are per analysis

| Sentence | Construction | Structure label by authority |
| --- | --- | --- |
| كان زيدٌ قائمًا | `cx/jumla_kana` | فعلية for Ibn Hishām (its ṣadr is a verb) |
| إنّ زيدًا قائمٌ | `cx/jumla_inna` | اسمية: leading particles do not count |
| أقائمٌ الزيدان؟ | `cx/jumla_ismiyya_wasf` | اسمية for Ibn Hishām (for those who allow it); فعلية in another lexicon entry |
| هيهات العقيق | `cx/jumla_ism_fiil` | اسمية for Ibn Hishām; فعلية elsewhere |
| زيدٌ قام | Baṣran: `cx/jumla_ismiyya` with a verbal khabar; Kūfan: `cx/jumla_fiiliyya` with a fronted fāʿil | Two different trees, not two labels (example ex02) |
| إن تدرس تنجح | `cx/jumla_shartiyya` | شرطية (al-Zamakhsharī) or فعلية (Ibn Hishām) |

One clause can carry several facets at once. In زيدٌ أبوه قائمٌ the outer clause is اسمية كبرى خبرية. The inner أبوه قائمٌ is اسمية صغرى خبرية, in a rafʿ position, with function الخبرية.

### Clause positions (Ibn Hishām's two lists of seven)

| With a position (لها محل) | Role that produces it | Without a position (لا محل لها) | Role that produces it |
| --- | --- | --- | --- |
| الخبرية (rafʿ; naṣb after kāna) | khabar, khabar\_kana, khabar\_inna | الابتدائية / المستأنفة | jumla\_ibtidaiyya, jumla\_istinafiyya |
| الحالية (naṣb) | hal | المعترضة | jumla\_mutarida |
| المفعول بها (naṣb) | maful\_bih (maqūl al-qawl, taʿlīq) | التفسيرية | jumla\_tafsiriyya |
| المضاف إليها (jarr) | mudaf\_ilayh after إذ، حيث، يوم … | جواب القسم | jawab\_qasam |
| جواب شرط جازم بالفاء أو إذا (jazm) | jawab\_shart with a jazm position on its edge | جواب شرط غير جازم (or without faʾ/idhā) | jawab\_shart with no position |
| التابعة لمفرد | naat; matuf, badal, tawkid after a non-clause | الصلة | sila, sila\_harfiyya |
| التابعة لجملة لها محل | matuf, badal, tawkid after a clause with a position | التابعة لما لا محل له | matuf, badal, tawkid after a clause without one |

The position of a clause is therefore computed from three things: the role of its edge, the construction of its parent (khabar is rafʿ in a nominal sentence, naṣb under kāna), and for followers the position of what they follow. A user override on the edge always wins. The clause-function value is a lookup from the role, so the editor never decides it. Two kinds of role do not fix the value by themselves. A follower (معطوف، بدل، توكيد) is التابعة لمفرد when what it follows is not a clause, and otherwise takes التابعة لجملة لها محل or التابعة لما لا محل له from the position of what it follows. جواب الشرط has a position only when the tool is a jussive one and the jawāb is joined by فاء or إذا, which the tree cannot tell; the user records it as the edge's position (jazm or none) and the value follows from that. The protasis role always yields جملة الشرط غير الظرفي: after an adverbial tool (إذا، لمّا، متى) the protasis is a مضاف إليه instead. Qabāwa's three additions come from مبتدأ, فاعل/نائب فاعل and مستثنى when a clause fills them.

### What Qabāwa and *Solving Tarkeeb* add (v0.2)

- **Typology by ṣadr, with the conditional as a type.** Qabāwa sorts sentences into nominal, verbal and conditional "by the nature of their ṣadr". The ṣadr is the musnad, the musnad ilayh or the conditional tool; particles and fuḍlas before it do not count. A conditional noun that is mubtadaʾ (من لا يصانع) or mafʿūl still makes the sentence conditional, because the conditional structure dominates the predicative one (pp. 21–23). This settles how gap G28 is labelled: مَن keeps its مبتدأ edge and the sentence's structure facet is شرطية.
- **The type can depend on the analysis.** Qabāwa gives cases where "the type differs with the reconstruction or the grammarian": فأينما تولوا فثم وجه الله depends on what أينما attaches to. ما رأيته منذ يومان is verbal on Qabāwa's own reconstruction (منذ ابتدأ يومان) and nominal for the Baṣrans. The basmala is verbal or nominal depending on whether its phrase attaches to أبدأ or to ابتدائي (pp. 23, 25; example ex06). Facets therefore stay per analysis.
- **Vocatives are verbal** for Qabāwa because of the implied أنادي (p. 22), and *Solving Tarkeeb* analyses يا as standing for أدعو (p. 113).
- **Tarkīb sentence labels** combine the structure with خبرية/إنشائية and sometimes a function: جملة فعلية إنشائية ابتدائية (p. 6), جملة معطوفة (p. 8), جملة شرطية جزائية (p. 21), جملة تعليلية (p. 120) and جملة استفهامية (p. 142). ليس with its اسم and خبر is a جملة فعلية خبرية (p. 90). The facets reproduce all of these; معطوفة and تعليلية come from the construction's tarkīb label.
- **Clause positions: ten and ten.** Qabāwa lists ten clause types with a position and ten without (contents, chapters 2–3). His test is whether a single word could stand in the clause's place and take its case (p. 34). Beyond Ibn Hishām's lists, he adds clauses serving as mubtadaʾ (including quoted ones), as fāʿil or nāʾib fāʿil, and as mustathnā with a position. Without a position, he separates the resumptive clause, which includes the answer to a vocative or a question, and the protasis of a non-adverbial condition. These are now facet values tagged `auth/qabawa`.

## 4. Grammatical role inventory

The draft registry defines **112 roles in 8 families**: 74 core, 36 extended, 2 draft. Version 0.2 added twelve, mostly the tarkīb pairs in Section 5. Fifty of them map one-to-one onto a Quranic Arabic Corpus relation tag. Each role records its labels, a definition, the constructions that offer it, which fillers it accepts and under what conditions, the case it demands, whether it may be implicit, its default governor (for optional display only), and its sources. Full data: `registry/roles.yaml`.

| Family | Count | Roles |
| --- | --- | --- |
| العمد (core predication) | 5 | مبتدأ، خبر، فعل، فاعل، نائب فاعل |
| النواسخ (abrogators) | 12 | فعل ناقص، اسم/خبر كان، اسم/خبر كاد، حرف ناسخ، اسم/خبر إن، اسم/خبر لا النافية للجنس، اسم/خبر ما الحجازية |
| الفضلات (complements, adjuncts) | 11 | مفعول به، مطلق، فيه، لأجله، معه، حال، تمييز، مستثنى، متعلق، جملة الطلب، جواب الطلب |
| التوابع (followers) | 11 | منعوت/نعت، معطوف عليه/حرف عطف/معطوف، مبدل منه/بدل، مؤكَّد/توكيد، مبيَّن/عطف بيان |
| أجزاء المركبات (phrase-internal) | 18 | مضاف/مضاف إليه، حرف جر/اسم مجرور، مميَّز، parts of numeral and blended compounds، اسم موصول/صلة، حرف مصدري/صلة حرفية، محكي، governing derived noun، ذو الحال، اسم الإشارة/مشار إليه |
| الأساليب (special constructions) | 21 | أداة/جملة/جواب الشرط، رابط الجواب، جملة القسم/حرف/فعل/مقسم به/جواب، حرف نداء/منادى، أداة استثناء/حصر، المخصوص، أما، اسم فعل، ضمير الفصل، قول/مقولة، نداء/جواب النداء |
| وظائف الحروف (particle functions) | 26 | حرف نفي، استفهام، توكيد، استقبال، تحقيق، زائد، كاف، استئناف، واو الحال، واو المعية … (mirrors the QAC particle relations) |
| الجمل في النص (text level) | 8 | ابتدائية، استئنافية، اعتراضية، تفسيرية، مفسَّر/تفسير، معلَّل/تعليل |

### Which terms are roles, and which are something else

Traditional iʿrāb strings many kinds of fact into one phrase: "الطالبُ: فاعل مرفوع وعلامة رفعه الضمة الظاهرة". The registry splits them, so no enumeration mixes kinds.

| Term | What it is | Where it lives |
| --- | --- | --- |
| فاعل، مفعول به، خبر، حال | Role | Parent→child edge |
| فعل ماض؍، اسم إشارة، حرف جر، ضمير الشأن | Word class | Leaf (`class/...`) |
| فعل، حرف جر، حرف عطف *as diagram labels* | A slot role whose label repeats the class name | Edge (`role/fiil`, `role/harf_jarr`) |
| مرفوع، منصوب | Inflection state carried by the word | Leaf attribute |
| في محل رفع | Case position demanded by the role | Edge attribute (derived, overridable) |
| الضمة الظاهرة/المقدرة، بالواو | Sign and its kind | Leaf attributes |
| مبني على الفتح | Built status and marker | Leaf attributes |
| مقدم، مؤخر، وجوبا، أول، بدل اشتمال | Qualifier of a role | Edge qualifiers |
| صاحب الحال، المستثنى منه، الرابط، العائد، العامل | Relation between two constituents | Relation layer |
| متعلق | Role (in tarkīb) *and* relation (to its head) | Edge + `rel/taalluq` |
| ضمير مستتر، محذوف، مقدر | Kind of implicit node | Node |
| خبرية، كبرى، اسمية | Clause facets | Composition facets |
| شبه جملة، مفرد، جملة *(as a filler type)* | External category | Derived from construction or class |
| مسند، مسند إليه | Role family (cross-cutting) | `alt` label on roles |

### Design decisions

- **Construction-scoped roles where tradition names them that way.** خبر كان and خبر إن are separate roles from خبر because their case and governor differ. Families let menus show "خبر" first and refine.
- **Ordinals are qualifiers.** مفعول به أول/ثانٍ/ثالث is one role with a qualifier, not three roles.
- **Particle functions are roles.** Tarkīb writes "حرف نفي" under لم. That is the particle's role in its clause, mirroring the QAC's 21 particle relations. The same particle can take different roles: إلا is أداة استثناء in a complete sentence and أداة حصر in an incomplete one.
- **School terminology is an alias.** حرف خفض (Kūfan) is an alternative label of حرف جر, and عماد an alternative label of ضمير الفصل. The ID is shared; the label displayed follows the analysis's school.
- **Conditional acceptance.** Each accepted filler can carry advisory conditions. For example, a clause filling خبر should contain a رابط to the mubtadaʾ, and a clause filling نعت needs an indefinite منعوت (Section 7).
- **Implicit fillers are declared.** Seventeen roles accept implicit nodes, such as a hidden فاعل, an elided مبتدأ or خبر, an elided جواب الشرط, an implicit فعل القسم, or an unwritten أن (أن المضمرة).

## 5. Constituent and construction taxonomy

The draft has **38 constructions**: 20 clauses, 14 phrases, 2 fused compounds, 1 quotation wrapper and 1 text root. It also has 8 presets, which are editor macros that build standard structures with implicit nodes. Of the 38, 21 are traditional categories, 11 are tarkīb groupings or labels attested in a tarkīb source (origin P) and 6 are engineering conveniences, flagged as such. Full data: `registry/constructions.yaml`.

Every construction declares four things. Its **content model** lists the role slots, with cardinality and canonical order (advisory). Its **head** is the slot whose filler receives the group's role when projecting to word-by-word iʿrāb. Its **category** says what kind of filler it is (مفرد، جملة، شبه جملة…), which drives compatibility. Its **facet defaults** pre-fill the classification labels.

### Atomic constituents

The leaf is a **segment**, not a word: the QAC's guidelines state that the syntactic unit of iʿrāb is the morphological segment ([LREC 2010](https://lexitron.nectec.or.th/public/LREC-2010_Malta/pdf/278_Paper.pdf)). A segment carries a word class from 79 classes (اسم/فعل/حرف trees with QAC tag mappings), optional morphology, and optional inflection attributes. Implicit nodes (مستتر، محذوف، مقدر) are atomic constituents with no segment.

### Constructions

| Construction | Kind | Head | Content model (abridged) | Origin |
| --- | --- | --- | --- | --- |
| جملة اسمية | clause | — | مبتدأ , ضمير فصل? , خبر+ , adjuncts\* | T |
| جملة اسمية (وصف + فاعل سد مسد الخبر) | clause | — | مبتدأ , (فاعل \| نائب فاعل) , … | T |
| جملة فعلية | clause | — | particles\* , فعل , (فاعل \| نائب) , (مفعول به{0,3} & مطلق? & فيه\* & لأجله? & معه? & حال\* & تمييز? & مستثنى\* & متعلق\*) | T |
| جملة كان / كاد / إن / لا النافية للجنس / ما الحجازية | clause (×5) | — | ناسخ , اسمه , خبره (derived from the nominal sentence) | T |
| جملة شرطية (بأداة حرفية) | clause | — | أداة , شرط , جواب | T |
| جملتا الشرط والجواب | clause | — | شرط , جواب (governed by a conditional *noun* outside the pair) | E |
| جملة القسم | clause | — | (جملة قسم \| فعل? , حرف , مقسم به) , اعتراضية\* , جواب | T |
| جملة النداء | clause | — | فعل? (أدعو) , حرف نداء? , منادى | T |
| جملة المدح والذم | clause | — | فعل , فاعل , تمييز? , المخصوص? | P |
| جملة اسم الفعل | clause | — | اسم فعل , فاعل , مفعول? | T |
| الطلب وجوابه | clause | — | جملة الطلب , جواب الطلب | E |
| أسلوب أما | clause | — | أما , جواب (implicit condition) | T |
| مركب إضافي | phrase | مضاف | مضاف , مضاف إليه | T |
| مركب وصفي / توصيفي | phrase | منعوت | منعوت , نعت+ | P |
| مركب عطفي | phrase | معطوف عليه | معطوف عليه , (حرف عطف , معطوف)+ | T |
| مركب بدلي / توكيدي / بياني / تمييزي | phrase (×4) | first part | متبوع , تابع | E |
| مركب عددي (بنائي) / مركب مزجي | compound (×2) | first part | صدر , عجز | T |
| جار ومجرور | phrase | — | حرف جر , مجرور | T |
| مصدر مؤول | phrase | — | حرف مصدري , صلة | T |
| الموصول وصلته | phrase | اسم موصول | موصول , صلة | T |
| اسم عامل ومعمولاته | phrase | the governing noun | عامل & فاعل? & مفعول\* & متعلق\* … | E |
| حكاية | wrapper | — | محكي (anything) | T |
| نص | text | — | sentences and discourse particles | E |

Origin: T traditional category; P pedagogical (tarkīb) category; E engineering group added by this spec.

### Is tarkīb vocabulary the same as classical theory?

Only partly, so the registry keeps both and links them.

- **Direct matches.** مركب إضافي = الإضافة. جار ومجرور = شبه الجملة (prepositional kind). جملة اسمية/فعلية match Ibn Hishām's types.
- **Pedagogical relabels.** مركب توصيفي names the naʿt relation as a unit. مركب بنائي and مركب منع صرف name morphological compounds (11–19; بعلبك) by their inflectional behaviour. مركب تام/ناقص corresponds to كلام versus phrase. These live in `tarkib` labels and `alt` names.
- **Engineering groupings.** Classical iʿrāb has no word for "a badal phrase" because it labels the badal word and says what it follows. The diagram needs a group to draw a bracket, so the registry adds مركب بدلي and similar groups, marked origin E. Two of them proved to be attested tarkīb groupings and are now origin P: the tamyīz group and the participle group (below).
- **Possible clash.** Arab-world grammars use شبه الجملة for ظرف and جار ومجرور. Qabāwa confirms that usage and treats the two as one class (chapter 4). \*Solving Tarkeeb\* never uses the term; a participle with its متعلق simply "becomes the خبر" (pp. 10, 42–43). The earlier report that tarkīb calls that group شبه جملة found no support, so the alias was removed and gap G2 is closed.

### Tarkīb groupings confirmed in *Solving Tarkeeb* (v0.2)

Tarkīb joins a dependent to the word it describes, and the group takes that word's role. Arab-world iʿrāb makes most of these dependents children of the clause instead. Both analyses fit the model; the registry offers each grouping as a construction of origin P.

| Grouping | What joins | The group becomes | Example (page) | Registry |
| --- | --- | --- | --- | --- |
| Ḥāl | ذو الحال + حال | the owner's role, often فاعل | حامدًا = أحمده حامدًا: the hidden أنا with حامدًا is the فاعل (pp. 7–8; ex07). In قال لا أدري وهو يتعلم the group spans the quotation (p. 128) | `cx/murakkab_hali` |
| Tamyīz | مميَّز + تمييز | the mumayyaz's role | تزيد الحكمةُ الشريفَ شرفًا: together the مفعول به (p. 31) | `cx/murakkab_tamyizi` (E → P) |
| Demonstrative | اسم الإشارة + مشار إليه | the demonstrative's role | هذه الرسالة المسماة …: the مبتدأ (p. 10) | `cx/murakkab_ishari` |
| Participle | participle, or elided ثابت/كائن, + متعلق | خبر, صفة or حال | مؤكَّل بالمنطق: خبر إنّ (pp. 42–43); في الأمثال with ثابت (p. 11) | `cx/ism_amil` (E → P) |
| Speech | قول (verb + fāʿil + متعلق) + مقولة | جملة فعلية خبرية | قال لقمان لابنه … (pp. 113–115; ex08) | `cx/jumlat_qawl` |
| Call | نداء (يا for أدعو, with أنا and the addressee as مفعول به) + what is said | here the مقولة | يا بنَيَّ إنّ القلوب مزارع … (p. 113; ex08) | `cx/nida_wa_jawab` |
| Explanation | مفسَّر + تفسير, linked by فاء التفسير | nests to the right | إنّ القلوب مزارع فازرع … فإن لم ينبت … (pp. 113–115) | `cx/jumla_mufassara` |
| Reason | معلَّل + تعليل, linked by فاء التعليل | جملة تعليلية | لا تدفعنّ عملًا عن وقته فإنّ … (pp. 118–120) | `cx/jumla_taliliyya` |
| Verb unit | particle + verb, labelled as one verb | فعل | لم ينبت, لا يُعرَفون (pp. 114, 125) | `cx/fiil_murakkab` |
| Condition | شرط + جزاء | جملة شرطية جزائية; with لو/إن الوصلية the main clause is a جزاء مقدّم | إذا تمّ العقل نقص الكلام (pp. 20–21); الظالم ميت ولو كان … (p. 133) | labels on `cx/jumla_shartiyya` |
| أمّا | و stands for أمّا; the phrase after it is a substitute شرط; ف is جزائية | — | وبعد فهذه الرسالة … (p. 9) | qualifiers on `cx/amma_tafsil` |

**Particles** are labelled by function and usually left out of the join statements: فاء التعقيب، التفسير، التعليل، التقريع، التفريع; واو الاستئناف، الحالية، الوصلية; لام التعليل. Some words that Arab grammar treats as nouns are labelled particles: إذا as حرف الشرط (p. 20) and كيف as حرف الاستفهام (p. 47). The word class is the user's to choose, so both labelings are possible.

**Two inconsistencies inside the book** are kept visible rather than resolved. The quotation sometimes stays a direct child of قال (pp. 128, 142). The English translation uses "Connection" for both معطوف and متعلق. The registry supports both quotation patterns and uses one English gloss per role (gap G32).

### Formation, recursion and restrictions

- **Recursion is unrestricted by the model.** Any slot that accepts a category accepts any construction of that category. Depth is bounded only by the text. مضاف إليه chains, khabar clauses inside khabar clauses, and conjoined clauses all nest.
- **Discontinuity is allowed** where it is attested: إضافة, نعت, عطف and بدل groups carry `discontinuous: allowed`, and clause hosts of parentheticals are discontinuous by nature (Section 8).
- **External function** comes from the category. مركب عطفي and بدلي take the category of their parts, so a coordination of clauses can fill خبر and a coordination of nouns can fill فاعل.
- **Presets** build common traditional analyses in one step: الاشتغال (زيداً ضربته with an implicit verb explained by the overt one), التحذير, الإغراء, الاختصاص, النداء with أدعو, التعجب, and the two analyses of a شبه-جملة خبر. Presets add no new types; they expand into ordinary nodes the user can edit.

## 6. Attributes and relations

The registry has **37 attributes** and **13 relation types**. The key rule is that the case a word *carries* (on the leaf), the case its role *demands* (on the edge) and the *sign* that shows it are three separate attributes. Traditional iʿrāb depends on them diverging. Full data: `registry/attributes.yaml`, `registry/relations.yaml`.

### Attributes

| Group | Attributes | Lives on |
| --- | --- | --- |
| Inflection | built/declinable status; inflection state (رفع/نصب/جر/جزم); kind (ظاهر/مقدر/محلي); reason for estimation (التعذر، الثقل، المناسبة، الحكاية، الجوار …); sign; substitute sign (نيابة); built-on marker; الصرف | Leaf |
| Position | المحل (رفع/نصب/جر/جزم/لا محل) | Edge (derived from role, construction and governor; override wins) |
| Nominal morphology | gender, number (incl. sound/broken plurals), person, definiteness (with the seven kinds of معرفة), جامد/مشتق | Leaf; definiteness also on compositions via the head |
| Verbal morphology | tense, voice, transitivity (0–3 objects), تام/ناقص, متصرف/جامد, form, root, lemma, lexical group | Leaf (shared with the verb bank) |
| Implicit nodes | مستتر/محذوف/مقدر × وجوبا/جوازا | Node |

Three cases show why state and position must stay apart:

- **Extra preposition.** ما جاءنا من بشيرٍ: بشير has state jarr (in form) and position rafʿ (it is the fāʿil).
- **Case attraction (جر الجوار).** هذا جحرُ ضبٍّ خربٍ: خرب has state jarr and position rafʿ as naʿt of جحر, with reason الجوار and a `rel/jiwar` link to ضبّ.
- **Built words and clauses.** هؤلاءِ has no state at all (built on kasra) but sits in a position. A clause has only a position.

Unknown values are simply absent. The editor never fills an attribute the user did not enter, and advisory checks that need a missing attribute are skipped, not failed.

**Changed in v0.4: one book's view.** The registry's labels and grouping follow *Tasheel al-Nahw* (`src/tasheel`; `docs/tasheel-audit.md`, `docs/decisions.md` 2026-12-17): a term's `ar` is the book's word and older names are `alt` (searched, not shown); role families are the book's chapters; the exception may be grouped (`cx/murakkab_istithnai`); مخصوص بالمدح / بالذم are qualifiers on a مبتدأ; retired terms are `deprecated` (read, not offered). Counts elsewhere in this document are v0.3's unless marked.

**Added in v0.3: the ṣarf layer** (`docs/sarf-research.md`; the app's decisions in `docs/decisions.md` "Ṣarf"). The registry recorded morphology as results attached to the iʿrāb (a substitute sign's reason, a reason for estimation); v0.3 records the class of the word once and words and checks the rest from it. New leaf attributes: the kind of last letter (`attr/ending`: صحيح، مقصور، منقوص، ممدود; for the مضارع معتل بالألف/الواو/الياء), where the sign sits (`attr/sign_place`, with the deleted letter the books name), why a letter is deleted, the diptote's cause (`attr/mani_sarf`, in three groups so an impossible pair cannot be chosen), real or figurative gender, human or non-human, the noun's pattern (`attr/wazn`), and sound change (`attr/ilal`, `attr/asl`). `attr/number` gains the attached classes (ملحق بالمثنى، بجمع المذكر السالم، بجمع المؤنث السالم), the collective of a kind, and `jam` for a verb's or pronoun's plural; every number value names its word-form number. `attr/sigha` lists the course's fourteen cells. `attr/verb_form` takes a verb form id. `attr/niyaba` and `attr/tense` are deprecated, never removed: «لأنه …» follows from the facts, the tense from the class, and both are still read for analyses that recorded them. Each attribute says its Inspector section (`group`), the classes it is for (`applies_to`), whether ṣarf's own scope limits it (`mutamakkin`: not particles, built nouns or frozen verbs), whether a vocab bank entry may hold it (`lexical`), and whether the ṣarf pass asks it (`pass`). Two tables join the registry in the `particles.yaml` manner (they word and check, never classify): **declension classes** (`declensions.yaml`, kind `decl/`: the sign of each state for the dual, the sound plurals and their attached classes, the five nouns, the diptote, the five verbs, the مضارع; and when a vowel is hidden, by the kind of last letter) and **verb forms** (`patterns.yaml`, kind `bab/`: the six simple forms keyed by their vowel pair and the enhanced forms II–X, with the course's model verbs and tables). Word classes gain `derivation` (the course's three kinds of noun: جامد، مصدر، مشتق) and `acts` (the classes that govern like their verb).

**Added in v0.2.** `attr/sigha` prints the tarkīb verb-form label (الواحد المذكر الغائب …) from number, gender and person (*Solving Tarkeeb* pp. 6, 20, 38; the dual and plural wording is unverified). `attr/kawn` marks an elided governor as general (كائن، مستقر، ثابت، استقرّ) or specific, and `attr/taalluq_kind` marks a شبه جملة as مستقر or لغو (Qabāwa, chapter 4). `attr/implicit_kind` gains `contained` for the tarkīb habit of naming a subject pronoun "inside" its verb by its independent form, even when the suffix is visible: لستَ → أنت, يُعرَفون → هم (*Solving Tarkeeb* pp. 14, 30, 121, 125).

### Relations that are not parent–child edges

| Relation | From → to | Why it cannot be the tree edge | Example |
| --- | --- | --- | --- |
| العامل `rel/amil` | governor → governed | The governor is often not the parent (a naʿt's governor is its noun's governor), can be abstract (الابتداء), and for Kūfans is mutual between mubtadaʾ and khabar, which is a cycle | زيدٌ قائمٌ |
| الرابط `rel/raabit` | linking element → what it links to | Runs from deep inside a clause up to a sibling of that clause | زيدٌ أبوه قائمٌ (ه → زيد) |
| العائد `rel/aid` | pronoun in a ṣila → relative noun | Same shape as الرابط | الذي قام أبوه |
| مرجع الضمير `rel/marji` | pronoun → antecedent | Crosses clauses and sentences | 56:76 إنّه → the oath |
| صاحب الحال `rel/sahib_hal` | ḥāl → its owner | The ḥāl is a child of the clause; its owner is a sibling (fāʿil or mafʿūl) | جاء زيدٌ راكبًا |
| المستثنى منه `rel/mustathna_minh` | excepted → excepted-from | Sibling-to-sibling | قام القومُ إلا زيدًا |
| التعلق `rel/taalluq` | PP or ẓarf → its head | The head may be elided, deeper, or outside the PP's composition | زيدٌ في الدار (→ كائن/استقر) |
| التنازع `rel/tanazu` | non-acting governor → contested word | Two governors want one governed word; only one may act on it | ضربني وضربتُ زيدًا |
| التفسير `rel/tafsir` | explaining → explained | The overt verb in اشتغال explains an implicit verb elsewhere | زيدًا ضربتُه |
| الدليل `rel/dalil` | implicit node → its evidence | Justifies a taqdīr by pointing at words or context | 56:76 جواب لو |
| الجوار `rel/jiwar` | attracted word → neighbour | Case comes from a non-governing neighbour | جحرُ ضبٍّ خربٍ |
| الإحالة `rel/coref`, `rel/xref` | node → node, or into another document | Coreference and cross-verse references, as in the QAC's reference nodes | multi-verse oaths |

Relations have typed endpoints: a node, an edge, an abstract governor (الابتداء، التجرد), another document, or "context" (a قرينة حالية). A government relation also records its effect (rafʿ/naṣb/jarr/jazm) and status. The status can be active, cancelled (إلغاء) or suspended (تعليق), as when علمتُ is followed by لَزيدٌ قائمٌ.

## 7. Role-to-structure compatibility

Compatibility is a **conditional relation**, not a yes/no matrix. The editor uses it only to rank and annotate options. A strict filter would hide analyses that the tradition accepts: a clause as fāʿil for some Kūfans, a ẓarf used as mubtadaʾ (يومُ الجمعةِ مباركٌ), or any word quoted as a noun (مِنْ حرفُ جر). The traditional statement of compatibility is at the level of *category* (الخبر مفرد أو جملة أو شبه جملة), so the registry states it there, then adds conditions.

### The category-level core

✓ = accepted; C = accepted under conditions (listed in `roles.yaml`); S = accepted by some authorities only; — = not listed (still selectable through "show all").

| Role | مفرد | جملة | شبه جملة | مصدر مؤول | Attached / hidden pronoun | Main condition |
| --- | --- | --- | --- | --- | --- | --- |
| مبتدأ | ✓ | — | — | ✓ | — / — | An indefinite needs a musawwigh; not an attached pronoun |
| خبر | ✓ | C | ✓ | ✓ | — | A clause needs a رابط and must not be vocative; analyses of a PP differ (three presets) |
| فاعل | ✓ | S | — | ✓ | ✓ / ✓ | Clause fāʿil disputed (12:35) |
| نائب فاعل | ✓ | C | C | ✓ | ✓ / ✓ | Verb should be passive; a clause qualifies as مقول القول |
| اسم كان | ✓ | — | — | ✓ | ✓ / ✓ | — |
| خبر كان ، خبر إن | ✓ | C | ✓ | ✓ | — | Clause needs a رابط; khabar of inna precedes its ism only if a PP |
| خبر كاد | — | C | — | ✓ | — | Verbal clause with an imperfect verb; with أن (عسى زيد أن يقوم) a مصدر مؤول |
| مفعول به | ✓ | C | — | ✓ | ✓ / — | Clause as مقول القول, second object of ظنّ-verbs, or after a suspended governor; up to three by the verb's transitivity |
| حال | C | C | C | — | — | Usually indefinite, never a pronoun; a clause is declarative and needs واو الحال or a pronoun; expects a صاحب الحال |
| نعت | C | C | C | — | — | Never a pronoun (nor is the منعوت); a clause is declarative; clause and PP only after an indefinite noun; agreement advisories |
| مضاف إليه | C | C | — | ✓ | ✓ / — | Clause only after إذ، إذا، حيث، يوم، حين …; a pronoun only in its attached form |
| اسم مجرور | C | — | — | ✓ | ✓ / — | A pronoun only in its attached form |
| صلة الموصول | C | C | ✓ | — | — | Clause needs an عائد and must be declarative; a single word only after أل read as relative |
| متعلق | — | — | ✓ | — | — | Expects a `rel/taalluq` to a head |
| منادى، مفعول مطلق | ✓ | — | — | — | — | Building and case follow the vocative's type |
| مفعول لأجله | ✓ | — | — | ✓ | — | A مصدر; or a مصدر مؤول on one reading (أن تضلوا) |
| جملة الشرط | — | C | — | — | — | A verbal clause; a nominal one only for al-Akhfash and the Kūfans |

A مصدر مؤول is its own category, not a kind of مفرد: it fills only the roles whose column is ticked (and مستثنى، بدل، معطوف، مفعول فيه with ما الظرفية، المخصوص), never حال، تمييز، نعت، مضاف or منادى. A pronoun is a مفرد, so the attached/independent restriction is a condition on the مفرد entry.

### What compatibility depends on

| Factor | Example | How the registry expresses it |
| --- | --- | --- |
| Parent construction | خبر is rafʿ under a mubtadaʾ and naṣb under كان | Construction-scoped roles; `case` per role |
| Governing word | ظنّ-verbs take a clause as second object; كاد takes an imperfect | `pred/governor_lexgroup`, `pred/filler_head_class` |
| Lexical properties | Object count follows transitivity | `attr/transitivity` from the verb bank |
| Definiteness | A clause naʿt requires an indefinite noun | `pred/sibling_attr` on منعوت |
| Agreement | Naʿt ḥaqīqī agrees in four of ten features | Agreement advisories when features are known |
| Other constituents | A khabar clause must contain a رابط to the mubtadaʾ | `pred/filler_contains_relation` |
| Grammatical state | An extra preposition leaves the noun in its clause role | Qualifier `qual/harf_jarr_zaid` |
| Semantic context | A PP after an indefinite is often a naʿt, after a definite often a ḥāl, as the QAC notes | Ranking hint only; never a check |
| School | Clause as fāʿil; plural khabars; fāʿil before its verb | `schools:` on an acceptance; the analysis's declared school selects the label and the ranking |

### How the editor uses it (lookup, not analysis)

The build step inverts the registry into indexes (`schema/registry.ts`, `RegistryIndexes`). The editor then answers three questions from the user's own choices, never from the text:

1. **"Which structures can fill this role?"** Pick خبر and the menu ranks: مفرد, the clause constructions, شبه جملة (with its three analyses as presets), then "show all".
2. **"What can these selected pieces form?"** Select في + الدار and جار ومجرور ranks first, because its content model fits the children's classes. This mirrors ProseMirror's `findWrapping`, which computes valid wrappers from declarative content expressions.
3. **"What role can this group play here?"** Inside a جملة اسمية, a جار ومجرور offers خبر and متعلق first. Inside a مركب وصفي it offers نعت, with a note when the منعوت is definite.

Each option shows its status: *fits*, *fits with notes* (an unmet condition, shown as text), *school-specific* (with the school), or *not listed*. Choosing a "not listed" option is always allowed. It records an advisory, which the user can override with a reason (Section 14).

**Conclusion on practicality.** A category-level table plus a small set of conditions (about 35 condition entries in this draft) covers the common cases. Strict filtering would exclude legitimate analyses in at least the five situations above, so filtering is ruled out. Ranking plus a visible "show all" keeps the lookup useful without making any analysis impossible.

## 8. Counterexamples and limits of the recursive hierarchy

The recursive role/structure hierarchy is the right **backbone**: tarkīb diagrams are recursive compositions with roles, and examples ex01–ex08 build cleanly on it, including three worked tarkībs from Solving Tarkeeb. As stated, though, it fails four of the eight assumptions you asked me to test outright, and holds only partially for the other four. Each failure has a concrete Arabic counterexample. Each is repaired by one added mechanism, and none requires giving up the tree as the drawing backbone.

### The eight assumptions

| Assumption | Verdict | Counterexample | Repair |
| --- | --- | --- | --- |
| Every constituent has exactly one parent | **Holds per view**, fails globally | ex05: one PP is shared by three alternative analyses. In tanāzuʿ (ضربني وضربتُ زيدًا) two verbs want one noun | One parent per *view*. Sharing across alternatives is allowed. Tanāzuʿ becomes a pronoun plus `rel/tanazu` and `rel/marji` |
| Exactly one role relative to the parent | **Holds per view**, fails as a rule of words | مَنْ يعملْ سوءًا يُجزَ به: مَنْ is مبتدأ and also the jussive governor of both verbs. A ḥāl is a child of its clause and describes a sibling | Second functions become a word class (اسم شرط) and relations (`rel/amil`, `rel/sahib_hal`). Competing roles become alternatives |
| Every construction is a contiguous span | **Fails** | 2:127 يرفعُ إبراهيمُ القواعدَ من البيت وإسماعيلُ: the coordinated fāʿil is split (ex04). 56:76 لقسمٌ لو تعلمون عظيمٌ: the naʿt phrase is split (ex03) | Children need not be adjacent. Spans are derived, never stored |
| Everything is recursive composition | **Fails** | Hidden and elided material has no text; quoted material (مِنْ حرفُ جر) can be anything | Implicit nodes; the حكاية wrapper |
| Every relationship is parent–child | **Fails** | الرابط, العائد, صاحب الحال, العامل, التعلق, antecedents (Section 6) | A typed relation layer beside the tree |
| Every sentence has a single root | **Fails** | 56:75–77 has three sentences, two of them parenthetical. In 91:1–9 the oath's answer comes eight verses later (by most accounts) | A text root (نص) per passage; relations may cross sentences and documents |
| Each role has a finite set of permissible structures | **Holds at category level**, open in practice | حكاية lets any material act as a noun; schools widen sets (a clause as fāʿil) | Conditional acceptance plus "show all" plus custom terms (Section 7) |
| Word order is independent of grammatical organisation | **Holds for storage**, not for labels | زيدٌ قام: Baṣrans read a preceding noun as mubtadaʾ because of its position; مقدم/مؤخر labels compare surface and canonical order | Surface order lives only in segments; canonical order lives in the registry; مقدم/مؤخر are suggested, never auto-applied |

### Phenomena checked against the model

| Phenomenon | Arabic example | What breaks in the plain hierarchy | Mechanism adopted |
| --- | --- | --- | --- |
| Government (العامل والمعمول) | زيدٌ قائمٌ: الابتداء raises the mubtadaʾ (Baṣran); mubtadaʾ and khabar raise each other (Kūfan) | Governor ≠ parent; abstract governors; a 2-cycle | `rel/amil` with abstract endpoints; computed defaults shown only on request |
| Suspended government (التعليق) | علمتُ لَزيدٌ قائمٌ | The clause has a naṣb position but shows no naṣb | `rel/amil` status `taliq`; edge position naṣb |
| Attachment (التعلق) | زيدٌ في الدار (→ كائن / استقر) | The head is elided, and analyses differ | Implicit head plus `rel/taalluq`; three alternatives (ex05) |
| Linking (الرابط) | زيدٌ قام (hidden هو → زيد) | The link starts inside an implicit node | `rel/raabit` from implicit nodes (ex02) |
| Hidden pronouns | اكتبْ (أنت, وجوبًا); قام (هو, جوازًا) | No text to anchor | Implicit node with optional text and a drawing anchor |
| Ellipsis and taqdīr | فصبرٌ جميلٌ (12:18): khabar of an elided mubtadaʾ, or mubtadaʾ of an elided khabar | The elided word's identity is itself disputed | Implicit node with class and *optional* text, plus `rel/dalil`; alternatives |
| State vs position | ما جاءنا مِنْ بشيرٍ (jarr in form, rafʿ in position) | One "case" field is wrong | Leaf state vs edge position (Section 6) |
| Clauses with and without position | الذي قام أبوه (the ṣila has none) | Position cannot be a property of the clause | Derived from the edge role |
| Fronting (التقديم) | في الدارِ رجلٌ (fronting of the khabar is obligatory here); إياك نعبد | None, if order is not stored in the tree | Qualifiers suggested from canonical order |
| Parentheticals (الاعتراض) | 56:75–77, two nested; نحن —العربَ— أقرى الناس للضيف | The host becomes discontinuous | Discontinuous compositions; role جملة اعتراضية |
| Separation in iḍāfa | 6:137 (Ibn ʿĀmir): قتلُ أولادَهم شركائِهم | Either the iḍāfa is discontinuous, or the maṣdar's object sits inside it | Both are representable: a flat group {مضاف, مفعول به, مضاف إليه} with an order advisory, or a discontinuous iḍāfa |
| Coordination across a clause | 5:6 وأرجلَكم (naṣb reading, coordinated with وجوهكم across وامسحوا برؤوسكم); the jarr reading is analysed as coordination with برؤوسكم, as جر الجوار, or as coordination on a position | Long-distance coordination; the analysis depends on the reading | Discontinuous مركب عطفي; analyses tied to `source.reading` |
| Shared constituents | ضربني وضربتُ زيدًا | Two governors, one governed word | One structural parent + pronoun + `rel/tanazu` |
| Agreement | يتعاقبون فيكم ملائكةٌ (لغة أكلوني البراغيث): the و is fāʿil with ملائكة as badal, or a plural marker with ملائكة as fāʿil | The same suffix gets a different class and role | Alternatives over class and role |
| Attached pronouns and particles | أنُلْزِمُكُموها (11:28): one written word, a whole clause with a hidden fāʿil | Words are not the units | Segments are the leaves |
| Segmentation with fused letters | عَمَّ = عن + ما; لِلَّهِ = لِ + الله; أَلَّا = أنْ + لا | Segments overlap or drop letters | `restored` form; overlap allowed when declared |
| Segmentation as analysis | إياك: إيا is the pronoun and ك a letter of address, or the reverse | Segment class is itself disputed | Alternatives over leaf class |
| One token, many classes | ما: relative, maṣdarī, negative, interrogative, conditional, exclamatory, extra, preventive | A fixed lexicon cannot decide | Class is per leaf, per analysis |
| Lexically governed patterns | ظننتُ زيدًا قائمًا; أعلمتُ … (three objects); كاد + imperfect | Slot counts depend on the verb | Lexical groups and transitivity from the verb bank; advisory only |
| Multi-sentence constructions | 91:1–9 oath and answer; 12:15 فلما ذهبوا به … وأوحينا: the answer of لما is elided, or for Kūfans أوحينا with an extra و (reported; verify) | Constituents span verses | Text root, `rel/xref`, alternatives |
| Dialect and exceptional inflection | 20:63 إِنْ هذانِ لساحرانِ: إنْ lightened and inoperative; or إنّ meaning "yes"; or the dialect that keeps the dual in ا | Expected and realised inflection differ | State vs position, a reason attribute, alternatives with provenance |
| Coordination on a position or an imagined form | 63:10 فأصَّدَّقَ وأكُنْ | The jussive follows a form that is not there | Qualifier على المحل / على التوهم on the edge |
| School differences | زيدٌ قام (two trees); نعم and بئس as verbs or nouns; who acts in tanāzuʿ | Different trees, not different labels | Alternatives tagged by school; school-scoped labels and acceptances |

The analyses of 5:6 follow the sources in Section 21. Those for 12:15, 20:63 and 63:10 are cited from memory of the iʿrāb literature. They are listed for the test suite (Section 18) and must be checked against the sources requested in Section 20 before they become gold data.

### Limits that remain

- **Two-parent sharing outside alternatives is not modelled structurally.** Coordinated verbs that share a fāʿil without a pronoun would need it. The tradition supplies pronouns, so this is deliberate.
- **Discontinuity is general, but its drawing has no attested convention** (Section 15, gap G7).
- **Advisories cannot judge semantics.** حال versus نعت for a PP after an indefinite stays the user's call.

## 9. Candidate representations compared

The recommended representation is a **multi-layer annotation graph**. Its backbone is a typed constituency tree per view (the user's recursive model). Beside it sit a typed relation layer and feature-structure attributes. OR-nodes hold alternatives, and stand-off segments anchor everything to the text. No single classic formalism covers all the requirements; each contributes one layer. The criterion throughout is manual annotation and editing, not parsing.

| Representation | What it gives this editor | What it cannot do alone | Verdict |
| --- | --- | --- | --- |
| Typed AST / algebraic data types (your hypothesis) | Recursion, type-safe nodes, roles beside structures, easy rendering | No discontinuity, shared nodes, relations or alternatives; an AST assumes a complete, valid tree | **Backbone**, with holes and untyped groups added for incomplete states |
| Context-free grammar + parse trees | Content models for slots; a familiar notation | Built for generating and parsing contiguous strings; no relations; incompleteness means "no parse" | Use only the **content-model notation**, advisory |
| Attribute grammars | Derived values flowing up and down the tree (positions, facets, iʿrāb text) | Assumes a well-formed tree; attributes cannot point sideways | Use the idea for **derived attributes** (position, kubrā/ṣughrā) |
| Typed feature structures (HPSG/LFG style) | Precise features, agreement as feature equality | Unification as an *engine* would decide grammar; heavy to edit | Use **feature maps** on leaves and edges; agreement only as advisory checks |
| Constraint-based grammars (LFG c-/f-structure) | Two linked layers, tree plus functions, which is exactly our tree plus relations | A theory of grammar, not an annotation format | **Design precedent** for the layer split |
| Declarative production systems | Readable rules that produce advice | Rule chaining is analysis; must stay one-step | **Registry conditions**: one-step predicates, never chained |
| Dependency graphs (QAC, CATiB, UD) | Head–dependent relations match ʿamal; iʿrāb labels the head word | No explicit groups to draw brackets under; QAC phrases cannot nest explicitly | A **projection**: the editor can derive a head-word (iʿrāb) view from the tree |
| Hybrid constituency–dependency (QAC, TIGER with secondary edges) | Groups plus non-tree edges; TIGER allows crossing branches | QAC phrases are flat, contiguous spans; neither has alternatives | **Closest precedent**; extended with nesting and OR-nodes |
| Knowledge graph (RDF/OWL; OLiA, GOLD) | Global IDs, links to other terminologies, open-world | Poor editing ergonomics; no ordering, layout or undo semantics | Use for **registry export and terminology links** only |
| Annotation graphs / multi-layer models (Bird & Liberman; Salt/LAF) | Stand-off anchoring, any number of layers | Says nothing about grammar | **Overall architecture** of the document |
| Packed forests (AND–OR graphs) | Many analyses in one structure; shared subtrees | Selections must stay consistent across choice points | **Alternatives** as choice nodes, plus readings for consistent selections |

### Answers to the two design questions

- **Roles belong to edges.** A role is the relation between a child and its parent composition, so it sits on the parent→child edge. An alternative may override the role of its incoming edge, which handles "حال أو خبر ثانٍ" without duplicating the subtree. Word class and morphology sit on nodes. Government sits on relations.
- **Relationships are split into two layers.** *Structural* edges form a forest per view and carry roles. They determine brackets, spans and the head-word projection, and they obey strict invariants (acyclic, one parent per view). *Non-structural* relations (رابط، صاحب الحال، العامل …) form an unconstrained typed graph. Merging them would either weaken the tree's invariants or force non-tree facts into fake parentage.

## 10. Recommended data model

An analysis is one JSON document with four layers: the text, segments over it, a graph of nodes, role edges and relations, and views that pick one alternative per choice. The types are in `schema/model.ts`, and the JSON Schema generated from them validates all eight examples.

### 10.1 Layers

1. **Source text.** The exact string as entered, plus revision, locator (e.g. 56:75–77) and reading (riwāya). Analysis never rewrites it. Analyses of different qirāʾāt are different source texts.
2. **Segments.** Stand-off spans over the text, aligned to grapheme clusters so a letter never loses its marks. Each segment stores a quote (exact, prefix, suffix) for re-anchoring after text edits. An optional `restored` form covers fused or elided letters (عمّ = عن + ما). Segments may overlap only when one declares a restored form.
3. **Analysis graph.** Four node kinds:
   1. *leaf*: points to a segment; carries a word class and attributes.
   2. *implicit*: مستتر/محذوف/مقدر, with optional text and a drawing anchor.
   3. *composition*: a construction (or `null` while untyped) and ordered role edges. An edge may have no child yet (a hole) or no role yet.
   4. *choice*: alternatives, each pointing to a subtree and optionally overriding the role of the incoming edge. Typed relations sit beside the graph, with endpoints on nodes, edges, abstract governors, other documents or context.
4. **Views.** A selection of one alternative per choice node, given directly or through a named **reading** (e.g. "al-Samīn al-Ḥalabī" in ex03). A view yields a plain forest plus the relations active under that selection. The renderer only ever sees a view.

### 10.2 What is stored and what is derived

| Value | Stored or derived | Rule |
| --- | --- | --- |
| Surface order | Derived | From segment offsets; tree child order is canonical order only |
| Span of a composition | Derived | The union of its leaves' segments; discontinuous when the set has gaps |
| Case position (محل) | Derived, overridable | Role `case` → parent construction → for followers, the position of what they follow; edge override wins |
| كبرى/صغرى, clause function | Derived | From the edge role and the filler's category |
| مقدم/مؤخر | Suggested | Surface order compared with the construction's canonical order; stored only if the user accepts |
| Governors (العامل) | Suggested on request | From the role's `governor` default and the declared school; stored only if accepted or drawn |
| Facet structure/modality | Default, then stored | Defaulted from the construction when chosen; the user edits it freely |
| Everything the user asserts | Stored | Classes, roles, constructions, relations, attributes, qualifiers, overrides, notes, provenance |

### 10.3 Integrity invariants

These are the only hard rules. They protect the data, never the grammar.

- **I1** Every ID is unique and every reference resolves; unknown registry terms must be in the `user/` namespace.
- **I2** The structural graph (composition → child, choice → alternative) is acyclic.
- **I3** In every view, each node has at most one structural parent. Two parents are allowed only in different alternatives of a shared choice.
- **I4** Segment spans lie inside the text, are grapheme-aligned, and do not overlap within a view unless one declares a restored form.
- **I5** A leaf's segment exists. A stale segment, left after a text edit, is a warning until repaired.
- **I6** Every choice node has at least one alternative, and readings select existing alternatives.
- **I7** Relation endpoints exist in some view where both are present.
- **I8** The document validates against the JSON Schema of its declared version.

`tools/validate.py` checks I1–I7 on every view of every example (all combinations of choices) and reports 0 errors. It also flags the two discontinuous compositions in ex03 and ex04 as information.

**Traditional support for I3.** Qabāwa states the same rule from the grammar side. A clause "cannot have two considerations at the same moment". It may admit two analyses (وجهين), but adopting one must exclude the other; holding both at once is "extremely weak" (p. 96). A word likewise cannot carry two real iʿrābs from two original governors at once (p. 320). Invariant I3 keeps one parent and one role per view, and choice nodes keep the rival analyses apart. Together they implement this rule.

### 10.4 Identity and change

- Node and edge IDs are stable for their lifetime (ULID or UUIDv7). Operations never re-key a node, so comments, relations and provenance survive restructuring.
- Each document pins `registry.version`. Upgrading runs registry migrations: renamed IDs map through `replacedBy`, and removed terms become `user/` terms rather than disappearing.
- Text edits are patches. Segments re-anchor by offset first, then by quote. Anything that cannot be re-anchored becomes `stale` and is never silently deleted.

### 10.5 Projecting to word-by-word iʿrāb

Classical iʿrāb labels words, not groups. The projection (`packages/core/src/project/irab.ts`, wording in `registry/projections.yaml` under `proj/irab_word`) reads the same tree as the tarkīb and writes it in the formulas of the iʿrāb books: al-Jadwal fī Iʿrāb al-Qurʾān for a word's line and for the layout, Qabāwa for what a sentence's line says, and Ibn Hishām's rules for how an iʿrāb is phrased (*Mughnī* ch. 7).

1. **A word carries its group's role.** For an edge with role R whose child is a leaf or implicit node, the word's line says R. If the child is a composition with a head, R percolates to the head's filler and the head's own role follows as «وهو مضاف» (Ibn Hishām: a bare «مضاف» is no iʿrāb): `كِتَابَ: مفعول به منصوب وعلامة نصبه الفتحة الظاهرة، وهو مضاف.` What a word is followed by is not said of it; the follower names it: `الرَّحْمَنِ: نعت أول لـ«اللَّهِ».`
2. **State, sign and bināʾ are said when recorded; a place when the word is settled as built.** «مرفوع» and «وعلامة رفعه الضمة الظاهرة» need the recorded state and sign; an estimated sign adds «منع من ظهورها التعذر», and what decides a sign follows it (item 11). A word is settled as built when the learner marks it so or when its class always is (pronouns, particles, the past and the imperative: `mabni` in `word_classes.yaml`); it then reads `هِ: ضمير متصل، في محل جر مضاف إليه.` Otherwise the role stands alone. The projection never guesses a sign.
3. **A hidden pronoun is said on the word it is inside**, with what it refers to: `قَامَ: فعل ماض مبني على الفتح، وفاعله مستتر فيه جوازا، وهو الرابط، يعود على «زَيْدٌ».` An omitted word that is not a hidden pronoun keeps its own line: `(أَشْرَعُ): فعل مضارع مقدر، …`.
4. **A group with no head gets a sentence of its own.** A جار ومجرور or مصدر مؤول comes right after the last of its words: `والجار والمجرور «مِنَ الْبَيْتِ» متعلقان بـ«يَرْفَعُ».` (from `rel/taalluq`, else the sibling its role is "of"), `… متعلقان بفعل محذوف تقديره «أَشْرَعُ».`, `… متعلقان بمحذوف خبر تقديره «كَائِنٌ».`, or, as the خبر itself, `… في محل رفع خبر المبتدأ «زَيْدٌ».`
5. **The sentences come after the words** (al-Jadwal's layout; Ibn Hishām: «ثم بعد الكلام على المفردات يتكلم على الجمل ألها محل أم لا»), in reading order, a sentence before the sentences inside it. Each says its extent (cut to its first words when long), its place and role, then its type and كبرى or صغرى (Qabāwa p. 35): `وجملة «قَامَ (هو)» في محل رفع خبر المبتدأ «زَيْدٌ»، وهي فعلية صغرى.`, `وجملة «زَيْدٌ قَامَ (هو)» لا محل لها ابتدائية، وهي اسمية كبرى.`
6. **Relations add clauses** on the word they start from: the رابط or عائد and what it refers to, the evidence for an elided word («دلّ عليه «…»»), صاحب الحال.
7. **The other ways of analysing a part** close the text, one line per choice: `وهذا الإعراب على «مبتدأ وخبره جملة فعلية»، ويجوز: «فاعل مقدم».`

The groupings that only the tarkīb tradition names (قول, نداء, مفسَّر, ذو الحال) are not said; the مقولة is «مقول القول» (gap G36). A class is stated where the books state it («ضمير متصل», «ظرف زمان», a verb's tense) and left out for an ordinary noun. The projection is a rendering of the user's analysis, not a new one. The wording is data: `registry/projections.yaml` holds the templates and the tables of connecting words, and the code only chooses which template applies (gap G20). Cited lines from the books are checked in `packages/core/test/corpus/`.

8. **A reason for the bināʾ** follows it when recorded (`attr/bina_reason`, an open list): `فعل ماض مبني على السكون لاتصاله بضمير رفع متحرك`.
9. **A listed particle has the books' formula.** `registry/particles.yaml` gives a particle its citation form and, where the books have one, its formula: `لَمْ: حرف نفي وقلب وجزم.` The entry applies only under the class or role the learner gave the word, so the list words a choice and never makes one (إنْ as a حرف شرط, not إنّ).
10. **A governor is said where the analysis shows it, and nowhere else**: the حرف جر of a مجرور, in its citation form or by the letter's name (`اسم مجرور بـ«مِنْ»`, `اسم مجرور بالباء`); the جازم or ناصب beside a مضارع whose jazm or naṣb is recorded (`فعل مضارع مجزوم بـ«لَمْ» وعلامة جزمه السكون الظاهر`); a governor the learner drew with `rel/amil`, a word or an abstract one (`مبتدأ مرفوع بالابتداء`), unless it is marked cancelled or suspended. Default governors are still not computed (gap G5).

11. **What decides the sign is said after it, from the word's own facts** (al-Jadwal's split; registry 0.3, `declensions.yaml`). In order: the place the sign sits (`attr/sign_place`, with `attr/hadhf_reason` after a deleted letter): `وعلامة رفعه الضمة المقدرة على الألف المحذوفة لالتقاء الساكنين`; «نيابة عن» the state's original sign, by a style (`irab(doc, view, {niyaba})`: by default only where a vowel stands for a vowel, else always or never); and «لأنه …», the word's declension class (`declensionOf`) with the diptote's recorded cause (`attr/mani_sarf`): `وعلامة جره الفتحة الظاهرة نيابة عن الكسرة لأنه غير منصرف للعلمية والعجمة`, `وعلامة جره الياء لأنه ملحق بجمع المذكر السالم`, `فعل مضارع مرفوع وعلامة رفعه ثبوت النون لأنه من الأفعال الخمسة`. «لأنه» is said only when the recorded facts settle the class and that class allows the recorded sign, so it never contradicts the sign; a class the books do not explain is not said; and a diptote with أل or as مضاف, where the kasra returns, is not given «غير منصرف» for a fatḥa in jarr. An analysis that recorded the deprecated `attr/niyaba` keeps its wording where the facts give no reason, but only where it explains a recorded substitute sign its class allows and the facts do not rule that class out.

Not said yet: that a جواب is joined by the فاء («مقترنة بالفاء»), and «مجرور بالإضافة» for a مضاف إليه.

**The «الصرف» section** (`proj/sarf_word`, `packages/core/src/project/sarf.ts`) says the rest of a word's form, after the iʿrāb, as al-Jadwal's «الصرف» block does: one line per word, in reading order, that records its verb form, lemma, pattern or a sound change (`attr/verb_form`, `attr/lemma`, `attr/wazn`, `attr/ilal`, `attr/asl`). The kind is said for a derived noun, a maṣdar or a verb, with what it comes from; a plural noun of no stated kind is named by its singular; a simple bāb by its model verb («باب ضرب»), an enhanced one by its pattern: `كِتَابَ: اسم فاعل من كتب، باب نصر، وزنه فعال.`, `يَنْبُتْ: فعل مضارع، فيه إعلال بالتسكين، أصله ….` A word with none of these facts has no line, and nothing is worked out from its letters.

### 10.6 Projecting to a tarkīb narrative

*Solving Tarkeeb* writes a tarkīb as prose: every word with its label and English gloss, then one sentence per join, bottom-up, ending with the sentence's name. Each join sentence corresponds to exactly one composition node, its children's roles and the role on its own edge. The narrative is therefore a projection of the stored tree, like the iʿrāb in 10.5. `registry/projections.yaml` holds its wording (`proj/tarkib_narrative_en`), and the app's `packages/core/src/project/narrative.ts` implements it; the app's projection and its golden files are the reference (the Python `tools/narrate.py` was retired). It walks the tree in post-order and prefers each term's tarkīb label when the registry has one (جزاء for جواب الشرط, منادى for جواب النداء, موصوف for منعوت).

The formulas, each with the page it follows:

| Formula | Example |
|---|---|
| A term with its gloss (p. 17) | `كِتَابَ = مضاف (Possessed).` |
| A verb by tense, voice and word form, when recorded (pp. 20, 24) | `قَالَ = فعل ماض (Past-tense verb) in the word form of واحد مذكر غائب (Singular, Masculine, Third-Person).` |
| The bāb of an enhanced verb form, when recorded (p. 35) | `قَالَ = فعل ماض (Past-tense verb) on باب الإفعال, in the word form of واحد مذكر غائب (…).` |
| An attached pronoun's two labels (pp. 37, 112) | `هِ = ضمير متصل (Attached Pronoun) and the مضاف إليه (Possessor).` |
| The pronoun inside a verb (p. 24) | `The ضمير (Pronoun) inside it, which is “هو”, is the فاعل (Doer).` |
| An omitted or hidden word (pp. 12, 16) | `“أَشْرَعُ” is the فعل (Verb), and is مقدر (Hidden).` |
| A join, and whose part it becomes (pp. 6, 24) | `The مضاف (Possessed) along with its مضاف إليه (Possessor) join up to become the مجرور (Genitive) of the جر (Preposition, which is “بِ”).` |
| A جار ومجرور and what it is connected with (pp. 16, 21) | `The جر (Preposition) along with its مجرور (Genitive) join up to become متعلِّق (Connected) with “كَائِنٌ”, which is محذوف (Omitted).` |
| A clause that names itself, then takes its role (p. 25) | `… join up to become a جملة فعلية خبرية (Verbal Clause), which in turn becomes the خبر (Predicate) of the مبتدأ (Subject, which is “زَيْدٌ”).` |
| The sentence's name, with its place in the text (p. 7) | `… join up to become a جملة فعلية إنشائية ابتدائية (Verbal Clause).` |
| Another way to analyse a part (p. 100) | `There is another way to do the tarkeeb of «زَيْدٌ قَامَ (هو)»: فاعل مقدم.` |

Rules that go with them:

- **Particles** are labelled on their own line and left out of the join sentences, as the book does; the حرف الجر (named جر in its join) and the إنّ-type particle are named.
- **"Of"**: a role's `of` in `roles.yaml` lists the sibling roles it is said to belong to (the فعل of a فاعل, the حرف جر of a مجرور); a follower belongs to its group's head when that is a single word. This is wording, not a claim about governors (gap G5).
- **Connection**: a متعلِّق is connected with the target of its drawn تعلّق, else with the sibling its role is "of" (the verb of its clause). A part with no label of its own (the omitted كائن) is named by its word.
- **Clause names** need a stored structure: «جملة» + the structure + خبرية or إنشائية (the top of the modality tree). The sentence itself adds its role in the text (ابتدائية، استئنافية) when it has one. Without a structure the join says only the role.
- **Words** are named in their own form (the restored form when one is set, as the book's اِسْمِ for بسم); groups are quoted as written.
- **Glosses** are the projection's `terms`: the ARAB1 course's English where it has a term, else the book's, with the book's double uses untangled (Condition is the شرط only, Connection the متعلِّق only). `packages/core/test/corpus/glosses.json` lists each choice with its page.
- **Nothing is guessed.** A verb's voice, bāb and word form are said only when recorded; a simple bāb is not said (the book names one on few verb lines, never a simple form); an unlabelled part or group has no line.

The end of its output for ex08 follows the book's own last steps on p. 115:

```text
The شرط (Condition) along with its جزاء (Result) join up to become the تفسير (Explanation).
The مفسَّر (Explained Matter) along with its تفسير (Explanation) join up to become the تفسير (Explanation).
The مفسَّر (Explained Matter) along with its تفسير (Explanation) join up to become the منادى (Vocative).
The نداء (Call) along with its منادى (Vocative) join up to become the مقولة (Statement) of the قول (Saying, which is “قَالَ لُقْمَانُ لِابْنِهِ”).
The قول (Saying) along with its مقولة (Statement) join up to become a جملة فعلية خبرية ابتدائية (Verbal Clause).
```

Lines quoted from the book are checked against the projection in `packages/core/test/corpus/` (a few cited lines per item, never a whole analysis; lines the projection does not say yet are listed there as gaps with the reason). An Urdu version needs the wording of the Urdu original (gap G32); it would be another projection entry with its own templates.

## 11. Schemas, productions and worked examples

The companion files hold the complete versions: `schema/model.ts` (document and operations), `schema/registry.ts` (compiled registry), `schema/analysis.schema.json` (generated), `schema/db.ts` (Drizzle tables). The excerpts below show the shapes that matter most.

### 11.1 Core types (abridged from `model.ts`)

```ts
type Node = LeafNode | ImplicitNode | CompositionNode | ChoiceNode;

interface LeafNode      { kind: 'leaf'; id: Id; segmentId: Id; wordClass?: TermId; attrs?: AttrMap }
interface ImplicitNode  { kind: 'implicit'; id: Id; implicitKind: 'mustatir' | 'mahdhuf' | 'muqaddar';
                          necessity?: 'wujuban' | 'jawazan'; text?: string; wordClass?: TermId;
                          anchor?: { segmentId: Id; side: 'before' | 'after' } }
interface CompositionNode { kind: 'composition'; id: Id; construction: TermId | null;
                            children: RoleEdge[]; facets?: Partial<Record<TermId, string>> }
interface RoleEdge      { id: Id; childId: Id | null; role: TermId | null;
                          qualifiers?: TermId[]; position?: Position; overrides?: Override[] }
interface ChoiceNode    { kind: 'choice'; id: Id; label?: string; alternatives: Alternative[] }
interface Alternative   { id: Id; label?: string; nodeId: Id; role?: TermId | null;
                          relationIds?: Id[]; schools?: TermId[]; provenance?: Provenance[] }
interface Relation      { id: Id; type: TermId; from: Endpoint; to: Endpoint; attrs?: Record<string, string> }
type Endpoint = { node: Id } | { edge: Id } | { abstract: TermId }
              | { external: { doc: Id; node?: Id } } | { context: string };
```

### 11.2 Production definitions

A construction's content model is a small regular expression over role slugs: `,` sequence, `&` interleave, `|` choice, `? * + {m,n}` cardinality. It is advisory and is matched against the multiset of child roles.

```yaml
- id: cx/jumla_fiiliyya
  ar: جملة فعلية
  kind: clause
  category: cat/jumla
  head: null
  content: >-
    (harf_istifham | harf_nafy | harf_jazim | harf_nasib | harf_tawkid | …)* ,
    fiil , (fail | naib_fail) ,
    (maful_bih{0,3} & maful_mutlaq? & maful_fih* & maful_lah? &
     (harf_maiyya , maful_maah)? & hal* & tamyiz? & (adat_istithna , mustathna)* & mutaalliq*)
  order: free            # deviations suggest مقدم / مؤخر
  facets: {facet/structure: fiiliyya, facet/modality: khabariyya}
  label: "جملة {facet/structure} {facet/modality}"
```

Roles carry conditional acceptance. Conditions are one-step predicates from `predicates.yaml`; they produce advisories, never blocks.

```yaml
- id: role/khabar
  case: rafa
  parents: [cx/jumla_ismiyya]
  accepts:
    - {cat: cat/ism}
    - cat: cat/jumla
      requires:
        - {pred: pred/filler_contains_relation, rel: rel/raabit, to: "sibling:role/mubtada"}
    - cat: cat/shibh_jumla      # three analyses: see preset/khabar_shibh_jumla_*
  cardinality: {default: "1..*", note: "ta'addud al-khabar disputed"}
  implicit: [mahdhuf]
  governor: {basri: "role/mubtada or abstract/ibtida", kufi: "mutual with role/mubtada"}
  qac: pred
```

### 11.3 Worked example: two schools, one document (ex02)

زَيْدٌ قَامَ as a choice node with two alternatives that **share the same two leaves**:

```json
{"id": "ex02:c13", "kind": "choice", "label": "بنية الجملة",
 "alternatives": [
   {"label": "مبتدأ وخبره جملة فعلية", "nodeId": "ex02:n7",
    "schools": ["school/basri", "school/mutaakhkhirun"], "relationIds": ["ex02:r16", "ex02:r17"]},
   {"label": "فاعل مقدم", "nodeId": "ex02:n10", "schools": ["school/kufi"]}]}
```

Under the Baṣran alternative, n7 is a جملة اسمية whose خبر is a جملة فعلية with a hidden هو as فاعل, and r16 is the رابط from هو to زيد. Under the Kūfan alternative, n10 is a single جملة فعلية whose فاعل carries `qual/muqaddam`. Two named readings select each alternative.

### 11.4 The eight examples

| Example | What it proves |
| --- | --- |
| ex01 قرأ الطالب كتاب النحو | Your hypothesis works unchanged for ordinary sentences |
| ex02 زيد قام | School alternatives, shared leaves, an implicit node as the start of a relation |
| ex03 56:75–77 | A parenthetical inside a parenthetical; a discontinuous naʿt phrase; a role-only alternative (اعتراض vs استئناف, after al-Samīn and Ibn ʿAṭiyya); an elided جواب لو with a دليل |
| ex04 2:127 | A discontinuous مركب عطفي as فاعل; a clause as مضاف إليه; an elided governor (اذكر) for إذ |
| ex05 زيد في الدار | Three analyses of a شبه-جملة khabar, all sharing one PP node, with alternative-scoped relations |
| ex06 the basmala | The tarkīb analysis (*Solving Tarkeeb* p. 6) beside the Kūfan and Baṣran readings that Qabāwa reports (p. 25), all sharing one PP; a restored segment (سْمِ → اسْمِ); ordinals on adjectives |
| ex07 حامدًا ومصلّيًا | Three written words and six implied ones; the ḥāl grouped with its owner, a hidden pronoun, to form the فاعل (pp. 7–8) |
| ex08 قال لقمان لابنه … | The book's longest worked tarkīb (pp. 112–115): قول + مقولة, نداء + content, two nested مفسَّر/تفسير pairs, a condition with لم, a verb unit, and بُنَيَّ split by restored forms |

`tools/validate.py --outline` prints each view as an indented iʿrāb tree using the registry's Arabic labels, and the app's narrative projection prints the tarkīb narrative. All eight examples pass the integrity checks and the JSON Schema.

## 12. Grammar registry specification

The registry is **authored as YAML, compiled to versioned JSON, and never edited at runtime**. YAML keeps Arabic labels, comments and diffs readable for grammarians and coding agents alike. The compiled JSON is what the app loads. The only custom language is the one-line content-model expression; everything else is plain data.

### 12.1 Format decision

| Option | Use | Why |
| --- | --- | --- |
| YAML files | **Source of truth** | Human-editable, comments, clean diffs, Arabic-friendly |
| JSON + generated TypeScript types | **Runtime artifact** | Fast to load, typed in the React app, immutable per version |
| JSON Schema for the YAML | **Build-time validation** | Catches malformed entries before compilation |
| Mini-DSL (content models) | **Slots only** | A regular expression over roles is shorter and clearer than nested JSON |
| PostgreSQL | **User overlays and published versions only** | The registry is small and versioned with code; user terms need per-user storage |
| RDF/OWL | **Export** | For linking terms to OLiA/GOLD-style ontologies; not for editing |
| Algebraic types | **Generated** | From the schema, not hand-maintained |

### 12.2 Contents

| File | Defines | Count (v0.3) |
| --- | --- | --- |
| `meta.yaml` | ID scheme, schools, authorities, sources | 7 schools (including the tarkīb tradition and the ARAB1 course's labels), 16 authorities, 22 sources |
| `roles.yaml` | Roles, families, conditional acceptance, case, QAC mapping | 113 roles in 9 families (v0.4) |
| `constructions.yaml` | Constructions, content models, heads, facet defaults; presets | 38 + 8 presets |
| `categories.yaml` | Filler categories (مفرد، جملة، شبه جملة…) and class defaults | 7 |
| `word_classes.yaml` | Word classes with QAC tags, their kind of noun and whether they govern; lexical groups | 79 + 10 |
| `attributes.yaml` | Attributes and value lists, each with its Inspector section and the classes it is for | 37 |
| `relations.yaml` | Relation types; abstract governors | 13 + 4 |
| `facets.yaml` | Classification facets, with authority-tagged values | 7 |
| `qualifiers.yaml` | Edge qualifiers | 40 |
| `predicates.yaml` | Condition vocabulary; content-model grammar | 20 predicates |
| `projections.yaml` | Analysis-to-text projections (iʿrāb, tarkīb narrative), each with its wording: slot templates (`{slot}`; a part in `[…]` is kept only when every slot in it has a value), tables of connecting words, and per-projection label overrides | 3 (one blocked on the Urdu source) |
| `particles.yaml` | Particles the iʿrāb names in full: citation form, letter name, the books' formula; matched by letters and by the learner's own class or role | 14 |
| `declensions.yaml` | Declension classes: the sign of each state, decided by facts the learner recorded; hidden vowels by the kind of last letter | 13 + 6 |
| `patterns.yaml` | Verb forms: the six simple forms and II–X, with the course's model verbs; the course's conjugation tables | 15 |

Every term carries an Arabic label, alternative labels (optionally tagged by school), an English gloss, a status (core / extended / draft), sources, and a `verify` flag when it rests on general knowledge rather than a checked source.

### 12.3 Build pipeline

1. Parse YAML; validate against the registry JSON Schema.
2. Resolve every cross-reference: roles ↔ constructions, classes, categories, relations, predicates, sources. Unknown IDs fail the build. This is what `tools/validate.py` already does.
3. Compile content models into matchers that report missing, unexpected and over-count roles.
4. Build indexes: role → parent constructions; filler (category, construction, class) → accepting roles; construction → slots; search keys.
5. Emit `registry-<version>.json`, the TypeScript types, and a generated reference page per term.
6. CI runs the build plus the example suite on every change.

### 12.4 One source of truth for eight consumers

| Consumer | What it reads |
| --- | --- |
| Terminology search | Labels, aliases, school synonyms, English, transliteration. Keys are normalised: diacritics stripped, alif/yāʾ/tāʾ marbūṭa variants folded |
| Role menus | Role families, construction slots, ranking from acceptance status |
| Structure menus | Inverted acceptance index; content-model fit for selected children |
| Contextual options | Parent construction, siblings, declared school |
| Structural validation | Content models and conditions → advisories (Section 14) |
| Documentation | Generated term pages with definitions, examples, sources and school notes |
| Versioning | Semantic versions; analyses pin the version they were made with |
| Diagram metadata | Label templates (`"جملة {facet/structure} {facet/modality}"`), tarkīb labels, role-family colour keys |

### 12.5 Versioning and extension

- **Semantic versions.** A patch changes labels, notes or sources. A minor version adds terms. A major version removes or renames terms and ships migrations (`replacedBy`). Published versions are immutable.
- **User overlays.** A user can define `user/role/...`, `user/cx/...` and so on, with the same schema. Overlays load after the core registry and can be proposed for promotion upstream. An analysis records which overlays it uses.
- **School overlays.** School-specific labels and acceptances live inside entries (`alt[].school`, `accepts[].schools`). A view's declared school chooses labels and ranking but never hides options.

### 12.6 Deriving the editor from the declarations

Most editing UI can be generated from the registry instead of hand-coded per construction:

- Slot templates for top-down building come from content models.
- Dropdowns for attributes and facets come from value lists; which attributes a part offers, and in which section, come from each attribute's `applies_to` and `group` (v0.3).
- Commands come from presets.
- Inspector fields for an edge come from its role (case, qualifiers that apply, expected relations).
- Advisory messages come from conditions.

What stays hand-written is generic: segmentation, selection, drag and drop, keyboard flow, and layout. No construction needs bespoke UI code, so adding a construction is a registry change, not a code change.

## 13. Manual structural editing architecture

Editing is a log of small, typed operations over the document. **Every operation succeeds whenever data integrity holds**; grammatical fit is only advised. Untyped groups, unassigned roles and empty slots are normal states, which avoids the "viscosity" that rigid structure editors suffer. The user can build bottom-up, top-down, or both in one sentence.

### 13.1 Engine

- **Operations, not mutations.** The UI emits `Op` values (`schema/model.ts`): split or merge segments, create a leaf or implicit node, group, ungroup, set a construction or role, add or fill a slot, reparent, delete, set an attribute or facet, add or remove a relation, wrap in a choice, add an alternative, set a reading, override an advisory, edit the text, or batch several as one step.
- **Each op returns its inverse.** The undo stack stores (op, inverse) pairs, and the same pairs persist to the `analysis_ops` table. Undo and redo are exact, survive reloads, and give a full history.
- **Immutable state with structural sharing.** For example, React state plus Immer: unchanged subtrees keep their identity, so the layout can skip them.
- **Derived data is memoised by node.** Spans, positions, advisories and layout recompute only for the edited subtree and its ancestors.
- **Identity is preserved.** No op re-creates a node it does not create or delete. Ungroup moves children up with their IDs. Reparent moves the node with its ID. Changing a construction keeps all child edges and their roles, and roles the new construction does not list become advisories rather than being dropped.

### 13.2 Workflows

| Task | How it works | Ops |
| --- | --- | --- |
| Segment a word | Tap between letters to cut. Boundaries snap to grapheme clusters, so marks stay with their letter. Optionally type a restored form (عمّ → عن + ما) | `segment.split`, `segment.setRestored` |
| Classify a segment | Type in the class palette (Arabic, English or transliteration). Notes feed the noun, verb and particle banks | `leaf.create`, `attr.set` |
| Group bottom-up | Select any segments or groups, including non-adjacent ones, and choose "Group as…". Fitting constructions rank first; "Untyped group" is always available | `group` |
| Build top-down | Choose a construction first. Its content model creates labelled empty slots (holes), and dragging material into a slot fills it | `slot.add`, `slot.fill` |
| Assign roles | Pick a child, then a role. Roles the parent offers rank first, then the rest of the family, then "show all" | `role.set`, `qualifiers.set` |
| Give a group a role | The same action on the group's edge in its parent | `role.set` |
| Add implicit material | Choose "hidden pronoun" (person, gender, number), "elided word" (class, optional text) or a preset (أدعو، كائن/استقر …) and drop it where it should be drawn | `implicit.create`, preset batches |
| Link two constituents | Choose a relation type, then click the target. Expected relations (رابط for a khabar clause, صاحب الحال for a ḥāl) are suggested from the registry | `relation.add` |
| Restructure | Drag a node onto another group to reparent it, ungroup a group, or change a construction | `reparent`, `ungroup`, `construction.set` |
| Record another analysis | "Add alternative here" on any node wraps it in a choice and opens a copy to edit. For a different role only, the copy is the same node with another role. Named readings keep choices consistent | `choice.wrap`, `choice.addAlternative`, `reading.set` |
| Edit the text later | Text edits are patches. Segments re-anchor by offset, then by quote; anything that cannot be re-anchored is marked stale and listed for repair | `text.edit` |
| Undo, redo | Per op or per batch, across sessions | inverse ops |

### 13.3 The interface (described, not drawn)

This builds on the decisions already made: a sentence card that grows downward, arrows between sentences, tools on both sides, and automatic colours.

- **The card.** The Arabic text runs right to left at the top. The diagram grows beneath it as groups form, so the card's height tracks the depth of the analysis. Hovering a group highlights its segments in the text; hovering a segment highlights every group above it.
- **Right-hand rail (structure).** This side is nearer the reader's start in RTL. It holds segmentation, group/ungroup, the implicit-node menu, presets and the "add alternative" action. These are the actions that change the tree.
- **Left-hand rail (inspector).** It shows the selected node or edge: class, role, qualifiers, derived position (with an override control), attributes, relations, advisories with their override reasons, notes and sources. It also previews the word-by-word iʿrāb sentence for the selection.
- **Command palette.** A single search box for every registry term, which accepts فاعل, fa'il or "subject". Results are grouped as roles, constructions, classes and presets, and ranked by fit to the current selection, with "show all" one keystroke away.
- **Selection.** Click selects; shift extends across adjacent items; a modifier key adds non-adjacent items (discontinuous groups). Selection can move up to the parent and down to the head child from the keyboard. Deep trees get a breadcrumb of ancestors and a "focus" mode that collapses everything outside the current clause.
- **Alternatives.** A small marker on any node that has alternatives opens a switcher listing each alternative's label, school and source. A reading picker on the card switches all choices at once. A compare mode shows two readings one above the other on the same word positions.
- **Advisories.** They appear as quiet marks on edges, never as modal errors. Opening one shows the condition, the source and an "I mean this" override that asks for an optional reason.
- **Mobile.** The same operations fit a bottom sheet: select on the card, act in the sheet. Drag and drop is replaced by "move to…" pickers.

### 13.4 Bottom-up, top-down, or both

Both, interchangeably. Bottom-up matches the convention you described: words first, then groups that combine into larger groups. Top-down matches how an expert thinks of a sentence frame ("this is a جملة شرطية") and is what the content models make cheap. Holes make top-down safe: an unfilled slot is a valid, saveable state, which is the lesson of typed-hole editors such as Hazelnut. Mixing works because both directions produce the same nodes and edges.

### 13.5 Segmentation conventions from the sources

*Solving Tarkeeb* shows three habits the editor has to allow without forcing them:

- **Pronouns inside the verb.** The subject pronoun is described as "inside" the verb and named by its independent form, whether hidden (يَمِيلُ: هو) or visible (لَسْتَ: أنت; لا يُعْرَفُون: هم; pp. 30, 121, 125). Object and possessive suffixes, by contrast, are listed as separate words with two labels: "كَ = ضمير الخطاب and the مفعول به" (p. 37), "ي = ياء المتكلم and the مضاف إليه" (p. 15). The editor offers both: segment the suffix as a leaf, or add a `contained` pronoun node anchored inside the verb.
- **Particle and verb as one verb.** لم ينبت and لا يعرفون are labelled as single verbs (pp. 114, 125). The user selects both leaves and applies `cx/fiil_murakkab`, which fills the فعل slot.
- **Fused letters.** بُنَيَّ is analysed as مضاف plus ياء المتكلم (p. 113), although a shadda merges the two ياءs. Ex08 splits it into بُنَ (restored بُنَيْ) and يَّ (restored يَ). This confirms that restored forms (gap G6) are needed in ordinary teaching texts, not only in the Qurʾān.

**Preloaded texts must come from clean Unicode.** The sample *Qiṣaṣ* PDF looks correct but its text layer is corrupted. لا extracts as ال, the أ of الأصنام is lost (الصنام), and vowel marks become stray letters (تتكلَّم → تت أكلم). Qurʾānic quotations use private presentation-form glyphs. Never import a book by PDF text extraction. Use the publisher's source file or a canonical text (for the Qurʾān, an established Unicode edition), and run an import check that flags these patterns (gap G31).

## 14. Validation and override strategy

The boundary is this: **the editor enforces data integrity, advises on registry fit, and never judges grammar.** Nothing in the second tier can block an edit, and every advisory can be overridden with a reason that is kept and shown.

| Tier | Examples | Behaviour | Can the user override? |
| --- | --- | --- | --- |
| 1. Data integrity | Dangling references, cycles, two parents in one view, spans outside the text, malformed files (I1–I8, Section 10.3) | Prevented by the operations; checked again on load and save; repair tools for imported or stale data | No. These protect the data, not an opinion |
| 2. Structural compatibility | A role not offered by its parent; a required slot empty; too many objects for the verb's transitivity; a khabar clause without رابط; a clause naʿt after a definite noun; agreement mismatch on known features | Computed live as **advisories** (info or warn), shown as quiet marks and in a review list; also used to rank menus | Yes: per item, with an optional reason and source |
| 3. Grammatical correctness | Is this really the fāʿil? Is the taqdīr justified? Does the PP attach here? | **Not evaluated.** The tool records the user's answer and its provenance | Not applicable |

### Decisions

- **Compatibility organises options and warns; it never filters or blocks.** A strict mode would make legitimate minority analyses impossible to save (Section 7). The user can hide info-level advisories, but they cannot make them blocking.
- **Advisories are recomputed, never stored.** Only overrides are stored, as `{rule, reason?, source?}` on the node or edge. If the registry changes so the advisory no longer fires, the override is reported as obsolete instead of being deleted.
- **Unknown is not wrong.** Conditions that need an attribute the user has not entered are skipped. The tool never infers a feature to complete a check.
- **Custom terms are first-class.** A user term (`user/role/…`) gets no fit advisories beyond integrity, plus a single info mark saying it is outside the registry. Analyses can therefore never be blocked by registry gaps.
- **Overrides feed the registry.** An export of overrides grouped by rule shows where the registry is too narrow, which is the main input to registry curation.
- **School-aware advice.** When an analysis declares a school, acceptances from other schools still "fit", but they are marked as belonging to that school, so a mixed analysis stays visible as such.

### Advisory families (registry 0.3)

Besides fit (content model, `#accepts`, `#requires[i]`) and custom terms, the ṣarf layer adds
checks that read the facts the learner recorded on words (`packages/core/src/advise/leaf.ts`,
`agreement.ts`). Each is silent when a fact it needs is missing, when the table's answer is
uncertain (`declensionOf(…).certain` false), and for a word of a custom class. Messages are built
from registry labels.

| Rule | Severity | Target | Notes when |
| --- | --- | --- | --- |
| `attr/irab_sign#declension` | warn | word | the recorded sign is not one the word's declension class allows in the recorded state; it says what the class takes |
| `attr/inflection_kind#ending` | warn | word | ظاهر / مقدر disagrees with what the recorded ending (or ياء المتكلم as the recorded reason) gives for the state in `estimates`; an ending with no row shows its vowel |
| `attr/taqdir_reason#ending`, `attr/sign_place#ending` | warn | word | a hidden vowel's recorded reason or place is not the row's |
| `<attr>#applies` | info | word | the attribute is recorded on a class it does not apply to (`staleAttrs`); silent while the part has no class |
| `<attr>#value` | info | node | the value is not one of the attribute's choosable values for the class (a heading, a value for other classes, none of its values), or a `values_from` id that does not resolve and is not `user/…`; open attributes take anything |
| `role/naat#agree:<feature>` | warn | نعت edge | case (the recorded state; a built word's position), definiteness (معرفة / نكرة), and for a نعت حقيقي number and gender |
| `<khabar role>#agree:<feature>` | warn | خبر edge | a خبر مفرد and its مبتدأ, number and gender; the نواسخ' pairs too, through their `derived_from` map (`role/khabar_kana#agree:number`) |
| `role/fiil#agree:number` | warn | فعل edge | a verb before a visible noun فاعل or نائب فاعل in the dual or plural is not singular |
| `attr/transitivity#objects` | warn | the verb | more مفعول به in the clause than the recorded transitivity takes (لازم and متعد بحرف الجر take none) |

Silences that follow the books (Jāmiʿ 1:196–198, 2:259, 3:224–226), so that nothing they allow
is flagged:

- **Number before gender.** Number and gender are compared only when both numbers are
  recorded. A plural owner also needs `attr/aql`: a plural غير عاقل takes a plural or a feminine
  singular (جائز); a rational plural that is not a sound masculine one may take a feminine
  singular نعت (الأمم الغابرة). اسم الجمع and اسم الجنس الجمعي take either number.
- **Words that keep their own form**: a مصدر used as a نعت or خبر, an اسم تفضيل without أل,
  a جامد خبر.
- **نعت سببي**: marked `qual/naat_sababi`, or given its own فاعل (the سببي shape, unless marked
  `qual/naat_haqiqi`), it is compared in case and definiteness only.
- **Case attraction**: a نعت recorded with `attr/taqdir_reason: jiwar` is not compared in case.
- **Hidden by context**: a vowel hidden by an extra حرف جر, حكاية or the neighbour's vowel is
  not the ending table's business; nor is a letter sign (ثبوت النون whatever the ending); and
  where ياء المتكلم and the ending's own row disagree, the books word it either way.
- **Only a visible noun subject** keeps the verb singular; a pronoun, or a subject before the
  verb, is not checked.

**`pred/governor_attr`** reads the governor only where the analysis shows it: a drawn, active
`rel/amil` to the filler, else the role's own `governor.default` when it is a selector
(`sibling:role/fiil` for a نائب فاعل). A drawn abstract or cancelled governor and a school's
governor are not followed; nothing else is computed (gap G5). Values are never checked by
integrity: I1 checks that an attribute id exists, and `#value` is advice.

### What the user sees

A count of open advisories sits on the sentence card. A review panel lists them by severity with "jump to", "override" and "explain". "Explain" shows the registry condition and its source. An overridden advisory stays listed in a muted style with its reason, so later readers can see that the choice was deliberate.

## 15. Diagram layout and rendering architecture

One recursive layout algorithm draws every construction. It needs **four extra primitives** beyond nested brackets: ghost boxes for implicit nodes, gapped brackets for discontinuous groups, arcs for non-tree relations, and markers for alternatives. The renderer reads a view and produces a scene graph; it never edits the analysis and never decides grammar.

### 15.1 Pipeline

1. **View.** Resolve choices into a forest plus the active relations.
2. **Measure.** Wait for fonts to load, then measure each word, segment and label with the real font.
3. **Layout.** Compute leaf x-positions from right to left, then a level for each group, then label rows.
4. **Route.** Draw brackets, drop lines, gaps across non-member material, and relation arcs.
5. **Paint.** Emit SVG from the scene graph.
6. **Interact.** Hit-testing maps shapes back to node and edge IDs; the editor issues ops on the model.
7. **Export.** SVG, PNG and PDF of the picture, plus text exports (word-by-word iʿrāb, JSON).

### 15.2 The drawing, in words

The sentence sits at the top, right to left, with each written word kept joined. Segment boundaries inside a word appear as thin ticks and colour bands under the letters. Each segment's role label sits beneath it: فعل، فاعل، مضاف … Implicit nodes appear as small dashed boxes in parentheses, such as (هو) or (أدعو), placed at their anchor beside the word they belong to, with their own role label.

Below, every group draws a horizontal bracket spanning its members, with short drop lines up to each member's label. Under the bracket sits the structure label ("مركب إضافي", or the template "جملة فعلية خبرية" filled from facets). Under that sits the group's role in its parent ("مفعول به"). The parent's bracket then gathers that label with its siblings, and so on down to the clause and text level. This is exactly the illustrative diagram in the brief.

**What the sources say about drawing (v0.2).** *Solving Tarkeeb* contains no diagrams; its tarkīb is entirely textual. Its join sentences map one-to-one onto the brackets described above. "The مضاف along with its مضاف إليه join up to become the مجرور" is a bracket over two labels, with مركب إضافي and مجرور written under it. So the drawing order is verified, while the drawing style remains your convention (gap G1). The book also supplies a real discontinuous group to test the gapped bracket. In مَنْ قَالَ لَا أَدْرِي وَهُوَ يَتَعَلَّمُ, the hidden pronoun of قال and the ḥال وهو يتعلم form the فاعل, with the quotation لا أدري between them (p. 128).

### 15.3 Layout algorithm

- **x by leaves.** Each written word gets the width of the larger of its text and its label stack. Leaf positions are fixed by text order, so groups never move words.
- **y by height.** A group's level is 1 + the highest level among its children (leaves are level 0). Every group sits just below its tallest child, and siblings line up when their subtrees are equally deep. An "aligned" option puts all clauses of one rank on one line.
- **Label collisions.** Groups on the same level whose labels overlap horizontally are packed into extra rows, like interval scheduling. Words widen only when a label is wider than its whole span.
- **Discontinuity.** A discontinuous group's bracket spans from its first to its last member. Over non-members the line is dashed, and drop lines go only to members. The group is placed below every group whose span it overlaps, so its bracket passes beneath them rather than through them. Two interleaved discontinuous groups can still cross; they get a small bridge hop at the crossing. No traditional convention for this was found, so it needs user testing (gap G7).
- **Relations.** Arcs run in a band above the text, in the style of dependency arcs, colour-keyed by relation type and labelled (رابط، صاحب الحال …). Each type can be toggled; all are off by default except those the user just drew. Relations to other sentences end in a stub that names the target (e.g. →56:77).
- **Alternatives.** A node with alternatives shows a small marker; the reading picker swaps the subtree in place.

### 15.4 Long and deep diagrams

- **Zoom and pan,** with a minimap of the whole card.
- **Collapse.** Any group can fold into one labelled box, which keeps deep مضاف إليه chains and long ṣilas readable.
- **Split by clause.** A long verse can be drawn as one row per top-level clause, with continuation markers, while keeping one model.
- **Stability while editing.** Layout is incremental and keyed by node ID, and untouched subtrees keep their positions. Changes animate from old to new positions, and ties break deterministically by ID, so the picture does not jump after a small edit.

### 15.5 Arabic typography

- **Fonts.** Scheherazade New or Amiri for text and labels; both are OFL. A Qur'ānic-orthography font can be used for verses, subject to its own licence. Line height must leave room for stacked marks, at roughly twice the font size for fully vowelled text.
- **Coloured segments without broken joins.** Browsers disagree here: WebKit has broken letter joins on colour changes. The robust approach is to shape each word once with HarfBuzz (compiled to WebAssembly) and draw glyph outlines as SVG paths. Each path is coloured by the segment its glyph cluster belongs to. This also makes exported SVG and PDF independent of installed fonts. A simpler fallback inserts zero-width joiners at segment boundaries.
- **Direction.** Layout is computed in logical order and mirrored once. Labels are set in Arabic by default, with English and transliteration as optional second lines.

### 15.6 Technology

Use React plus SVG for the diagram: it is crisp, accessible, easy to hit-test and exports cleanly. The layout is custom, because general graph layouts such as ELK's layered algorithm do not respect a fixed leaf order and bracket semantics; a canvas fallback is only needed for very large passages. Zoom and pan apply a single transform to the scene group. The grammatical model, the scene graph and the editing interface stay separate, so the model is never shaped to suit the drawing.

## 16. Reusable resources

No existing resource can be dropped in as the registry. The QAC relation set, MASAQ's role set and the classical reference works together give enough to seed and cross-check it. On the engineering side, every library needed is mature and permissively licensed. Nothing below is used to analyse text automatically; corpora serve as references and test material only.

### Grammar content

| Resource | Coverage and fit with tradition | Access and licence | Used for | Limits and transformation |
| --- | --- | --- | --- | --- |
| [QAC](https://corpus.quran.com/documentation/syntaxrelation.jsp) relations, tagset, guidelines | Qur'an; relations named in iʿrāb terms; segment-level POS with 30+ particle functions | Web docs open; data GPL, with a request to use it for research ([FAQ](https://Corpus.Quran.com/faq.jsp)); last release v0.4 in 2011 ([notes](https://corpus.quran.com/releasenotes.jsp)) | Role and class naming; the 50 QAC-mapped roles; Qur'anic test sentences | Flat, contiguous phrases; one head per node. Map tags to registry roles (done for 50); never import analyses as gold without review |
| [MASAQ](https://aclanthology.org/2025.clrel-1.7.pdf) | Qur'an; 71–72 iʿrāb roles per morpheme | CC BY 3.0; Mendeley DOI 10.17632/9yvrzxktmr.7 | Cross-check of the role inventory; candidate test items | Chooses the simplest reading where grammarians disagree; no hidden elements or maḥall described |
| [QurAna](https://aclanthology.org/L12-1011/) | Over 24,500 Qur'anic pronouns tagged with antecedents | LREC 2012 paper; check data terms | Test cases for `rel/marji` | Pronouns only |
| [Camel Treebank](https://aclanthology.org/2022.lrec-1.286) | 188K words of MSA and Classical Arabic, including pre-Islamic poetry | Described as open-source; check each sub-corpus's terms | Classical test sentences outside the Qur'an | CATiB labels are coarse; dependency only |
| [CATiB](https://preview.aclanthology.org/fix_video/P09-2056.pdf), [I3rab](https://arxiv.org/pdf/2007.05772) | MSA; 8 and 34 labels inspired by iʿrāb | Papers open; I3rab licence not stated | Label crosswalks for import/export | Too coarse to drive the registry |
| PADT | MSA, functional generative description | CC BY-NC-SA 3.0 ([HamleDT terms](https://lindat.mff.cuni.cz/repository/xmlui/page/licence-hamledt-2.0)) | Interop only | Not iʿrāb-based |
| *Mughnī*, *al-Inṣāf*, *Qaṭr al-Nadā*, *al-Kitāb* (Shāmela, Wikisource) | The classical sources themselves | Classical texts; online editions free to read | Definitions, examples, school disputes, `sources` entries | Manual extraction; cite edition and page |
| Dorar Arabic encyclopaedia | Modern, sourced summaries of each topic | Free to read | Quick verification and citations | Secondary source |
| Term dictionaries (al-Daqr, *al-Khalīl*, Bābitī, Yaʿqūb, al-Labdī) | Comprehensive terminology with definitions | Print; some online | Labels, aliases, school synonyms | Paraphrase definitions; do not copy them |
| [OLiA](https://github.com/acoli-repo/olia), Al-Khalīl OWL ontology | Tagset ontologies; an Arabic linguistic ontology | OLiA on GitHub (see repo licence) | RDF export and term linking | No compositional syntax |

### Engineering

| Resource | Licence | Used for |
| --- | --- | --- |
| PostgreSQL + Drizzle | Open source | Persistence (already chosen) |
| React + SVG | Open source | Editor and diagram |
| [harfbuzzjs](https://npmjs.com/package/harfbuzzjs) (HarfBuzz in WebAssembly) | MIT | Shaping words once, then drawing coloured segments as glyph paths |
| [Scheherazade New](https://en.wikipedia.org/wiki/Scheherazade_New), Amiri | SIL OFL | Text and label fonts |
| Immer-style immutable updates | Open source | Structural sharing and cheap undo |
| A property-testing library (e.g. fast-check) | Open source | Property tests over random operation sequences |
| Ajv + a TypeScript-to-JSON-Schema generator | Open source | Validating documents and the registry (already used to check the examples) |
| A CRDT (Yjs or Automerge), later | Open source | Optional collaboration; Grove shows that commuting structure edits are feasible |
| [elkjs](https://github.com/kieler/elkjs) | See repo | Not needed for the tree; kept as an option for routing dense relation arcs |

### Ideas to reuse, not code

- QAC: segment leaves, empty nodes, reference nodes across graphs.
- TIGER: crossing branches and secondary edges in one graph.
- UD enhanced: null nodes and propagated relations.
- Hazelnut: holes as valid incomplete states.
- Grove: an operation log as the source of truth.
- ProseMirror: content expressions and `findWrapping` for schema-driven menus.
- Palmyra: Arabic-specific token splitting during annotation.

## 17. Implementation roadmap

Build in eight phases. **The MVP is phases 0–3**: a working editor for ordinary sentences with implicit nodes, relations, advisories and word-by-word iʿrāb output. The data model ships complete in phase 0, including discontinuity, choice nodes and relations, so later phases add interface rather than migrations. That is how the MVP avoids blocking complex constructions.

### 17.1 Phases

| Phase | Scope | Depends on | Acceptance criteria |
| --- | --- | --- | --- |
| **P0 Foundations** | Model types and JSON Schema; operation engine with inverses; Drizzle tables and op log; registry build (YAML → JSON, types, indexes); integrity validator; examples in CI | — | ex01–ex08 load, validate and round-trip byte-stable; 10,000 random operation sequences keep I1–I7; registry build fails on any dangling reference |
| **P1 Core editor** | Segmentation with grapheme snapping; leaves and classes; bottom-up grouping; role and construction menus from the registry; undo/redo; renderer for contiguous trees; SVG export | P0 | A user builds ex01 and a 50-sentence core set without custom terms; diagrams follow the bottom-up convention; no layout jumps on single edits |
| **P2 Implicit material and relations** | Hidden and elided nodes with anchors; relation drawing and arcs; holes and top-down slots; presets | P1 | ex02 (Baṣran reading) and ex05 (each analysis on its own) are buildable from the UI; presets expand correctly |
| **P3 Attributes, advisories, iʿrāb** | Attribute editors from value lists; derived positions; content-model and condition advisories with overrides; head-word iʿrāb projection; tarkīb narrative projection (10.6) | P2 | Projection reproduces the role, position and sign of every leaf in the core set; every advisory is explainable and overridable |
| **P4 Discontinuity and discourse** | Non-adjacent selection; gapped brackets; text root with several sentences; cross-sentence relations; collapse, zoom, minimap | P1, P2 | ex03 and ex04 render readably; 20 discontinuity cases pass review |
| **P5 Alternatives and schools** | Choice nodes, role-only alternatives, readings, compare view; school-aware labels and ranking; provenance UI | P2 | ex02, ex03 and ex05 are complete with readings; switching readings keeps layout stable |
| **P6 Registry completion** | Expert review; QAC/MASAQ crosswalks; dictionary-backed labels and school synonyms; clearing `verify` flags; user overlays and promotion | P1 (runs in parallel after) | 95% of a 300-item expressiveness suite needs no custom terms; every `verify` flag is resolved or documented |
| **P7 Text edits, export, polish** | Text editing with re-anchoring; HarfBuzz glyph-path rendering; PDF/PNG and iʿrāb-document export; optional collaboration | P4 | Edits re-anchor all unaffected segments; exports render identically without installed fonts |

### 17.2 What each phase reuses, what makes it hard, and what remains

| Phase | Reuses | Main difficulty | Remaining limitation |
| --- | --- | --- | --- |
| P0 | `schema/*.ts`, `registry/*.yaml`, `tools/validate.py`, Ajv, Drizzle | Exact inverses for group, ungroup and reparent; grapheme-aligned offsets | No UI |
| P1 | Core-status registry subset; Scheherazade New | Right-to-left measurement before fonts load; a selection model that also allows non-adjacent selection later | Only contiguous groups drawn |
| P2 | Presets; relation types | Where to draw implicit nodes; arc clutter | No alternatives in the UI yet |
| P3 | Conditions; predicates | Keeping advice quiet and useful; iʿrāb template wording | Projection wording is generic (gap G20) |
| P4 | Layout levels | Readable crossings; very long verses | No attested drawing convention (gap G7) |
| P5 | Choice nodes and readings | Consistent multi-choice readings; compare layout | Linked readings across documents later |
| P6 | QAC, MASAQ, dictionaries, the PDFs in Section 20 | Expert time; school-specific claims | Coverage stays open-ended by design |
| P7 | harfbuzzjs; op log | Re-anchoring after large edits; font licensing for export | Collaboration is optional |

### 17.3 Research needed before each phase

- **P1:** confirm the drawing conventions from tarkīb manuals (Section 20, items 1–2).
- **P3:** collect 50 published iʿrāb strings to fix the projection templates.
- **P4:** collect attested hand-drawn diagrams with parentheticals, if any exist.
- **P6:** the PDFs in Section 20 and one or two grammarians to review roles, conditions and school notes.

## 18. Testing and evaluation

The primary measure is **expressive coverage**: the share of published, expert-verified analyses that a knowledgeable user can reproduce faithfully, and at what cost in custom terms and overrides. The editor is never scored on whether it finds an analysis itself.

### 18.1 The expressiveness suite

Each item has four parts: the source text (with reading); a gold analysis written as iʿrāb prose, cited to a book and page; the same analysis encoded in the tool by an expert; and a reviewer's sign-off that the encoding says what the prose says.

| Stratum | Items | Typical sources | Must exercise |
| --- | --- | --- | --- |
| Ordinary MSA | 60 | School iʿrāb books | Core roles and constructions |
| Classical prose | 40 | Ibn Hishām's examples, Camel Treebank texts | Nominal and verbal sentences, abrogators |
| Poetry (شواهد) | 30 | *Mughnī*, *al-Inṣāf* | Exceptional order and inflection; school disputes |
| Qur'ānic | 60 | *al-Durr al-Maṣūn*, *al-Iʿrāb al-Mufaṣṣal* | Alternatives (وجوه), parentheticals, multi-verse spans |
| Deep nesting | 20 | Constructed and attested | Chains of مضاف إليه, khabar clauses inside khabar clauses |
| Exceptional constructions | 30 | Sections 8 and 2.1 | جر الجوار, العطف على التوهم, extra prepositions, حكاية |
| Implicit constituents | 20 | All of the above | مستتر, محذوف, مقدر with دليل |
| Discontinuous structures | 20 | 2:127, 56:76, 6:137 and others | Gapped groups, readable crossings |
| Alternatives and schools | 20 | *al-Inṣāf*, *al-Durr al-Maṣūn* | Choice nodes, role-only alternatives, readings |

**Metrics per item:** representable (yes or no); number of custom terms needed; number of advisories overridden, which measures false alarms; time to build; and a reviewer's 1–5 fidelity score comparing the generated iʿrāb projection and diagram with the source. **Target for P6:** at least 95% representable without custom terms and fewer than 0.5 overrides per item.

**A ready-made tarkīb stratum (v0.2).** *Solving Tarkeeb* gives 161 worked items with page references. For 106 of them the full join sequence is printed; for the rest the author says the tarkīb is "clear" or "the same as the previous one". Three are already examples (ex06–ex08). The plan is to encode the fully worked items as a regression set and compare the narrative projection's output against the book's join statements. A mismatch then signals either a modelling gap or a translation inconsistency to log (gap G32). The items quote copyrighted text, so keep them in a private test fixture, not in the shipped content (gap G33). The *Qiṣaṣ* story serves as a second stratum for the app's own preload texts. It is simple narrative Arabic with كان + ظرف + اسم, أنّ clauses after يعرف, vocatives and embedded Qurʾānic verses.

### 18.2 Automated tests

| Layer | Tests |
| --- | --- |
| Operations | Property tests over random operation sequences: I1–I7 hold after every step; applying an op then its inverse restores the document exactly; redo after undo is exact; independent ops commute |
| Incomplete states | Every intermediate state of scripted builds (including holes, untyped groups and unassigned roles) saves, loads and renders |
| Serialization | JSON → model → JSON is byte-stable; every document validates against the JSON Schema of its version; old documents migrate across registry versions |
| Registry | Every reference resolves; every content model parses; every head is a slot; every construction and role appears in at least one example over time |
| Text edits | Random edits re-anchor every unaffected segment; nothing is deleted silently |
| Advisories | Each condition has a passing and a failing fixture; unknown attributes never trigger warnings |
| Projection | Golden iʿrāb text for each example |
| Rendering | Golden scene-graph JSON per example (robust to pixel noise), plus pixel snapshots in Chromium, Firefox and WebKit to catch shaping regressions; a stability metric, the largest movement of untouched nodes after one edit |

### 18.3 People

Run think-aloud sessions with three to five people who already do tarkīb, each building ten suite items. Record task success, where they reached for "show all" or custom terms, and where the diagram did not match their expectations. Those three signals drive registry curation (P6) and layout tuning (P4).

The current files already pass the first automated layer in miniature. `tools/validate.py` checks I1–I7 on every view of the eight examples, and Ajv validates all eight against the generated JSON Schema.

## 19. Register of gaps, assumptions and open issues

Thirty-three entries; v0.2 closed two (G2, G28), narrowed six and added three. **None blocks starting implementation.** Three block specific deliverables: G15 blocks bundling third-party data, G27 blocks promoting test items to gold, and G31 blocks importing preloaded books from PDFs. Medium entries need sources or expert review during P6.

### 19.1 Simplifications in the original hypothesis

| Original assumption | Status | Where resolved |
| --- | --- | --- |
| Sentence type is one enumeration | Replaced by construction plus seven facets | Section 3 |
| A role is a property of the constituent | Moved to the parent→child edge; alternatives may override it | Sections 4, 9 |
| Structures are contiguous | Children may be non-adjacent; spans are derived | Sections 8, 10 |
| Composition is always recursive | Plus implicit nodes and the حكاية wrapper | Sections 5, 8 |
| Relationships form a tree | Plus a typed relation layer | Sections 6, 9 |
| Compatibility is a matrix | Category table plus conditions; ranking, never filtering | Section 7 |
| One representation serves all schools | Shared IDs; school-tagged labels, acceptances and alternatives | Sections 4, 12 |
| Traditional diagrams can show every phenomenon | Four extra drawing primitives are needed | Section 15 |

### 19.2 Open entries

| ID | Issue and current assumption | Why it may be wrong (example) | Affects | Severity | Resolution, and what is needed |
| --- | --- | --- | --- | --- | --- |
| G1 | Drawing style follows your description | *Solving Tarkeeb* is purely textual; no drawn tarkīb diagram has been found | Renderer | Low (was Medium) | **Narrowed:** the join order is verified and maps one-to-one onto the brackets (15.2). Style needs user testing |
| G2 | شبه جملة means ẓarf or PP | — | Labels | — | **Closed:** Qabāwa uses it for ẓarf + PP; *Solving Tarkeeb* never uses it. The participle alias was removed |
| G3 | 112 roles suffice | MASAQ has 71–72 roles and QAC over 60 relations; the crosswalk is not finished | Registry | Medium | Crosswalk, expert review, and a regression run over the 106 fully worked *Solving Tarkeeb* items (P6) |
| G4 | Default school "later standard synthesis" | An engineering label, not a historical school | Registry, UI | Low | A user-chosen default; `school/tarkib` is now available |
| G5 | Computed governors are only suggestions | Users may read them as the tool's analysis | Editor | Medium | Off by default; dashed; stored only when accepted |
| G6 | Restored forms handle fused letters | Needed in teaching texts too: بُنَيَّ (p. 113), بِسْمِ | Model, UI | Medium | Used in ex06 and ex08; dedicated segmentation UI tests |
| G7 | Gapped brackets for discontinuity | No traditional drawing convention found; crossings may confuse | Renderer | Medium | User testing in P4 with the source case مَنْ قَالَ لَا أَدْرِي وَهُوَ يَتَعَلَّمُ (p. 128) |
| G8 | Long passages render as one card | 91:1–9, or ex08's five-level nesting, gets very wide | Renderer | Medium | Split-by-clause view; collapse; virtualise |
| G9 | Readings keep choices consistent | Some alternatives constrain others | Model | Medium | Readings now; explicit constraints between choices later |
| G10 | Positions tagged by school | Positions vary by grammarian within schools | Registry | Medium | Authority-level tags (partly in place: Qabāwa's values) |
| G11 | One analysis per reading | Qirāʾāt change words (5:6 أرجلَكم/أرجلِكم) | Model | Low | `source.reading` plus links between variant texts |
| G12 | حكاية is a rare escape hatch | It could be used to bypass the registry | Registry, UX | Low | Report its usage |
| G13 | State vs position covers irregular case | Dialectal inflection (20:63) also needs a reason value | Attributes | Low | Open `taqdir_reason` list |
| G14 | Elided text is optional | *Solving Tarkeeb* always supplies it (أشرع، ثابت، كائن، أدعو) | Model | Low | Keep optional; show the text when given |
| G15 | Corpora are references only | QAC is GPL with a research-use request; PADT is non-commercial; CamelTB terms vary by sub-corpus | Resources | Medium | **Blocks bundling data**; legal review first |
| G16 | HarfBuzz glyph paths fix coloured joins | Adds a WebAssembly dependency and font handling | Renderer | Medium | ZWJ fallback; cross-browser snapshots |
| G17 | Ranking without frequency data | Menus may rank rare options high | UX | Low | Learn from the user's own analyses |
| G18 | One-step predicates suffice | Some conditions are long lists | Registry | Medium | Add predicates as needed; never chain rules |
| G19 | Advisories need user-entered features | Silent when features are absent | Validation | Low | By design |
| G20 | Projection templates are generic | Books word exocentric groups differently | Projection | Low | **Narrowed:** English tarkīb narrative implemented (10.6); Arabic wording to follow Qabāwa; Urdu waits on G32 |
| G21 | Tree follows tarkīb, not QAC heads | QAC makes particles heads | Projection, import | Medium | Per-construction projection rules; crosswalk |
| G22 | Where فاء الرابطة and parentheticals attach | Both "inside the clause" and "beside it" are defensible | Modelling guide | Low (was Medium) | **Narrowed:** *Solving Tarkeeb* labels the فاء and leaves it out of joins, so the default is an optional particle child of the pair (شرط/جزاء، مفسَّر/تفسير، معلَّل/تعليل). Parentheticals stay open |
| G23 | Facet values are per analysis | Users may expect a single canonical label | UX | Low | Show the authority beside the label (Qabāwa: the type can change with the analysis) |
| G24 | Implicit nodes drawn at an anchor | Placement conventions were unknown | Renderer | Low | **Narrowed:** anchor side `inside` added for pronouns "inside the verb"; user testing |
| G25 | Quote-based re-anchoring | Heavy edits can orphan many segments | Model | Medium | Stale list and repair UI |
| G26 | Engineering groups | بدلي، توكيدي، بياني، الشرط والجواب، الطلب، نص are still not traditional categories | Registry | Medium | Two former E groups are now P (tamyīzī, participle); expert review for the rest |
| G27 | Some analyses and registry notes are unverified | 12:15, 20:63, 63:10 cited from memory; entries flagged `verify` | Registry, tests | Medium | **Blocks gold data**; check against Qabāwa (now available) and al-Durr al-Maṣūn |
| G28 | مَنْ الشرطية | — | Model | — | **Closed:** Qabāwa (pp. 21–23): the sentence is شرطية because the conditional structure dominates; مَنْ keeps its مبتدأ edge and `rel/amil` |
| G29 | School disputes encoded as flags on acceptances | Oversimplifies nuanced positions | Registry | Low | Authority-level provenance. Qabāwa (p. 320) supports the one-governor rule behind `rel/tanazu` |
| G30 | Key paywalled works not read | Owens, Peled, EALL entries, Dukes and Buckwalter | All | Medium | Section 20 |
| G31 | Preloaded books can be imported from PDFs | The *Qiṣaṣ* PDF's text layer turns لا into ال, drops أ after ال, turns vowels into letters and uses private Qurʾānic glyphs | Preload pipeline | High | **Blocks PDF import.** Use publisher source files or canonical Unicode texts; add an import check for these patterns |
| G32 | The English translation's terms reflect the Urdu original | "Connection" glosses both معطوف and متعلق; "Particle of Exclamation" glosses حرف النداء; منادى labels the content after a call | Labels, narrative | Medium | Check *Ḥall-e-Tarkīb* in Urdu (Section 20) |
| G33 | Worked examples can be shipped | *Solving Tarkeeb* and Qabāwa are copyrighted books | Test suite, content | Medium | Private test fixtures only; ship only texts with clear rights |
| G34 | Renamed IDs | `role/harf_radd` and `class/harf_radd` named الردع (كلّا) with the slug of الردّ | Registry, stored data | — | **Closed:** renamed to `harf_rada` before any release; database migration 0009 rewrites stored analyses, op logs and custom classes. The old slugs are not reused |
| G35 | One particle, one role | أنّ is both the ناسخ of its clause and the حرف مصدري of the مصدر المؤول | Model | Low | **Decided:** أنّ takes `role/harf_nasikh` inside `cx/jumla_inna`; that clause fills the صلة slot of `cx/masdar_muawwal`, whose particle slot stays empty |
| G36 | The same link can be recorded two or three ways | Quoted speech: مفعول به + مقول القول, `role/maqula` in the clause, or `cx/jumlat_qawl`. Explanation: `role/jumla_tafsiriyya` or `cx/jumla_mufassara`. Reason: tarkīb's جملة تعليلية names the pair, Arab iʿrāb's the reason clause alone | Registry, projection | Medium | Kept as per-analysis choices (Arab iʿrāb vs tarkīb); the notes on each term name its counterparts. A projection between the two is future work |

Each entry will move into the registry's issue tracker with its sources once the project repository exists.

## 20. Inaccessible literature: request for PDFs

**Checkpoint status (v0.2).** Three files arrived. They settle the tarkīb procedure and vocabulary and much of the clause theory, but not the drawing style.

| Requested item | What arrived | How it was read | What it settled |
| --- | --- | --- | --- |
| 1. Nānotwī, *Ḥall-e-Tarkīb* | *Solving Tarkeeb*, the full English translation (146 pp.) | In full; 161 items, 106 with a complete join sequence | The textual procedure; seven groupings; tarkīb labels and particle labels; G2 closed; G1 and G22 narrowed |
| 2. A tarkīb workbook or preload text | *Qiṣaṣ*, story 1: Sayyidunā Ibrāhīm (15 pp.) | In full | A preload text rather than a workbook: a test stratum, and the PDF-import problem (G31) |
| 3. Qabāwa, *Iʿrāb al-Jumal wa-Ashbāh al-Jumal* | Scan with an OCR text layer (404 pp.) | Contents, introduction and the passages cited (pp. 9, 21–25, 34, 96, 320). Quotations were legible in the OCR text | Sentence types by ṣadr; ten and ten clause positions; one analysis at a time; the elided governor; G28 closed |

**Still needed.** PDFs or phone photos, in this order:

| # | Priority | Work | Why | Questions it answers | Gaps |
| --- | --- | --- | --- | --- | --- |
| 1 | **P1** | *Ḥall-e-Tarkīb* in Urdu: any edition, or photos of 5–10 worked pages | The English translation's glosses are inconsistent | Is the content after a call really called منادى? What are the Urdu join phrases, for an Urdu narrative? Which words does the original use for معطوف and متعلق? | G32, G20 |
| 2 | **P1** | Any tarkīb material with drawn diagrams: a workbook, teacher's notes or a photo of a board, if your diagram convention came from one | No source seen so far draws a tarkīb | Bracket style, label placement, how implicit pronouns and split groups are drawn | G1, G7, G24 |
| 3 | P2 | Jonathan Owens, *The Foundations of Grammar* (Benjamins, 1988), [doi:10.1075/sihols.45](https://doi.org/10.1075/sihols.45) | Paywalled | Ch. 2 (pp. 31–88) on government versus constituency; §§7.6–7.8 on deletion; Appendix II as a checklist for the construction registry | G3, G14 |
| 4 | P2 | Yishai Peled, *Sentence Types and Word-Order Patterns in Written Arabic* (Brill, 2009), [doi:10.1163/ej.9789004170629.i-250](https://doi.org/10.1163/ej.9789004170629.i-250) | Paywalled | Medieval criteria for sentence types, to set beside Qabāwa's | G23 |
| 5 | P2 | *Encyclopedia of Arabic Language and Linguistics* (Brill): Taqdīr, Tanāzuʿ, Taʿlīq, Tamyīz ([index](https://referenceworks.brillonline.com/browse/encyclopedia-of-arabic-language-and-linguistics/alpha/t?s.rows=50)); Government (LeTourneau); Bināʾ (Baalbaki) | Paywalled | Implicit element kinds, suspended governors, built versus inflected states | G5, G13, G14 |
| 6 | P2 | Kees Versteegh, "The Arabic Terminology of Syntactic Position", *Arabica* 25(3), 1978, pp. 261–281 | Paywalled | What maḥall means across authors | Section 6 |
| 7 | P2 | Kais Dukes and Tim Buckwalter, "A Dependency Treebank of the Quran using Traditional Arabic Grammar", INFOS 2010 ([record](https://search.isc.ac/inventory/49/515416.htm)) | IEEE; no open copy found | Why the QAC chose a hybrid representation; helps its crosswalk | G21 |
| 8 | P3 | Ramzi Baalbaki, *The Legacy of the Kitāb* (Brill, 2008), [doi:10.1163/ej.9789004168138.i-338](https://doi.org/10.1163/ej.9789004168138.i-338) | Paywalled | ʿamal and aṣl: do restored forms and taqdīr belong in one layer? | G6, G14 |
| 9 | P3 | Kees Versteegh, *Landmarks in Linguistic Thought III* (Routledge, 1997) and *The Arabic Language* (Columbia University Press, 1997) | Paywalled | Scope of the one-governor rule; Qabāwa p. 320 already supports it | G29 |

**Accessible; I will read these next without your help:** the rest of Qabāwa, especially chapters 3–4 in full; *Mughnī al-Labīb* in the Dār al-Fikr edition on [usul.ai](https://usul.ai/t/mughni-al-labib/23) for page-accurate citations; Dukes, Atwell and Sharaf's QAC guidelines ([LREC 2010](https://aclanthology.org/L10-1192/)); and Balṭahjī's colour-coded iʿrāb method ([scan](https://archive.org/download/lis_n101/lisanarb.com_n1107.pdf)) before the colour scheme is fixed.

**Order:** Items 1–2 can still change labels and the drawing. Items 3–9 refine registry definitions and should not change the data model.

## 21. Bibliography

Every link below was opened or found during this research. Items marked *not read* are requested in Section 20. The registry's `src/` entries (`registry/meta.yaml`) carry the main links in machine-readable form.

### 21.1 Classical Arabic grammar

- Sībawayh. *al-Kitāb*, vol. 1. [Wikisource](<https://ar.wikisource.org/wiki/%D8%A7%D9%84%D9%83%D8%AA%D8%A7%D8%A8_(%D8%B3%D9%8A%D8%A8%D9%88%D9%8A%D9%87)/%D8%A7%D9%84%D8%AC%D8%B2%D8%A1_%D8%A7%D9%84%D8%A3%D9%88%D9%84>).
- Ibn al-Anbārī. *al-Inṣāf fī Masāʾil al-Khilāf bayn al-Naḥwiyyīn al-Baṣriyyīn wa-l-Kūfiyyīn*. [Shamela 7362](https://shamela.ws/book/7362/69).
- Ibn Hishām. *Mughnī al-Labīb ʿan Kutub al-Aʿārīb*. Ed. Māzin al-Mubārak and Muḥammad ʿAlī Ḥamd Allāh. Damascus: Dar al-Fikr, 6th ed., 1985. [usul.ai](https://usul.ai/t/mughni-al-labib/23); [Shamela 5352](https://shamela.ws/book/5352/24); sentence-typology excerpt ([KSU](https://faculty.ksu.edu.sa/sites/default/files/ljml_lzrfy_0.doc)).
- Ibn Hishām. *Qaṭr al-Nadā wa-Ball al-Ṣadā* (matn). [usul.ai](https://usul.ai/ar/t/matn-qatr-nada/12).
- al-Ubbadhī, al-Shihāb. *Kitāb al-Ḥudūd fī ʿIlm al-Naḥw*. [Shamela 10340](https://shamela.ws/book/10340/72).
- al-Ṣabbān. *Ḥāshiyat al-Ṣabbān ʿalā Sharḥ al-Ushmūnī li-Alfiyyat Ibn Mālik*. [Shamela 11539](https://shamela.ws/book/11539/494).
- al-Samīn al-Ḥalabī. *al-Durr al-Maṣūn fī ʿUlūm al-Kitāb al-Maknūn*, on 56:75–77. [Quranpedia](https://quranpedia.net/ayahs/56/78/1/546).
- al-Qurṭubī, commentary on 6:137. [KSU Qurʾān portal](https://quran.ksu.edu.sa/tafseer/ibn-baghawy-qortobi-tabary/sura6-aya137.html).

### 21.2 Modern Arabic references and studies

- al-Daqr, ʿAbd al-Ghanī. *Muʿjam al-Qawāʿid al-ʿArabiyya*. [usul.ai](https://usul.ai/t/dictionary-of-arabic-grammar).
- *al-Khalīl: Muʿjam Muṣṭalaḥāt al-Naḥw al-ʿArabī*. Maktabat Lubnān, 1990. [CiNii](https://ci.nii.ac.jp/ncid/BA24654639?l=en).
- Qabāwa, Fakhr al-Dīn. *Iʿrāb al-Jumal wa-Ashbāh al-Jumal*. Aleppo: Dār al-Qalam al-ʿArabī (edition year not legible in the scan). 404-page scan supplied by you; printed page = scan page − 1. *Read in part* (Section 20).
- Balṭahjī, Tawfīq ʿUmar. *Kayfa Tataʿallam al-Iʿrāb: Ṭarīqa Mubtakara Mulawwana*. Damascus: Dar al-Fikr. [archive.org](https://archive.org/download/lis_n101/lisanarb.com_n1107.pdf). *Not yet read.*
- *al-Mawsūʿa al-ʿArabiyya*, al-Durar al-Saniyya: entries [249](https://dorar.net/arabia/249), [251](https://dorar.net/arabia/251), [283](https://dorar.net/arabia/283), [4691](https://dorar.net/arabia/4691).
- Arabic Lexicon, s.v. الجملة. [hawramani.com](https://arabiclexicon.hawramani.com/%d8%a7%d9%84%d9%92%d8%ac%d9%8f%d9%85%d9%92%d9%84%d9%8e%d8%a9/).
- Mawdoo3, examples of clauses with no case position. [mawdoo3.com](https://mawdoo3.com/أمثلة_على_الجمل_التي_ليس_لها_محل_من_الإعراب).
- AlMuqaimi, Majid Hamood Subait, Mat Taib Pa, Syakirah Rifa'in and Abdulrahman Alosman (2025). "Reviewing the Views of Basra and Kufa Grammarians on the Issue of Rafi'e al-Mubtada'". *Journal of Islam in Asia* 22(1). [IIUM](https://journals.iium.edu.my/jiasia/index.php/jia/article/view/1286).
- Study of Ibn ʿĀmir's reading of 6:137. [Mandumah 773433](https://search.mandumah.com/Record/773433/Details).
- Study of coordination onto a position or an imagined form. [Quranpedia attachment](https://audio.quranpedia.net/book-attachment/13717/72974).
- Lecture on the same topic, al-Mustanṣiriyya University. [docx](https://www.uomustansiriyah.edu.iq/media/lectures/9/9_2020_12_30!09_23_43_PM.docx).
- *Iʿrāb al-Jumal fī Kalām al-ʿArab*, master's thesis, University of Guelma. [PDF](https://dspace.univ-guelma.dz/jspui/bitstream/123456789/10630/1/m813.755.pdf).
- Comparative study of Arabic grammar term dictionaries, *AJSRP* (2020). [PDF](https://journals.ajsrp.com/index.php/jhss/article/download/2437/2311/4519).
- Kuswardono, on ʿUbāda's classification of murakkab. [PDF](https://journal.unnes.ac.id/journals/laa/article/download/9586/2456/53941).

### 21.3 Tarkīb manuals

- Nānotwī, Muḥammad Aḥsan. *Solving Tarkeeb*, an English translation of *Ḥall-e-Tarkīb*, with commentary by Muhammad Huzaifah ibn Adam aal-Ebrahim, edited by Mufti A. H. Elias. Nidaa-ul-Haqq. 146-page PDF supplied by you; also [Scribd preview](https://www.scribd.com/document/451248070/solving-tarkeeb-1-pdf) and [print listing](https://alkunuz.co.uk/products/solving-tarkeeb-1). *Read in full.*
- Ḥusainī, Sayyid Muḥammad. *Ḥall-e-Tarkīb*. Delhi: Maṭbaʿ Yūsufī. [Rekhta](https://www.rekhta.org/ebook-detail/hall-e-tarkeeb-syed-mohammad-husaini-ebooks). *Not read.*
- Burhānuddīn. *Ḥall-e-Tarkīb-e-Kāfiya*. Lucknow: Munshi Nawal Kishore. [Rekhta](https://www.rekhta.org/ebooks/hall-e-tarkeeb-e-kafiya-burhanuddin-ebooks?lang=ur). *Not read.*
- Madrasa primer on the types of murakkab. [Scribd](https://www.scribd.com/document/701220822/downloadfile-1).
- "Arabic compound". [Wikipedia](https://www.Wikipedia.org/wiki/Arabic_compound).
- *Qiṣaṣ*, story 1: Sayyidunā Ibrāhīm. 15-page PDF in an Al Qalam layout, supplied by you as a sample preload text. Its title and style resemble Abul Hasan Ali Nadwi's *Qiṣaṣ al-Nabiyyīn* for children; not checked against an edition. *Read in full.*

### 21.4 Scholarship in English

- Owens, Jonathan (1988). *The Foundations of Grammar: An Introduction to Medieval Arabic Grammatical Theory*. Studies in the History of the Language Sciences 45. Amsterdam: John Benjamins. [doi:10.1075/sihols.45](https://doi.org/10.1075/sihols.45); [contents](https://benjamins.com/catalog/sihols.45). *Not read.*
- Peled, Yishai (2009). *Sentence Types and Word-Order Patterns in Written Arabic: Medieval and Modern Perspectives*. Studies in Semitic Languages and Linguistics 52. Leiden: Brill. [doi:10.1163/ej.9789004170629.i-250](https://doi.org/10.1163/ej.9789004170629.i-250); [catalogue](https://catalog.princeton.edu/catalog/9958692083506421). *Not read.*
- Baalbaki, Ramzi (2008). *The Legacy of the Kitāb: Sībawayhi's Analytical Methods within the Context of the Arabic Grammatical Theory*. Studies in Semitic Languages and Linguistics 51. Leiden: Brill. [doi:10.1163/ej.9789004168138.i-338](https://doi.org/10.1163/ej.9789004168138.i-338). *Not read.*
- Versteegh, Kees (1978). "The Arabic Terminology of Syntactic Position". *Arabica* 25(3): 261–281. *Not read.*
- Versteegh, Kees (1997). *The Arabic Language*. New York: Columbia University Press. *Not read.*
- Versteegh, Kees (1997). *Landmarks in Linguistic Thought III: The Arabic Linguistic Tradition*. London: Routledge. *Not read.*
- *Encyclopedia of Arabic Language and Linguistics*, online edition. Leiden: Brill. Index pages: [T](https://referenceworks.brillonline.com/browse/encyclopedia-of-arabic-language-and-linguistics/alpha/t?s.rows=50), [T–Tg](https://referenceworks.brillonline.com/browse/encyclopedia-of-arabic-language-and-linguistics/alphaRange/T%20-%20Tg/T). Entries in Section 20. *Not read.*
- Dukes, Kais (2013). *Statistical Parsing by Machine Learning from a Classical Arabic Treebank*. PhD thesis, University of Leeds. [arXiv:1510.07193](https://arxiv.org/pdf/1510.07193).

### 21.5 Corpora, treebanks and annotation models

- Quranic Arabic Corpus documentation: [dependency graphs](https://corpus.quran.com/documentation/dependencygraph.jsp), [syntactic relations](https://corpus.quran.com/documentation/syntaxrelation.jsp), [tagset](https://corpus.quran.com/documentation/tagset.jsp), [prepositional phrases](https://corpus.quran.com/documentation/prepositionphrase.jsp), [release notes](https://corpus.quran.com/releasenotes.jsp), [FAQ and licence](https://Corpus.Quran.com/faq.jsp).
- Dukes, Kais, Eric Atwell and Abdul-Baquee M. Sharaf (2010). "Syntactic Annotation Guidelines for the Quranic Arabic Dependency Treebank". *LREC 2010*, Valletta. [ACL Anthology L10-1192](https://aclanthology.org/L10-1192/); [PDF mirror](https://lexitron.nectec.or.th/public/LREC-2010_Malta/pdf/278_Paper.pdf).
- Dukes, Kais and Tim Buckwalter (2010). "A Dependency Treebank of the Quran using Traditional Arabic Grammar". *INFOS 2010*, Cairo, pp. 1–7. [Record](https://search.isc.ac/inventory/49/515416.htm). *Not read.*
- Habash, Nizar and Ryan Roth (2009). "CATiB: The Columbia Arabic Treebank". *ACL-IJCNLP 2009*, short papers. [PDF](https://preview.aclanthology.org/fix_video/P09-2056.pdf).
- Camel Treebank (2022). *LREC 2022*. [ACL Anthology 2022.lrec-1.286](https://aclanthology.org/2022.lrec-1.286).
- MASAQ (2025). *CLREL 2025* workshop. [PDF](https://aclanthology.org/2025.clrel-1.7.pdf); dataset doi:10.17632/9yvrzxktmr.7 (Mendeley Data).
- I3rab dependency treebank. [arXiv:2007.05772](https://arxiv.org/pdf/2007.05772).
- QurAna, Qur'anic pronouns tagged with antecedents. *LREC 2012*. [ACL Anthology L12-1011](https://aclanthology.org/L12-1011/).
- Al-Khalīl, an Arabic linguistic ontology linked to GOLD. *LREC 2010*. [ACL Anthology L10-1437](https://aclanthology.org/L10-1437/).
- OLiA ontologies. [GitHub](https://github.com/acoli-repo/olia).
- Universal Dependencies, enhanced syntax. [Documentation](https://universaldependencies.org/u/overview/enhanced-syntax.html).
- TIGER corpus annotation scheme. [PDF](https://www.ims.uni-stuttgart.de/documents/ressourcen/korpora/tiger-corpus/annotation/tiger_introduction.pdf).
- Bird, Steven and Mark Liberman. "A Formal Framework for Linguistic Annotation". [arXiv:cs/0010033](https://arxiv.org/abs/cs/0010033).
- Salt meta-model. [corpus-tools.org](https://corpus-tools.org/archive-2015-2025/salt/).
- HamleDT 2.0 licence terms, covering PADT. [LINDAT](https://lindat.mff.cuni.cz/repository/xmlui/page/licence-hamledt-2.0).

### 21.6 Structure editors and annotation tools

- Omar, Cyrus, Ian Voysey, Michael Hilton, Jonathan Aldrich and Matthew A. Hammer (2017). "Hazelnut: A Bidirectionally Typed Structure Editor Calculus". *POPL 2017*. [doi:10.1145/3009837.3009900](https://www.doi.org/10.1145/3009837.3009900).
- "Pantograph: A Fluid and Typed Structure Editor". *POPL 2025*. [Programme page](https://popl25.sigplan.org/details/POPL-2025-popl-research-papers/28/Pantograph-A-Fluid-and-Typed-Structure-Editor).
- Grove, a collaborative structure editor calculus. [PDF](https://thomasporter522.github.io/pdfs/Grove.pdf).
- ProseMirror, schema and content expressions. [Example](https://prosemirror.net/examples/schema).
- Palmyra, a dependency annotation tool built for Arabic. [CAMeL Lab](https://camel.abudhabi.nyu.edu/palmyra/).

### 21.7 Rendering and fonts

- W3C Internationalization tests: CSS text shaping. [Results](https://w3c.github.io/i18n-tests/results/css-text-shaping).
- [Mozilla bug 1777686](https://bugzilla.mozilla.org/show_bug.cgi?id=1777686) and [WebKit bug 6148](https://bugs.webkit.org/show_bug.cgi?id=6148): Arabic joining across colour changes.
- SVG working group thread on shaping across `tspan` boundaries (September 2020). [public-svg-issues](https://lists.w3.org/Archives/Public/public-svg-issues/2020Sep/0017.html).
- Scheherazade New (SIL, OFL). [Wikipedia](https://en.wikipedia.org/wiki/Scheherazade_New).
- harfbuzzjs, HarfBuzz in WebAssembly (MIT). [npm](https://npmjs.com/package/harfbuzzjs).
- elkjs, the Eclipse Layout Kernel in JavaScript. [GitHub](https://github.com/kieler/elkjs).
