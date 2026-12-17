# Registry audit against *Tasheel al-Nahw* (proposal, nothing applied)

Status: **applied in part (registry 0.4, 2026-12-17)**: sections 4, 3.1, 3.2, the exception group
and the مخصوص qualifiers are in; what was decided and what is still open is in `docs/decisions.md`
("Tasheel al-Nahw is the view the app takes"). The text below is the proposal as reviewed. Sources read:
*Tasheel al-Nahw* ver. 2.2 (all 169 PDF pages as English text; about 75 pages as images for the
Arabic, because the PDF's text layer garbles Arabic) and `danyalkn/arabic-year-1-map`
(`site/data.js`: 101 concepts, the Qisas trees). Page numbers below are the book's printed ones.

Not done: the Arabic of pages I did not open as images (most tables in ch. 2–4) is unread, so the
term table below covers the terms I saw printed, not every term in the book.

## 1. The book's own structure (the backbone to adopt)

Summary chart, p. 15:

```
لفظ ─ مهمل
    └ موضوع ─ مفرد ─ اسم  (جامد، مصدر، مشتق)
             │      ├ فعل  (ماض، مضارع، أمر، نهي)
             │      └ حرف  (عامل، غير العامل)
             └ مركب ─ جملة مفيدة ─ خبرية (اسمية، فعلية)
                    │            └ إنشائية (أمر، نهي، استفهام، تمن، ترج، نداء، عرض، قسم، تعجب، عقود)
                    └ جملة غير مفيدة (مركب توصيفي، إضافي، إشاري، بنائي، منع الصرف)
```

- Ch. 2: معرب / مبني; the eight الأسماء المبنية; منصرف / غير منصرف and the nine أسباب منع الصرف;
  Table 2.11 (the sign of each kind of معرب noun in each state).
- Ch. 3: المرفوعات (8), المنصوبات (12), المجرورات (2), التوابع (5).
- Ch. 4: العوامل: الحروف العاملة, الأفعال العاملة, الأسماء العاملة; then 15 kinds of
  الحروف غير العاملة.

The registry today is organised by its own engineering families (`fam/umda`, `fam/fudla`,
`fam/asalib`, …) and prefers ARAB1 labels. The proposal is to make the chart above the grouping
the learner sees, and keep everything the book does not cover as an extension under the nearest
heading of the book.

## 2. Duplicates

### 2a. The same term as a role and as a class (40 ids)

40 terms exist twice, as `role/X` and `class/X`: 36 particles (`harf_jarr`, `harf_atf`,
`harf_istifham`, `harf_hal`, …), `adat_istithna`, `adat_hasr`, `fiil`, `ism_fiil`, `ism_ishara`,
`damir_fasl`. For 35 of them the role accepts exactly that one class. The book boxes a particle
once, by its name (حرف الاستفهام p. 8, حرف جر p. 21, واو حالية p. 85, حرف الاستثناء p. 92).

Proposal: keep both ids (the model needs a role on the edge), but mark the role as mirroring its
class, so the Grammar map, menus and search show one entry, and choosing the class offers the
role in the same tap. No data migration.

### 2b. The same fact recorded in two or three places

| Fact | Where it lives now | Proposal |
| --- | --- | --- |
| Sound plurals, dual, broken plural | `attr/number` values, `decl/*` rows, `attr/niyaba` values (deprecated) | One visible entry each; `decl/*` rows stay as the rule table but are not listed as separate terms |
| The five/six nouns | `lex/asma_khamsa`, `decl/asma_khamsa`, `attr/niyaba` | Same |
| Tense | `class/fiil_madi…`, `attr/tense` (deprecated), `patterns.yaml` tenses | Hide the deprecated attribute everywhere |
| جامد / مصدر / مشتق | `attr/derivation`, `class.derivation`, `class/masdar` | One entry, under أقسام الاسم (p. 4) |
| Kinds of معرفة | `attr/definiteness` children (ضمير، علم، اسم إشارة، اسم موصول) and the classes | Derive from the class where it decides it; keep the attribute for the rest |
| ضمير مستتر | `class/damir_mustatir`, `attr/implicit_kind: mustatir` | One entry |
| Owner of the حال | `rel/sahib_hal` and `role/dhu_al_hal` (alt صاحب الحال) | Keep the role (the book groups ذو الحال + حال, p. 85); retire the relation. **Needs migration** |
| Coreference | `rel/coref`, `rel/marji`, `rel/aid`, `rel/raabit` | Keep `marji` (the book's مرجع, p. 38), `aid`, `raabit`; retire generic `coref`. **Needs migration** |
| Clause function | `role/jumla_ibtidaiyya`, `_istinafiyya`, `_mutarida`, `_tafsiriyya` and the same four values of `facet/clause_function` | The role decides the facet already; show one |
| Conditional sentence | `cx/jumla_shartiyya` and `cx/shart_pair` | Keep both ids, one visible entry (جملة شرطية) |
| Quoted material | `cat/mahki`, `cx/hikaya`, `role/mahki`, `class/ism_mahki` | One visible entry |
| مصدر مؤول | `cat/masdar_muawwal`, `cx/masdar_muawwal` | One visible entry |
| ظرف زمان / مكان | `class/zarf_zaman`, `class/zarf_makan` and `qual/zarf_zaman`, `qual/zarf_makan` | Keep the classes; retire the qualifiers. **Needs migration** |
| Extra preposition | `class/harf_zaid`, `role/harf_zaid`, `qual/harf_jarr_zaid`, a `taqdir_reason` | One visible entry (الحروف الزائدة, p. 141) |
| «الصرف» | the group `sarf` and `attr/sarf` (triptote or diptote) carry the same label | Rename the attribute المنصرف وغير المنصرف |
| Second person | `attr/person` says مخاطب, the ṣīgha label says حاضر | حاضر everywhere (p. 33, Table 2.2) |

## 3. Recategorisation

1. **Role families become the book's chapters**: المرفوعات (فاعل، نائب الفاعل، مبتدأ، خبر، خبر إن،
   اسم كان، اسم ما ولا، خبر لا), المنصوبات (the five مفاعيل, حال, تمييز, اسم إن, خبر ما ولا, اسم لا,
   خبر كان, مستثنى), المجرورات (مجرور, مضاف إليه), التوابع (five). What is left (parts of phrases,
   particles, text-level clauses) keeps its current families.
2. **Particles split into عامل / غير العامل** (pp. 4, 110, 137): a flag on each particle class,
   used to group menus and the map. Governing: جارة, مشبهة بالفعل, ما ولا, واو المعية, استثناء,
   نداء, لا لنفي الجنس, ناصبة, جازمة. The rest are the 15 non-governing kinds.
3. **Governing nouns** (p. 124 on): الأسماء الشرطية, اسم الفاعل, اسم المبالغة, اسم المفعول,
   الصفة المشبهة, اسم التفضيل, المصدر, المضاف, الاسم التام, الكناية, أسماء الأفعال. The registry's
   `acts: true` already marks most; add the grouping.
4. **الأسماء المبنية** (p. 32) as a grouping of classes: ضمائر, موصولة, إشارة, أسماء الأفعال,
   أسماء الأصوات, ظروف, كنايات, المركب البنائي.
5. **Missing from the registry, present in the book** (additive):
   أسماء الأصوات (class); ضمير بارز; حرف التوقع (قد) and its تقريب / تقليل / تحقيق; حروف الإيجاب;
   التنوين (تمكن، تنكير، عوض); نون التأكيد (ثقيلة، خفيفة); مستثنى مفرغ / غير مفرغ and
   كلام موجب / غير موجب (only متصل / منقطع exist); ظرف محدود / مبهم; جمع قلة / جمع كثرة / جمع الجمع;
   المؤنث القياسي / السماعي; الاسم القائم مقام الصحيح (دلو، ظبي); the row «المضاف إلى ياء المتكلم»
   of Table 2.11; الاسم المنسوب; الاسم المصغر; أفعال القلوب as a named group.
6. **Open question, the fourth kind of verb**: the book counts نهي as a kind of فعل (p. 4). The
   registry has three verb classes and treats لا تضرب as لا الناهية + مضارع مجزوم, which the book
   also says (p. 114). I propose keeping three classes and listing النهي under أقسام الفعل as a
   form, not a class.

## 4. Terms: what is shown now, and the book's word

Only rows that change. The old word stays as a search alias (`alt`) in every row.

| Id | Shown now | Tasheel | Page |
| --- | --- | --- | --- |
| `role/naat`, `role/manut` | نعت، منعوت | صفة، موصوف (the book uses نعت / منعوت too, in التوابع) | 9, 96 |
| `cx/murakkab_tawsifi` | مركب وصفي (نعتي) | المركب التوصيفي | 9 |
| `cx/murakkab_ishari` | اسم الإشارة والمشار إليه | المركب الإشاري | 10 |
| `cx/murakkab_adadi` | مركب عددي (بنائي) | المركب البنائي / العددي | 10 |
| `cx/murakkab_mazji` | مركب مزجي | مركب منع الصرف | 11 |
| `role/majrur` | اسم مجرور | مجرور | 21 |
| `role/harf_nasikh`, `class/harf_nasikh` | حرف ناسخ | الحرف المشبه بالفعل | 22 |
| `lex/inna` | إن وأخواتها | الحروف المشبهة بالفعل (إن وأخواتها) | 22 |
| `lex/kana` | كان وأخواتها | الأفعال الناقصة (كان وأخواتها) | 25 |
| `role/ism_la`, `role/khabar_la` | … لا النافية للجنس | … لا التي لنفي الجنس | 77 |
| `role/ism_ma`, `role/khabar_ma` | … ما الحجازية وأخواتها | … ما ولا المشبهتين بليس | 76 |
| `role/naib_fail` | نائب فاعل | نائب الفاعل | 75 |
| `role/maful_lah` | مفعول لأجله | مفعول له | 79, 81 |
| `role/tawkid` | توكيد | تأكيد | 100 |
| `qual/badal_*` | بدل مطابق، بدل بعض من كل، بدل مباين | بدل الكل، بدل البعض، بدل الغلط | 103 |
| `role/adat_istithna`, class | أداة استثناء | حرف الاستثناء | 92 |
| `role/adat_shart` | أداة شرط | حرف الشرط | 114, 124 |
| `role/jumlat_shart` | فعل الشرط / جملة الشرط | شرط | 114 |
| `role/jawab_shart` | جواب الشرط | جزاء | 114, 124 |
| `role/harf_hal` | واو الحال | واو حالية | 85 |
| `role/harf_jawab`, class | حرف جواب | حرف الإيجاب | 137 |
| `role/sila` | صلة الموصول | صلة | 41 |
| `class/ism_mawsul` | اسم موصول | الاسم الموصول | 39 |
| `class/sighat_mubalagha` | صيغة مبالغة | اسم المبالغة | 127 |
| `class/damir_shan` | ضمير الشأن والقصة | ضمير الشأن / ضمير القصة | 38 |
| `class/damir_fasl` | ضمير الفصل (العماد) | ضمير الفصل | 38 |
| `attr/sarf: mamnu` | ممنوع من الصرف | غير منصرف | 53 |
| `attr/mani_sarf` | سبب المنع من الصرف; العلمية والعجمة … | أسباب منع الصرف: عدل، وصف، علم، تأنيث، عجمة، تركيب، ألف ونون زائدتان، وزن فعل، جمع منتهى الجموع | 53 |
| `attr/voice` | مبني للمعلوم، مبني للمجهول | معروف، مجهول | 116 |
| `attr/number` | مفرد، مثنى | واحد، تثنية | 67 |
| `attr/number: jam_taksir` | جمع تكسير | الجمع المكسر | 68 |
| `attr/number: ism_jins_jami` | اسم جنس جمعي | اسم الجنس | 71 |
| `lex/asma_khamsa` | الأسماء الخمسة | الأسماء الستة المكبرة (adds هن) | 58 |
| `attr/ending: sahih` | صحيح الآخر | الاسم الصحيح | 58 |
| `attr/gender_kind: majazi` | مجازي | لفظي | 65 |
| `attr/person: mukhatab` | مخاطب | حاضر | 33 |
| `attr/definiteness: bi_al` | معرف بأل | المعرف باللام | 64 |
| `facet/kalam` | كلام مفيد، جملة غير مفيدة | مركب مفيد (جملة مفيدة)، مركب غير مفيد | 6 |
| `facet/modality: ard_tahdid`, `uqud` | عرض وتحضيض، صيغ العقود | عرض، عقود | 8 |

Where the two sources disagree, the book is taken (as instructed): the map says اسم مجرور,
جمع التكسير, الأسماء الخمسة and المثنى; the book says مجرور, الجمع المكسر, الأسماء الستة and تثنية.
Three of these are worth your eye before I apply them:

- **صفة / موصوف or نعت / منعوت**: the book uses both. The map uses صفة / موصوف. Proposed: صفة / موصوف.
- **واحد / تثنية or مفرد / مثنى** for a noun's number: the book's section heading says واحد وتثنية
  وجمع, its Table 2.11 says المفرد and المثنى. Proposed: مفرد / مثنى / جمع for nouns (as Table 2.11),
  واحد / تثنية / جمع for the ṣīgha of a verb or pronoun (as Table 2.2). That is what the app shows today.
- **Five nouns or six**: taking the book's six adds هَنٌ to the group.

How it is done: the book's word becomes the term's `ar`; the present `ar` moves into `alt`, which
search already reads. The on-screen preference for `school/arab1` (decision of 2026-11-25) is
replaced by "the book's word"; that is a change to a decided default and gets a line in
`docs/decisions.md`. The golden iʿrāb and narrative fixtures change with the labels and are
regenerated and reviewed.

## 5. The book's examples, built in the spec

`packages/core/test/tasheel/sentences.ts` writes out 43 of the book's worked analyses (every
"Sentence Analysis" in the book plus the boxed examples of pp. 11–14, 23, 30, 79, 92, 96, 103,
105) and `tasheel.test.ts` builds each with the editor's own ops.

