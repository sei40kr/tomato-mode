#!/usr/bin/env bash
# Prints the path of this Claude Code session's log, or of the log of one of its subagents.
#
# Usage: current-transcript.sh [agent-id]
#
# Exits 1 when there is none.
set -uo pipefail

projects="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects"
name="${CLAUDE_CODE_SESSION_ID:?}${1:+/subagents/agent-$1}.jsonl"
for log in "$projects"/*/"$name"; do
	[ -f "$log" ] && { printf '%s\n' "$log"; exit; }
done
echo "no $name under $projects" >&2
exit 1
