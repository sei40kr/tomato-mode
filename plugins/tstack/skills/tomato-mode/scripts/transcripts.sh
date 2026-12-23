#!/usr/bin/env bash
# Prints this machine's Claude Code session logs for a repository and its worktrees, newest first.
# A session's subagent logs are in the folder of the same name without .jsonl, under subagents/.
#
# Usage: transcripts.sh [path]
#   path defaults to the current folder; outside git, only sessions started in or under that folder count.
#
# Exits 1 when there are none. Not found: cloud sessions, and sessions in a worktree that is gone,
# unless it was inside the repository (such as .claude/worktrees/).
set -uo pipefail

path=${1:-.}
roots=$(git -C "$path" worktree list --porcelain 2>/dev/null | sed -n 's/^worktree //p')
[ -n "$roots" ] || roots=$(cd "$path" && pwd -P) || exit 2
command -v jq >/dev/null 2>&1 || { echo "error: jq not found" >&2; exit 2; }
projects="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects"

# Folder names turn every symbol into "-", so a/b and a-b share one. The first cwd in a log is where its session started.
logs=()
while IFS= read -r log; do
	cwd=$(jq -rn 'first(inputs.cwd // empty)' "$log" 2>/dev/null)
	while IFS= read -r root; do
		case "$cwd/" in "$root"/*) logs+=("$log"); break ;; esac
	done <<<"$roots"
done < <(find "$projects" -mindepth 2 -maxdepth 2 -name '*.jsonl' 2>/dev/null)
[ "${#logs[@]}" -gt 0 ] || { echo "no session logs for $path under $projects" >&2; exit 1; }
ls -t -- "${logs[@]}"
