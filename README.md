# tomato-mode

A Claude Code marketplace that ships **tstack**, a fork of Lauren Tan's [pstack](https://github.com/cursor/plugins/tree/main/pstack). It is not affiliated with or endorsed by Lauren Tan or Cursor. pstack is written for Cursor. tstack rewrites its skills in place so they name Claude Code's tools, fields, and paths, instead of asking the agent to translate Cursor names at run time ([ADR 0001](docs/adr/0001-rewrite-skills-in-place.md)).

Terms in this README (Sync, Substitution, Residual term, Gap, and the rest) are defined in [GLOSSARY.md](GLOSSARY.md).

## Install

```
/plugin marketplace add sei40kr/tomato-mode
/plugin install tstack@tomato-mode
```

Claude Code leaves auto-update off for third-party marketplaces. Turn it on in `/plugin` → Marketplaces → `tomato-mode`, or update by hand with `claude plugin update tstack@tomato-mode`. tstack declares no version, so every commit here is a new version.

## Differences from upstream

| | pstack (upstream) | tstack |
| --- | --- | --- |
| Plugin, marketplace | `pstack@cursor-plugins` | `tstack@tomato-mode` |
| Entry skill | `/pstack:poteto-mode` | `/tstack:tomato-mode` |
| Other renamed names | `poteto-agent`, `poteto-help`, `setup-pstack` | `tomato-agent`, `tomato-help`, `setup-tstack` |
| Claude Code support | Generated tree plus a run-time adapter (`docs/harness/claude-code.md`) | Skill text rewritten at Sync time; the adapter is dropped |
| Source tracked | — | `pstack/` source, not the generated tree ([ADR 0002](docs/adr/0002-track-pstack-source.md)) |
| cursor-team-kit | Separate plugin | Only the skills pstack depends on are carried (Imported skills, found by `sync/`) |
| Model settings | `~/.cursor/rules/pstack-models.mdc` | `~/.claude/tstack-models.md`, imported from `~/.claude/CLAUDE.md` |
| Version | Semver in `plugin.json` | None; Claude Code tracks the commit SHA |
| `plugin.json` author | Lauren Tan | Seong Yong-ju; upstream authors are credited in `NOTICE.md` |
| Excluded | — | pstack's `README.md`, `automations/`, `assets/`, `docs/harness/` |

Names that refer to the author, such as "poteto's agent style", and the license notices are kept as upstream wrote them. [`plugins/tstack/NOTICE.md`](plugins/tstack/NOTICE.md) ships with the plugin and records where it came from and what changed.

## Concept mapping

How each Cursor concept is handled. **Substitution** rules live in [`sync/rules.mjs`](sync/rules.mjs) and run on every Sync. **Gaps** have no one-to-one counterpart and are fixed by hand in this repository; the Sync keeps those edits until upstream changes the same lines.

| Cursor | Claude Code | How |
| --- | --- | --- |
| `Task` tool | `Agent` tool | Substitution |
| `subagent_type: generalPurpose` | `subagent_type: general-purpose` | Substitution |
| `run_in_background: true` | Omitted; subagents run in the background by default | Substitution |
| Model slug `claude-opus-5-5-xhigh-fast` | `model: opus`, `effort: xhigh` (no `-fast`) | Substitution |
| `readonly: true` subagent | `tstack:reviewer`, a bundled agent without Edit, Write, or NotebookEdit | Substitution (agent: by hand) |
| `resume` | `SendMessage` | Substitution |
| `AskQuestion` | `AskUserQuestion` | Substitution |
| todo list | Task tools (`TaskCreate`); Setup turns them on with `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` | Substitution + Setup |
| `.cursor/skills/`, `~/.cursor/plugins/` | `.claude/skills/`, `~/.claude/plugins/` | Substitution |
| `pstack-models.mdc` always-applied rule | Plain Markdown `~/.claude/tstack-models.md`, `@`-imported by `CLAUDE.md` | Substitution + Setup |
| Built-in `/create-skill` | `skill-creator` skill (installed separately) | Substitution |
| Bugbot | "review bot", in prose only | Substitution |
| Project worker | Agent subagent or agent-team teammate | Substitution |
| A skill's own absolute path | `${CLAUDE_SKILL_DIR}` | Substitution (SKILL.md only) |
| Another skill, run by name | Read its `SKILL.md`; `disable-model-invocation` stays | Unchanged |
| Custom Mode | **Mode**: a bundled output style that routes each new task to `/tstack:tomato-mode`, entered and left with `/output-style` | By hand |
| Cursor cloud agent, `environment: "cloud"` | `isolation: "remote"`, falling back to `isolation: "worktree"`; chosen in Setup | Gap |
| Non-Claude panel seat (`gemini-*`) | codex CLI, gemini CLI, another Claude model, or no seat; chosen in Setup. Without another vendor, arena skips the cross-judge | Gap |
| `agent-transcripts/` | `~/.claude/projects/<slug>/*.jsonl`, found by a bundled script | Gap |
| Automations, webhook routines | None; steps carry a Skip line | Gap |
| cursor-team-kit `deslop`, `control-ui`, `control-cli` | Same skills, carried in tstack | Imported skill |

## Sync

```
node sync/sync.mjs [--ref <upstream ref>]   # import upstream into plugins/tstack
node --test sync/                            # test the sync script
```

The script renders upstream at the new commit and at the Upstream pin (`sync/upstream.json`), applies renames and Substitutions, and merges the two renderings into `plugins/tstack` three ways, file by file. The pin is rendered by the `sync/` code of the commit that last changed the pin, so a new or changed rule reaches files upstream has not touched. This needs the full git history. It then reports Residual terms: upstream's own Cursor term list (parsed from its harness generator) plus the terms in `sync/rules.mjs`, minus `ALLOWED`. It exits 1 when a Sync needs a Review PR: a merge conflict, a Residual term, or a change in the set of Imported skills.

## Not done yet

- The daily GitHub Actions Sync that opens Review PRs.
- The hand edits for Gaps: `tstack:reviewer`, the Mode's output style, Setup's new choices, the transcript script, and the Residual terms the first Sync reports.

## License

MIT, © 2026 Seong Yong-ju ([LICENSE](LICENSE)).

`plugins/tstack/` is derived from pstack (including poteto-mode), MIT, © 2026 Lauren Tan, and from cursor-team-kit, MIT, © 2026 Cursor. Their notices are kept in [`plugins/tstack/LICENSE`](plugins/tstack/LICENSE) and [`plugins/tstack/LICENSE-cursor-team-kit`](plugins/tstack/LICENSE-cursor-team-kit).
