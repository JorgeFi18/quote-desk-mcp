#!/usr/bin/env bash
# PostToolUse: format the edited file with Biome. Exit 2 shows remaining errors to the agent.
cd "$CLAUDE_PROJECT_DIR" || exit 0
[ -x node_modules/.bin/biome ] || exit 0

file=$(node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0,"utf8")).tool_input?.file_path ?? "")')
case "$file" in
  "$CLAUDE_PROJECT_DIR"/*) ;;
  *) exit 0 ;;
esac

if ! output=$(node_modules/.bin/biome check --write --no-errors-on-unmatched --files-ignore-unknown=true "$file" 2>&1); then
  echo "$output" >&2
  exit 2
fi