Result: **all 43 build, pass the integrity check after every op, and come out complete** (every
part classified and labelled, every group typed). One advisory fires (نعم الرجل زيد: the خبر
clause has no رابط).

Caveat: I typed the Arabic from page images; the vowelling is not proofread against the book.
The phrase-only examples of pp. 9–10 and the tables are not included.

Where the spec records the same analysis differently from the book's boxes:

| # | Book | Spec today | Page |
| --- | --- | --- | --- |
| 1 | مبتدأ + خبر مقدر + متعلق بالخبر, three boxes side by side | the hidden خبر and its متعلق are one group that is the خبر | 14 |
| 2 | مستثنى منه + حرف الاستثناء + مستثنى is one group, and that group is the فاعل | no such group: the three sit in the clause and a relation points at the مستثنى منه | 92 |
| 3 | زيد is both مخصوص بالمدح and مبتدأ مؤخر | one edge holds one role | 122 |
| 4 | ذو الحال + واو حالية + حال: the واو sits between the two | the واو heads the حال clause | 85 |
| 5 | «فعل مع فاعله»: one box for a verb and the pronoun on it | works (a `contained` pronoun), but the pronoun still shows as its own tile | 9, 12, 14 |
| 6 | «وحميدا» is one مفعول معه box with the واو inside | the واو is its own part with its own role | 83 |
| 7 | مقدم / مؤخر written on the box | exists as qualifiers; not recorded by the builder | 23, 26 |

