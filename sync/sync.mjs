#!/usr/bin/env bun
// Sync: import cursor/plugins' pstack, plus the cursor-team-kit skills it depends on, into plugins/tstack.
//
// Usage: bun sync/sync.mjs [--ref <upstream branch, tag, or full commit SHA>]
//
// Each upstream file is rendered (selected, renamed, rewritten), then merged three ways against what is in
// plugins/tstack, with the rendering of the Upstream pin as the base. A local edit survives until upstream
// changes the same lines. Exits 2 when a Sync needs a Review PR: a conflict, a Residual term, a Patch that
// no longer applies, or a change in the set of imported skills. Any other failure exits 1.
import { $ } from "bun";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const OUT = join(ROOT, "plugins", "tstack");
const PIN = join(ROOT, "sync", "upstream.json");
const PATCHES = "sync/patches";
const CACHE = join(ROOT, ".cache", "cursor-plugins.git");
const REPOSITORY = "https://github.com/cursor/plugins";
const HOME = "https://github.com/sei40kr/tomato-mode";
const GENERATOR = "scripts/generate-pstack-harness-trees.mjs";
// docs/harness holds the Cursor-to-Claude-Code adapter, which tstack replaces by rewriting (ADR 0001).
// README.md is the author's first-person pitch for pstack; NOTICE.md and the repository README stand in for it.
const PSTACK_KEPT = /^pstack\/(skills\/|agents\/|docs\/guide\/|LICENSE$)/;

async function fetchUpstream(ref) {
  if (!existsSync(CACHE)) await $`git clone --bare --quiet ${REPOSITORY} ${CACHE}`;
  await $`git --git-dir ${CACHE} fetch --quiet origin ${ref}`;
  return (await $`git --git-dir ${CACHE} rev-parse FETCH_HEAD`.text()).trim();
}

// The upstream files tstack can draw from at `commit`, keyed by repository path.
export async function readUpstream(commit) {
  const listed = await $`git --git-dir ${CACHE} ls-tree -r -z --name-only ${commit} -- pstack cursor-team-kit/skills cursor-team-kit/LICENSE ${GENERATOR}`.text();
  const paths = listed.split("\0").filter(Boolean);
  const request = Buffer.from(paths.map((path) => `${commit}:${path}\n`).join(""));
  const out = Buffer.from(await $`git --git-dir ${CACHE} cat-file --batch < ${request}`.arrayBuffer());
  const files = new Map();
  let at = 0;
  for (const path of paths) {
    const newline = out.indexOf(10, at);
    const [, type, size] = out.subarray(at, newline).toString().split(" ");
    if (type !== "blob") throw new Error(`${commit}:${path} is a ${type}, not a file`);
    files.set(path, out.subarray(newline + 1, newline + 1 + Number(size)));
    at = newline + 1 + Number(size) + 1;
  }
  return files;
}

const skillNames = (files, prefix) =>
  [...files.keys()].flatMap((path) => path.match(new RegExp(`^${prefix}([^/]+)/SKILL\\.md$`))?.slice(1) ?? []);

function skillText(files, prefix, name) {
  const texts = [];
  for (const [path, bytes] of files) if (path.startsWith(`${prefix}${name}/`) && path.endsWith(".md")) texts.push(bytes.toString("utf8"));
  return texts.join("\n");
}

// The cursor-team-kit skills pstack depends on, directly or through each other. An edge is a backquoted
// name of a skill that exists.
export function importedSkills(files) {
  const pstack = new Set(skillNames(files, "pstack/skills/"));
  const kit = skillNames(files, "cursor-team-kit/skills/").filter((name) => !pstack.has(name));
  const quoted = (text, from) =>
    kit.filter((name) => {
      // control-ui names verify-this as one of its users, not as a skill it needs.
      if (from === "control-ui" && name === "verify-this") return false;
      return text.includes(`\`${name}\``) || text.includes(`\`/${name}\``);
    });
  const found = new Set([...pstack].flatMap((name) => quoted(skillText(files, "pstack/skills/", name), name)));
  for (const name of found) for (const next of quoted(skillText(files, "cursor-team-kit/skills/", name), name)) found.add(next);
  return [...found].sort();
}

