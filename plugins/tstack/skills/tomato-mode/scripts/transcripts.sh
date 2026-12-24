#!/usr/bin/env bash
# Prints the paths of this machine's Claude Code session logs, one per line.
#
# Usage: transcripts.sh session
#        transcripts.sh subagent <agent-id>
#        transcripts.sh repo [path]
#
#   session   the current session's log
#   subagent  the log of one of the current session's subagents
#   repo      the logs of every session in a repository and its worktrees, newest first
#             path defaults to the current folder; outside git, only sessions started in or under that folder count.
#             A session's subagent logs are in the folder of the same name without .jsonl, under subagents/.
#
# Exits 1 when there are none. Not found by repo: cloud sessions, and sessions in a worktree that is gone,
# unless it was inside the repository (such as .claude/worktrees/).
set -uo pipefail

projects="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects"

find_log() {
	local name=$1 log
	for log in "$projects"/*/"$name"; do
		[ -f "$log" ] && { printf '%s\n' "$log"; return; }
	done
	echo "no $name under $projects" >&2
	return 1
}

repo_logs() {
	local path=${1:-.} roots root log cwd logs=()
	roots=$(git -C "$path" worktree list --porcelain 2>/dev/null | sed -n 's/^worktree //p')
	[ -n "$roots" ] || roots=$(cd "$path" && pwd -P) || return 2
	command -v jq >/dev/null 2>&1 || { echo "error: jq not found" >&2; return 2; }

	# Folder names turn every symbol into "-", so a/b and a-b share one. The first cwd in a log is where its session started.
	while IFS= read -r log; do
		cwd=$(jq -rn 'first(inputs.cwd // empty)' "$log" 2>/dev/null)
		while IFS= read -r root; do
			case "$cwd/" in "$root"/*) logs+=("$log"); break ;; esac
		done <<<"$roots"
	done < <(find "$projects" -mindepth 2 -maxdepth 2 -name '*.jsonl' 2>/dev/null)
	[ "${#logs[@]}" -gt 0 ] || { echo "no session logs for $path under $projects" >&2; return 1; }
	ls -t -- "${logs[@]}"
}

usage() {
	echo "usage: transcripts.sh session | subagent <agent-id> | repo [path]" >&2
	exit 2
}

case "${1:-} $#" in
"session 1") find_log "${CLAUDE_CODE_SESSION_ID:?}.jsonl" ;;
"subagent 2") [ -n "$2" ] || usage; find_log "${CLAUDE_CODE_SESSION_ID:?}/subagents/agent-$2.jsonl" ;;
"repo 1" | "repo 2") repo_logs "${2:-}" ;;
*) usage ;;
esac
