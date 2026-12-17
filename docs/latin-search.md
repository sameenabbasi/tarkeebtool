# Latin-keyboard search

Type Latin letters in any search box and it finds Arabic. For a learner without an Arabic keyboard:
`fa3l` finds فاعل, `mbtda` مبتدأ, `mDaf ilyh` مضاف إليه, `mf3l` مفعول, `kitab` كتاب.

It is one more way to match. A query is still matched exactly as it was (Arabic, an English gloss,
a transliteration such as `fa'il` or `majoor`); typed in Latin letters, it is also *read as Arabic*,
and that reading is matched against the Arabic text. Nothing that worked stopped working.

- The scheme and the matcher: `packages/core/src/text/latin.ts` (pure, no React or DOM). It is the
  only place the scheme lives; no search box has a copy.
- Merged into the registry's ranked search (`rankTerms` / `searchTerms`, spec §12.4), so every box
  that searches terms has it. The boxes that search vocab words or chapter titles call the same
  helper (`latinQuery`).

## 1. The scheme

The user's reference, an ejtaal-style key map, in its own three groups. Five pairs differ by case;
every other letter ignores it.

Double letters and symbols:

| Arabic | Keys | | Arabic | Keys |
| --- | --- | --- | --- | --- |
| ث | `th` `v` `V` | | غ | `gh` `g` `G` |
| خ | `kh` `x` `X` | | ش | `sh` `$` |
| ذ | `dh` `*` | | | |

Different cases:

| Arabic | Key | | Arabic | Key |
| --- | --- | --- | --- | --- |
| د | `d` | | ت | `t` |
| ض | `D` | | ط | `T` |
| ز | `z` | | ه | `h` |
| ظ | `Z` | | ح | `H` |
| س | `s` | | | |
| ص | `S` | | | |

All other letters:

| Arabic | Keys | | Arabic | Keys |
| --- | --- | --- | --- | --- |
| ا | `a` `A` | | ق | `q` `Q` |
| ب | `b` `B` | | ك | `k` `K` |
| ج | `j` `J` | | ل | `l` `L` |
| ح | `7` | | م | `m` `M` |
| ر | `r` `R` | | ن | `n` `N` |
| و | `w` `W` | | ي | `y` `Y` |
| ف | `f` `F` | | ع | `e` `E` `3` |

The keyboard shortcuts at the foot of the reference (f, v, w, arrows) belong to that site and are
not part of this.

## 2. How a query is read

A query is read letter by letter. If any letter is outside the scheme it is *not a transliteration*:
it has no reading, and only the old matching applies (so English such as `subject` or `type`, which
hold a `c` or a `p`, is left entirely alone).

- **Digraphs.** `th kh dh gh sh` are one letter, but may also be the two keys typed in a row
  (`th` = ث, or ت+ه): both are tried. A capital first letter still makes a digraph (`Sh`, `SH`:
  a phone capitalises, caps lock), and then the split keeps its case (`Sh` = ش, or ص+ه). A *shifted
  second letter* never does: `sH` is س+ح, not ش (the shift says ح).
- **Case.** `d/D z/Z s/S t/T h/H` are different letters and are matched strictly in every tier
  but the close one. `D` is never `د`. *Changed (2026-12-17)*: in the close tier a lowercase key
  also finds its emphatic letter (`mawsoof` → موصوف, `sahib` → صاحب), because learners type in
  lower case; the right case still ranks above it. Every other letter ignores case.
- **Vowels.** `i`, `o`, `u` are not keys. Opening a word they are a hamza-alif (`ibn` → ابن,
  `ilyh` → اليه). Inside a word they are a short vowel, which Arabic leaves unwritten, or a long
  و/ي, or the hamza sitting on one: they find any of those, or nothing (`nur` finds نور and نر,
  `naib` نائب, `sual` سؤال). `a` is the scheme's ا and is written (`mbtda`, `fa3l`), except that
  **a word-final `a` may also be left out** (`huwa` → هو, `hiya` → هي, `anta` → أنت): in everyday
  transliteration it is as often a short vowel as a written ا. A query ending in `a` is read both
  ways; see section 3.
- **Doubled keys.** A doubled consonant counts once (shadda is not written, and a label's doubled
  letters are folded the same way). A doubled key of several letters, `aa` `yy` `ww`, may also be
  two different letters side by side: the ا and ئ of نائب, the ا and ء of جزاء.
