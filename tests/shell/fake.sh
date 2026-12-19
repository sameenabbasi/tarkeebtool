#!/usr/bin/env bash
# Record argument boundaries, never execute a requested command.
set -eu
cmd=${0##*/}
(IFS='|'; echo "$cmd|$*" >> "$SANDBOX/calls")
root=$SANDBOX/main
case "$cmd $*" in
  'git worktree list --porcelain') echo "worktree $root" ;;
  'git show-ref '*) [[ $4 == refs/heads/existing ]] ;;
  'git worktree add '*)
    path=$3
    if [[ $3 == -b ]]; then path=$5; fi
    mkdir -p "$path"
    ln -s "$SANDBOX/scripts" "$path/scripts" ;;
  'git -C '*' branch --show-current') echo Feature/UI ;;
  'git -C '*' status --porcelain') echo "${DIRTY:-}" ;;
  'git branch -d '*) exit 1 ;;
  'git worktree remove '*|'hc kill '*|'hc rm '*) ;;
  'hc run --bg --name tk-postgres '*) : > "$root/ready" ;;
  'hc run '*) ;;
  "direnv exec $root printenv DATABASE_URL") echo mock://dev/main ;;
  "direnv exec $root printenv TEST_DATABASE_URL") echo mock://test/main_test ;;
  'direnv exec . pg_isready '*) [[ -e $root/ready ]] ;;
  'direnv exec . psql '*) echo "${EXISTS:-0}" ;;
  'direnv exec . dropdb '*) [[ ${!#} != *_test ]] ;;
  'direnv allow .'|'direnv exec . npm '*|'direnv exec . createdb '*|'direnv exec . sh '*) ;;
  *) echo "Unexpected $cmd $*" >&2; exit 2 ;;
esac
