import { $ } from "bun";
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const transcripts = join(import.meta.dir, "transcripts.sh");
const audit = join(import.meta.dir, "worktree-audit.sh");
const git = (cwd: string, ...args: string[]) => $`git -c user.name=t -c user.email=t@example.com -c commit.gpgsign=false ${args}`.cwd(cwd).quiet();

function configWithLogs(...names: string[]) {
  const config = join(mkdtempSync(join(tmpdir(), "tstack-transcripts-")), "my config");
  const paths = names.map((name) => join(config, "projects", name));
  for (const path of paths) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "{}\n");
  }
  const run = (...args: string[]) => $`${transcripts} ${args}`.env({ ...process.env, CLAUDE_CONFIG_DIR: config, CLAUDE_CODE_SESSION_ID: "current" }).quiet().nothrow();
  return { paths, run };
}

async function repoWithMergedWorktree() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "tstack-transcripts-")));
  const [repo, worktree, home] = [join(root, "app"), join(root, "app-wt"), join(root, "my home")];
  mkdirSync(repo);
  await git(repo, "init", "-q", "-b", "main");
  await git(repo, "commit", "-q", "--allow-empty", "-m", "init");
  await git(repo, "update-ref", "refs/remotes/origin/main", "HEAD");
  await git(repo, "worktree", "add", "-q", "-b", "topic", worktree);
  const log = (name: string, cwd: string, daysAgo: number, extra = "") => {
    const file = join(home, ".claude", "projects", cwd.replace(/[^a-zA-Z0-9]/g, "-"), name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `{"type":"queue-operation"}\n{"cwd":"${cwd}","text":"${extra}"}\n{"cwd":"/elsewhere"}\n`);
    const at = Date.now() / 1000 - daysAgo * 86400;
    utimesSync(file, at, at);
    return file;
  };
  const env = { ...process.env, HOME: home, CLAUDE_CONFIG_DIR: undefined };
  const bucket = async () => (await $`${audit} -b origin/main ${repo}`.env(env).quiet().text()).split("\n").find((line) => line.endsWith(worktree))?.split("\t")[7];
  return { root, repo, worktree, log, bucket, list: () => $`${transcripts} repo ${repo}`.env(env).quiet().nothrow() };
}

test("session prints this session's log, not another session's", async () => {
  const { paths, run } = configWithLogs("-app/current.jsonl", "-app/other.jsonl", "-lib/another.jsonl");
  expect((await run("session")).stdout.toString()).toBe(`${paths[0]}\n`);
});

test("subagent prints the log of the subagent it is given", async () => {
  const { paths, run } = configWithLogs("-app/current/subagents/agent-a1.jsonl", "-app/current/subagents/agent-a2.jsonl", "-app/current.jsonl");
  expect((await run("subagent", "a1")).stdout.toString()).toBe(`${paths[0]}\n`);
});

test("session exits 1 when there is no log", async () => {
  const { run } = configWithLogs("-app/other.jsonl");
  const { exitCode, stdout } = await run("session");
  expect([exitCode, stdout.toString()]).toEqual([1, ""]);
});

test("subagent exits 1 for another session's subagent", async () => {
  const { run } = configWithLogs("-app/current.jsonl", "-app/other/subagents/agent-a1.jsonl");
  const { exitCode, stdout } = await run("subagent", "a1");
  expect([exitCode, stdout.toString()]).toEqual([1, ""]);
});

test.each([[[]], [["a1"]], [["session", "a1"]], [["subagent"]], [["subagent", ""]], [["repo", ".", "."]]])("exits 2 and lists nothing for the arguments %j", async (args: string[]) => {
  const { run } = configWithLogs("-app/current.jsonl");
  const { exitCode, stdout } = await run(...args);
  expect([exitCode, stdout.toString()]).toEqual([2, ""]);
});

test("repo lists sessions of the repository, its folders, and its worktrees, newest first", async () => {
  const { repo, worktree, log, list } = await repoWithMergedWorktree();
  const old = log("old.jsonl", repo, 3);
  const recent = log("recent.jsonl", worktree, 1);
  const middle = log("middle.jsonl", join(repo, "src"), 2);
  expect((await list()).stdout.toString().trim().split("\n")).toEqual([recent, middle, old]);
});

test("repo leaves out another project whose folder name is the same", async () => {
  const { root, repo, log, list } = await repoWithMergedWorktree();
  const inside = log("inside.jsonl", join(repo, "src"), 1);
  log("sibling.jsonl", join(root, "app-src"), 1);
  expect((await list()).stdout.toString().trim()).toBe(inside);
});

test("repo exits 1 when the repository has no sessions", async () => {
  const { root, log, list } = await repoWithMergedWorktree();
  log("other.jsonl", join(root, "other"), 1);
  expect((await list()).exitCode).toBe(1);
});

test("a merged worktree is safe only when session logs could be read", async () => {
  const { repo, log, bucket } = await repoWithMergedWorktree();
  expect(await bucket()).toBe("review");
  log("main.jsonl", repo, 1);
  expect(await bucket()).toBe("safe");
});

test("a worktree that a recent subagent worked in is not safe", async () => {
  const { repo, worktree, log, bucket } = await repoWithMergedWorktree();
  const session = log("main.jsonl", repo, 1);
  const subagent = join(session.replace(/\.jsonl$/, ""), "subagents", "agent-1.jsonl");
  mkdirSync(dirname(subagent), { recursive: true });
  writeFileSync(subagent, `{"cwd":"${worktree}"}\n`);
  expect(await bucket()).toBe("verify-recent-chat");
});
