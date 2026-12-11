import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "bun:test";
import { importedSkills, merge, rename, rewrite, upstreamTerms } from "./sync.mjs";

const buf = (text) => Buffer.from(text);

test("rewrite fixes the article in front of Task and keeps the Agent call fields", () => {
  assert.equal(rewrite("skills/x/SKILL.md", "Start a Task subagent with `subagent_type: generalPurpose`."), "Start an Agent subagent with `subagent_type: general-purpose`.");
});

test("rewrite keeps the article right for a backquoted Task and a todolist", () => {
  assert.equal(rewrite("a.md", "pass to a `Task` subagent. Open a todolist with one entry."), "pass to an `Agent` subagent. Open a TaskCreate task list with one entry.");
});

test("rewrite capitalizes Bugbot only at the start of a sentence", () => {
  assert.equal(rewrite("a.md", "Bugbot flags it. Triage Bugbot skeptically."), "Review bot flags it. Triage review bot skeptically.");
});

test("rewrite substitutes CLAUDE_SKILL_DIR only in a SKILL.md", () => {
  const text = "put this file's absolute path in every `poteto-agent` prompt";
  assert.equal(rewrite("skills/poteto-mode/SKILL.md", text), "put `${CLAUDE_SKILL_DIR}/SKILL.md` in every `tomato-agent` prompt");
  assert.equal(rewrite("skills/poteto-mode/worker.md", text), "put this file's absolute path in every `tomato-agent` prompt");
});

test("rename leaves the author and upstream URLs alone", () => {
  assert.equal(
    rename("poteto's pstack: run /pstack:poteto-mode, see https://github.com/cursor/plugins/tree/main/pstack"),
    "poteto's tstack: run /tstack:tomato-mode, see https://github.com/cursor/plugins/tree/main/pstack",
  );
});

test("importedSkills follows quoted names transitively and skips excluded edges", () => {
  const files = new Map([
    ["pstack/skills/poteto-mode/SKILL.md", buf("Run `/deslop`, then `control-ui`.")],
    ["cursor-team-kit/skills/deslop/SKILL.md", buf("Uses `helper`.")],
    ["cursor-team-kit/skills/helper/SKILL.md", buf("")],
    ["cursor-team-kit/skills/control-ui/SKILL.md", buf("Evidence for `verify-this`.")],
    ["cursor-team-kit/skills/verify-this/SKILL.md", buf("")],
    ["cursor-team-kit/skills/unused/SKILL.md", buf("")],
  ]);
  assert.deepEqual(importedSkills(files), ["control-ui", "deslop", "helper"]);
});

test("merge keeps a local edit upstream did not touch, takes upstream edits, and marks a clash", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tstack-test-"));
  try {
    writeFileSync(join(dir, "kept.md"), "local edit\n");
    writeFileSync(join(dir, "taken.md"), "a\n");
    writeFileSync(join(dir, "clash.md"), "ours\n");
    writeFileSync(join(dir, "gone.md"), "x\n");
    const base = new Map([["kept.md", buf("a\n")], ["taken.md", buf("a\n")], ["clash.md", buf("a\n")], ["gone.md", buf("x\n")]]);
    const theirs = new Map([["kept.md", buf("a\n")], ["taken.md", buf("b\n")], ["clash.md", buf("theirs\n")], ["new.md", buf("n\n")]]);
    const conflicts = await merge(dir, base, theirs);
    assert.equal(readFileSync(join(dir, "kept.md"), "utf8"), "local edit\n");
    assert.equal(readFileSync(join(dir, "taken.md"), "utf8"), "b\n");
    assert.match(readFileSync(join(dir, "clash.md"), "utf8"), /<<<<<<< tstack/);
    assert.equal(existsSync(join(dir, "gone.md")), false);
    assert.equal(readFileSync(join(dir, "new.md"), "utf8"), "n\n");
    assert.deepEqual(conflicts, ["clash.md: 1 conflict(s) marked in the file"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("upstreamTerms parses regex literals without running the generator", () => {
  const source = 'const TERMS = [\n  { key: "`Task`", re: /`Task`|\\bTask (tool|subagent|call)/ },\n  { key: "`environment: \\"cloud\\"`", re: /environment: "(cloud|local)"/ },\n];';
  const terms = upstreamTerms(source);
  assert.deepEqual(terms.map((t) => t.key), ["`Task`", '`environment: "cloud"`']);
  assert.ok(terms[1].re.test('environment: "cloud"'));
});
