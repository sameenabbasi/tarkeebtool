"""Word-level disagreements between the ground truth and one OCR system (from scores.json),
for adjudication against the page images. Prose sentences only.

Usage: python worddiff.py SCORES_JSON SYSTEM > diffs.tsv
Columns: position, printed page, gt words, ocr words (one row per differing word run).
"""

import difflib
import json
import sys

with open(sys.argv[1], encoding="utf-8") as scores:
    rows = json.load(scores)[sys.argv[2]]["rows"]
for r in rows:
    if r["quran"] or r["exact_full"]:
        continue
    g, o = r["gt"].split(), r["ocr"].split()
    sm = difflib.SequenceMatcher(a=g, b=o, autojunk=False)
    page = r["reference"].split("p. ")[1].split(",")[0]
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag != "equal":
            print(f"{r['position']}\t{page}\t{' '.join(g[i1:i2])}\t{' '.join(o[j1:j2])}")
