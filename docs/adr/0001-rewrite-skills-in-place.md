# Rewrite skills in place instead of reading the Claude Code adapter

Upstream pstack makes Claude Code work by inserting one line into each skill that tells the agent to read `docs/harness/claude-code.md` and translate Cursor names at run time. tomato-mode instead rewrites the skill text so it names Claude Code's tools, fields, and paths directly, and deletes the adapter and the lines that point to it. Run-time translation costs tokens in every session and depends on the agent applying the table correctly. A direct rewrite is checked once, at **Sync** time, by **Substitution** plus a **Residual term** check.

## Consequences

Every **Sync** must re-apply the rewrite to new upstream text, and a rewrite the substitution rules cannot express becomes a hand edit that later upstream changes can conflict with.
