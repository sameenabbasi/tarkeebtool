# Cited lines from the books

Each `*.json` here pairs an analysis with a few lines quoted from a published tarkeeb or iʿrāb,
so the tests can show that the generated text says what the book says (spec §17.3, §18).

- `source`: the work (a `src/…` ID from the registry's `meta.yaml`) and the page.
- `example`, `reading`: the spec example the lines are checked against, and the index of the
  reading to project. `same_sentence: false` means the book's sentence is another one with the
  same structure (`note` says which).
- `patch`: attributes recorded on a word of the example before it is projected (a sign marked
  as estimated, a jazm), for formulas that no spec example records. `word` counts the written
  words in reading order from 0; `word_text` names one by its text.
- `narrative`, `irab`: lines quoted exactly as printed. Each must be matched by one line of the
  generated text: the Arabic words of the cited line, in order, must all appear in that line
  (diacritics, hamza forms, punctuation, quoted words and the English are set aside, because the
  book varies its own English frame: "and", "along with its", "joins", "becomes").
- `gaps`: quoted lines the generator does not say yet, each with the reason. A gap is closed by
  moving its line into `narrative` or `irab`.

Whole sentences are built in `../solving-tarkeeb/` (thirty from *Solving Tarkeeb* chapter one, the
same matcher, `../cite.ts`; their gaps are in `../solving-tarkeeb/GAPS.md`).

`glosses.json` lists the English gloss used for each term beside the book's and the ARAB1
course's, with the reason where they differ.

**Copyright.** The books are in copyright. Quote a few lines per item, exactly and with the page;
never a whole analysis. Complete worked items may be kept in `../corpus-private/` (same format,
read by the same test when present, never committed).

Quotations were read from page images of the scans in `research/`; if one disagrees with the
printed page, the page wins: correct the quotation, never the test's normaliser.
