import { $ } from "bun";
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const script = join(import.meta.dir, "model.sh");

async function model(rule: string | undefined, role: string, fallback: string) {
  const home = mkdtempSync(join(tmpdir(), "tstack-model-"));
  if (rule !== undefined) {
    mkdirSync(join(home, ".claude"));
    writeFileSync(join(home, ".claude", "tstack-models.md"), rule);
  }
  return (await $`${script} ${role} ${fallback}`.env({ ...process.env, HOME: home }).text()).trimEnd();
}

const rule = "# defaults: 3\n# budget: medium (high)\narena runners: opus high, opus medium\nfeature, refactoring : sonnet high";

test("without a rule, a role gets its default", async () => {
  expect(await model(undefined, "swarm workers", "opus high")).toBe("opus high");
});

test("a role the user kept gets the user's value", async () => {
  expect(await model(rule, "arena runners", "fable high, opus high")).toBe("opus high, opus medium");
  expect(await model(rule, "feature, refactoring", "opus xhigh")).toBe("sonnet high");
});

test("a role the user deleted gets its default", async () => {
  expect(await model(rule, "arena cross-judge pool", "opus high, gemini-4-neon-xhigh")).toBe("opus high, gemini-4-neon-xhigh");
});
