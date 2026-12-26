# Cloud workers

**Run the swarm and in-cloud workers, the Shipping verifiers, and the Autopilot-full owners in Claude Code on the web sessions (`isolation: "remote"`, `subagent_type: "general-purpose"`), and in local worktrees (`isolation: "worktree"`) when the cloud cannot do the job.** Never leave `isolation` out, because the worker would then share your checkout.

- **Go local** when you are a subagent or in plan mode, where `remote` is ignored without an error, when the work needs something only this machine has, such as a login or unpushed work, or when the cloud cannot reach the repository. Do not push only to make the cloud usable. If a `remote` call returns a local agent, stop it and use a worktree.
- **Name the commit to check out in the brief,** because both kinds of worker start from the remote's default branch. Give a local worker your uncommitted edits as a patch. A cloud worker cannot read files here, so paste the text of `../worker.md` into its brief, and have it report `BLOCKED` before it starts if its machine lacks something the task needs.
- **Set a deadline for each cloud worker,** because one that stops sends no notice, and its report may not reach a chat on the user's computer. If it is blocked or silent past the deadline, stop it and rerun its share locally once, on a new branch unless you know it stopped. Say so in one line.
