#!/usr/bin/env node
// Sync: import cursor/plugins' pstack, plus the cursor-team-kit skills it depends on, into plugins/tstack.
//
// Usage: node sync/sync.mjs [--ref <upstream ref>]
//
// Each upstream file is rendered (selected, renamed, rewritten), then merged three ways against what is in
// plugins/tstack, with the rendering of the Upstream pin as the base. A local edit survives until upstream
// changes the same lines. Exits 1 when a Sync needs a Review PR: a conflict, a Residual term, or a change
// in the set of imported skills.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ALLOWED, CURSOR_RULES, EXCLUDED_EDGES, IGNORED_UPSTREAM_TERMS, RENAMES } from "./rules.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "plugins", "tstack");
const PIN = join(ROOT, "sync", "upstream.json");
const CACHE = join(ROOT, ".cache", "cursor-plugins.git");
const REPOSITORY = "https://github.com/cursor/plugins";
const HOME = "https://github.com/sei40kr/tomato-mode";
const GENERATOR = "scripts/generate-pstack-harness-trees.mjs";
// docs/harness holds the Cursor-to-Claude-Code adapter, which tstack replaces by rewriting (ADR 0001).
// README.md is the author's first-person pitch for pstack; NOTICE.md and the repository README stand in for it.
const PSTACK_KEPT = /^pstack\/(skills\/|agents\/|docs\/guide\/|LICENSE$)/;

const git = (...args) => execFileSync("git", ["--git-dir", CACHE, ...args], { maxBuffer: 1 << 30 });

function fetchUpstream(ref) {
  if (!existsSync(CACHE)) execFileSync("git", ["clone", "--bare", "--quiet", REPOSITORY, CACHE], { stdio: "inherit" });
  git("fetch", "--quiet", "origin", ref);
  return git("rev-parse", "FETCH_HEAD").toString().trim();
}

// The upstream files tstack can draw from at `commit`, keyed by repository path.
function readUpstream(commit) {
  const paths = git("ls-tree", "-r", "-z", "--name-only", commit, "--", "pstack", "cursor-team-kit/skills", "cursor-team-kit/LICENSE", GENERATOR)
    .toString()
    .split("\0")
    .filter(Boolean);
  const out = execFileSync("git", ["--git-dir", CACHE, "cat-file", "--batch"], {
    input: paths.map((path) => `${commit}:${path}`).join("\n") + "\n",
    maxBuffer: 1 << 30,
  });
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
// name of a skill that exists, minus EXCLUDED_EDGES.
export function importedSkills(files) {
  const pstack = new Set(skillNames(files, "pstack/skills/"));
  const kit = skillNames(files, "cursor-team-kit/skills/").filter((name) => !pstack.has(name));
  const excluded = new Set(EXCLUDED_EDGES.map(([from, to]) => `${from}>${to}`));
  const quoted = (text, from) =>
    kit.filter((name) => !excluded.has(`${from}>${name}`) && (text.includes(`\`${name}\``) || text.includes(`\`/${name}\``)));
  const found = new Set([...pstack].flatMap((name) => quoted(skillText(files, "pstack/skills/", name), name)));
  for (const name of found) for (const next of quoted(skillText(files, "cursor-team-kit/skills/", name), name)) found.add(next);
  return [...found].sort();
}

export const rename = (text) => RENAMES.reduce((out, [find, replace]) => out.replace(find, replace), text);

export function rewrite(path, text) {
  for (const rule of CURSOR_RULES) {
    if (rule.only && !rule.only.test(path)) continue;
    for (const [find, replace] of rule.rewrites) text = text.replace(find, replace);
  }
  return rename(text);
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

// The plugin tree that `files` renders to, keyed by path under plugins/tstack.
export function render(files, imported) {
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
    to = rename(to);
    put(to, to.endsWith(".md") ? Buffer.from(rewrite(to, bytes.toString("utf8"))) : bytes);
  }
  return tree;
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
export function merge(dir, base, theirs) {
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
      const result = spawnSync("git", ["merge-file", "-p", "-L", "tstack", "-L", "upstream pin", "-L", "upstream", temp("ours", ours), temp("base", b), temp("theirs", t)], { maxBuffer: 1 << 28 });
      if (result.status === null || result.status > 127) throw new Error(`git merge-file failed on ${path}: ${result.stderr}`);
      write(file, result.stdout);
      if (result.status > 0) conflicts.push(`${path}: ${result.status} conflict(s) marked in the file`);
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
  return terms.filter(({ key }) => !IGNORED_UPSTREAM_TERMS.has(key));
}

export function residualTerms(dir, paths, terms) {
  const allowed = (path, line) => ALLOWED.some((a) => (a.path.endsWith("/") ? path.startsWith(a.path) : path === a.path) && a.line.test(line));
  const found = [];
  for (const path of paths) {
    const file = join(dir, path);
    if (!path.endsWith(".md") || !existsSync(file)) continue;
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, index) => {
        for (const { key, re } of terms) if (re.test(line) && !allowed(path, line)) found.push(`${path}:${index + 1}: ${key}`);
      });
  }
  return found;
}

// The last committed Sync: its pin, and its rendering by the sync code and rules of that commit. Rendering
// with today's rules instead would hide a rule change from every file upstream has not changed since.
async function lastSync() {
  const show = (rev, path) => execFileSync("git", ["-C", ROOT, "show", `${rev}:${path}`]);
  const rev = execFileSync("git", ["-C", ROOT, "log", "-1", "--format=%H", "--", "sync/upstream.json"]).toString().trim();
  if (!rev) return { base: new Map() };
  const pin = JSON.parse(show(rev, "sync/upstream.json").toString("utf8"));
  const dir = mkdtempSync(join(tmpdir(), "tstack-sync-"));
  try {
    for (const name of ["sync.mjs", "rules.mjs"]) writeFileSync(join(dir, name), show(rev, `sync/${name}`));
    const then = await import(pathToFileURL(join(dir, "sync.mjs")).href);
    const files = readUpstream(pin.commit);
    return { pin, base: then.render(files, then.importedSkills(files)) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  const ref = process.argv.includes("--ref") ? process.argv[process.argv.indexOf("--ref") + 1] : "main";
  const commit = fetchUpstream(ref);
  const { pin, base } = await lastSync();
  const files = readUpstream(commit);
  const imported = importedSkills(files);
  const theirs = render(files, imported);

  const conflicts = merge(OUT, base, theirs);
  const terms = [
    ...upstreamTerms(files.get(GENERATOR).toString("utf8")),
    ...CURSOR_RULES.filter((rule) => rule.term).map((rule) => ({ key: rule.term.source, re: rule.term })),
  ];
  const residuals = residualTerms(OUT, theirs.keys(), terms);
  const importsChanged = pin !== undefined && pin.importedSkills.join() !== imported.join();
  writeFileSync(PIN, JSON.stringify({ repository: REPOSITORY, commit, importedSkills: imported }, null, 2) + "\n");

  console.log(`Synced ${REPOSITORY} ${pin ? `${pin.commit.slice(0, 12)}..` : ""}${commit.slice(0, 12)} into plugins/tstack.`);
  console.log(`Imported skills: ${imported.join(", ") || "none"}${importsChanged ? ` (was: ${pin.importedSkills.join(", ")})` : ""}`);
  for (const [title, lines] of [["Conflicts", conflicts], ["Residual terms", residuals]]) {
    if (lines.length > 0) console.log(`\n${title} (${lines.length}):\n${lines.map((line) => `  ${line}`).join("\n")}`);
  }
  if (conflicts.length > 0 || residuals.length > 0 || importsChanged) process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
