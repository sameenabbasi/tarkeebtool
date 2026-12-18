"""Page and sentence scoring, adjudication, and prose-only word differences."""

import io
import json
import runpy
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

from data.ocr.scripts import score


class AlignmentTests(unittest.TestCase):
    def test_clean_page_preserves_inline_word_boundaries_and_drops_number_lines(self):
        raw = "## **با<b>ب</b>**<br/> ١٢ <div>\u200fقـال  3</div>\n42\nا\u0654ين؟"
        self.assertEqual(score.clean_page(raw), "باب قال 3 أين؟")
        self.assertEqual(score.letters(score.clean_page(raw)), "باب قال أين")

    def test_map_keeps_original_indices_and_location_expands_to_whole_words(self):
        self.assertEqual(
            score.letters_with_map("  قَال،  زيد!"), ("قال زيد", [2, 4, 5, 6, 9, 10, 11])
        )
        self.assertEqual(score.locate("كتاب", "قبل والكتابُ، بعد"), "والكتابُ،")
        self.assertEqual(score.locate("كتاب", "١٢"), "")

    def test_marks_ignore_orphans_and_count_each_mark_once_per_letter(self):
        fatha, shadda = "\u064e", "\u0651"
        text = f"{fatha} ب{shadda}{fatha}{fatha} ت"
        self.assertEqual(
            score.marks_by_letter(text),
            [
                ("ب", frozenset({fatha, shadda})),
                ("ت", frozenset()),
            ],
        )


class ScoringTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.pages = self.root / "ocr"
        self.pages.mkdir()

    def test_cross_page_sentence_groups_pages_and_splits_prose_from_quotations(self):
        (self.pages / "page-01.txt").write_text("قَال")
        (self.pages / "page-02.txt").write_text("زيد نور")
        result = score.score_system(
            self.pages,
            [
                {"position": 1, "reference": "p. 3–4", "text": "قَالَ زيد"},
                {"position": 2, "reference": "p. 4", "text": "﴿نور﴾"},
            ],
        )
        # One missing vowel and two missing quotation delimiters in 15 characters.
        self.assertEqual(
            result["page_level"],
            {
                "full": {"cer": 0.2, "wer": 0.6667},
                "letters": {"cer": 0, "wer": 0},
            },
        )
        prose, quote = result["rows"]
        self.assertEqual(prose["ocr"], "قَال زيد")
        self.assertEqual(prose["cer_full"], (1, 9))
        self.assertEqual(prose["wer_full"], (1, 2))
        self.assertEqual(prose["harakat"], {"gt": 2, "ocr": 1, "match": 1})
        self.assertEqual(result["prose"]["harakat_recall"], 0.5)
        self.assertEqual(result["prose"]["harakat_precision"], 1)
        self.assertEqual(result["prose"]["edits_total"], 1)
        self.assertEqual(quote["ocr"], "نور")
        self.assertNotIn("harakat", quote)  # punctuation differs despite identical letters
        self.assertEqual(result["quran"]["exact_letters"], 1)
        self.assertEqual(result["quran"]["exact_full"], 0)
        self.assertEqual(result["quran"]["edits_total"], 2)

    def test_missing_page_counts_as_deletions_but_empty_category_has_no_rates(self):
        result = score.score_system(
            self.pages,
            [
                {"position": 1, "reference": "p. 5", "text": "هذا كتاب"},
            ],
        )
        self.assertEqual(result["rows"][0]["ocr"], "")
        self.assertNotIn("harakat", result["rows"][0])
        self.assertEqual(result["prose"]["edits_per_sentence_median"], 8)
        self.assertEqual(result["prose"]["sentences_over_5_edits"], 1)
        self.assertEqual(result["prose"]["wer_letters"], 1)
        self.assertEqual(result["quran"]["sentences"], 0)
        for key in (
            "cer_full",
            "wer_letters",
            "harakat_precision",
            "harakat_recall",
            "edits_per_sentence_median",
        ):
            self.assertIsNone(result["quran"][key])

    def test_corrections_reject_ambiguous_and_missing_sources(self):
        fixes = self.root / "fixes.json"
        fixes.write_text(json.dumps({"corrections": [{"position": 1, "from": "قال", "to": "كتب"}]}))
        for text in ("قال قال", "ذهب"):
            with self.subTest(text=text), self.assertRaises(AssertionError):
                score.apply_corrections([{"position": 1, "text": text}], fixes)

    def test_cli_scores_multiple_systems_against_original_and_corrected_book(self):
        (self.pages / "page-01.txt").write_text("كتب زيد")
        other = self.root / "other"
        other.mkdir()
        (other / "page-01.txt").write_text("قال زيد")
        book = self.root / "book.json"
        sentence = {"position": 1, "reference": "p. 3", "text": "قال زيد"}
        book.write_text(json.dumps({"sentences": [sentence]}))
        fixes = self.root / "fixes.json"
        corrections = [
            {"position": 1, "from": "قال", "to": "كتب"},
            {"position": 1, "from": "عمرو", "to": "زيد"},  # already applied
        ]
        fixes.write_text(json.dumps({"corrections": corrections}))
        out = self.root / "scores.json"
        args = [str(book), str(out), str(self.pages), str(other)]
        for options, best in [([], "other"), (["--corrections", str(fixes)], "ocr")]:
            stdout = io.StringIO()
            with (
                self.subTest(best=best),
                patch.object(sys, "argv", [score.__file__, *options, *args]),
                redirect_stdout(stdout),
            ):
                runpy.run_path(score.__file__, run_name="__main__")
                results = json.loads(out.read_text())
                self.assertEqual(set(results), {"ocr", "other"})
                for name, result in results.items():
                    self.assertIn(f"== {name}\n", stdout.getvalue())
                    self.assertEqual(result["prose"]["exact_full"], int(name == best))

    def test_worddiff_prints_only_changed_prose_runs_for_the_selected_system(self):
        rows = [
            {"quran": True, "exact_full": False},
            {"quran": False, "exact_full": True},
            {
                "quran": False,
                "exact_full": False,
                "position": 3,
                "reference": "p. 4–5, line 1",
                "gt": "قال زيد في البيت",
                "ocr": "كتب عمرو في البيت اليوم",
            },
        ]
        scores = self.root / "scores.json"
        scores.write_text(json.dumps({"empty": {"rows": []}, "ocr": {"rows": rows}}))
        script = str(Path(score.__file__).with_name("worddiff.py"))
        stdout = io.StringIO()
        with patch.object(sys, "argv", [script, str(scores), "ocr"]), redirect_stdout(stdout):
            runpy.run_path(script, run_name="__main__")
        self.assertEqual(stdout.getvalue(), "3\t4–5\tقال زيد\tكتب عمرو\n3\t4–5\t\tاليوم\n")
