---
name: in-cloud
description: "Run a task in a Claude Code on the web session, on its own machine and branch, while this chat stays free. Use for /in-cloud."
disable-model-invocation: true
---

# In cloud

Hand the task typed after the command to one background worker, per `../tomato-mode/references/cloud-workers.md`. Read that file first. Do not do the task in this chat. If no task was typed, ask for it.

1. **Check for unpushed work.** Fetch, then look for uncommitted edits and for commits on no remote branch. If the task needs any of them, or you cannot tell, run the worker locally.
2. **Say in the brief how to finish.** A worker that changes files commits to its own new branch, which only a cloud worker pushes. It reports the branch, what changed, and how it was checked. It opens a PR only if the task asks for one.
3. **Leave the chat free.** Say in one line where the worker runs, from which commit, and why if it is local. Then end your turn. When the report arrives, check it against the branch and relay it.
