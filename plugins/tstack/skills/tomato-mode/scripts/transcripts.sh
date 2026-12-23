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
projects="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects"

# Folder names turn every symbol into "-", so a/b and a-b share one. The first cwd in a log is where its session started.
logs=()
while IFS= read -r log; do logs+=("$log"); done < <(
	find "$projects" -mindepth 2 -maxdepth 2 -name '*.jsonl' -exec grep -m1 -oH '"cwd":"[^"]*"' {} + 2>/dev/null |
		ROOTS=$roots awk '
			BEGIN { count = split(ENVIRON["ROOTS"], roots, "\n"); mark = ".jsonl:\"cwd\":\"" }
			{
				at = index($0, mark)
				log_path = substr($0, 1, at + 5)
				if (log_path in seen) next
				seen[log_path] = 1
				cwd = substr($0, at + length(mark))
				sub(/"$/, "", cwd)
				for (i = 1; i <= count; i++)
					if (index(cwd "/", roots[i] "/") == 1) { print log_path; next }
			}'
)
[ "${#logs[@]}" -gt 0 ] || { echo "no session logs for $path under $projects" >&2; exit 1; }
ls -t -- "${logs[@]}"
