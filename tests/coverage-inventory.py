"""Cross-check reporters against tracked sources, not just modules imported by tests."""
import json
import subprocess
import sys
from pathlib import Path
from xml.etree import ElementTree


def require(condition, message):
    if not condition:
        sys.exit(message)


def check(label, measured, expected):
    missing = sorted(expected - measured)
    extra = sorted(measured - expected)
    require(not missing and not extra, f"{label}: missing {missing}; unexpected {extra}")
    print(f"{label}: {len(measured)} files accounted for")


def tracked(*patterns):
    paths = subprocess.check_output(["git", "ls-files", "-z", "--", *patterns])
    return {Path(name) for name in paths.decode().split("\0") if name}


ts = tracked("apps/*/src/*.ts", "apps/*/src/*.tsx", "packages/*/src/*.ts", "packages/*/src/*.tsx",
             "packages/*/scripts/*.ts", "data/*/scripts/*.ts", "docs/tarkib-spec/schema/*.ts")
ts = {p for p in ts if ".test." not in p.name and p != Path("apps/web/src/test-setup.ts")}
measured = set()
totals = dict.fromkeys(("lines", "branches", "functions", "statements"), 0)
for workspace in ("apps/api", "apps/web", "packages/core", "packages/db"):
    summary = json.loads(Path(workspace, "coverage/coverage-summary.json").read_text())
    del summary["total"]
    for name, report in summary.items():
        path = Path(name).relative_to(Path.cwd())
        require(path not in measured, f"{path}: counted twice")
        measured.add(path)
        for metric in totals:
            counts = report[metric]
            require(counts["covered"] == counts["total"], f"{path} {metric}: {counts}")
            totals[metric] += counts["total"]
check("TypeScript", measured, ts)
for metric, count in totals.items():
    print(f"  {metric}: {count}/{count}")

report = json.loads(Path("coverage/python.json").read_text())
require(report["meta"]["branch_coverage"], "Run coverage.py with --branch")
for name, file in report["files"].items():
    require(not file["missing_lines"] and not file["missing_branches"], f"{name}: incomplete coverage")
check("Python", set(map(Path, report["files"])), tracked("data/*/scripts/*.py", "docs/tarkib-spec/tools/*.py"))
for metric in ("covered_lines", "covered_branches"):
    count = report["totals"][metric]
    print(f"  {metric}: {count}/{count}")

classes = ElementTree.parse("coverage/shell.xml").findall(".//class")
check("Bash", {Path("scripts", c.get("filename")) for c in classes}, tracked("scripts/*.sh"))
lines = [line for c in classes for line in c.findall("lines/line")]
require(lines and all(int(line.get("hits")) for line in lines), "Uncovered shell lines")
print(f"  lines: {len(lines)}/{len(lines)}")
