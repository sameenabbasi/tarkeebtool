#!/usr/bin/env bash
# Drops the worktree's own databases (run by scripts/worktree-remove.sh, from the worktree root).
# Only ever names that start with
# tarkeebtool_wt_; never fails the removal (a stopped Postgres just leaves them for later).
set -uo pipefail
for key in DATABASE_URL TEST_DATABASE_URL; do
  url=$(sed -n "s/^$key=//p" .env 2>/dev/null)
  db="${url##*/}"
  if [[ "$db" != tarkeebtool_wt_* ]]; then
    continue
  fi
  if direnv exec . dropdb --if-exists -U "$USER" -h 127.0.0.1 -p 5433 "$db" 2>/dev/null; then
    echo "worktree-teardown: dropped $db"
  else
    echo "worktree-teardown: could not drop $db (is Postgres running?); drop it later by hand" >&2
  fi
done
exit 0