- **Separators.** Spaces, punctuation, `_ - /` end a word; apostrophes (`' ’ ʿ ʾ`), harakat and
  tatweel inside a word are dropped. Several words match as one, spaces ignored, like the
  Latin search.
- **Mixed.** Arabic and Latin letters in one query are each read in their own script (`مضاف ilyh`);
  Arabic letters keep the registry's folds (أ إ آ ٱ → ا, ة ~ ه, ى ~ ي).
- **No reading** for: a letter outside the scheme (`c`, `p`, a digit other than 3 and 7, accented
  letters such as ḥ, other scripts); no Latin letter at all (so Arabic, and a number such as `3`,
  keep their old matching: `3` stays a chapter number); more than 64 characters or 40 letters.

## 3. How a label is matched

The label is folded: tashkeel and tatweel are removed, أ إ آ ٱ become ا, doubled letters within a
word become one, and its words are kept. ة, ى, ء, ؤ and ئ stay themselves, so a key can find them
*as themselves* rather than anywhere:

| Key | Also finds in a label |
| --- | --- |
| `a` | أ إ آ ٱ (folded into ا), ء ؤ ئ (the hamza carriers) and ى |
| `t`, `h` | ة (`jmlt`, `jmlh` → جملة) |
| `w` | ؤ |
| `y` | ئ and ى (`hdy` → هدى) |

The tiers are the registry search's ladder, best first. A reading with few letters has little
evidence, so it is held to the stricter tiers:

| Tier | The reading matches … | Needs |
| --- | --- | --- |
| exact | the whole label | any length (`hw` is هو) |
| prefix | the start of the label | 3 letters |
| word | the start of a later word | 3 letters |
| substring | inside a word (one typed word never spans the space of a label; several may) | 4 letters |
| close | the consonants in order, from the start, with ا و ي and hamza carriers free between them | 3 consonants |

**A final `a`.** A query with a word-final `a` is read twice: with the `a` written (so nothing that
matched before stops matching), and with it left out. The second reading may claim an *exact* match
freely (`huwa` is هو), but a prefix, word or substring only if it earns the floor *without* counting
the `a`, because an optional letter is no evidence: `ila` read as ا ل is two letters, and must not
open المحل the way `al` must not. (My first version counted the `a`, and `ila`, `ela`, `maka`
suddenly matched every label opening with the article. The two-reading form is the fix.)

**Close** is how consonant skeletons work. `mf3l` finds مفعول (the و is free), `kataba` كتب,
`mubtada` مبتدأ, `bayt` بيت. Vowel letters are also free inside a split digraph (`dh` in أداة) and
between a doubled consonant whose vowels were left out (`ll` in الأول). A digraph counts as one
consonant, so `7kh` is two, under the floor.

### Why the floors

Measured, not guessed. The registry's own 240 distinct English gloss words, run through the reading
with a first guess of floors (two letters to open a label, three to match anywhere), gave Arabic hits
for 21 of the 138 that can be read at all. `al` read as ال and matched 73 terms, `as` and `is` read
as اس and matched 41, and `hal` and `time` landed across the join of two words. With the floors
above, 8 words hit, and all eight are Arabic words written in Latin letters (`amma`, `badal`,
`kada`, `kana`, `khabar`, `lam`, `mubtada`, `tamyiz`). The floors are `PREFIX_FROM`, `ANYWHERE_FROM` and
`CLOSE_FROM` in `latin.ts`.

## 4. Merging with the existing search

Two channels, never crossed: the Latin spelling meets only Latin labels (the id's slug, English
glosses) as before; the reading meets only Arabic labels (`ar` and the alternative labels).
So an English gloss cannot be hit by an accidental Arabic reading, nor Arabic by an accidental
English match. A term's tier is the best over all its labels. At one tier:

1. a hit by the Latin spelling comes before a hit by the reading alone (`via` in `rankTerms`).
   Arabic labels are shorter (no vowels), so length alone would put them first: `mak` would put
   مؤكد before the transliteration `makhsus`;
2. then the tighter match (the shorter label), then the caller's order (fit, then use), as before.

Checked against the original `rankTerms` on 7,862 generated queries (every id, gloss, Arabic label,
word and prefix of each) over five lists: **no old hit lost**; the top result changed in 42 of
39,310 runs (0.11%), every one a query where the reading reaches a strictly better tier than the
spelling did (`lam` → لام الأمر, `ism al` → اسم الإشارة, `amma` → حرف تفصيل (أما), `ishara` →
إشارة). Every query the e2e specs type finds the same top results as before; `jumla` also lists a
few more terms at its tail.

