# Latin-keyboard search: report

Branch `latin-search` (from `sarf-implmentation` at 83ae099), 12 commits, HEAD `431b4b6`, nothing
pushed. The design, the scheme, the rules and the boxes are in `docs/latin-search.md`.

**What it does.** Typing Latin letters in any search box also finds Arabic: `fa3l` → فاعل, `mbtda` →
مبتدأ, `mDaf ilyh` → مضاف إليه, `mf3l` → مفعول, `kitab` → كتاب, `huwa` → هو. The query is still matched as
it always was (Arabic, English glosses, transliterations); typed in Latin it is *also read as Arabic*
by your key map and matched against Arabic text. One pure helper in core, `text/latin.ts`, holds the
table; every box reaches it through the one search.

## Needs your decision

**1. A query cannot open with `3` or `7` in a menu.** The menus pick options by digit (1–9, "never
typed", labelling handoff §3c; e2e test 11 types `fa` and presses `1`), but `3` and `7` are your ع and
ح, and `fa3l` is your own example. I made **only 3 and 7 type, only once a query has begun**; in an
empty field every digit still picks, and every other digit still picks after typing. So `fa3l` and
`a7` work, but `7rf` typed into an empty field picks option 7 (in the Grammar map's field the 7 is
swallowed and you see `rf`; I confirmed this in a real browser). `Hrf` and `e`/`E` are the same
letters and open a query. This is the most conservative change that makes `fa3l` typeable. Options if
you disagree: let a digit with no option beside it type (inconsistent between a short and a long
list), pick by digit only with a modifier (changes every labelling flow), or a short type-ahead delay
(breaks the fast digit paths the e2e specs rely on).

**2. Two places where a Latin query still ends up as Latin text** (left alone, conservative): the
Implicit word menu (the field both filters the pronouns and *is* the implied word's text: `hw`, `huwa`,
`anta` find the pronouns, but a word added from typed text is stored as typed), and "Add it to my
terms" (it prefills the typed query as the new term's Arabic label). Converting either stores something
the learner did not type.

## Files changed (29, +2,628 −51)

- **core**: `text/latin.ts` (new, 438 lines: the scheme and the matcher), `index.ts` (+1 export),
  `registry/index.ts` (**24 lines added and 3 one-line edits, all inside `rankTerms` plus one import**:
  the `hits` element type, its `push` and the sort comparator each gain `via`; no registry data, types
  or other function touched; my commit message for it calls it "additive", which is not quite true).
  Tests: `latin.test.ts`, `latin-search.test.ts`, `latin-roundtrip.test.ts`.
- **web**: `ui/SearchMenu.tsx` + `.module.css` (digit rule, hint gap, "Read as", attributes),
  `ui/schemeDigits.ts`, `ui/readAs.ts` (new), `grammar/GraphSearch.tsx` + `search.ts`,
  `editor/keymap.ts` (key-sheet wording), and the three inline filters moved into pure functions:
  `vocab/filter.ts`, `library/chapterFilter.ts`, `terms/filter.ts` (their pages call them). Tests for
  each, a rendered `GraphSearch.test.tsx`, role-menu tests, and `e2e/latin-search.spec.ts`.
- **docs**: `docs/latin-search.md` (committed), this report (uncommitted).
- Not touched: registry YAML, `registry.json`, term labels, `packages/core/bench/`, `devenv.nix`,
  `flake.nix`, `.envrc`, any other worktree, `decisions.md`, What's new.

## Search boxes

**Covered (10).** Role menu, construction menu, relation menu, preset menu, implicit-word menu,
Other kinds… (all `SearchMenu`, matching through `searchTerms`); the Grammar map search and its
"Can …?" field (`searchGraph`); My terms; the Vocab banks; the Contents filter.

**Found, not covered.** Data-entry fields (vocab forms, Inspector fields, root letters, the
custom-term form): they store what is typed, so reading Latin as Arabic there is an input method, not a
search. The two cases under decision 2. Scholarly transliteration (ḥ ṣ ʿ) is outside the scheme and keeps
the Latin search's existing fold. Checked and *not* searches: `goTo` (a navigation animation) and
`nav.ts` (keyboard jump hints). **Server side: none.** `apps/api` has no query parameter, `LIKE` or
filter on any route; the lists are sent whole.
**No box highlights matched text**, so nothing to keep right; instead a miss says how a Latin query was
read ("Read as مبتدا."), one line in the existing empty message, only from three letters.

## Decisions on ambiguous points

- **Merging.** Two channels, never crossed: the spelling meets Latin labels, the reading meets Arabic and
  alternative labels, so neither makes the other's accidents. Same five-tier ladder, best tier wins; at one
  tier a Latin-spelling hit comes first (Arabic labels are shorter, and length alone put `مؤكد` before
  the transliteration `makhsus` for `mak`).
- **A short reading is held to stricter tiers** (whole label from 1 letter, prefix/word from 3, inside a
  word from 4, close from 3 consonants). Measured: the registry's 240 English gloss words gave 21
  accidental-looking Arabic hits at my first floors (`al` → ال matched 73 terms); at the final floors 8,
  all genuine Arabic words in Latin letters (`lam`, `khabar`, `amma`, `kana`, `kada` …).
- **Digraphs.** `th kh dh gh sh` are tried as one letter and as two (ت+ه…). `Sh`/`SH` still count (phone,
  caps lock); `sH` never does. Case is strict (`d` ≠ `D`).
- **Forgiving label matching.** `a` finds أ إ آ ٱ ء ؤ ئ ى; `t`/`h` find ة; `w` ؤ; `y` ئ ى; tashkeel, tatweel
  and shadda ignored. `i`/`o`/`u` open a word as a hamza-alif, else are an unwritten vowel, a long و/ي, or
  its hamza (`nur` → نور/نر, `naib` → نائب). **A word-final `a` may be left out** (`huwa`, `hiya`, `anta`),
  read both ways, and as no evidence for the floors. Consonant skeletons work as a "close" tier (`mf3l`,
  `kataba`).
- **Autocapitalize/autocorrect off** on every search field I touched (a phone capitalises the first letter,
  which would turn `d` into `D`). Not testable here; see below.

## What validation found (things I had wrong, caught before they shipped)

- **A regex hung.** My first matcher used regular expressions; a crafted query (alternating `w`/`y` against
  a long run of و/ي) ran past 5 minutes despite my length caps. Replaced by an automaton (about 1 ms);
  a test keeps it.
- **A differential run of the old and new `rankTerms`** (7,862 generated queries × 5 lists, 39,310 runs):
  no old hit lost, top result changed in 42 (0.11%), each where the reading reaches a strictly better
  tier. It first exposed a letter merged *across the space* between two words (`ism sh` matched
  اسم مشتق) and the length bias above, both fixed.
- **A round-trip property over every real label** (272 with alternatives: type it back in the scheme's
  keys, it must be found exactly) found what hand-picked queries had not: 22 labels failed, all a
  hamza carrier beside its alif (نائب, جزاء, نداء), because `aa` collapsed to one letter. Fixed. Now all 272
  round-trip in both key variants, consonants alone find the term whenever there are three, and from the
  third letter on the term is already in the list (2,217 of 2,217 prefixes).
- **I made the same accident mistake twice.** Making a final `a` optional, I first counted it toward the
  floors, and `ila`, `ela`, `maka` matched every label opening with «ال». The measurement showed it; the
  fix (two readings; the optional one is no evidence) is in, and a test and a mutation keep it.
- **Not a bug, noted.** Playwright's `keyboard.type('$')` sends a plain `4` with `shiftKey=false`, which looked
  like `$` being swallowed; a real Shift+4 is fine. My spec presses `Shift+Digit4`.
- **Mutation testing**: 44 deliberate breaks of the code (22 in the helper, 3 in `rankTerms`, 19 in the
  web code), each failed a test. One slipped through at first (tashkeel not stripped from labels), which
  added a test.
- Speed: under half a millisecond per keystroke over the 236 Grammar-map terms (0.08 ms before); 4–10 ms for
  a 10,000-field vocab bank.

## Commands run (from this worktree)

| Command | Result |
| --- | --- |
| `npm run lint` | pass (454 files) |
| `npm run build` | pass |
| `npm run typecheck` | pass |
| `npm run test -w @tarkeeb/core` | pass, 26 files, **915** tests (713 before) |
| `npm run test -w @tarkeeb/web` | pass, 33 files, **407** tests (337 before) |
| `npm run test -w @tarkeeb/db` | pass, 17 |
| `pg_isready -h 127.0.0.1 -p 5433` (start, middle, end) | no response, exit 2 |
| `npm test` (root) | core, db, web pass; **api fails in its global setup** (`db:migrate`, no Postgres) |
| real Chromium, Grammar map, via the `webapp-testing` helper | 22/22 checks (rerun after the last change) |
| `e2e/latin-search.spec.ts` with a temporary Vite-only Playwright config | 7/7 (rerun after the last change) |

## Not run / unverified

- **API tests and the repo's e2e suite**: they need Postgres. My new e2e spec passes only under a
  temporary config that starts Vite alone (the real config logs in through the database); it has not been
  run under the repo's own.
- **The editor's menus in a real browser** (role, construction, relation, preset, implicit, Other kinds): the
  editor needs an account. They share `SearchMenu`, covered by jsdom tests, and the digit rule is verified
  in Chromium on the Grammar map; I did not see them rendered.
- **Phones**: the `autocapitalize="none"` and `autocorrect="off"` attributes are set and tested, but I
  could not confirm an iOS or Android keyboard honours them.
- `npm run bench` (search is not in its hot paths; I added no benchmark and did not touch the harness).
- I printed `.env` early on (to read the worktree's database settings), which showed an `OR_API_KEY` in
  this session's output. Nothing was committed or sent anywhere; rotate it if the transcript travels.

## Merge notes

- **Registry area**: only `rankTerms` and one import (above). If the other branch rewrites labels, the
  round-trip test needs no change; `latin-search.test.ts`, `grammar/search.test.ts`, `roleMenu.test.ts`,
  `GraphSearch.test.tsx` and the e2e spec name concrete ids and labels (فاعل, مبتدأ, `role/fail`, the
  pronouns, two presets) and may need a touch.
- **Docs that now have an exception**: `docs/HANDOFF-labelling-flow.md` §3c and `docs/decisions.md` ("Search
  first") say digits are "never typed". `CLAUDE.md` "Where things live" could mention `core/src/text/latin.ts`.

## Possible follow-ups (not done)

- Show the reading beside *results* too (new chrome, so left out); an in-app hint of the scheme.
- Prefill "Add it to my terms" with the reading when a Latin query has one.
- `a` before a final ة is the scheme's gap: `jumla` finds what opens with جمل, not جملة itself.
- E2E for the editor's menus once Postgres is available (the same digit rule, in `SearchMenu`).

## Proposed What's new entry (`apps/web/src/whats-new/deploys.ts`, top of `DEPLOYS`; set id and date at merge)

```ts
{
  id: '2026-12-DD',
  date: '2026-12-DD',
  title: 'Search with a Latin keyboard',
  changes: [
    {
      kind: 'added',
      text: 'Every search box now finds Arabic from Latin letters, so you need no Arabic keyboard: fa3l finds فاعل, mbtda مبتدأ, mDaf ilyh مضاف إليه, jmlh جملة. Type the letters of the word, key by key: 3 is ع, 7 is ح, th kh dh gh sh are ث خ ذ غ ش, and five pairs depend on case (d د, D ض · z ز, Z ظ · s س, S ص · t ت, T ط · h ه, H ح). Leave the vowels out (mf3l finds مفعول) or write them as you say them (kitab, nur, huwa).',
    },
    {
      kind: 'improved',
      text: 'It works in every menu that has a search field, the Grammar map, My terms, the Vocab banks and the Contents filter. When nothing matches, the box shows how it read what you typed: “Read as مبتدا.”',
    },
    {
      kind: 'improved',
      text: 'In the menus, 3 and 7 now type once you have started a search; an empty field still picks by number, so begin a search with e or H for those two letters.',
    },
  ],
},
```

## Proposed `docs/decisions.md` lines (a new section, "Latin-keyboard search")

- **A query typed in Latin letters is also read as Arabic** (user's ejtaal-style key map) and matched
  against Arabic and alternative labels, beside the query's own spelling, which still meets only Latin labels.
  One helper, `packages/core/src/text/latin.ts`; spec `docs/latin-search.md`. Why: a learner without an
  Arabic keyboard must find Arabic terms and words.
- **3 and 7 type once a query has begun; an empty field's digits still pick** (changes "1–9 are never
  typed", labelling handoff §3c). Why: they are the scheme's ع and ح and `fa3l` could not be typed.
  Consequence: a query cannot open with 3 or 7 (use e or H).
- **A reading has to earn its tier**: it matches a whole label from 1 letter, a start from 3, inside a word
  from 4, and by consonants from 3; one typed word never spans the space of a label. Why: measured on the
  registry's own English glosses, `al` read as ال matched 73 terms.
- **A word-final `a` is read both ways** (written, or left out) and, left out, is no evidence for the tiers.
  Why: `huwa`, `hiya`, `anta` are how the implicit pronouns are said; counting the optional `a` let `ila`
  match every «ال…» label.
- **At one tier a hit by the Latin spelling ranks before one by the reading alone.** Why: Arabic labels are
  shorter, so length alone put them first.
- **Case is strict** (`d` ≠ `D`, five pairs), and the search fields turn off autocapitalize and autocorrect.
  Why: the key map tells them apart; a phone capitalises the first letter.
- **Matching is an automaton, not a regular expression.** Why: a regex with vowel gaps between letters hung
  for minutes on a crafted query.
- **Not converted**: data-entry fields, the implied word's own text, and the "Add it to my terms" prefill
  stay as typed. Why: they store text, and Latin→Arabic there is an input method, not a search.
