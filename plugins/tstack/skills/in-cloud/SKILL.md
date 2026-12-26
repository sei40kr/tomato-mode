---
name: in-cloud
description: "Run a task in a Claude Code on the web session, on its own machine and branch, while this chat stays free. Use for /in-cloud."
disable-model-invocation: true
---

# In cloud

Hand the task typed after the command to one worker in a Claude Code on the web session. Do not do the task or run a playbook for it in this chat. If no task was typed, ask for it.

Load the `tstack:tomato-mode` skill with the Skill tool unless it is already in your context, and follow its Subagents section. It says when a worker goes local instead, what its brief holds, and what to do when it is blocked or goes silent.

1. **Check for unpushed work.** Fetch, then look for uncommitted edits and for commits that are on no remote branch. If the task needs any of them, or you cannot tell, run it locally. If it needs none of them, name the pushed commit the worker starts from.
2. **Start the worker.** Call the Agent tool once with `subagent_type: "general-purpose"`, `isolation: "remote"`, and `run_in_background: true`. When the cloud cannot do the job, use `isolation: "worktree"` instead, and tell the user so in one line with the reason.
3. **Say in the brief how to finish.** A worker that changes files commits them to its own new branch. A cloud worker pushes that branch, and a local one leaves it unpushed. The report names the branch, what changed, and how it was checked. The worker opens a PR only if the task asks for one.
4. **Leave the chat free.** Tell the user where the worker runs and from which commit, then end your turn. When the report arrives, check it against the branch and relay it.