## 5. The search boxes

| Box | Where | How it matches |
| --- | --- | --- |
| Role menu (the role step) | `editor/label/RoleStep.tsx` | `searchTerms(roles)`, then fit, then use |
| Construction menu (a group's) | `editor/label/GroupPopover.tsx` | `searchTerms(constructions)` |
| Relation menu | `editor/label/RelationPopover.tsx` | `searchTerms(relations)` |
| Preset menu | `editor/label/PresetPopover.tsx` | `searchTerms(presets)` |
| Implicit word menu | `editor/ImplicitPopover.tsx` | `searchTerms` over the pronouns (Arabic only: `hw`, `huwa`, `anta`, `nHn`) |
| Other kinds… (ṣarf pass) | `editor/sarf/SarfPassCard.tsx` | `searchTerms(word classes)` |
| Grammar map search and its "Can …?" field | `grammar/GraphSearch.tsx`, `search.ts` | `searchGraph` (`rankTerms` over `graphTerms()`) |
| My terms | `terms/TermsPage.tsx`, `terms/filter.ts` | `searchTerms` over Arabic, English, id; keeps the list's order |
| Vocab banks | `vocab/VocabPage.tsx`, `vocab/filter.ts` | the old substring, or the reading against the Arabic forms and the root, never the English |
| Contents filter | `library/ContentsPanel.tsx`, `library/chapterFilter.ts` | the old matching, or the reading against the Arabic title |

The first six get the reading with no change to their matching: each already makes the one call.
The Grammar map's matching is the same call too; its field gained the digit rule, the hint gap and
the miss message. Vocab, Contents and My terms had their matching inline; each moved into a small
pure function (`entryMatches`, `chapterMatches`, `matchingTerms`) so it can be tested.

What the screen does with it:

- **A miss says how the query was read**: "No relation matches “taalq”. Read as تالق." (menus: a
  line under the existing message, in `ui/SearchMenu.tsx`; Grammar map, Vocab, Terms, Contents: the
  end of the existing message, `ui/readAs.ts`). Only when it reads as three letters or more, so
  English such as `noun` (نن) says nothing. No new element otherwise.
- **No box highlights matched text**, so there is nothing to keep right.
- **The fields turn off autocapitalize and autocorrect.** The scheme tells `d` from `D`, and a phone
  would capitalise the first letter.
- **3 and 7 type.** See the decision below.

## 6. Not covered, and why

- **Data-entry fields** (the vocab forms, the Inspector's fields, root letters, the custom-term
  form). They store what is typed; reading Latin as Arabic there would be an input method, not a
  search.
- **The Implicit word's own text.** The field both filters the pronouns and *is* the implied word's
  text (`كائن` then Enter adds it). The pronouns are found by Latin letters; the text of an added
  word stays as typed. Converting it would store something the learner did not type.
- **"Add it to my terms"** (the role menu's empty state) prefills the typed query as the new term's
  Arabic label, as before, so a Latin query stays Latin there.
- **Server-side search: there is none.** `apps/api` has no query parameter, `LIKE` or filter on any
  route; the lists are sent whole and filtered in the browser.
- **Scholarly transliteration** (ḥ ṣ ʿ ā …) is outside the scheme. It keeps going through the
  Latin search's existing fold (accents dropped), as before.
- **Placeholders** ("Arabic, English or id" …) are unchanged; a What's new entry announces the
  feature (added at merge).
- **Families and case names** are still not searched (docs/decisions.md, "Grammar map search").
- **`a` at the end of a word is not ة** (`jumla`, `madrasa`): the scheme has no such key. `jumla`
  finds what opens with جمل (the `a` left out), `madrasa` (with `a`s inside) is found by the close
  tier, and `jmlh` or `jmlt` find جملة itself.

## 7. Decisions

Choices made on the way; the first was confirmed by the user (2026-12-17).

1. **3 and 7 type once a query has begun; in an empty field every digit still picks.** The menus
   pick options by digit (1–9, never typed: HANDOFF-labelling-flow.md §3c and decisions.md; an e2e
   test types `fa` then presses `1`), but 3 and 7 are the scheme's ع and ح, and `fa3l` is the
   brief's own example. So only those two digits change, only after the first character
   (`ui/schemeDigits.ts`, shared by `SearchMenu` and the Grammar map's own fields); their hints go
   while a query is typed, keeping their place. **A query therefore cannot open with 3 or 7** (it picks option 3 or 7): `e` and `H`
   are the same letters and open one (`Hrf` for حرف). Keyed on the character, not the key's code,
   so on an Arabic layout the 3 key (٣) keeps picking. Alternatives, if this is wrong: let a digit
   with no option beside it type (inconsistent between a short list and a long one); or pick by
   digit only with a modifier (changes every labelling flow).
2. **Case is strict**, except in the close tier, where a lowercase `d z s t h` also finds ض ظ ص ط ح
   (2026-12-17: `mawsoof` found nothing). `D` is never `د`. A capital first letter on a phone is the reason to switch
   autocapitalize off, not to blur the pairs.
3. **The reading's tiers depend on its length** (section 3), measured.
4. **A Latin-spelling hit ranks before a reading-only hit at the same tier** (section 4).
5. **The reading is shown only on a miss, only from three letters.** Showing it beside results
   would be new chrome.
6. **A word-final `a` is read both ways** (section 3): left out it may be a whole label, but it is no
   evidence for the floors. *Changed (2026-12-17)*: left out, it may also be a ة (`sifa` → صفة,
   `jumla` → جملة): everyday transliteration writes the feminine ending as `a`, and the role صفة
   (id `role/naat`) had no other Latin route. A whole label read so is exact; and a reading too
   short for the close tier may still meet a whole label through its emphatic letters (`sifa`). Why: `huwa`, `hiya`, `anta` are how a learner says the implicit
   pronouns, which have no Latin label to find them by.
7. **Matching is an automaton, not a regular expression.** A regex with a vowel gap between letters
   backtracked for minutes on a crafted query (alternating `w` and `y` against a long run of و/ي,
   within the length caps). The automaton is O(letters × label) and returns in about a
   millisecond. A test keeps that property.

## 8. Checked how

- `packages/core/test/latin.test.ts`: every row of the table (transcribed from the reference, not
  derived from the code), digraphs and their ambiguity, case, hamza/ة/ى folding, vowels, tiers and
  floors, mixed and odd input, the crafted-input guard.
- `packages/core/test/latin-search.test.ts`: every list a box searches, and the merge rules.
- `packages/core/test/latin-roundtrip.test.ts`: property tests over every label of the real
  registry (272 with alternatives): typed back in the scheme's keys (one key per letter; and
  `th kh dh gh sh`, `e`, `H`, `t` for ة, `a` for ى) each is found *exactly*; from its consonants
  alone, whenever there are three; and from the third letter on, as it is typed (2,217 of 2,217
  prefixes). It also checks every term is still found by its own id and every English gloss still
  finds its term. It needs no particular label, so it survives a rewrite of the labels.
- Web: `SearchMenu` (digits, hints, the reading on a miss, attributes), the Grammar map's field
  (rendered), the role menu's ranking, and the Vocab, Contents and Terms filters.
- Every test above was mutation-checked: the code was broken in the way the test is for (22 ways in
  the helper, 3 in `rankTerms`, 19 in the web code) and each break failed a test. One break slipped
  through at first (tashkeel not stripped from labels changed no result a test looked at), which
  added a test.
- A real browser (Playwright, the Grammar map: the one page that needs no API): 22 checks, among
  them real Shift+4 and Shift+8 typing `$` and `*`, `fa3l` reaching the field, and `Hrf`. It also
  confirmed the limit in decision 1 (`7rf` in an empty field shows `rf`).
- Speed: under half a millisecond per keystroke over the Grammar map's 236 terms (0.08 ms before),
  4–10 ms for a vocab bank of 10,000 Arabic fields, 1 ms for the crafted input.
- Not run: the API tests and the e2e suite, which need Postgres.

## 9. Changing it

The scheme is the `SCHEME` table in `latin.ts` (and `DIGRAPH`); the same table, transcribed, heads
`latin.test.ts`, so a change fails there first. `LATIN_DIGITS`, which `ui/schemeDigits.ts` reads, is
derived from the table, so a new digit key needs no change in the web app. A new search box that matches terms calls `searchTerms`; one that
matches other text calls `latinQuery(query)?.match(text)` (or `.some(texts)`) beside its own
matching, as `vocab/filter.ts` does.
