import { $ } from "bun";
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const script = join(import.meta.dir, "current-transcript.sh");

function configWithLogs(...names: string[]) {
  const config = join(mkdtempSync(join(tmpdir(), "tstack-current-transcript-")), "my config");
  const paths = names.map((name) => join(config, "projects", name));
  for (const path of paths) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, "{}\n");
  }
  const run = (...args: string[]) => $`${script} ${args}`.env({ ...process.env, CLAUDE_CONFIG_DIR: config, CLAUDE_CODE_SESSION_ID: "current" }).quiet().nothrow();
  return { paths, run };
}

test("prints this session's log, not another session's", async () => {
  const { paths, run } = configWithLogs("-app/current.jsonl", "-app/other.jsonl", "-lib/another.jsonl");
  expect((await run()).stdout.toString()).toBe(`${paths[0]}\n`);
});

test("prints the log of the subagent it is given", async () => {
  const { paths, run } = configWithLogs("-app/current/subagents/agent-a1.jsonl", "-app/current/subagents/agent-a2.jsonl", "-app/current.jsonl");
  expect((await run("a1")).stdout.toString()).toBe(`${paths[0]}\n`);
});

test("exits 1 when there is no log", async () => {
  const { run } = configWithLogs("-app/other.jsonl");
  const { exitCode, stdout } = await run();
  expect([exitCode, stdout.toString()]).toEqual([1, ""]);
});
