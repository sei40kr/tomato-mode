import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "bun:test";
import { applyPatches, importedSkills, merge, rename, renderMarkdown, residualTerms, skillsClaudeRuns, upstreamTerms } from "./sync.mjs";

const buf = (text) => Buffer.from(text);

test("renderMarkdown edits the parsed frontmatter and swaps only paths and names in the body", () => {
  assert.equal(
    renderMarkdown("agents/tomato-agent.md", "---\nname: poteto-agent\nmodel: claude-opus-5-5-xhigh-fast\n---\nCall `Task` as `generalPurpose` or `AskQuestion` on `claude-opus-5-5-xhigh-fast` and read ~/.cursor/plugins/ for pstack.\n"),
    "---\nname: tomato-agent\nmodel: opus\neffort: xhigh\n---\nCall `Task` as `general-purpose` or `AskUserQuestion` on `opus xhigh` and read ~/.claude/plugins/ for tstack.\n",
  );
  assert.equal(renderMarkdown("skills/tomato-mode/SKILL.md", "---\nname: s\ndisable-model-invocation: true\n---\nBody.\n"), "---\nname: s\n---\nBody.\n");
});

test("renderMarkdown makes a skill Claude runs startable and keeps it out of Claude's skill list", () => {
  const hidden = "---\nname: tdd\ndescription: d\ndisable-model-invocation: true\n---\nBody.\n";
  assert.equal(renderMarkdown("skills/tdd/SKILL.md", hidden, new Set(["tdd"])), "---\nname: tdd\nmetadata:\n  description: d\n---\nBody.\n");
  assert.equal(renderMarkdown("skills/tdd/SKILL.md", hidden), hidden);
  // Upstream lists this one for Claude to pick, so it keeps its description.
  const listed = "---\nname: tdd\ndescription: d\n---\nBody.\n";
  assert.equal(renderMarkdown("skills/tdd/SKILL.md", listed, new Set(["tdd"])), listed);
});

test("skillsClaudeRuns finds the skills that other skills run", () => {
  const skill = (name, text = "") => [`skills/${name}/SKILL.md`, buf(text)];
  const tree = new Map([
    skill("mode", "Run the **bold** skill, `quoted`, `/slash`, and [linked](../linked/SKILL.md). See `self words` and why."),
    ["skills/mode/playbooks/p.md", buf("Then `tstack:full`.")],
    ["agents/a.md", buf("Use `by-agent`.")],
    ["docs/guide/g.md", buf("Type `/for-user`.")],
    skill("tomato-help", "Pick `/for-user`."),
    skill("ketchup", "Use `/bro`'s voice."),
    skill("self", "I am `/self`."),
    ...["bold", "quoted", "slash", "linked", "full", "by-agent", "for-user", "bro", "why", "principle-p"].map((name) => skill(name)),
  ]);
  assert.deepEqual([...skillsClaudeRuns(tree)].sort(), ["bold", "by-agent", "full", "linked", "principle-p", "quoted", "slash"]);
});

test("every shipped skill that Claude runs is startable and unlisted", () => {
  const dir = join(import.meta.dir, "..", "plugins", "tstack");
  const tree = new Map(readdirSync(dir, { recursive: true }).filter((path) => path.endsWith(".md")).map((path) => [path, readFileSync(join(dir, path))]));
  // Upstream has Claude pick these from its skill list. The Tomato output style loads tomato-mode.
  const listed = ["control-cli", "control-ui", "deslop", "setup-tstack", "tomato-mode"];
  const carried = [];
  for (const name of skillsClaudeRuns(tree)) {
    const fields = Bun.YAML.parse(tree.get(`skills/${name}/SKILL.md`).toString("utf8").split("\n---\n")[0].slice(4));
    for (const field of ["disable-model-invocation", ...(listed.includes(name) ? [] : ["description"])]) if (field in fields) carried.push(`${name}: ${field}`);
  }
  assert.deepEqual(carried, []);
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

test("residualTerms finds the cloud agent spellings upstream's list misses", () => {
  const dir = mkdtempSync(join(tmpdir(), "tstack-test-"));
  try {
    writeFileSync(join(dir, "a.md"), "A cloud subagent.\nA cloud-agent URL.\nA cloud session.\n");
    assert.deepEqual(residualTerms(dir, ["a.md"], []), ["a.md:1: cloud subagent", "a.md:2: cloud subagent"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("applyPatches applies a Patch and reports one whose lines upstream changed", async () => {
  const patch = "Why.\n\n--- a/s/SKILL.md\n+++ b/s/SKILL.md\n@@ -1,3 +1,2 @@\n # T\n-Drop me.\n Keep me.\n";
  const tree = new Map([["s/SKILL.md", buf("# T\nDrop me.\nKeep me.\n")]]);
  assert.deepEqual(await applyPatches(tree, [{ name: "drop.patch", text: patch }]), []);
  assert.equal(tree.get("s/SKILL.md").toString(), "# T\nKeep me.\n");

  const changed = new Map([["s/SKILL.md", buf("# T\nDrop me, reworded.\nKeep me.\n")]]);
  const failed = await applyPatches(changed, [{ name: "drop.patch", text: patch }]);
  assert.equal(failed.length, 1);
  assert.match(failed[0], /^drop\.patch: /);
  assert.equal(changed.get("s/SKILL.md").toString(), "# T\nDrop me, reworded.\nKeep me.\n");
});
