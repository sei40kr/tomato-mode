# tomato-mode

A Claude Code marketplace that ships **tstack**, a fork of Lauren Tan's [pstack](https://github.com/cursor/plugins/tree/main/pstack). It is not affiliated with or endorsed by Lauren Tan or Cursor. pstack is written for Cursor. tstack rewrites its skills in place so they name Claude Code's tools, fields, and paths, instead of asking the agent to translate Cursor names at run time.

Terms in this README (Sync, Substitution, Residual term, Gap, and the rest) are defined in [GLOSSARY.md](GLOSSARY.md).

## Install

```
/plugin marketplace add sei40kr/tomato-mode
/plugin install tstack@tomato-mode
```

Claude Code leaves auto-update off for third-party marketplaces. Turn it on in `/plugin` → Marketplaces → `tomato-mode`, or update by hand with `claude plugin update tstack@tomato-mode`.

To run every task under `/tstack:tomato-mode`, pick the `tstack:Tomato` output style in `/output-style`, or set `"outputStyle": "tstack:Tomato"` in your settings. Picking `Default` turns it off.

Two more steps are yours:

1. tstack's skills keep their plan in Claude Code's task list (`TaskCreate` and the other Task tools). Claude Code turns those tools on by default only for older models, such as Opus 4.7, so turn them on for every model in your settings (Claude Code v2.1.233 or later):

   ```json
   { "env": { "CLAUDE_CODE_ENABLE_TODO_TOOLS": "1" } }
   ```

2. Run `/tstack:setup-tstack`. It detects the models you can use, asks for a reasoning budget, and writes your choice for each role to `~/.claude/tstack-models.md`, which every skill that picks a model reads when it loads. Without it, each role keeps its default, and the defaults seat a Gemini model on the review panels that Claude Code's `Agent` tool cannot run.

## Differences from pstack

pstack relies on Cursor features. tstack replaces each with the Claude Code feature that does the same job:

| pstack relies on (Cursor) | tstack uses (Claude Code) |
| --- | --- |
| `Task` tool: `generalPurpose`, `run_in_background`, `resume` | `Agent` tool: `general-purpose`, background by default; `SendMessage` to resume |
| Model slugs that carry the effort level | `model` and `effort` |
| Read-only subagent (`readonly: true`) | Built-in `Explore` agent |
| Todo list | Task tools (`TaskCreate`), which you turn on (see Install) |
| `AskQuestion` | `AskUserQuestion` |
| Custom Mode | Output style `tstack:Tomato`, which runs each new task under `/tstack:tomato-mode` |
| Always-applied rule `~/.cursor/rules/pstack-models.mdc` | `~/.claude/tstack-models.md`, which each skill that picks a model injects with `` !`command` `` when it loads, falling back to the default per role |
| The agent, told in `poteto-mode`, asks you once per session to rerun `/setup-pstack` when an older setup wrote the rule | A `SessionStart` hook that asks you to rerun `/tstack:setup-tstack` when an older setup wrote the rule |
| Cloud agents | `isolation: "remote"` subagents, or local worktrees for work the cloud cannot do |
| Decision trail in the root agent's store (Autopilot-full) | Comments on each PR |
| Project workers | Agent subagents or agent-team teammates |
| Agent transcripts | Session logs under `~/.claude/projects/`, found by a bundled script |
| Review panels with models from other vendors | codex CLI, gemini CLI, or another Claude model, chosen in `/setup-tstack`\* |
| `.cursor/skills/`, `~/.cursor/plugins/` | `.claude/skills/`, `~/.claude/plugins/` |
| Built-in `create-skill` | `skill-creator` skill, installed separately |
| Bugbot | Any review bot |
| The cursor-team-kit plugin | The cursor-team-kit skills pstack uses, bundled |
| `watch-pr`, wherever the agent runs | `watch-pr` on your machine; PR notifications (`subscribe_pr_activity`) in a Claude Code cloud session |
| Automations | None; the guide leaves out the benny automation pack, whose port is [issue 2](https://github.com/sei40kr/tomato-mode/issues/2)\* |

\* Not done yet.

Besides that:

- Names: `pstack` → `tstack`, `poteto-mode` → `tomato-mode`, `poteto-agent` → `tomato-agent`, `poteto-help` → `tomato-help`, `setup-pstack` → `setup-tstack`. Names for the author, such as "poteto's agent style", stay.
- Left out: pstack's README, its Claude Code adapter (`docs/harness/`), `automations/`, and `assets/`.
- No version in `plugin.json`, so every commit here is an update.
- [`plugins/tstack/NOTICE.md`](plugins/tstack/NOTICE.md) ships with the plugin and records where it came from and what changed.

## Sync

```
bun sync/sync.mjs [--ref <branch, tag, or full SHA>]   # import upstream into plugins/tstack
bun test sync/                                         # test the sync script
```

The script renders upstream at the new commit and at the Upstream pin (`sync/upstream.json`), applies the Patches in `sync/patches/` to upstream's text, then renames and Substitutions, and merges the two renderings into `plugins/tstack` three ways, file by file. The pin is rendered by the `sync/` code of the commit that last changed the pin, so a new or changed rule reaches files upstream has not touched. This needs the full git history. It then reports Residual terms: the Cursor terms in upstream's own list, parsed from its harness generator, except on the lines `residualTerms` in `sync/sync.mjs` allows. It exits 2 when a Sync needs a Review PR: a merge conflict, a Patch that no longer applies, a Residual term, or a change in the set of Imported skills.

## Limitations

- Skills that read past chats (`/tstack:recall`, `/tstack:automate-me`, and Session pickup) search only the session logs on your machine, for the current repository and its worktrees. They do not find chats held in Claude Code cloud sessions. Give the agent the session's URL to have it read one.
- In a Claude Code cloud session, watching a PR depends on the [Claude GitHub App](https://github.com/apps/claude) being installed on the repository. Without it, the Babysit playbook falls back to checking on an interval.
- The bundled PR watcher, `watch-pr`, covers github.com only, not GitHub Enterprise Server.

## Not done yet

- The daily GitHub Actions Sync that opens Review PRs.
- The items marked \* above.

## License

MIT, © 2026 Seong Yong-ju ([LICENSE](LICENSE)).

`plugins/tstack/` is derived from pstack (including poteto-mode), MIT, © 2026 Lauren Tan, and from cursor-team-kit, MIT, © 2026 Cursor. Their notices are kept in [`plugins/tstack/LICENSE`](plugins/tstack/LICENSE) and [`plugins/tstack/LICENSE-cursor-team-kit`](plugins/tstack/LICENSE-cursor-team-kit).
