# Notice

tstack is a modified copy of other people's work, maintained by Seong Yong-ju at https://github.com/sei40kr/tomato-mode. It is not made, reviewed, or endorsed by the upstream authors. Report problems with tstack to that repository, not upstream.

## Upstream

| Work | Author | License | Files here |
| --- | --- | --- | --- |
| [pstack](https://github.com/cursor/plugins/tree/main/pstack), including poteto-mode | Lauren Tan (poteto) | MIT, [`LICENSE`](LICENSE) | Everything not listed below |
| [cursor-team-kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit) | Cursor | MIT, [`LICENSE-cursor-team-kit`](LICENSE-cursor-team-kit) | The skills listed under `importedSkills` in [`sync/upstream.json`](https://github.com/sei40kr/tomato-mode/blob/main/sync/upstream.json) |

Text that speaks in the first person, such as the guide in `docs/guide/`, is Lauren Tan's.

## Changes

A script imports upstream and changes it, and some files are also edited by hand. The changes:

- Renames: the plugin `pstack` to `tstack`, the `poteto-mode` skill to `tomato-mode`, `poteto-agent` to `tomato-agent`, `poteto-help` to `tomato-help`, and `setup-pstack` to `setup-tstack`.
- Cursor's tool names, fields, and paths are rewritten to Claude Code's.
- Left out: pstack's README, its Claude Code adapter (`docs/harness/`), automations, and assets.
- `.claude-plugin/plugin.json` names this fork's author and repository.

The changes are Copyright (c) 2026 Seong Yong-ju, under the same MIT terms as the files they change.
