# Solving Tarkeeb, chapter one: thirty sentences built

`sentences.ts` writes out the tarkīb *Solving Tarkeeb* gives for thirty sentences of chapter one
(pp. 15–45); `build.ts` builds each one with the editor's own builders and ops (cut the words,
classify, add the hidden and elided words, group bottom-up, set the roles, draw the links), with
the integrity check after every op. `../solving-tarkeeb.test.ts` then checks each sentence:
complete (every part classified and labelled, every group typed, no empty slot), only the
advisories listed, the narrative says the cited lines of the book, the gaps are still gaps, and
the iʿrāb and the diagram cover every written part.

Ṣarf is not recorded beyond the word class (a verb's voice and word form, its باب, a noun's
wazn), so the narrative's verb lines stop at «فعل ماض» and the like. The Arabic was read from the page
images of `research/solving-tarkeeb.pdf` (its text layer garbles the Arabic); the copyright rule
of `../corpus/README.md` applies: a few lines per sentence, quoted exactly, with the page.

How each gap is to be dealt with: `docs/decisions.md`, "Solving Tarkeeb, chapter one, built".

## Result

All thirty can be labelled fully. Nothing the book's analysis needs is refused by the integrity
check, and every role, construction and class it uses exists, with three exceptions recorded as
choices below. The registry's advice disagrees with the book in one place only (the عائد).

## Gaps: what the model cannot record as the book has it

1. **Two متعلق joined by a particle** (الدنيا بالوسائل لا بالفضائل, p. 33). The book makes each
   جار ومجرور a متعلق of يُحْصَلُ, the second joined "with لا", and counts متعلقان. A حرف عطف can
   only stand in a مركب عطفي, so the two are one coupled متعلق (معطوف عليه + لا + معطوف). The
   narrative then has no dual and the iʿrāb (below) loses what the first one attaches to.
2. **ما نكرة موصوفة has no word class** (الإنسان حريص فيما منع, p. 34). The book labels the ما
   «موصوفة»; it is recorded as اسم in the role منعوت, which the narrative calls موصوف.
3. **An elided word given as "X or Y"** (ثَابِتٌ أو كَائِنٌ, p. 16). An implicit node holds one
   text. A choice could hold both, but only by copying the whole خبر; one is recorded.

## Gaps: what the projections say differently

Pinned in the test (they fail once fixed):

- The narrative prints “∅” for a pronoun the book does not name ("along with its فاعل":
  يُعْرَفُوْنَ p. 26, يُحْصَلُ p. 33). The book leaves the pronoun line out.
- The iʿrāb calls a `contained` pronoun مستتر even though its suffix is written (جَهِلُوْا p. 19,
  شِئْتَ p. 39: «وفاعله مستتر فيه»; should be the واو / تاء, ضمير متصل في محل رفع فاعل). The same
  sentence for the elided يُعْرَفُوْنَ says «فاعله مستتر فيه» of its واو.
- The iʿrāb leaves a coupled متعلق hanging: «والجار والمجرور «بِالْوَسَائِلِ» متعلِّق.» (gap 1).
- The iʿrāb names a relative noun twice when it is a مجرور: «مَا: اسم موصول، اسم مجرور باللام،
  وهو اسم موصول.»

Recorded as `gaps` on the sentences (book lines the narrative does not say), by kind:

- **Labels** the tarkīb school uses that the registry lacks or does not mark as the tarkīb
  school's: حرف الشرط (we say أداة شرط, p. 20), the فاء جزائية (رابط الجواب, p. 37), حرف مشبهة
  بالفعل (an alternative name of role/harf_nasikh, but not marked school/tarkib, so حرف ناسخ,
  p. 42), نائب الفاعل (نائب فاعل, p. 25).
- **Order**: the book names a فاعل before a مفعول به even when the object comes first (تكفيه
  الإشارة p. 19), the تمييز before the مميز (p. 32), and usually the معطوف before the معطوف عليه
  (pp. 36, 40, 45; p. 16 the other way). We follow reading order, then the construction's order.
- **Naming words by themselves**: the book often puts the word after its label, «The مضاف
  “كُلِّ” along with its مضاف إليه (دَوَاءٍ)» (pp. 16, 26, 29), and names an elided verb by its
  word, «يُعْرَفُوْنَ, along with its فاعل» (p. 26); we give the label and its English.
- **Elided nouns** get no line of their own («كَائِنًا is in the word-form of اسم الفاعل, and is
  محذوف», p. 41); an elided verb does.
- **Derived nouns** are said as «Word form of …» only when they govern; the book says it beside
  any role («نَاسٍ = Word-form of اسم الفاعل, and is the مضاف إليه», p. 17). Close to ṣarf.
- «of the شرط» after a جزاء (p. 38) and «the متعلق of the فعل» (p. 44) are not said.

## Where the registry's advice and the book part

- **The رابط and the عائد.** The book never draws the link from a clause back to what it
  attaches to; the registry asks for one on a clause that is a خبر, a نعت or a صلة. The sentences
  draw them as a learner would: a `rel/raabit` from the pronoun to the مبتدأ for eleven خبر
  clauses in ten sentences, one to the منعوت (فيما منع), and a `rel/aid` to the موصول in two.
  Without it a verbal خبر shows `role/khabar#requires[0]` (pinned).
- **The عائد.** The book leaves the عائد of three صلات unsaid (لما جهلوا p. 18, كما أحسن الله إليك
  p. 36, ما شئت p. 38: each an elided object pronoun). They keep the advisory
  `role/sila#requires[0]`; a learner adds an elided هُ or overrides it.

## The book's own slips, followed or not

- تُعْمِيْ (p. 27) and يَقِيْسُ (p. 29) are called فعل ماض; recorded as مضارع (ṣarf).
- The pronoun of the passive مُنِعَ (p. 34) is called its فاعل, where that of وُعِظَ (p. 25) is its
  نائب الفاعل; the book is followed both times (nothing checks voice, which is ṣarf).

## Left out

Same structure as a sentence here, so not built: القناعة مفتاح الراحة and الصبر مفتاح الفرج (p. 22,
"the same as the previous one"), آفة العلم النسيان, الجهل موت الأحياء, العجب آفة اللب, الحرص مفتاح
الذل, القرض مقراض المحبة, الدنيا مزرعة الآخرة, الإنسان عبد الإحسان (a مبتدأ and an iḍāfa, as أول الناس
أول ناس). Chapter one goes on past p. 45 (إذا قل مال المرء قل صديقه, …).