Proposed for 2: add a construction for the exception group (the book gives it no name; I would
call it مستثنى منه ومستثنى and mark it as the book's grouping). For 3: allow a second label on an
edge, or record مخصوص as a qualifier. 1, 4, 5 and 6 are grouping choices; they matter for the
labelling flow below more than for the registry.

## 6. How the book boxes (input for the ṣarf labelling flow)

The book does not make a grammar pass and then a word-form pass. It writes one row of boxes and
puts in each box whatever matters there:

- **Fused by default**: «فعل مع فاعله», «(فعل + فاعل)» for حَمِدْتُ; the pronoun is not cut out.
- **Cut only when it is the point**: نَصَرْنَاهُ (p. 30) is cut into three, each with its role, its
  بناء and its محل, because the lesson is الإعراب المحلي.
- **Word class as the label when the class is the reason**: «اسم الفاعل + فاعله + مفعوله» (p. 126),
  «فعل مجهول + نائب الفاعل» (p. 75), «فعل الرجاء» (p. 120), «أن مصدرية».
- **Small tags on a box**: (مقدم), (مؤخر), (نكرة), (متبوع), (تابع), (هو), «خبر 1», «خبر 2».
- **Silence**: parts with no grammatical function get no box (the تاء of جَاءَتِ p. 98, the نون of
  جَاءَنِيْ p. 96, the واو inside «وحميدا»).

## 7. Migration

Sections 3, 4 and 2a are label, grouping and additive changes: every id stays, so saved analyses
and the eight spec examples keep working with no data migration. Three items in 2b retire an id
and need one:

| Retired | Replaced by | Rewrite |
| --- | --- | --- |
| `rel/sahib_hal` | `role/dhu_al_hal` in `cx/murakkab_hali` | group the owner with its حال; drop the relation |
| `rel/coref` | `rel/marji` | retype the relation |
| `qual/zarf_zaman`, `qual/zarf_makan` | `class/zarf_zaman`, `class/zarf_makan` | set the class on the filler where it is a plain ظرف; drop the qualifier |

Each retired id stays in the registry as `deprecated: true` with `replacedBy` (the id rule in
`meta.yaml`), still read, never offered. The rewrite runs once over stored analyses, is reversible
per document, and I would run it on a copy of the database first and report the counts. If you
would rather not touch stored work, these three can stay as they are and only be hidden.
