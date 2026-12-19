#!/usr/bin/env bash
# Run from the repository root with kcov on PATH.
set -euo pipefail
sandbox=$(mktemp -d)
trap 'rm -rf "$sandbox"' EXIT
mkdir "$sandbox"/{bin,home,main,scripts}
cp scripts/worktree-*.sh "$sandbox/scripts/"
cp tests/shell/{worktrees,fake}.sh "$sandbox/"

# No inherited credentials, development tools, or fallback to the caller's PATH.
for cmd in bash basename cat cp cut diff grep ln mkdir mv python3 sed seq sort tr; do
  ln -s "$(type -P "$cmd")" "$sandbox/bin/$cmd"
done
for cmd in git direnv hc; do
  ln -s ../fake.sh "$sandbox/bin/$cmd"
done
kcov=$(type -P kcov)
(
  cd "$sandbox"
  env -i HOME="$PWD/home" USER=learner PATH="$PWD/bin" SANDBOX="$PWD" \
    "$kcov" --bash-parser="$PWD/bin/bash" --cobertura-only \
    --include-path="$PWD/scripts" --bash-parse-files-in-dir="$PWD/scripts" \
    "$PWD/coverage" "$PWD/worktrees.sh"
)

python3 -I - "$sandbox/coverage/cov.xml" <<'PY'
import sys
import xml.etree.ElementTree as ET

expected = {f"worktree-{name}.sh" for name in ("new", "remove", "setup", "teardown")}
report = ET.parse(sys.argv[1])
files = {node.get("filename"): node.findall("lines/line") for node in report.iter("class")}
if files.keys() != expected:
    sys.exit(f"Expected {sorted(expected)}, got {sorted(files)}")
failed = False
for name, lines in sorted(files.items()):
    missed = [line.get("number") for line in lines if not int(line.get("hits"))]
    detail = f" missed: {', '.join(missed)}" if missed else ""
    print(f"{name}: {len(lines) - len(missed)}/{len(lines)}{detail}")
    if not lines or missed:
        failed = True
sys.exit(failed)
PY
mkdir -p coverage
cp "$sandbox/coverage/cov.xml" coverage/shell.xml
