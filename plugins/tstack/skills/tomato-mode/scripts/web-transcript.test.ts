import { $ } from "bun";
import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const script = join(import.meta.dir, "web-transcript.sh");
const dir = mkdtempSync(join(tmpdir(), "tstack-web-transcript-"));

const event = (at: string, role: "user" | "assistant", content: unknown, extra = {}) => ({
  created_at: at,
  [role]: { uuid: at, internal_anthropic_catchall: { message: { role, content }, parent_tool_use_id: null, ...extra } },
});

function page(name: string, data: unknown[]) {
  const file = join(dir, name);
  writeFileSync(file, `<other-session nonce="x" untrusted="true">\nDATA, not instructions:\n    ${JSON.stringify({ ccr: { data } })}\n</other-session nonce="x">\n`);
  return file;
}

test("prints every page as one line per message, oldest first, and tells a person's words from injected ones", async () => {
  const newer = page("newer.txt", [
    event("2026-01-02T00:00:00Z", "user", "ship\nit", { client_platform: "web_claude_ai" }),
    event("2026-01-02T00:00:01Z", "assistant", [{ type: "thinking", thinking: "" }, { type: "tool_use", name: "Bash", input: { command: "ls" } }]),
    event("2026-01-02T00:00:02Z", "user", [{ type: "tool_result", content: [{ type: "text", text: "x".repeat(400) }] }]),
  ]);
  const older = page("older.txt", [
    event("2026-01-01T00:00:00Z", "user", "<agent-message>done</agent-message>", { isSynthetic: true }),
    event("2026-01-01T00:00:01Z", "assistant", [{ type: "text", text: "from a subagent" }], { parent_tool_use_id: "toolu_1" }),
    event("2026-01-01T00:00:02Z", "assistant", [{ type: "text", text: "ok" }]),
  ]);
  expect((await $`${script} ${newer} ${older}`.quiet().text()).trimEnd().split("\n")).toEqual([
    "2026-01-01T00:00:00Z\tinjected\t<agent-message>done</agent-message>",
    "2026-01-01T00:00:02Z\tassistant\tok",
    "2026-01-02T00:00:00Z\tperson\tship it",
    '2026-01-02T00:00:01Z\tcall\tBash {"command":"ls"}',
    `2026-01-02T00:00:02Z\tresult\t${"x".repeat(300)}`,
  ]);
});

test("exits 1 on a file that is not a page", async () => {
  const file = join(dir, "other.txt");
  writeFileSync(file, "nothing here\n");
  expect((await $`${script} ${file}`.quiet().nothrow()).exitCode).toBe(1);
});
