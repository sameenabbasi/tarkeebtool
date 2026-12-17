#!/usr/bin/env bash
# A parallel worktree for a feature or a competing idea (CLAUDE.md, "Parallel worktrees"):
#   scripts/worktree-new.sh <branch> [--base <ref>] [--agent "<command>"] [--task <file>]
#
# Makes .worktrees/<handle> on <branch> (created from --base, default the current HEAD, if it does
# not exist), then runs scripts/worktree-setup.sh there: its own ports, its own databases
# (migrated and seeded) and its own node_modules, so whoever works in it can run every test.
#
# --agent starts that command in a herdr terminal named <handle>, in the worktree's dev shell,
# and comes straight back (`hc ls`, `hc read <handle>`, `hc attach <handle>`). --task gives it
# the file's text as its first message.
set -euo pipefail

branch="" base="" agent="" task=""
while [ $# -gt 0 ]; do
  case "$1" in
    --base) base="$2"; shift 2 ;;
    --agent) agent="$2"; shift 2 ;;
    --task) task="$2"; shift 2 ;;
    -h | --help) sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) echo "worktree-new: unknown option $1" >&2; exit 2 ;;
    *) branch="$1"; shift ;;
  esac
done
[ -n "$branch" ] || { echo "usage: scripts/worktree-new.sh <branch> [--base <ref>] [--agent \"<command>\"] [--task <file>]" >&2; exit 2; }
[ -z "$task" ] || [ -f "$task" ] || { echo "worktree-new: no such task file: $task" >&2; exit 2; }

from="$PWD"
root="$(git worktree list --porcelain | sed -n '1s/^worktree //p')"
# The handle names the folder, the databases and the terminal: a-z 0-9 - _ only, 32 at most.
handle="$(tr 'A-Z' 'a-z' <<<"$branch" | tr -c 'a-z0-9_\n-' '-' | cut -c1-32)"
path="$root/.worktrees/$handle"
[ ! -e "$path" ] || { echo "worktree-new: $path already exists" >&2; exit 1; }

if git show-ref --verify --quiet "refs/heads/$branch"; then
  git worktree add "$path" "$branch"
else
  git worktree add -b "$branch" "$path" "${base:-HEAD}"
fi

# Personal notes travel with the worktree (gitignored; the setup script appends the shared memory).
[ ! -f "$from/CLAUDE.local.md" ] || cp "$from/CLAUDE.local.md" "$path/CLAUDE.local.md"

(cd "$path" && bash scripts/worktree-setup.sh)

if [ -n "$agent" ]; then
  command -v hc >/dev/null || { echo "worktree-new: hc (herdr) is not on PATH; start the agent yourself in $path" >&2; exit 1; }
  # shellcheck disable=SC2086  # the agent command is split on purpose: "claude --model sonnet"
  hc run --bg --name "$handle" --cwd "$path" --label "worktree=$handle" -- \
    direnv exec . $agent ${task:+"$(cat "$task")"} >/dev/null
  echo "worktree-new: agent running in the herdr terminal \"$handle\" (hc read $handle · hc attach $handle)"
fi
echo "worktree-new: $path"