// References to a skill that do not tell Claude to run it, as [the skill whose text it is in, the skill it names].
const NOT_RUN = [
  // Borrows the voice of bro, not its task.
  ["ketchup", "bro"],
  // Tell the user which skill to run next.
  ["create-formal-verification-skill", "maintain-formal-verification-skill"],
  ["create-verification-skill", "maintain-verification-skill"],
  ["recall", "automate-me"],
  // Says that its cloud rules cover the worker in-cloud starts.
  ["tomato-mode", "in-cloud"],
];

// The skills in `tree` that another skill or an agent tells Claude to run, so that Claude has to be able to start them.
// A reference is a bold or backquoted name, or a link to the skill. It is read from the text, so a skill that upstream
// starts to run is found on the next Sync.
export function skillsClaudeRuns(tree) {
  const names = [...tree.keys()].flatMap((path) => path.match(/^skills\/([^/]+)\/SKILL\.md$/)?.slice(1) ?? []);
  // tomato-mode names the principles by title only.
  const found = new Set(names.filter((name) => name.startsWith("principle-")));
  for (const [path, bytes] of tree) {
    const [, from] = path.match(/^skills\/([^/]+)\/.*\.md$/) ?? path.match(/^agents\/(.+)\.md$/) ?? [];
    // tomato-help lists every skill for the user to pick from.
    if (from === undefined || from === "tomato-help") continue;
    const text = bytes.toString("utf8");
    for (const name of names) {
      if (name === from || NOT_RUN.some(([source, target]) => source === from && target === name)) continue;
      if (text.includes(`**${name}**`) || text.includes(`/${name}/SKILL.md`) || new RegExp(`\`/?(?:[pt]stack:)?${name}\``).test(text)) found.add(name);
    }
  }
  return found;
}

// Upstream names, swapped for tstack's in rendered paths, Markdown, and manifests. "poteto" alone names the author and stays.
export function rename(text) {
  return text
    .replaceAll("pstack@cursor-plugins", "tstack@tomato-mode")
    .replaceAll("setup-pstack", "setup-tstack")
    .replaceAll("pstack-models", "tstack-models")
    .replaceAll("poteto-mode", "tomato-mode")
    .replaceAll("poteto-agent", "tomato-agent")
    .replaceAll("poteto-help", "tomato-help")
    .replace(/(?<![\w.-])\/pstack:/g, "/tstack:")
    // Not inside a URL or path such as github.com/cursor/plugins/tree/main/pstack.
    .replace(/(?<![\w./@-])pstack(?!\w)/g, "tstack");
}

// A Markdown file as tstack ships it. The frontmatter is parsed, edited as fields, and written back; the body gets
// Claude Code's paths and tstack's names. Any other change to the text is a Patch. `started` is the result of
// skillsClaudeRuns.
export function renderMarkdown(path, text, started = new Set()) {
  if (!text.startsWith("---\n")) return rename(swapPaths(swapIdentifiers(text)));
  const end = text.indexOf("\n---\n", 3);
  if (end === -1) throw new Error(`${path}: frontmatter has no closing ---`);
  const fields = Bun.YAML.parse(text.slice(4, end + 1)) ?? {};
  if (typeof fields.name === "string") fields.name = rename(fields.name);
  if (typeof fields.description === "string") fields.description = rename(swapIdentifiers(fields.description));
  if (typeof fields.model === "string" && fields.model.startsWith("claude-")) {
    // Cursor's claude-<family>-<major>-<minor>-<effort>[-fast] is Claude Code's model and effort, as in swapIdentifiers.
    const [, family, , , effort] = fields.model.split("-");
    fields.model = family;
    fields.effort = effort;
  }
  // Cursor's agent reads the file of a skill that carries disable-model-invocation, but Claude Code refuses to start it.
  // Without a description too, the skill stays out of Claude's skill list, and Claude can still start it by name.
  const [, skill] = path.match(/^skills\/([^/]+)\/SKILL\.md$/) ?? [];
  if (path !== "skills/tomato-mode/SKILL.md" && started.has(skill) && fields["disable-model-invocation"] === true) {
    delete fields["disable-model-invocation"];
    // Kept where Claude Code does not read it, so that a Sync still shows when upstream changes it.
    fields.metadata = { ...fields.metadata, description: fields.description };
    delete fields.description;
  }
  // The Tomato output style loads tomato-mode through the Skill tool, which this field blocks.
  if (path === "skills/tomato-mode/SKILL.md") delete fields["disable-model-invocation"];
  return `---\n${Bun.YAML.stringify(fields, null, 2).trimEnd()}\n---\n${rename(swapPaths(swapIdentifiers(text.slice(end + 5))))}`;
}

