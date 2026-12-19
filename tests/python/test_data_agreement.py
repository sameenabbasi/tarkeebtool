"""Agreement between the AI reading, transcription and Qari output."""

import io
import json
import runpy
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

from data.ai.scripts import agreement


class AgreementTests(unittest.TestCase):
    def test_words_drop_quotations_but_preserve_marks_and_punctuation_only_in_full(self):
        text = "  قَـالَ\n﴿نور﴾ زيد  ، ﴿حق﴾  أَين  ؟ "
        self.assertEqual(agreement.words(text, "full"), ["قَالَ", "زيد،", "أَين؟"])
        self.assertEqual(agreement.words(text, "letters"), ["قال", "زيد", "أين"])

    def test_counts_use_each_readings_length_and_dissent_has_two_words_of_context(self):
        result = agreement.compare(
            ["قال", "زيد", "في", "هذا", "البيت"],
            ["قال", "زيد", "من", "ذلك", "البيت", "اليوم"],
            ["قال", "عمرو", "في", "ذلك", "البيت"],
        )
        self.assertEqual(result["words"], 5)
        self.assertEqual(result["AI vs transcription"], 0.6)
        self.assertEqual(result["AI vs Qari"], 0.6)
        self.assertEqual(result["transcription vs Qari"], 0.5)
        self.assertEqual(
            result["counts"],
            {
                "all three": 2,
                "AI = transcription only": 1,
                "AI = Qari only": 1,
                "AI alone": 1,
            },
        )
        self.assertEqual(
            result["transcription and Qari agree, AI differs"], ["زيد من ذلك البيت اليوم"]
        )
        self.assertEqual(
            result["AI and Qari agree, transcription differs"], ["قال زيد في هذا البيت"]
        )

    def test_cli_orders_pages_ignores_qari_headers_and_optionally_saves_markdown(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ai, qari = root / "ai", root / "qari"
            ai.mkdir()
            qari.mkdir()
            (ai / "page-02.txt").write_text("زيد .")
            (ai / "page-01.txt").write_text("قَالَ")
            (qari / "page-01.txt").write_text("<p>قال</p>\n ١ ")
            (qari / "page-02.txt").write_text("<div>زيد.</div>\n2")
            self.assertEqual(agreement.qari_text(qari), "قال\nزيد.")
            book = root / "book.json"
            book.write_text(json.dumps({"sentences": [{"text": "قَالَ"}, {"text": "زيد."}]}))
            report = root / "report.md"
            argv = [agreement.__file__, str(ai), str(book), str(qari)]
            stdout = io.StringIO()
            with patch.object(sys, "argv", argv), redirect_stdout(stdout):
                agreement.main()
            full, letters = stdout.getvalue().split("## letters")
            self.assertIn("## full", full)
            self.assertIn("transcription on 100.0%, with Qari on 50.0%", full)
            self.assertIn("- all three: 2", letters)
            self.assertFalse(report.exists())
            saved = io.StringIO()
            with patch.object(sys, "argv", [*argv, str(report)]), redirect_stdout(saved):
                runpy.run_path(agreement.__file__, run_name="__main__")
            self.assertEqual(saved.getvalue(), stdout.getvalue())
            self.assertEqual(report.read_text() + "\n", saved.getvalue())
