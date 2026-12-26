import { afterAll, beforeAll, expect, it } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveChecks } from "./github.ts";
import { readSnapshot } from "./policy.ts";
import { RestGitHubReader } from "./rest.ts";
import { parsePrNumber } from "./types.ts";

const context = { owner: "o", repo: "r", number: parsePrNumber(7) };
const directory = mkdtempSync(join(tmpdir(), "watch-pr-rest-"));
const path = process.env.PATH;

function serve(responses: Record<string, unknown>): void {
  writeFileSync(join(directory, "responses.json"), JSON.stringify(responses));
}
const pull = (fields: object = {}) => ({
  number: 7, state: "open", merged_at: null, mergeable: true, mergeable_state: "clean", draft: false,
  head: { sha: "abc", ref: "feature", repo: { full_name: "o/r" } },
  base: { ref: "main", repo: { full_name: "o/r" } }, ...fields,
});
const run = (name: string, conclusion: string | null) => ({
  name, status: conclusion === null ? "in_progress" : "completed", conclusion, details_url: "",
});
const open = (fields: object = {}) => ({
  "pulls/7": pull(),
  "pulls/7/reviews": [],
  "pulls/7/ccr/review_threads": [],
  "commits/abc/check-runs": { check_runs: [run("build", "success")] },
  "commits/abc/status": { statuses: [] },
  ...fields,
});
const snapshot = () =>
  readSnapshot({ reader: new RestGitHubReader(), context, pendingHistory: "include", allowDraft: false });

beforeAll(() => {
  writeFileSync(join(directory, "gh"), `#!${process.execPath}
const [api, url] = process.argv.slice(2);
const path = url.replace("repos/o/r/", "").replace(/\\?.*/, "");
const responses = JSON.parse(require("node:fs").readFileSync(${JSON.stringify(join(directory, "responses.json"))}, "utf8"));
if (api !== "api" || !(path in responses)) { console.error("refused: " + process.argv.slice(2).join(" ")); process.exit(1); }
let body = responses[path];
const page = Number(/[?&]page=(\\d+)/.exec(url)?.[1] ?? 1);
const cut = (list) => list.slice((page - 1) * 100, page * 100);
if (Array.isArray(body)) body = cut(body);
else for (const key of ["check_runs", "statuses"]) if (body[key]) body = { ...body, [key]: cut(body[key]) };
console.log(JSON.stringify(body));
`, { mode: 0o755 });
  process.env.PATH = `${directory}:${path}`;
});
afterAll(() => {
  process.env.PATH = path;
  rmSync(directory, { recursive: true, force: true });
});

it("reads an open PR with passing checks without GraphQL", async () => {
  serve(open());
  const read = await snapshot();
  expect(read.kind === "open" && [read.ci.kind, read.threads.length, read.facts.mergeable]).toEqual(["ci-clean", 0, "MERGEABLE"]);
});

it("reads a conflict, a merge, and a mergeability GitHub has not computed", async () => {
  serve(open({ "pulls/7": pull({ mergeable: false, mergeable_state: "dirty" }) }));
  expect((await snapshot()).facts).toMatchObject({ mergeable: "CONFLICTING", mergeStateStatus: "DIRTY" });
  serve(open({ "pulls/7": pull({ mergeable: null, mergeable_state: "unknown" }) }));
  expect((await snapshot()).facts.mergeable).toBe("UNKNOWN");
  serve({ "pulls/7": pull({ state: "closed", merged_at: "2026-01-01T00:00:00Z", mergeable: null, mergeable_state: "unknown" }) });
  expect((await snapshot()).kind).toBe("merged");
});

it("reads check runs past the first page and commit statuses", async () => {
  const passing = Array.from({ length: 100 }, (_, index) => run(`c${index}`, "success"));
  serve(open({ "commits/abc/check-runs": { check_runs: [...passing, run("last", "failure")] } }));
  expect((await snapshot()).kind === "open" && (await resolveChecks(new RestGitHubReader(), context)).checks.at(-1)).toMatchObject({ name: "last", kind: "failed" });
  serve(open({ "commits/abc/status": { statuses: [{ context: "ci", state: "pending", description: null, target_url: null }] } }));
  const read = await snapshot();
  expect(read.kind === "open" && read.ci.kind).toBe("ci-pending");
});

it("keeps a request for changes until the same reviewer approves", async () => {
  const review = (login: string, state: string) => ({ user: { login }, state });
  const decision = async (...reviews: object[]) => {
    serve(open({ "pulls/7/reviews": reviews }));
    return (await snapshot()).facts.reviewDecision;
  };
  expect(await decision(review("a", "CHANGES_REQUESTED"), review("b", "APPROVED"), review("a", "COMMENTED"))).toBe("CHANGES_REQUESTED");
  expect(await decision(review("a", "CHANGES_REQUESTED"), review("a", "APPROVED"))).toBeNull();
});

it("fails instead of dropping a review thread it cannot read", async () => {
  serve(open({ "pulls/7/ccr/review_threads": [{ id: 1, comments: [] }] }));
  await expect(snapshot()).rejects.toThrow("review thread.isResolved");
});