// Cursor identifiers that each have one Claude Code counterpart.
function swapIdentifiers(text) {
  return (
    text
      .replaceAll("generalPurpose", "general-purpose")
      .replaceAll("AskQuestion", "AskUserQuestion")
      // claude-<family>-<major>-<minor>-<effort>[-fast] is Claude Code's model and effort, such as `opus xhigh`. Claude Code has no fast variant.
      .replace(/\bclaude-(opus|sonnet|haiku|fable)-\d+-\d+-(low|medium|high|xhigh|max)(?:-fast)?\b/g, "$1 $2")
  );
}

function swapPaths(text) {
  return text
    .replaceAll("~/.cursor/rules/pstack-models.mdc", "~/.claude/tstack-models.md")
    .replaceAll("pstack-models.mdc", "tstack-models.md")
    .replaceAll(".cursor/skills/", ".claude/skills/")
    .replaceAll("~/.cursor/plugins/", "~/.claude/plugins/");
}

function manifest(bytes) {
  // No version: Claude Code then updates the plugin on every commit of this repository.
  const { version, ...upstream } = JSON.parse(bytes.toString("utf8"));
  const out = {
    ...upstream,
    name: "tstack",
    description: "A fork of pstack by Lauren Tan, rewritten for Claude Code: rigorous agent workflows you can parallelize with confidence.",
    // The author of this fork; NOTICE.md credits the upstream authors.
    author: { name: "Seong Yong-ju", url: "https://github.com/sei40kr" },
    homepage: HOME,
    repository: HOME,
    keywords: upstream.keywords?.map(rename),
  };
  return Buffer.from(JSON.stringify(out, null, 2) + "\n");
}

// The upstream files tstack ships, keyed by their path under plugins/tstack, with upstream's text.
export function select(files, imported) {
  const tree = new Map();
  const put = (path, bytes) => {
    if (tree.has(path)) throw new Error(`two upstream files render to ${path}`);
    tree.set(path, bytes);
  };
  for (const [path, bytes] of files) {
    let to;
    if (path === "pstack/plugin.json") {
      put(".claude-plugin/plugin.json", manifest(bytes));
      continue;
    } else if (PSTACK_KEPT.test(path)) to = path.slice("pstack/".length);
    else if (path === "cursor-team-kit/LICENSE" && imported.length > 0) to = "LICENSE-cursor-team-kit";
    else if (imported.includes(path.split("/")[2]) && path.startsWith("cursor-team-kit/skills/")) to = path.slice("cursor-team-kit/".length);
    else continue;
    put(rename(to), bytes);
  }
  return tree;
}

// The plugin tree tstack ships: upstream's text with the Patches applied, then with Claude Code's paths, names,
// identifiers, and frontmatter. `unapplied` lists the Patches that no longer apply.
export async function render(files, imported, patches) {
  const tree = select(files, imported);
  const unapplied = await applyPatches(tree, patches);
  const started = skillsClaudeRuns(tree);
  for (const [path, bytes] of tree) if (path.endsWith(".md")) tree.set(path, Buffer.from(renderMarkdown(path, bytes.toString("utf8"), started)));
  return { tree, unapplied };
}

