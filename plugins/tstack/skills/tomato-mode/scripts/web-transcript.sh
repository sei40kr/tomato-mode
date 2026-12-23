#!/usr/bin/env bash
# Prints saved list_events pages of a Claude Code on the Web session as one tab-separated line per message:
# time, who, text. Who is "person" (typed by a person), "injected" (a prompt, notice, or message that no person
# typed), "assistant", "call", or "result". Calls and results are cut to 300 characters. Subagent messages are left out.
#
# Usage: web-transcript.sh <page>...
#
# Exits 1 when a file holds no page.
set -euo pipefail

[ "$#" -gt 0 ] || { echo "usage: web-transcript.sh <page>..." >&2; exit 2; }
for page in "$@"; do
	# The page is one line of JSON inside a wrapper tag and a notice.
	json=$(grep -m1 '^[[:space:]]*{"ccr":' -- "$page") || { echo "error: no list_events page in $page" >&2; exit 1; }
	jq -r '
		def line: gsub("\\s+"; " ");
		def plain: if type == "string" then . elif type == "array" then map(.text? // "") | join(" ") else tojson end;
		.ccr.data[]? | .created_at as $at | (.user // .assistant // empty).internal_anthropic_catchall
		| select(.parent_tool_use_id == null)
		| (if .message.role == "assistant" then "assistant" elif .client_platform then "person" else "injected" end) as $who
		| .message.content | if type == "string" then [{type: "text", text: .}] else . end | .[]
		| if .type == "text" then [$who, (.text | line)]
			elif .type == "tool_use" then ["call", ("\(.name) \(.input | tojson)" | line | .[:300])]
			elif .type == "tool_result" then ["result", (.content | plain | line | .[:300])]
			else empty end
		| "\($at)\t\(.[0])\t\(.[1])"
	' <<<"$json"
done | sort -s -t "$(printf '\t')" -k1,1
