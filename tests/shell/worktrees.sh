#!/usr/bin/env bash
# Invoked only by verify.sh inside the sandbox.
set -euo pipefail
[[ $PWD == "${SANDBOX:?}" && $PATH == "$SANDBOX/bin" ]]
cd "$SANDBOX/main"
root=$PWD
calls=$SANDBOX/calls
wt=$root/.worktrees/feature-ui
db=tarkeebtool_wt_feature_ui

expect() {
  local status=$1 message=$2 script=$3 actual=0 output=$SANDBOX/output
  shift 3
  : > "$calls"
  bash "$SANDBOX/scripts/worktree-$script.sh" "$@" > "$output" 2>&1 || actual=$?
  if [[ $status != "$actual" ]] || ! grep -qF -- "$message" "$output"; then
    echo "$script $*: expected $status / $message, got $actual" >&2
    cat "$output" >&2
    exit 1
  fi
}
called() { grep -qxF -- "$1" "$calls" || { echo "Missing call: $1" >&2; cat "$calls" >&2; exit 1; }; }
absent() { if grep -F -- "$1" "$calls"; then echo 'Unexpected call' >&2; exit 1; fi; }

for script in new remove; do
  expect 0 "scripts/worktree-$script.sh" "$script" --help
  expect 2 'unknown option --bad' "$script" --bad
  expect 2 'usage:' "$script"
done
expect 2 'no such task file' new topic --task missing
expect 1 'no worktree' remove missing
expect 1 'not the main checkout' setup

# A first checkout starts the shared service. The second must get its own slot.
mkdir research
printf 'API_PORT=1\nDATABASE_URL=mock://old/main\nEXTRA=keep\n' > .env
expect 0 'slot 1' new existing
called "git|worktree|add|$root/.worktrees/existing|existing"
called "hc|run|--bg|--name|tk-postgres|--cwd|$root|--no-parent|--no-notify|--label|task=postgres|--|direnv|exec|.|devenv|up|postgres"
echo 'local note' > CLAUDE.local.md
echo 'test this change' > task
expect 0 'agent running' new Feature/UI --base start --agent 'agent --test' --task task
called "git|worktree|add|-b|Feature/UI|$wt|start"
called "hc|run|--bg|--name|feature-ui|--cwd|$wt|--label|worktree=feature-ui|--|direnv|exec|.|agent|--test|test this change"
called "direnv|exec|.|npm|ci|--no-audit|--no-fund"
for name in "$db" "${db}_test"; do
  called "direnv|exec|.|psql|-U|learner|-h|127.0.0.1|-p|5433|-d|postgres|-tAc|select 1 from pg_database where datname = '$name'"
  called "direnv|exec|.|createdb|-U|learner|-h|127.0.0.1|-p|5433|-O|tarkeebtool|$name"
done
called 'direnv|exec|.|sh|-c|npm run db:migrate && npm run db:seed'
called 'direnv|exec|.|sh|-c|DATABASE_URL=$TEST_DATABASE_URL npm run db:migrate && DATABASE_URL=$TEST_DATABASE_URL npm run db:seed'
expect 1 'already exists' new Feature/UI

cd "$wt"
[[ -L research && research -ef "$root/research" ]]
diff -u - .env <<EOF
EXTRA=keep
# worktree feature-ui (scripts/worktree-setup.sh)
WT_SLOT=2
API_PORT=8807
WEB_PORT=5193
E2E_API_PORT=8808
E2E_WEB_PORT=5194
DATABASE_URL=mock://dev/$db
TEST_DATABASE_URL=mock://test/${db}_test
EOF
expect 1 'another checkout' remove feature-ui

# Rerunning preserves the slot and local settings even when slot 1 is freed.
mv ../existing/.env ../existing/saved
echo '{"theme":"dark"}' > .claude/settings.local.json
EXISTS=1 expect 0 'slot 2' setup
absent '|createdb|'
grep -qx 'local note' CLAUDE.local.md
[[ $(grep -c '^@.*/MEMORY.md$' CLAUDE.local.md) == 1 ]]
grep -q '"theme": "dark"' .claude/settings.local.json
grep -q '"autoMemoryEnabled": false' .claude/settings.local.json
mv "$root/ready" "$root/stopped"
mv "$SANDBOX/bin/hc" "$SANDBOX/bin/offline"
expect 1 'Postgres is not running' setup
absent '|createdb|'
mv "$SANDBOX/bin/offline" "$SANDBOX/bin/hc"

# A non-worktree database must never be sent to dropdb.
cp .env saved
printf 'DATABASE_URL=mock://dev/main\nTEST_DATABASE_URL=mock://test/%s\n' "$db" > .env
expect 0 "dropped $db" teardown
absent '|main'
called "direnv|exec|.|dropdb|--if-exists|-U|learner|-h|127.0.0.1|-p|5433|$db"
mv saved .env
expect 0 "could not drop ${db}_test" teardown

cd "$root"
DIRTY='?? notes' expect 1 '?? notes' remove feature-ui
absent 'hc|'
absent '|dropdb|'
absent 'git|worktree|remove'
DIRTY='?? notes' expect 0 'kept branch Feature/UI' remove feature-ui --force --delete-branch
called 'hc|kill|feature-ui'
called 'hc|rm|feature-ui'
called "direnv|exec|.|dropdb|--if-exists|-U|learner|-h|127.0.0.1|-p|5433|${db}_test"
called "git|worktree|remove|--force|$wt"
called 'git|branch|-d|Feature/UI'
expect 0 'removed' remove existing
called "git|worktree|remove|$root/.worktrees/existing"
absent 'git|branch|-d'