// The Patches in sync/patches at `rev`, or in the working tree without one, in the order they apply.
async function readPatches(rev) {
  const names = rev
    ? (await $`git -C ${ROOT} ls-tree --name-only ${rev} -- ${PATCHES}/`.text()).split("\n").map((path) => path.slice(PATCHES.length + 1))
    : existsSync(join(ROOT, PATCHES)) ? readdirSync(join(ROOT, PATCHES)) : [];
  const read = async (name) => (rev ? await $`git -C ${ROOT} show ${rev}:${PATCHES}/${name}`.text() : readFileSync(join(ROOT, PATCHES, name), "utf8"));
  return Promise.all(names.filter((name) => name.endsWith(".patch")).sort().map(async (name) => ({ name, text: await read(name) })));
}

// Applies each Patch to the rendered `tree` in place. Returns the ones that no longer apply, which leave `tree` as it was.
export async function applyPatches(tree, patches) {
  const failed = [];
  for (const { name, text } of patches) {
    const paths = [...new Set([...text.matchAll(/^(?:---|\+\+\+) [ab]\/(.+)$/gm)].map(([, path]) => path))];
    const dir = mkdtempSync(join(tmpdir(), "tstack-patch-"));
    try {
      for (const path of paths) if (tree.has(path)) write(join(dir, path), tree.get(path));
      const { exitCode, stderr } = await $`git -C ${dir} apply - < ${Buffer.from(text)}`.quiet().nothrow();
      if (exitCode !== 0) {
        failed.push(`${name}: ${stderr.toString().trim().split("\n")[0]}`);
        continue;
      }
      for (const path of paths) existsSync(join(dir, path)) ? tree.set(path, readFileSync(join(dir, path))) : tree.delete(path);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  return failed;
}

const same = (a, b) => (a === undefined || b === undefined ? a === b : a.equals(b));
const binary = (bytes) => bytes !== undefined && bytes.includes(0);

function write(file, bytes) {
  if (bytes === undefined) return rmSync(file, { force: true });
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, bytes);
}

// Three-way merges `theirs` into `dir`, with `base` as the common ancestor. Returns the conflicts; a text
// conflict is written with git's markers, any other one keeps the local file.
export async function merge(dir, base, theirs) {
  const conflicts = [];
  const scratch = mkdtempSync(join(tmpdir(), "tstack-sync-"));
  const temp = (name, bytes) => (writeFileSync(join(scratch, name), bytes ?? ""), join(scratch, name));
  try {
    for (const path of new Set([...base.keys(), ...theirs.keys()])) {
      const [b, t] = [base.get(path), theirs.get(path)];
      const file = join(dir, path);
      const ours = existsSync(file) ? readFileSync(file) : undefined;
      if (same(b, t) || same(ours, t)) continue;
      if (same(ours, b)) {
        write(file, t);
        continue;
      }
      if (ours === undefined || t === undefined || binary(ours) || binary(b) || binary(t)) {
        conflicts.push(`${path}: changed here and upstream; kept the local file`);
        continue;
      }
      // Exits with the number of conflicts, or above 127 on an error.
      const { exitCode, stdout, stderr } = await $`git merge-file -p -L tstack -L ${"upstream pin"} -L upstream ${temp("ours", ours)} ${temp("base", b)} ${temp("theirs", t)}`.quiet().nothrow();
      if (exitCode > 127) throw new Error(`git merge-file failed on ${path}: ${stderr}`);
      write(file, stdout);
      if (exitCode > 0) conflicts.push(`${path}: ${exitCode} conflict(s) marked in the file`);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  return conflicts;
}

// Upstream's own list of Cursor terms, parsed (never run) from the harness generator.
export function upstreamTerms(source) {
  const entry = /\{\s*key:\s*"((?:[^"\\]|\\.)*)",\s*re:\s*\/((?:[^/\\\n]|\\.)+)\/([a-z]*)\s*\}/g;
  const terms = [...source.matchAll(entry)].map(([, key, pattern, flags]) => ({ key: JSON.parse(`"${key}"`), re: new RegExp(pattern, flags.replace("g", "")) }));
  if (terms.length === 0) throw new Error(`found no TERMS in ${GENERATOR}; its format changed`);
  // poteto-agent is renamed to tomato-agent; inherit-parent is a tstack-models.md value too; comment-sicko is the agent's name;
  // Claude Code's Agent tool takes run_in_background too.
  return terms.filter(({ key }) => !["poteto-agent", "inherit-parent", "comment-sicko", "`run_in_background: true`"].includes(key));
}

// Spellings of Cursor's cloud agents that upstream's list misses.
const MORE_TERMS = [{ key: "cloud subagent", re: /cloud[ -]subagent|cloud-agent/i }];

export function residualTerms(dir, paths, terms) {
  const allowed = (path, line) => {
    // make-bot-ui is a Gap as a whole, and says so in its Skip line.
    if (path.startsWith("skills/make-bot-ui/")) return true;
    if (path.startsWith("skills/typescript-best-practices/") && line.includes("readonly __brand")) return true;
    // A repository's Cursor rules are still prose to audit.
    return (path === "skills/no-prose/SKILL.md" || path === "docs/guide/09-make-it-yours.md") && line.includes("`.cursor/rules/**`");
  };
  const found = [];
  for (const path of paths) {
    const file = join(dir, path);
    if (!path.endsWith(".md") || !existsSync(file)) continue;
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, index) => {
        for (const { key, re } of [...terms, ...MORE_TERMS]) if (re.test(line) && !allowed(path, line)) found.push(`${path}:${index + 1}: ${key}`);
      });
  }
  return found;
}

