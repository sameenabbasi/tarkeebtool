"""Qari runner: real page images and output files, offline model and device doubles."""

import io
import json
import os
import runpy
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from PIL import Image

SCRIPT = Path(__file__).resolve().parents[2] / "data/ocr/scripts/qari.py"


class TokenRow:
    """A single-row tensor that supports slicing off a prompt."""

    def __init__(self, tokens):
        self.tokens = tokens
        self.shape = (1, len(tokens))

    def __getitem__(self, indices):
        _, columns = indices
        return TokenRow(self.tokens[columns])


class Batch(dict):
    """The runner passes a batch as **kwargs and reads its prompt length by attribute."""

    @property
    def input_ids(self):
        return self["input_ids"]


class QariTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.pages = Path(tmp.name) / "pages"
        self.pages.mkdir()
        self.out = Path(tmp.name) / "out"
        Image.new("L", (8, 6)).save(self.pages / "scan-1.png")

        self.torch = MagicMock(__version__="torch-test")
        self.torch.get_num_threads.return_value = 2
        self.transformers = MagicMock(__version__="transformers-test")
        self.peft = MagicMock()
        self.load = self.transformers.Qwen2VLForConditionalGeneration.from_pretrained
        self.base = self.load.return_value
        self.base.to.return_value = self.base
        self.processor = self.transformers.AutoProcessor.from_pretrained.return_value
        self.processor.apply_chat_template.return_value = "image prompt"
        self.ids = TokenRow(["prompt"] * 7)
        self.processor.return_value.to.return_value = Batch(input_ids=self.ids)
        self.processor.batch_decode.side_effect = lambda row, **kwargs: ["".join(row.tokens)]

    def run_ocr(self, model, *options, cuda=False):
        self.torch.cuda.is_available.return_value = cuda
        modules = {"torch": self.torch, "transformers": self.transformers, "peft": self.peft}
        argv = [str(SCRIPT), "base", str(self.pages), str(self.out), *options]
        model.generate.return_value = TokenRow(self.ids.tokens + ["قَا", "لَ", " ", "زيد"])
        stdout, stderr = io.StringIO(), io.StringIO()
        with (
            patch.dict(sys.modules, modules),
            patch.object(sys, "argv", argv),
            patch.dict(os.environ),
            redirect_stdout(stdout),
            redirect_stderr(stderr),
            patch("time.time", side_effect=[0, 1.24, 2, 4]),
        ):
            if cuda:
                os.environ.pop("TOKENIZERS_PARALLELISM", None)
                runpy.run_path(str(SCRIPT), run_name="__main__")
                self.assertEqual(os.environ["TOKENIZERS_PARALLELISM"], "false")
            else:
                runpy.run_path(str(SCRIPT))["main"]()
        self.assertEqual(stderr.getvalue(), "done\n")
        return stdout.getvalue(), json.loads((self.out / "run.json").read_text())

    def test_cpu_writes_plain_text_and_records_resolved_revision_and_page_stats(self):
        self.base.config = SimpleNamespace(_commit_hash="resolved")
        log, run = self.run_ocr(self.base, "--revision", "release")
        self.load.assert_called_once_with("base", dtype=self.torch.bfloat16, revision="release")
        self.base.to.assert_called_once_with("cpu")
        self.transformers.AutoProcessor.from_pretrained.assert_called_once_with(
            "base", revision="release"
        )
        message = self.processor.apply_chat_template.call_args.args[0][0]
        image, prompt = message["content"]
        self.assertEqual(image["image"].mode, "RGB")
        self.assertEqual(prompt["text"], run["prompt"])
        self.processor.assert_called_once_with(
            text=["image prompt"], images=[image["image"]], padding=True, return_tensors="pt"
        )
        self.base.generate.assert_called_once_with(
            input_ids=self.ids, max_new_tokens=2000, do_sample=False
        )
        self.assertEqual((self.out / "page-01.txt").read_text(), "قَالَ زيد\n")
        self.assertEqual(log, "page 1: 2s, 4 tokens\n")
        self.assertEqual(run["revision"], "resolved")
        self.assertEqual(run["load_seconds"], 1.2)
        self.assertIsNone(run["adapter"])
        self.assertEqual(run["device"], "cpu")
        self.assertEqual(
            run["pages"],
            {
                "1": {
                    "seconds": 2,
                    "input_tokens": 7,
                    "output_tokens": 4,
                    "tokens_per_second": 2,
                    "image_size": [8, 6],
                }
            },
        )

    def test_cuda_adapter_resumes_without_regenerating_or_losing_completed_pages(self):
        self.out.mkdir()
        (self.out / "page-01.txt").write_text("existing\n")
        (self.out / "run.json").write_text(json.dumps({"pages": {"1": {"seconds": 9}}}))
        Image.new("RGB", (4, 3)).save(self.pages / "scan-2.png")
        adapter = self.peft.PeftModel.from_pretrained
        merged = adapter.return_value.merge_and_unload.return_value
        merged.config = SimpleNamespace()
        log, run = self.run_ocr(merged, "--adapter", "lora", "--max-new-tokens", "50", cuda=True)
        self.base.to.assert_called_once_with("cuda")
        adapter.assert_called_once_with(self.base, "lora")
        self.transformers.AutoProcessor.from_pretrained.assert_called_once_with(
            "lora", revision=None
        )
        self.processor.return_value.to.assert_called_once_with("cuda")
        merged.generate.assert_called_once_with(
            input_ids=self.ids, max_new_tokens=50, do_sample=False
        )
        self.assertEqual(log, "page 2: 2s, 4 tokens\n")
        self.assertEqual((self.out / "page-01.txt").read_text(), "existing\n")
        self.assertEqual((self.out / "page-02.txt").read_text(), "قَالَ زيد\n")
        self.assertIsNone(run["revision"])
        self.assertEqual(run["adapter"], "lora")
        self.assertEqual(run["device"], "cuda")
        self.assertEqual(run["pages"]["1"], {"seconds": 9})
        self.assertEqual(run["pages"]["2"]["image_size"], [4, 3])
