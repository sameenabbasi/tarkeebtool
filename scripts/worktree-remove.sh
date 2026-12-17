#!/usr/bin/env bash
# Removes a parallel worktree made by scripts/worktree-new.sh:
#   scripts/worktree-remove.sh <handle> [--delete-branch] [--force]
#
# Ends its herdr terminal, drops its two databases (scripts/worktree-teardown.sh) and removes the
# folder. Uncommitted or untracked work stops it unless --force. --delete-branch also deletes the
# branch, and only if it is merged (git branch -d).
set -euo pipefail

handle="" delete_branch=0 force=0
while [ $# -gt 0 ]; do
  case "$1" in
    --delete-branch) delete_branch=1; shift ;;
    --force) force=1; shift ;;
    -h | --help) sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) echo "worktree-remove: unknown option $1" >&2; exit 2 ;;
    *) handle="$1"; shift ;;
  esac
done
[ -n "$handle" ] || { echo "usage: scripts/worktree-remove.sh <handle> [--delete-branch] [--force]" >&2; exit 2; }

root="$(git worktree list --porcelain | sed -n '1s/^worktree //p')"
path="$root/.worktrees/$handle"
[ -d "$path" ] || { echo "worktree-remove: no worktree at $path" >&2; exit 1; }
[ "$(cd "$path" && pwd -P)" != "$(pwd -P)" ] || { echo "worktree-remove: run this from another checkout, not from inside $handle" >&2; exit 1; }

branch="$(git -C "$path" branch --show-current)"
dirty="$(git -C "$path" status --porcelain)"
if [ -n "$dirty" ] && [ "$force" != 1 ]; then
  echo "worktree-remove: $handle has work that is not committed (use --force to discard it):" >&2
  echo "$dirty" >&2
  exit 1
fi

# Its agent, if one is still there (a finished terminal is only cleared from the list).
if command -v hc >/dev/null; then
  hc kill "$handle" >/dev/null 2>&1 || true
  hc rm "$handle" >/dev/null 2>&1 || true
fi

(cd "$path" && bash scripts/worktree-teardown.sh)

if [ "$force" = 1 ]; then git worktree remove --force "$path"; else git worktree remove "$path"; fi
echo "worktree-remove: removed $path"

if [ "$delete_branch" = 1 ] && [ -n "$branch" ]; then
  git branch -d "$branch" || echo "worktree-remove: kept branch $branch (not merged here)" >&2
fi
