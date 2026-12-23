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
| Cloud agents | `isolation: "remote"` subagents, falling back to worktrees\* |
| Project workers | Agent subagents or agent-team teammates |
| Agent transcripts | Session logs under `~/.claude/projects/`, found by a bundled script\* |
| Review panels with models from other vendors | codex CLI, gemini CLI, or another Claude model, chosen in `/setup-tstack`\* |
| `.cursor/skills/`, `~/.cursor/plugins/` | `.claude/skills/`, `~/.claude/plugins/` |
| Built-in `create-skill` | `skill-creator` skill, installed separately |
| Bugbot | Any review bot |
| The cursor-team-kit plugin | The cursor-team-kit skills pstack uses, bundled |
| Automations | None; those steps are skipped\* |

\* Not done yet.

Besides that:

- Names: `pstack` → `tstack`, `poteto-mode` → `tomato-mode`, `poteto-agent` → `tomato-agent`, `poteto-help` → `tomato-help`, `setup-pstack` → `setup-tstack`. Names for the author, such as "poteto's agent style", stay.
- The skills that another skill tells Claude to run, such as `unslop` and every `principle-*`, carry neither `disable-model-invocation` nor `description`. Cursor's agent reads the file of a skill that carries `disable-model-invocation`, but Claude Code refuses to start it. Without a description, the skill stays out of Claude's skill list, so it costs no context, and Claude can still start it by its full name, such as `tstack:unslop`. You can still type `/tstack:unslop`.
- Left out: pstack's README, its Claude Code adapter (`docs/harness/`), `automations/`, and `assets/`.
- No version in `plugin.json`, so every commit here is an update.
- [`plugins/tstack/NOTICE.md`](plugins/tstack/NOTICE.md) ships with the plugin and records where it came from and what changed.

## Sync

```
bun sync/sync.mjs [--ref <branch, tag, or full SHA>]   # import upstream into plugins/tstack
bun test sync/                                         # test the sync script
bun sync/check-skills.mjs                              # start the skills Claude runs in real sessions
```

The script renders upstream at the new commit and at the Upstream pin (`sync/upstream.json`), applies the Patches in `sync/patches/` to upstream's text, then renames and Substitutions, and merges the two renderings into `plugins/tstack` three ways, file by file. The pin is rendered by the `sync/` code of the commit that last changed the pin, so a new or changed rule reaches files upstream has not touched. This needs the full git history. It then reports Residual terms: the Cursor terms in upstream's own list, parsed from its harness generator, except on the lines `residualTerms` in `sync/sync.mjs` allows. It exits 2 when a Sync needs a Review PR: a merge conflict, a Patch that no longer applies, a Residual term, or a change in the set of Imported skills.

The script finds the skills that Claude runs in the text of the other skills, so a Sync covers new ones. `NOT_RUN` in `sync/sync.mjs` lists the references that do not run a skill. Claude Code's docs do not say how a plugin skill without a description behaves, so run `sync/check-skills.mjs` after a Claude Code update. It needs `claude` to be logged in, and it spends tokens on Haiku.

## Not done yet

- The daily GitHub Actions Sync that opens Review PRs.
- The items marked \* above.

## License

MIT, © 2026 Seong Yong-ju ([LICENSE](LICENSE)).

`plugins/tstack/` is derived from pstack (including poteto-mode), MIT, © 2026 Lauren Tan, and from cursor-team-kit, MIT, © 2026 Cursor. Their notices are kept in [`plugins/tstack/LICENSE`](plugins/tstack/LICENSE) and [`plugins/tstack/LICENSE-cursor-team-kit`](plugins/tstack/LICENSE-cursor-team-kit).
