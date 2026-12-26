### Opening a PR

Invoked at the end of every other playbook.

Work from a git worktree off trunk, and keep unrelated work out of it. Rebase into small, landable commits. Run `/deslop` over the diff before commit.

Title: `type(scope): subject`, naming a real symbol when one carries the change. Body: a one-minute briefing under 40 lines with these `##` headings in order, dropping empty ones: `## Why`, `## What changed`, `## Scope`, `## Tradeoffs` (only rejected alternatives a reviewer would otherwise ask about), `## Blast Radius`, `## Verification`.

Stack follow-ups by base branch. Open PRs ready, through the run's PR tool with `draft: false`. Without one, use `gh pr create` without `--draft`, or `origin pr create --status open` when Origin's CLI resolves the repository. Opening a PR does not start a babysit.

**In a Claude Code on the web session (`CLAUDE_CODE_REMOTE` is `true`), `gh pr` is refused,** here and in every other playbook. Do the same operation with a GitHub connector's PR tools when you have them, and otherwise with `gh api` and the endpoint the refusal names. Record which one you used. When merging, pass the head SHA you verified, so a newer head cannot land.
