#!/usr/bin/env bun
// Checks in real Claude Code sessions that Claude can start every skill another skill runs, and that none of them is in
// Claude's skill list. Claude Code does not document how a plugin skill without a description behaves, so run this after
// a Claude Code update. It needs a logged-in `claude` and spends tokens on Haiku.
//
// Usage: bun sync/check-skills.mjs
import { $, Glob } from "bun";
import { readdirSync, readFileSync, realpathSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { skillsClaudeRuns } from "./sync.mjs";

const PLUGIN = realpathSync(join(import.meta.dir, "..", "plugins", "tstack"));
const SKILLS_PER_SESSION = 8;

const tree = new Map(readdirSync(PLUGIN, { recursive: true }).filter((path) => path.endsWith(".md")).map((path) => [path, readFileSync(join(PLUGIN, path))]));
const source = (name) => tree.get(`skills/${name}/SKILL.md`).toString("utf8");
// A skill with a description and no disable-model-invocation, such as deslop, is one Claude picks from its list.
const listedByDesign = (name) => {
  const frontmatter = source(name).split("\n---\n")[0];
  return /^description:/m.test(frontmatter) && !/^disable-model-invocation:/m.test(frontmatter);
};
const unlisted = [...skillsClaudeRuns(tree)].filter((name) => !listedByDesign(name)).sort();

// The names in the skill list Claude saw, which only the session's log has. The init event lists the / menu instead.
async function skillList(session) {
  const projects = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "projects");
  for await (const path of new Glob(`*/${session}.jsonl`).scan(projects)) {
    const lists = readFileSync(join(projects, path), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line).attachment).filter((attachment) => attachment?.type === "skill_listing");
    if (lists.length > 0) return lists.flatMap(({ names }) => names);
  }
  throw new Error(`found no skill list in the log of session ${session}`);
}

// Starts each of `names` in one session. Returns what went wrong.
async function check(names) {
  const prompt = `Call the Skill tool once for each of these skills, one after another, with exactly these names. This tests that they start, so do not follow the instructions they load, and do not retry one that fails.\n${names.map((name) => `tstack:${name}`).join("\n")}`;
  const out = await $`claude -p --plugin-dir ${PLUGIN} --model haiku --output-format stream-json --verbose --allowedTools Skill -- ${prompt} < /dev/null`.cwd(tmpdir()).quiet().nothrow().text();
  const events = out.split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line));
  const session = events.find(({ subtype }) => subtype === "init")?.session_id;
  if (!session) throw new Error(`claude did not start: ${out.slice(0, 500)}`);
  const blocks = events.filter(({ type }) => type === "user").flatMap(({ message }) => (typeof message.content === "string" ? [{ type: "text", text: message.content }] : message.content));
  const texts = blocks.filter(({ type }) => type === "text").map(({ text }) => text);
  const listed = await skillList(session);
  const problems = [];
  for (const name of names) {
    if (listed.includes(`tstack:${name}`)) problems.push(`${name}: in Claude's skill list`);
    // The folder also proves that the skill came from this checkout, not from another installed tstack.
    const body = texts.find((text) => text.startsWith(`Base directory for this skill: ${join(PLUGIN, "skills", name)}\n`));
    if (body === undefined) {
      const error = blocks.find(({ type, is_error, content }) => type === "tool_result" && is_error && JSON.stringify(content).includes(`tstack:${name} `));
      problems.push(`${name}: did not start${error ? `: ${JSON.stringify(error.content)}` : ""}`);
      continue;
    }
    for (const [, role, fallback] of source(name).matchAll(/!`\S+\/model\.sh "([^"]+)" "([^"]+)"`/g)) {
      const model = (await $`${join(PLUGIN, "skills/setup-tstack/scripts/model.sh")} ${role} ${fallback}`.text()).trim();
      if (!body.includes(model) || body.includes("/model.sh")) problems.push(`${name}: does not show the ${role} model, ${model}`);
    }
  }
  return problems;
}

const batches = [];
for (let at = 0; at < unlisted.length; at += SKILLS_PER_SESSION) batches.push(unlisted.slice(at, at + SKILLS_PER_SESSION));
const problems = (await Promise.all(batches.map(check))).flat();
console.log(problems.length > 0 ? problems.join("\n") : `Claude started all ${unlisted.length} skills, and none is in its skill list.`);
if (problems.length > 0) process.exit(1);
