import { $ } from "bun";
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const script = join(import.meta.dir, "check-defaults.sh");

async function check(rule: string | undefined) {
  const home = mkdtempSync(join(tmpdir(), "tstack-check-"));
  if (rule !== undefined) {
    mkdirSync(join(home, ".claude"));
    writeFileSync(join(home, ".claude", "tstack-models.md"), rule);
  }
  return (await $`${script}`.env({ ...process.env, HOME: home }).text()).trimEnd();
}

test("says nothing before setup has run", async () => {
  expect(await check(undefined)).toBe("");
});

test("says nothing for a rule at the current defaults version", async () => {
  expect(await check("# defaults: 3\n# budget: large (xhigh)\n")).toBe("");
});

test("asks for a rerun when an older setup wrote the rule", async () => {
  for (const rule of ["# defaults: 2\n# budget: large (xhigh)\n", "# budget: medium (high)\n"]) {
    expect(JSON.parse(await check(rule)).systemMessage).toContain("rerun /tstack:setup-tstack");
  }
});