// The last committed Sync: its pin, and its rendering by the sync code and Patches of that commit. Rendering
// with today's code instead would hide a change to it from every file upstream has not changed since.
async function lastSync() {
  const show = (rev, path) => $`git -C ${ROOT} show ${rev}:${path}`.arrayBuffer();
  const rev = (await $`git -C ${ROOT} log -1 --format=%H -- sync/upstream.json`.text()).trim();
  if (!rev) return { base: new Map() };
  const pin = JSON.parse(new TextDecoder().decode(await show(rev, "sync/upstream.json")));
  const dir = mkdtempSync(join(tmpdir(), "tstack-sync-"));
  try {
    for (const name of ["sync.mjs", "rules.mjs"]) {
      // Older sync code kept its rules in rules.mjs.
      const out = await $`git -C ${ROOT} show ${rev}:sync/${name}`.quiet().nothrow();
      if (out.exitCode === 0) writeFileSync(join(dir, name), out.stdout);
    }
    const then = await import(join(dir, "sync.mjs"));
    const files = await readUpstream(pin.commit);
    const patches = await readPatches(rev);
    const out = await then.render(files, then.importedSkills(files), patches);
    if (!(out instanceof Map)) return { pin, base: out.tree };
    // Older sync code rendered first and applied the Patches after.
    if (then.applyPatches) await then.applyPatches(out, patches);
    return { pin, base: out };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  const ref = process.argv.includes("--ref") ? process.argv[process.argv.indexOf("--ref") + 1] : "main";
  const commit = await fetchUpstream(ref);
  const { pin, base } = await lastSync();
  const files = await readUpstream(commit);
  const imported = importedSkills(files);
  const { tree: theirs, unapplied } = await render(files, imported, await readPatches());

  const conflicts = await merge(OUT, base, theirs);
  const residuals = residualTerms(OUT, theirs.keys(), upstreamTerms(files.get(GENERATOR).toString("utf8")));
  const importsChanged = pin !== undefined && pin.importedSkills.join() !== imported.join();
  writeFileSync(PIN, JSON.stringify({ repository: REPOSITORY, commit, importedSkills: imported }, null, 2) + "\n");

  console.log(`Synced ${REPOSITORY} ${pin ? `${pin.commit.slice(0, 12)}..` : ""}${commit.slice(0, 12)} into plugins/tstack.`);
  console.log(`Imported skills: ${imported.join(", ") || "none"}${importsChanged ? ` (was: ${pin.importedSkills.join(", ")})` : ""}`);
  for (const [title, lines] of [["Conflicts", conflicts], ["Patches that no longer apply", unapplied], ["Residual terms", residuals]]) {
    if (lines.length > 0) console.log(`\n${title} (${lines.length}):\n${lines.map((line) => `  ${line}`).join("\n")}`);
  }
  if (conflicts.length > 0 || unapplied.length > 0 || residuals.length > 0 || importsChanged) process.exit(2);
}

if (import.meta.main) await main();
