---
name: swarm
allowed-tools: "Bash(${CLAUDE_PLUGIN_ROOT}/skills/setup-tstack/scripts/model.sh:*)"
metadata:
  description: "Fan out N parallel workers, drain them, and return one report. Use for /swarm, 'swarm this', or parallel coverage, races, gauntlets, and exploration."
---

# Swarm

## Start

Open a task list with one entry per phase before launching anything.

1. Frame
2. Fan out
3. Aggregate
4. Report

## Phase A: Frame

1. State the done predicate and the artifact or report the swarm must return.
2. Choose the shape. Partition into slices, race N workers on identical briefs, or mix both. For a race or mixed shape, declare `first pass`, `rank all`, or `best-of` before spawning.
3. The worker model is !`${CLAUDE_PLUGIN_ROOT}/skills/setup-tstack/scripts/model.sh "swarm workers" "opus high"`. For `auto` or `inherit-parent`, omit `model` so the workers run on the parent model. If the Agent tool rejects a model, use the closest valid slug of the same family from its error message, and say so. For a model race, name each arm's model up front. Pick each subagent's reasoning level for the job, per the Subagents section of the **tomato-mode** skill.
4. Give each worker its own writable output when it writes. When workers verify or measure commits, each brief names the exact SHAs. A measurement brief also names the method (sample count, what one sample is, order). The worker records both in its result.

## Phase B: Fan out

Spawn all N workers in one message with `subagent_type: general-purpose`, `isolation: "remote"`, `run_in_background: true`, and the step 3 model, left unset for `auto` or `inherit-parent`. Use `isolation: "worktree"` for a worker that cannot run in the cloud, and for every worker when you are a subagent or in plan mode. Never leave `isolation` out, because the worker would then share your checkout. Follow the Subagents section of the **tomato-mode** skill, which says when a worker goes local, what a cloud worker checks first, and what to do when one is blocked or goes silent.

Name the commit each worker checks out before it starts, and the pushed branch a cloud worker fetches it from.

Every brief stands alone. Include the goal, scope, exact slice or race arm, how to verify, and what to report. Reports use `PASS`, `ISSUES`, or `BLOCKED` with evidence. A worker that can prove a defect reports `ISSUES` and lists every issue it can prove, not only the first.

If a worker drops out, rerun its share locally per that section. If that fails too, proceed with N-1 and report the share as unverified.

## Phase C: Aggregate

Read the terminal results. Drop a result that does not record the SHAs and method its brief names, and respawn that worker once. After a second miss, record a gap. A gap does not count as a pass. For coverage, every required slice needs a result. For a race, apply the selection rule declared up front. Use first pass, rank all, or best-of. Do not paste raw worker dumps.

## Phase D: Report

Return one consolidated in-chat report with a result table, issue one-liners, gaps or dropouts, and the race rule when used.
