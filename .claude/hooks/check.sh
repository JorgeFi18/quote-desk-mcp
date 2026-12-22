#!/usr/bin/env bash
# Stop: type check and unit tests must pass if code changed since the last passing run.
cd "$CLAUDE_PROJECT_DIR" || exit 0
input=$(cat)
# Already continuing because of this hook: let the agent stop rather than loop.
printf '%s' "$input" | grep -q '"stop_hook_active": *true' && exit 0
[ -x node_modules/.bin/tsc ] || exit 0

paths=(src tests package.json pnpm-lock.yaml 'tsconfig*.json' vitest.config.ts)
[ -n "$(git status --porcelain -- "${paths[@]}")" ] || exit 0

state=$( {
  git rev-parse HEAD
  git status --porcelain -- "${paths[@]}"
  git ls-files -z --modified --others --exclude-standard -- "${paths[@]}" | xargs -0 cat 2>/dev/null
} | git hash-object --stdin)
[ "$(cat .claude/.last-check 2>/dev/null)" = "$state" ] && exit 0

logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT
node_modules/.bin/tsc >"$logs/types" 2>&1 &
types=$!
node_modules/.bin/vitest run --project unit >"$logs/tests" 2>&1 &
tests=$!

failed=0
wait "$types" || { echo "Type check failed:" >&2; cat "$logs/types" >&2; failed=1; }
wait "$tests" || { echo "Unit tests failed:" >&2; cat "$logs/tests" >&2; failed=1; }
[ "$failed" -eq 0 ] || exit 2
echo "$state" >.claude/.last-check
