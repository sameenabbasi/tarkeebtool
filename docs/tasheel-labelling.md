# What Tasheel al-Nahw 2.2 actually labels

**One dimension usually suffices.** Of 156 labelled positions, **100 R (64%), 38 C (24%), 18 RC (12%)**. No universal two-pass analysis appears. Even RC usually joins *different parts* of one written unit, not two properties of one word.

I scanned all 169 rendered PDF pages and read the diagrams against `packages/core/test/tasheel/sentences.ts` and `docs/tasheel-audit.md` §§5–6. Printed pages below (PDF − 19). **50 sentence diagrams**: 42 of the 43 fixtures (p.30 is prose) plus eight marked **+**. **H** = explicitly headed “Sentence Analysis” or equivalent: 24 diagrams, 78 positions (50 R, 20 C, 8 RC). **★** marks ten illustrative examples. No further worked boxes after p.126.

## Catalogue

One position per underlined unit, even across spaces; count the shared labels on p.12 once. Exclude exercises, tables and running commentary. **·** separates units in Arabic reading order; codes follow that order left-to-right. **+** within a label joins functions under one underline; **/** stacks lines. R role, C class, RC both; F added form fact, I explicit case wording (including مجرور). **0** omissions counted separately below. Classify the printed words, not inferred facts: فعل is C, اسم إن and relational صفة are R.

**G:** square brackets reproduce braces; colon gives their role. **=** gives construction: س = جملة اسمية خبرية, ف = جملة فعلية خبرية. A named clause inside a brace thus has both construction and role. No final equation means none printed. Vowels mostly omitted.

Page|Underlined units|Codes|Labels and groups
---|---|---|---
6 H|البيت · نظيف|R R|مبتدأ · خبر = س
7 H|الرجل · طويل · قوي|R R R|مبتدأ · خبر 1 · خبر 2 = س
7 H|جلس · زيد|C R|فعل · فاعل = ف
7 H|خلق · الله · السماء|C R R|فعل · فاعل · مفعول = ف
8 H★|هل · ضرب · زيد|C C R|حرف الاستفهام · فعل · فاعل = جملة إنشائية
9 +|وجدت · كتاب · زيد|RC R R|فعل مع فاعله · [مضاف · مضاف إليه]:مفعول به
10 +|هذا · رجل|R R|مبتدأ · خبر = جملة اسمية
11|ربح · التاجر · الأمين|C R R|فعل · [موصوف · صفة]:فاعل = ف
12|كل · فاعل · مرفوع / و كل · مفعول · منصوب|R R R|[مضاف · مضاف إليه]:مبتدأ · خبر = س
12 ★|اشتريت · هذا · الكتاب|RC C R|فعل مع فاعله · [اسم الإشارة · مشار إليه]:مفعول = ف
12|جاء · أربعة عشر رجلا|C R|فعل · فاعل = ف
12|هذه · بعلبك|R R|مبتدأ · خبر = س
14 ★|الإمام · [حاضر] · في · المسجد|R R C RI|مبتدأ · خبر مقدر · [حرف جر · مجرور]:متعلق بالخبر = س
14|زيد · أبوه · عالم|R R R|مبتدأ · [[مضاف + مضاف إليه]:مبتدأ · خبر = س]:خبر = س
14|زيد · أكل · الطعام|R RC R|مبتدأ · [فعل مع فاعله · مفعول = ف]:خبر = س
21 H★|كتبت · بالقلم|RC RCI|فعل + فاعل · [حرف جر + مجرور]:متعلق بالفعل = ف
22 H|إن · الله · عليم|C R R|الحرف المشبه بالفعل · اسم إن · خبر إن
23|إن · زيدا · أمه · صالحة|C R R R|الحرف المشبه بالفعل · اسم إن · [[مضاف + مضاف إليه]:مبتدأ · خبر = (س)]:خبر إن
23|إن · زيدا · أكل · الطعام|C R RC R|الحرف المشبه بالفعل · اسم إن · [فعل مع فاعله · مفعول = (ف)]:خبر إن
23|إن · إلينا · إيابهم|C RCI R|الحرف المشبه بالفعل · [جار ومجرور]:خبر إن (مقدم) · [مضاف + مضاف إليه]:اسم إن (مؤخر)
26 H|كان · البيت · نظيفا|C R R|فعل ناقص · اسم كان · خبر كان
26|كان · في السماء · سحاب|C R R|فعل ناقص · خبر كان (مقدم) · اسم كان (مؤخر)
34 +|هو · رجل|RI R|مبتدأ / (في محل رفع) · خبر
36 +|إياك · نعبد|RI RC|مفعول مقدم (في محل نصب) · فعل مع فاعله
37 +★|داره · له|RCI RCI|مضاف + مضاف إليه / (ضمير متصل مجرور بالإضافة) · حرف جر + مجرور / (ضمير متصل مجرور بحرف الجر)
41 H|جاء · الذي · أبوه · عالم|C C R R|فعل · [اسم موصول · [[مضاف + مضاف إليه]:مبتدأ · خبر = س]:صلة]:فاعل = ف
43 H|هذا · القلم · نفيس|C R R|[اسم الإشارة · مشار إليه]:مبتدأ · خبر = س
75 H★|فُتح · الباب|CF R|فعل مجهول · نائب الفاعل
79|شرب · خالد · ماء|C R R|فعل · فاعل · مفعول به
79|يا · ابن زيد|C R|حرف النداء · منادى (مفعول به)
83 H|حمدت · حمدا · حامدا · وحميدا · رعاية شكره · دهرا مديدا|RC R R R R R|(فعل + فاعل) · مفعول مطلق · مفعول به · [مفعول معه] · [مفعول له] · [مفعول فيه] = ف
85 H|جاء · زيد · راكبا|C R R|فعل · [ذو الحال · حال]:فاعل = ف
85 H|جئت · عمرا · نائما|RC R R|فعل + فاعل · [ذو الحال · حال]:مفعول به = ف
85 H|لقيت · بكرا · و · هو · جالس|RC R C R R|(فعل + فاعل) · [ذو الحال · واو حالية · [مبتدأ · خبر = س]:حال]:مفعول به = ف
85 H★|زيد · أكل · جالسا|R RC R|مبتدأ · [فعل (أكل) + [فيه ضمير مستتر (هو) / ذو الحال · حال]:فاعل = ف]:خبر = س
87 H|رأيت · أحد عشر · كوكبا|RC R R|فعل + فاعل · [مميّز · تَمِيْز]:مفعول به = ف
92|جاء · القوم · إلا · زيدا|C R C R|فعل · [مستثنى منه · حرف الاستثناء · مستثنى]:فاعل = ف
96|جاء · ني · ولد · يركب · الدراجة|C R RF RC R|فعل · مفعول · [نكرة منعوت · [فعل + فاعل (هو) · مفعول به]:نعت]:فاعل = ف
97 H|جاء · رجل · عالم|C R R|فعل · [منعوت (متبوع) · نعت (تابع)]:فاعل = ف
97 H|جاء · رجل · أبوه · عالم|C R R R|فعل · [منعوت (متبوع) · [(مضاف ومضاف إليه) / مبتدأ · خبر = س (نكرة)]:نعت (تابع)]:فاعل = ف
98 H★|جاءت · امرأة · عالم · ابنها|C R C R|فعل · [منعوت (متبوع) · [اسم الفاعل · (مضاف ومضاف إليه) / فاعل «عالم» = ف]:نعت (تابع)]:فاعل = ف
102 H|جاء · القوم · كلهم · أجمعون|C R R R|فعل · [مؤكد · (مضاف ومضاف إليه) / التأكيد 1 · التأكيد 2]:فاعل = ف
103|جاء · زيد · أخوك|C R R|فعل · [مبدل منه · (مضاف ومضاف إليه) / بدل]:فاعل = ف
105|جاء · زيد · و · عمرو|C R C R|فعل · [معطوف عليه · حرف عطف · معطوف]:فاعل = ف
108 +|قام · أبو حفص · عمر|C R R|فعل · [(مضاف ومضاف إليه) / متبوع (مُبَيَّن) · تابع (بيان)]:فاعل = ف
108 +|جاء · زيد · أبو عمرو|C R R|فعل · [متبوع (مُبَيَّن) · (مضاف ومضاف إليه) / تابع (بيان)]:فاعل = ف
120 H|عسى · زيد · أن يخرج|C R RC|فعل الرجاء · اسم عسى · [أن مصدرية + فعل + فاعل (هو)]:خبر عسى
122 H★|نعم · الرجل · زيد|C R R|[فعل المدح · فاعل]:خبر مقدم · مخصوص بالمدح / مبتدأ مؤخر = س
123 +|ما · أحسن · زيدا|R RC R|مبتدأ · [فعل + فاعل (هو) · مفعول به]:خبر (جملة فعلية خبرية) = جملة اسمية إنشائية
126 H★|زيد · ضارب · أبوه · بكرا|R C R R|مبتدأ · [اسم الفاعل · (مضاف ومضاف إليه) / فاعله · مفعوله]:خبر = س

## What the counts mean

- **0: four clear omissions, not four empty boxes.** One uncovered token: و joining p.12’s stacked clauses. They share one label row; counting both sets of underlines gives 159 (103 R). Three conspicuous internal silences: و in وحميدا (83), protective ن within ني (96; cf. 36 n.17), feminine ت in جاءت (98). Not a count of every possible morpheme: ال stays attached, as does هاء التنبيه (43 n.1). Separately, p.123’s second pattern أحسِن بزيد has **only** جملة فعلية إنشائية, two words without individual labels; outside totals.
- **C:** 23 verbs (18 plain فعل), ten particles including interrogative هل, five nouns (two demonstratives, one relative, two governing participles). **R:** ordinary nouns, names, pronouns and modifiers. Compare هذا (10 vs 43), عالم (97 vs 98). Two roles stacked remain R (122).
- **RC:** 14 verb-bearing units; the other four are بالقلم، إلينا، داره، له. In جار ومجرور I count جار as the preposition type. The clearest *same-part* RC is the ه of داره (37): مضاف إليه above ضمير متصل مجرور بالإضافة. The ت of كتبت is acknowledged without a cut. The subject of أكل is folded in (14, 23), but gets its own branch when needed (85). The supplied predicate is **[حاضر]**, not حاصل (14); n.7 allows treating the متعلق as خبر. Dropped أدعو is prose only (79).
- **Cuts:** Separate underlines for و/هو (85), جاء/ني (96), و/عمرو (105). By contrast, أبوه has one underline: مضاف + مضاف إليه with a brace (14,41), then parenthetical (مضاف ومضاف إليه) above its role (97,126). Even أن يخرج shares one underline (120). The p.87 box spells تَمِيْز with one ي; the heading allows both spellings.
- **G:** 45 braces, all ending in roles; ten also explicitly name a جملة, one جار ومجرور. No need to name a construction for every bracket (92). On 83, preliminary lines unpack شكر + ه and رعاية + شكره as مضاف + مضاف إليه twice, دهرا as موصوف, مديدا as صفة. On 98 the book really prints inner جملة فعلية خبرية; n.55 questions the نعت span.
- **F/I:** Voice (75); definiteness tag on a word (96) and a clause (97). اسم الفاعل (98,126) is itself C. No plural, diptote, root, pattern, bāb or routine tense in boxes. Beyond relational مجرور, pronoun lessons add محل (34,36) or class and cause of جر (37).
- **Prose exception, p.30:** نصرناه splits three ways: نصر **CFI** فعل ماض، مبني على السكون; نا **RI** فاعل، مبني على السكون، في محل رفع; ه **RI** مفعول به، مبني على الضم، في محل نصب. No added pronoun-class line.

**Phrase-only controls (outside counts):** p.9 رجل صالح and البنت العاقلة each موصوف · صفة (R R); كتاب زيد مضاف · مضاف إليه (R R). Page 10 باب بيت الرجل gives مضاف · مضاف إليه ومضاف · مضاف إليه; باب البيت الجديدُ gives مضاف · مضاف إليه · صفة المضاف; with الجديدِ, مضاف · [موصوف · صفة]:مضاف إليه (all R). هذا الرجل gives اسم الإشارة · مشار إليه (C R), unlike the sentence below it.

## Labelling implications

Offer role first for nouns and pronouns, class first for verbs and particles, and a one-step verb-with-subject option. Let the learner choose either, both or neither without auto-filling. Allow span labels before splitting, explicit or folded implicit words, optional tags and repeated roles. **Complete for this exercise** can mean every intended span is labelled, covered by a larger label or deliberately skipped. Track untouched separately; require form facts, detailed iʿrāb or construction names only when assigned.
