# Web sessions

A Claude Code on the Web session keeps its transcript on the server. The `claude-code-remote` MCP tools read it. If you don't have them, even through `ToolSearch`, skip web sessions and say so in the brief.

1. **List.** `list_sessions` with `mine: true` and `limit: 100`. Keep the rows with `environment_kind: "anthropic_cloud"` and an `updated_at` in the window. Rows come in creation order, so an old session resumed this week sits on a later page. While `has_more` is true, pass `last_id` as `after_id`. A `bridge` row is a Remote Control session on one of the user's machines. `transcripts.sh` finds it only on that machine, so count the ones you leave out and say so in the brief.
2. **Keep this repository's.** The list spans every project and doesn't name the repository. Call `get_session` on each row left and keep it when a `session_context.sources[].git_repository.url` is the active workspace's `origin`, whatever the URL form. Drop the rest unread, and keep their titles out of the brief. `get_session` without an ID names the current session. Drop that too.
3. **Read.** `list_events` with `kinds: ["user", "assistant"]` and `limit: 100` returns the newest page. For an older one, pass `first_id` as `before_id`. Stop when the page starts before the window, when the topic's thread is complete, or when `has_more` is false. If you stop early, say how far back you read.
4. **Search.** A page is one line of JSON, and a large one is saved to a file instead of returned. `../../tomato-mode/scripts/web-transcript.sh <page>...` prints saved pages as one line per message, marked `person`, `injected`, `assistant`, `call`, or `result`. Grep that for the topic.

Only a `person` line is the user speaking. A session with a `parent_session_id` opens with a brief that another session wrote, so it is a real chat, but that brief isn't the user's decision.
