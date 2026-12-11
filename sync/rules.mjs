// Data for sync.mjs. Order matters: Cursor-term rules run before renames, so they can match upstream names.

// A rule is about one Cursor term: `term` finds it (and feeds the Residual term check),
// `rewrites` replace the phrasings we know. A phrasing no rewrite covers stays and is reported.
// `only` limits the rewrites to rendered paths that match it.
export const CURSOR_RULES = [
  {
    term: /`Task`|\bTask (tool|subagent|call|spawn)/,
    rewrites: [
      [/\ba Task (tool|subagent|call|spawn)/g, "an Agent $1"],
      [/\ba `Task`/g, "an `Agent`"],
      [/`Task`/g, "`Agent`"],
      [/\bTask (tool|subagent|call|spawn)/g, "Agent $1"],
    ],
  },
  { term: /AskQuestion/, rewrites: [[/AskQuestion/g, "AskUserQuestion"]] },
  { term: /generalPurpose/, rewrites: [[/generalPurpose/g, "general-purpose"]] },
  {
    // Claude Code subagents run in the background by default.
    term: /run_in_background/,
    rewrites: [
      [/ with `run_in_background: true`,/g, ","],
      [/`run_in_background: true`, /g, ""],
    ],
  },
  {
    term: /readonly: (true|false)|\breadonly (judge|subagent|strips)/,
    rewrites: [
      [/`subagent_type: general-purpose` and `readonly: true`/g, '`subagent_type: "tstack:reviewer"`'],
      [/\bone readonly judge\b/g, "one `tstack:reviewer` judge"],
      [/`readonly: true`/g, '`subagent_type: "tstack:reviewer"`'],
    ],
  },
  { term: /`resume`/, rewrites: [[/`resume`/g, "`SendMessage`"]] },
  {
    term: /\btodo ?list\b/i,
    rewrites: [
      [/\bOpen a todo ?list\b/g, "Open a TaskCreate task list"],
      [/\b(the|a) todo ?list\b/gi, "$1 task list"],
    ],
  },
  {
    // Claude Code takes the model family and the effort as two fields, and has no -fast variant.
    term: /\bclaude-(opus|sonnet|haiku|fable)-\d+-\d+-(low|medium|high|xhigh|max)/,
    rewrites: [[/\bclaude-(opus|sonnet|haiku|fable)-\d+-\d+-(low|medium|high|xhigh|max)(?:-fast)?\b/g, "$1 $2"]],
  },
  {
    term: /\.cursor\/|\.mdc\b/,
    rewrites: [
      [/~\/\.cursor\/rules\/pstack-models\.mdc/g, "~/.claude/tstack-models.md"],
      [/pstack-models\.mdc/g, "tstack-models.md"],
      [/(~\/)?\.cursor\/skills\//g, "$1.claude/skills/"],
      [/~\/\.cursor\/plugins\//g, "~/.claude/plugins/"],
    ],
  },
  {
    term: /(?<![\w-])\/?create-skill(?![\w-])/,
    rewrites: [
      [/Cursor's built-in `create-skill` skill/g, "the `skill-creator` skill"],
      [/Cursor's built-in `create-skill`/g, "the `skill-creator` skill"],
      [/\(Cursor's built-in for authoring SKILL\.md files\)/g, "(install it separately)"],
      [/(?<![\w-])\/?create-skill(?![\w-])/g, "skill-creator"],
    ],
  },
  {
    // Prose only: watch-pr's code still recognizes Bugbot by name.
    term: /\bBugbot\b/,
    rewrites: [[/\bBugbot\b/g, (_, offset, text) => (/(^|[.!?#:|]\s*|\n\s*[-*]\s+)$/.test(text.slice(0, offset)) ? "Review bot" : "review bot")]],
  },
  {
    term: /Project worker/,
    rewrites: [
      [/an Agent subagent or a Project worker/g, "an Agent subagent or an agent-team teammate"],
      [/Project workers included/g, "agent-team teammates included"],
    ],
  },
  {
    term: /cursor-team-kit/,
    rewrites: [
      [/ from the `cursor-team-kit` plugin/g, ""],
      [/ from `cursor-team-kit`/g, ""],
    ],
  },
  {
    // ${CLAUDE_SKILL_DIR} expands only in a skill's own SKILL.md.
    term: /this file's absolute path|absolute path of this skill's folder/,
    only: /(^|\/)SKILL\.md$/,
    rewrites: [
      [/Bundled skills live at `\.\.\/<name>\/SKILL\.md` from this file/g, "Bundled skills live at `${CLAUDE_SKILL_DIR}/../<name>/SKILL.md`"],
      [/put this file's absolute path in every/g, "put `${CLAUDE_SKILL_DIR}/SKILL.md` in every"],
      [/plus this file's absolute path for a/g, "plus `${CLAUDE_SKILL_DIR}/SKILL.md` for a"],
      [/with `<path>` the absolute path of this skill's folder/g, "with `<path>` set to `${CLAUDE_SKILL_DIR}`"],
    ],
  },
  {
    // The Mode's output style invokes the entry skill through the Skill tool.
    term: null,
    only: /^skills\/tomato-mode\/SKILL\.md$/,
    rewrites: [[/^disable-model-invocation: true\n/m, ""]],
  },
  {
    // Plugin agents are namespaced in Claude Code. Other mentions of the name are fine.
    term: /subagent_type: "comment-sicko"/,
    rewrites: [[/subagent_type: "comment-sicko"/g, 'subagent_type: "tstack:comment-sicko"']],
  },
  {
    // pstack's README is not imported (see sync.mjs), so links to it would break.
    term: /\]\((\.\.\/)*README\.md\)/,
    rewrites: [[/The \[README\]\(\.\.\/\.\.\/README\.md\) and \[guide page 1\]\(([^)]*)\) have/g, "[Guide page 1]($1) has"]],
  },
  // Gaps: no rewrite, so every occurrence is a Residual term until fixed by hand or allowed below.
  { term: /environment: "(cloud|local)"|cloud_base_branch|file_attachments|Cursor cloud agent/, rewrites: [] },
  { term: /\bAutomations?\b|update_state|SendToUser|api2\.cursor\.sh/, rewrites: [] },
  { term: /\bgemini-|\bgrok-|\bgpt-/, rewrites: [] },
  { term: /agent-transcripts|~\/\.cursor\/projects/, rewrites: [] },
];

// Upstream names → tstack names. Applied to rendered paths and to Markdown and manifests.
// "poteto" alone names the author and stays.
export const RENAMES = [
  [/pstack@cursor-plugins/g, "tstack@tomato-mode"],
  [/setup-pstack/g, "setup-tstack"],
  [/pstack-models/g, "tstack-models"],
  [/poteto-mode/g, "tomato-mode"],
  [/poteto-agent/g, "tomato-agent"],
  [/poteto-help/g, "tomato-help"],
  [/(?<![\w.-])\/pstack:/g, "/tstack:"], // a slash command
  // Not inside a URL or path such as github.com/cursor/plugins/tree/main/pstack.
  [/(?<![\w./@-])pstack(?!\w)/g, "tstack"],
];

// Upstream TERMS keys that are not Cursor terms once tstack's renames and rules have run.
export const IGNORED_UPSTREAM_TERMS = new Set([
  "poteto-agent", // renamed to tomato-agent
  "inherit-parent", // a tstack-models.md value too; the text already says to omit `model`
  "comment-sicko", // matches every mention; CURSOR_RULES checks the subagent_type form instead
]);

// Residual terms left on purpose. `path` is a rendered path (a trailing / matches a folder),
// `line` matches the line that holds the term.
export const ALLOWED = [
  { path: "skills/make-bot-ui/", line: /./ }, // the whole skill is a Gap and carries a Skip line
  { path: "skills/typescript-best-practices/", line: /readonly __brand/ },
  { path: "skills/no-prose/SKILL.md", line: /`\.cursor\/rules\/\*\*`/ }, // a repository's Cursor rules are still prose to audit
  { path: "docs/guide/09-make-it-yours.md", line: /`\.cursor\/rules\/\*\*`/ },
];

// Dependency edges between upstream skills that a name match finds but that are not dependencies.
export const EXCLUDED_EDGES = [
  ["control-ui", "verify-this"], // control-ui names verify-this as one of its users
];
