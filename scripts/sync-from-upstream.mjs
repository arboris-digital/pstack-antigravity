#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");
const DEFAULT_OUT = join(REPO_ROOT, "pstack-antigravity");

const PROTECTED_SKILLS = new Set([
  "origin-forge",
  "remote-agent-dispatch",
  "automate-goal",
  "deslop",
  "setup-pstack",
  "make-bot-ui",
]);

const CURATED_TEAM_KIT_SKILLS = new Set([
  "fix-ci",
  "fix-merge-conflicts",
  "get-pr-comments",
  "make-pr-easy-to-review",
  "what-did-i-get-done",
]);

const CURATED_THERMOS_SKILLS = new Set([
  "thermos",
  "thermo-nuclear-review",
  "thermo-nuclear-code-quality-review",
]);

const THERMOS_AGENT_REFS = [
  "thermo-nuclear-review-subagent.md",
  "thermo-nuclear-code-quality-review-subagent.md",
];

const CURSOR_LEAK_TERMS = [
  "~/.cursor/rules/",
  "agent-transcripts/",
  "cursor-team-kit",
  "AskQuestion",
];

const TEXT_EXTENSIONS = new Set([".md", ".ts", ".js", ".mjs", ".cjs", ".sh", ".json", ".txt", ".yaml", ".yml"]);

function parseArgs(argv) {
  let source = "/tmp/cursor-plugins-latest/pstack";
  let teamKit = null;
  let teamKitExplicit = false;
  let thermos = null;
  let thermosExplicit = false;
  let out = DEFAULT_OUT;
  let dryRun = false;
  let forceAdapted = false;
  let prune = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--source" && argv[i + 1]) {
      source = resolve(argv[++i]);
    } else if (arg === "--team-kit" && argv[i + 1]) {
      teamKit = resolve(argv[++i]);
      teamKitExplicit = true;
    } else if (arg === "--thermos" && argv[i + 1]) {
      thermos = resolve(argv[++i]);
      thermosExplicit = true;
    } else if (arg === "--out" && argv[i + 1]) {
      out = resolve(argv[++i]);
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--force-adapted") {
      forceAdapted = true;
    } else if (arg === "--prune") {
      prune = true;
    } else if (arg === "-h" || arg === "--help") {
      console.log(
        [
          "Usage: node scripts/sync-from-upstream.mjs [options]",
          "",
          "Options:",
          "  --source <pstack-dir>   Upstream pstack directory (default: /tmp/cursor-plugins-latest/pstack)",
          "  --team-kit <dir>        Upstream cursor-team-kit directory (auto-detects sibling ../cursor-team-kit)",
          "  --thermos <dir>         Upstream thermos directory (auto-detects sibling ../thermos)",
          "  --out <dir>             Output plugin directory (default: <repo>/pstack-antigravity)",
          "  --dry-run               Print planned actions without writing files",
          "  --force-adapted         Overwrite Antigravity-adapted PROTECTED_SKILLS",
          "  --prune                 Delete upstream-owned skills in <out>/skills/ absent from <source>/skills/",
        ].join("\n")
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }

  if (!teamKitExplicit) {
    const sibling = resolve(source, "..", "cursor-team-kit");
    if (existsSync(sibling)) teamKit = sibling;
  }
  if (!thermosExplicit) {
    const sibling = resolve(source, "..", "thermos");
    if (existsSync(sibling)) thermos = sibling;
  }

  return { source, teamKit, teamKitExplicit, thermos, thermosExplicit, out, dryRun, forceAdapted, prune };
}

function copyTree(src, dst, dryRun) {
  if (dryRun) {
    console.log(`[dry-run] copy ${src} -> ${dst}`);
    return;
  }
  mkdirSync(dirname(dst), { recursive: true });
  cpSync(src, dst, { recursive: true, force: true });
}

function detectGitSha(dir) {
  const hasGit = existsSync(join(dir, ".git")) || existsSync(join(dirname(dir), ".git"));
  if (!hasGit) return null;
  try {
    return execFileSync("git", ["-C", dir, "rev-parse", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

function writeIfChanged(filePath, nextContent, dryRun, label) {
  const prev = existsSync(filePath) ? readFileSync(filePath, "utf8") : null;
  if (prev === nextContent) return false;
  if (dryRun) {
    console.log(`[dry-run] patch ${label} (${filePath})`);
    return true;
  }
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, nextContent, "utf8");
  return true;
}

function classifySkillOwner(skillName) {
  if (PROTECTED_SKILLS.has(skillName)) return "protected";
  if (CURATED_TEAM_KIT_SKILLS.has(skillName)) return "team-kit";
  if (CURATED_THERMOS_SKILLS.has(skillName)) return "thermos";
  return "upstream";
}

function replaceRequired(content, anchor, replacement, label) {
  if (!content.includes(anchor)) {
    throw new Error(`Carried patch anchor not found for ${label}`);
  }
  return content.replace(anchor, replacement);
}

const MODEL_PATH_REPLACEMENT =
  "`~/.config/pstack/antigravity-models.json` (with `rules/AGENTS.md` governing Antigravity model mapping)";
const MODEL_PATH_REPLACEMENT_BARE =
  "~/.config/pstack/antigravity-models.json (with rules/AGENTS.md governing Antigravity model mapping)";
const WORKTREE_AUDIT_PATH_SNIPPET = 'export PATH="$PATH:$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin"';

const MODEL_CONFIG_FILES = [
  "poteto-mode/SKILL.md",
  "poteto-help/SKILL.md",
  "arena/SKILL.md",
  "interrogate/SKILL.md",
  "recall/SKILL.md",
  "show-me-your-work/SKILL.md",
  "swarm/SKILL.md",
];

function makeAnchorRule({ id, rel, alreadyApplied, required, anchor, replacement }) {
  return {
    id,
    rel,
    alreadyApplied,
    required,
    apply(content) {
      if (required) {
        return replaceRequired(content, anchor, replacement, id);
      }
      return content.includes(anchor) ? content.replace(anchor, replacement) : content;
    },
  };
}

const LEAF_PATCH_RULES = [
  ...MODEL_CONFIG_FILES.map((rel) => ({
    id: `leaf-model-path:${rel}`,
    rel,
    alreadyApplied: (content) => !content.includes("~/.cursor/rules/pstack-models.mdc"),
    required: false,
    apply(content) {
      if (content.includes("`~/.cursor/rules/pstack-models.mdc`")) {
        return content.replaceAll("`~/.cursor/rules/pstack-models.mdc`", MODEL_PATH_REPLACEMENT);
      }
      if (content.includes("~/.cursor/rules/pstack-models.mdc")) {
        return content.replaceAll("~/.cursor/rules/pstack-models.mdc", MODEL_PATH_REPLACEMENT_BARE);
      }
      return content;
    },
  })),
  makeAnchorRule({
    id: "leaf-interrogate-model-path",
    rel: "interrogate/SKILL.md",
    alreadyApplied: (content) => content.includes("~/.config/pstack/antigravity-models.json"),
    required: true,
    anchor: "Read the `interrogate reviewers` line in place of `arena runners`.",
    replacement: `Read the \`interrogate reviewers\` line in ${MODEL_PATH_REPLACEMENT} in place of \`arena runners\`.`,
  }),
  makeAnchorRule({
    id: "leaf-transcript-path:recall/SKILL.md",
    rel: "recall/SKILL.md",
    alreadyApplied: (content) =>
      content.includes(".system_generated/logs/transcript.jsonl") &&
      content.includes("~/.gemini/antigravity-cli/brain/<id>/"),
    required: true,
    anchor: "Transcripts live at `~/.cursor/projects/<slug>/agent-transcripts/<uuid>/<uuid>.jsonl`,",
    replacement:
      "In Google Antigravity, check Antigravity transcripts first at `<Artifact Directory Path>/.system_generated/logs/transcript.jsonl` and workspace conversations under `~/.gemini/antigravity/brain/<id>/` or headless `agy`'s `~/.gemini/antigravity-cli/brain/<id>/` (shared `brain/*/` directories hold all workspaces, so verify each conversation's workspace matches the active repository first and never read unrelated workspace chats; use `transcript_full.jsonl` only for truncated lines). For cross-harness recall from Cursor, Cursor transcripts live at `~/.cursor/projects/<slug>/agent-transcripts/<uuid>/<uuid>.jsonl`,",
  }),
  makeAnchorRule({
    id: "leaf-recall-forge:recall/SKILL.md",
    rel: "recall/SKILL.md",
    alreadyApplied: (content) => content.includes("origin.cursor.com"),
    required: true,
    anchor: "Take the PRs, branches, and tickets that the mining and the sweep surfaced and check them with `git` and `gh`.",
    replacement:
      "Take the PRs, branches, and tickets that the mining and the sweep surfaced and check them with `git` and `gh` (or `origin` / `origin pr` when `git remote get-url origin` targets `origin.cursor.com`).",
  }),
  makeAnchorRule({
    id: "leaf-transcript-path:show-me-your-work/SKILL.md",
    rel: "show-me-your-work/SKILL.md",
    alreadyApplied: (content) =>
      content.includes(".system_generated/logs/transcript.jsonl") &&
      content.includes("~/.gemini/antigravity-cli/brain/<id>/"),
    required: true,
    anchor:
      "Read this run's transcript under the active workspace's `agent-transcripts/` directory (the system prompt names the path). Don't glob across `~/.cursor/projects/*/`.",
    replacement:
      "Read this run's transcript in Google Antigravity first at `<Artifact Directory Path>/.system_generated/logs/transcript.jsonl` (under `~/.gemini/antigravity/brain/<id>/` or headless `agy`'s `~/.gemini/antigravity-cli/brain/<id>/`; do not glob across `~/.gemini/antigravity/brain/*/` or `~/.gemini/antigravity-cli/brain/*/`), or in Cursor under the active workspace's `agent-transcripts/` directory (the system prompt names the path; do not glob across `~/.cursor/projects/*/`).",
  }),
  makeAnchorRule({
    id: "leaf-show-me-your-work-review:show-me-your-work/SKILL.md",
    rel: "show-me-your-work/SKILL.md",
    alreadyApplied: (content) =>
      content.includes('swarmPanels["trail and code review"]') &&
      content.includes("claude-sonnet-5-5-high"),
    required: true,
    anchor:
      "Before handing back, spawn a subagent on another vendor's model than the one that did the work. Self-review is not a substitute. The subagent reads the audit trail and the run's transcript, then flags what the user should pay attention to. Not a redo of the work, a scan for what's suboptimal or risky. Pick each subagent's reasoning level for the job, per the Subagents section of the **poteto-mode** skill.",
    replacement:
      "Before handing back, spawn a reviewer on another vendor's model or a stronger tier than the one that did the work. Self-review is not a substitute, and **never** use `flash` or `flash_lite` to review work done by Neon (High) or Carbon. In Google Antigravity, explicitly call `swarm(action=\"models\")` and `swarm(action=\"add\", model=...)` pinned to a live `agy models` slug from `swarmPanels[\"trail and code review\"]` in `~/.config/pstack/antigravity-models.json` (such as `claude-opus-5-5-high`, `claude-sonnet-5-5-high`, `gemini-4-carbon-high`, or `gemini-4-neon-xhigh`). Only if `swarm` is unavailable or rejects all configured models, fall back to `invoke_subagent` with `Model: \"pro\"` (never `flash`) and state why. The reviewer reads the audit trail and the run's transcript, then flags what the user should pay attention to. Not a redo of the work, a scan for what's suboptimal or risky. Pick each reviewer's reasoning level for the job, per the Subagents section of the **poteto-mode** skill.",
  }),
  makeAnchorRule({
    id: "leaf-reflect-paths:reflect/SKILL.md",
    rel: "reflect/SKILL.md",
    alreadyApplied: (content) => content.includes("~/.gemini/config/plugins/"),
    required: true,
    anchor:
      "Never edit a skill under `plugins/cache/`. Before approval, show its destination, `.cursor/skills/<skill>/` or `~/.cursor/skills/<skill>/`. After approval, copy the skill folder there and edit the copy. Never open a PR or push.",
    replacement:
      "Never edit a skill inside a read-only installed plugin directory (`~/.gemini/config/plugins/`, `.agents/plugins/`, or `plugins/cache/`). Before approval, show its destination: `.agents/skills/<skill>/` or `~/.gemini/config/skills/<skill>/` in Google Antigravity (or `.cursor/skills/<skill>/` / `~/.cursor/skills/<skill>/` when cross-harness Cursor skill directories are in use). After approval, copy the skill folder there and edit the copy. Never open a PR or push.",
  }),
  makeAnchorRule({
    id: "leaf-automate-me-intro:automate-me/SKILL.md",
    rel: "automate-me/SKILL.md",
    alreadyApplied: (content) => content.includes("Antigravity `SKILL.md` authoring"),
    required: true,
    anchor:
      "This skill orchestrates three others: an inline mining pass (see step 1), Cursor's built-in `create-skill` (authoring), and the **unslop** skill (prose discipline).",
    replacement:
      "This skill orchestrates three parts: an inline mining pass (see step 1), Antigravity `SKILL.md` authoring (YAML `name` + `description` frontmatter under the 24,000-byte skill cap, or Cursor's `create-skill` when running in Cursor), and the **unslop** skill (prose discipline).",
  }),
  makeAnchorRule({
    id: "leaf-automate-me-existing:automate-me/SKILL.md",
    rel: "automate-me/SKILL.md",
    alreadyApplied: (content) => content.includes("~/.gemini/config/skills/*-mode/SKILL.md"),
    required: true,
    anchor:
      'Look recursively for `.cursor/skills/**/*-mode/SKILL.md` and `~/.cursor/skills/*-mode/SKILL.md` matching the user\'s handle. Mode skills can live in a personal category directory (`.cursor/skills/<handle>/`), not only at the top level. If one exists, confirm intent with `AskQuestion` (unless they already said "update my skill" or similar):',
    replacement:
      'Look recursively for `.agents/skills/**/*-mode/SKILL.md` and `~/.gemini/config/skills/*-mode/SKILL.md` (plus `.cursor/skills/**/*-mode/SKILL.md` and `~/.cursor/skills/*-mode/SKILL.md` in cross-harness repos) matching the user\'s handle. Mode skills can live in a personal category directory (`.agents/skills/<handle>/`), not only at the top level. If one exists, confirm intent with `ask_question` (unless they already said "update my skill" or similar):',
  }),
  makeAnchorRule({
    id: "leaf-transcript-path:automate-me/SKILL.md",
    rel: "automate-me/SKILL.md",
    alreadyApplied: (content) =>
      content.includes(".system_generated/logs/transcript.jsonl") &&
      content.includes("~/.gemini/antigravity-cli/brain/<id>/"),
    required: true,
    anchor: "The system prompt names the workspace's `agent-transcripts/` directory. Use only that path.",
    replacement:
      "In Google Antigravity, check this workspace's Antigravity transcripts first at `<Artifact Directory Path>/.system_generated/logs/transcript.jsonl` (and workspace-matched conversations under `~/.gemini/antigravity/brain/<id>/` or `~/.gemini/antigravity-cli/brain/<id>/`, verifying the active repository path first); for cross-harness mining in Cursor, use the workspace's `agent-transcripts/` directory named by the system prompt. Use only active-workspace paths.",
  }),
  makeAnchorRule({
    id: "leaf-automate-me-ask:automate-me/SKILL.md",
    rel: "automate-me/SKILL.md",
    alreadyApplied: (content) => content.includes("Use the `ask_question` tool"),
    required: true,
    anchor:
      "Mining misses intent that hasn't come up yet. Use the `AskQuestion` tool (structured multi-choice) rather than asking the user to type from scratch.",
    replacement:
      "Mining misses intent that hasn't come up yet. Use the `ask_question` tool (structured multi-choice) rather than asking the user to type from scratch.",
  }),
  makeAnchorRule({
    id: "leaf-automate-me-authoring:automate-me/SKILL.md",
    rel: "automate-me/SKILL.md",
    alreadyApplied: (content) => content.includes("~/.gemini/config/skills/<handle>-mode/SKILL.md"),
    required: true,
    anchor: [
      "Use Cursor's built-in `create-skill` skill to author the skill. Placement:",
      "",
      "- Path: preserve an existing mode skill's category. For a new mode, use `.cursor/skills/<handle>/<handle>-mode/SKILL.md` when the repo has an established personal category for that handle. Otherwise default to `.cursor/skills/<handle>-mode/SKILL.md` in the project (or `~/.cursor/skills/<handle>-mode/` if the user prefers a personal skill).",
      "- Handle: the user's first name or chosen identifier.",
      '- Frontmatter `description`: trigger on their name + `/<handle>-mode` + "work in their style", not on generic keywords like "write code" or "review PR".',
      "- Frontmatter formatting: follow `create-skill`'s YAML rules. Keep `description` as one YAML scalar. Quote it or use `description: >-` with indented continuation lines when punctuation or wrapping requires it.",
      "- Frontmatter `disable-model-invocation: true` by default. Opt out only if the user explicitly wants their mode to apply on every turn.",
      "",
      "### 5. Iterate on prose",
      "",
      "Apply the **unslop** skill and `create-skill`'s writing guidelines to every line.",
    ].join("\n"),
    replacement: [
      "Author an Antigravity `SKILL.md` directly (keep total size under 24,000 bytes; mirror to `.cursor/skills/` only if the repo shares skills with Cursor). Placement:",
      "",
      "- Path: preserve an existing mode skill's category. For a new mode, use `.agents/skills/<handle>/<handle>-mode/SKILL.md` when the repo has an established personal category for that handle. Otherwise default to `.agents/skills/<handle>-mode/SKILL.md` in the project (or `~/.gemini/config/skills/<handle>-mode/SKILL.md` if the user prefers a personal skill; mirror to `.cursor/skills/` or `~/.cursor/skills/` only when requested for cross-harness use).",
      "- Handle: the user's first name or chosen identifier.",
      '- Frontmatter `description`: trigger on their name + `/<handle>-mode` + "work in their style", not on generic keywords like "write code" or "review PR".',
      "- Frontmatter formatting: match `name` to the skill folder name (`<handle>-mode`) and keep `description` as one YAML scalar. Quote it or use `description: >-` with indented continuation lines when punctuation or wrapping requires it.",
      "- Frontmatter `disable-model-invocation: true` by default. Opt out only if the user explicitly wants their mode to apply on every turn.",
      "",
      "### 5. Iterate on prose",
      "",
      "Apply the **unslop** and **technical-writing** skills to every line.",
    ].join("\n"),
  }),
  makeAnchorRule({
    id: "leaf-automate-me-when-not:automate-me/SKILL.md",
    rel: "automate-me/SKILL.md",
    alreadyApplied: (content) => content.includes("authoring-a-skill.md"),
    required: true,
    anchor: "- User wants a task-specific skill (not working conventions): `create-skill` alone, no mining required.",
    replacement:
      "- User wants a task-specific skill (not working conventions): author a focused `SKILL.md` directly (`skills/poteto-mode/playbooks/authoring-a-skill.md`), no mining required.",
  }),
  makeAnchorRule({
    id: "leaf-no-prose-paths:no-prose/SKILL.md",
    rel: "no-prose/SKILL.md",
    alreadyApplied: (content) => content.includes(".agents/rules/**"),
    required: true,
    anchor:
      "List every unstructured agent-facing file in scope, including `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/**`, `.cursor/skills/**`, and architecture or spec docs.",
    replacement:
      "List every unstructured agent-facing file in scope, including `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.agents/rules/**`, `.agents/skills/**`, `.agent/**`, plugin `rules/AGENTS.md`, `.cursor/rules/**`, `.cursor/skills/**`, and architecture or spec docs (in Google Antigravity, mind the 24,000-byte per-file context cap and prefer `hooks.json` runtime enforcement where mechanical checks apply).",
  }),
  makeAnchorRule({
    id: "leaf-no-prose-judge:no-prose/SKILL.md",
    rel: "no-prose/SKILL.md",
    alreadyApplied: (content) => content.includes('swarm(action="models")'),
    required: true,
    anchor:
      "Score with automated probe tests plus a separate judge model from another vendor, counterbalancing order for pairwise comparisons.",
    replacement:
      "Score with automated probe tests plus a separate judge model from another vendor, counterbalancing order for pairwise comparisons. In Google Antigravity, spawn the separate cross-vendor judge via a post-hoc single-worker `swarm(action=\"models\")` and `swarm(action=\"add\", model=...)` (or headless `agy --model <other-vendor>`), falling back to `invoke_subagent(Model=\"pro\")` (never `flash`) only when unavailable.",
  }),
  makeAnchorRule({
    id: "leaf-eval-candidates:poteto-mode/playbooks/eval.md",
    rel: "poteto-mode/playbooks/eval.md",
    alreadyApplied: (content) => content.includes("agy --model <slug> --output-format json -p"),
    required: true,
    anchor: "An agent that only dispatches, polls, or packs results runs on `claude-opus-5-5-medium-fast`.",
    replacement:
      'An agent that only dispatches, polls, or packs results runs on `claude-opus-5-5-medium-fast` (in Google Antigravity, use `Model: "flash"` on `invoke_subagent` or a local script for dispatch/poll/pack; for blinded multi-vendor parallel candidates or near-hermetic Condition C without global plugins, use headless `agy --model <slug> --output-format json -p` with `.agents/plugins.json` `{"exclude": [...]}` and `PSTACK_SESSION_HOOK=off`, and never put multiple blinded candidates on one shared `swarm` board).',
  }),
  makeAnchorRule({
    id: "leaf-eval-judge:poteto-mode/playbooks/eval.md",
    rel: "poteto-mode/playbooks/eval.md",
    alreadyApplied: (content) => content.includes("post-hoc blinded cross-vendor judge"),
    required: false,
    anchor: "per the **arena** skill's Phase C (skip the judge when deterministic checks decide the outcome).",
    replacement:
      'per the **arena** skill\'s Phase C (skip the judge when deterministic checks decide the outcome). In Google Antigravity, spawn the post-hoc blinded cross-vendor judge via a single-worker `swarm(action="models")` and `swarm(action="add", model=...)` (or headless `agy --model <other-vendor>`), falling back to `invoke_subagent(Model="pro")` (never `flash`) only when unavailable.',
  }),
  makeAnchorRule({
    id: "leaf-eval-transcript:poteto-mode/playbooks/eval.md",
    rel: "poteto-mode/playbooks/eval.md",
    alreadyApplied: (content) =>
      content.includes("logAbsoluteUri") && content.includes("handle.conversation_id"),
    required: true,
    anchor:
      "Read each candidate's local transcript under the active workspace's `agent-transcripts/` directory (the system prompt names this path). Do not glob across `~/.cursor/projects/*/`. That crosses workspace boundaries and reads private chats from unrelated projects.",
    replacement:
      "Read each candidate's local transcript in Google Antigravity first via `invoke_subagent`'s returned `logAbsoluteUri` at `<appDataDir>/brain/<conversationId>/.system_generated/logs/transcript.jsonl`, `run_workflow`'s `handle.conversation_id` on `agent()` handles (`agy 1.5.26+`) at `<appDataDir>/brain/<handle.conversation_id>/.system_generated/logs/transcript.jsonl`, or headless `agy`'s `~/.gemini/antigravity-cli/brain/<conversation_id>/.system_generated/logs/transcript.jsonl` (never glob across `~/.gemini/antigravity/brain/*/` or `~/.gemini/antigravity-cli/brain/*/`), or in Cursor under the active workspace's `agent-transcripts/` directory (the system prompt names this path; do not glob across `~/.cursor/projects/*/`). That crosses workspace boundaries and reads private chats from unrelated projects.",
  }),
  makeAnchorRule({
    id: "leaf-transcript-path:poteto-mode/playbooks/session-pickup.md",
    rel: "poteto-mode/playbooks/session-pickup.md",
    alreadyApplied: (content) => content.includes(".system_generated/logs/transcript.jsonl"),
    required: true,
    anchor:
      "A local transcript under the active workspace's `agent-transcripts/` directory (the system prompt names the path. Do not glob across `~/.cursor/projects/*/`, that crosses workspace boundaries and reads private chats from unrelated projects)",
    replacement:
      "A local transcript in Google Antigravity first at `<Artifact Directory Path>/.system_generated/logs/transcript.jsonl` or headless `agy`'s `~/.gemini/antigravity-cli/brain/<id>/.system_generated/logs/transcript.jsonl` (never glob across `~/.gemini/antigravity/brain/*/` or `~/.gemini/antigravity-cli/brain/*/`), or in Cursor under the active workspace's `agent-transcripts/` directory (the system prompt names the path. Do not glob across `~/.cursor/projects/*/`, that crosses workspace boundaries and reads private chats from unrelated projects)",
  }),
  makeAnchorRule({
    id: "leaf-fix-ci-step1:fix-ci/SKILL.md",
    rel: "fix-ci/SKILL.md",
    alreadyApplied: (content) => content.includes("origin pr view <PR> --checks"),
    required: true,
    anchor: "1. Resolve the active PR and inspect `gh pr checks --json name,bucket,state,workflow,link`.",
    replacement:
      "1. Detect the repository forge (`scripts/origin-cli.sh detect` or `git remote get-url origin`), resolve the active PR, and inspect `gh pr checks --json name,bucket,state,workflow,link` on `github.com` or `origin pr view <PR> --checks` / `origin pr checks <PR>` on `origin.cursor.com`.",
  }),
  makeAnchorRule({
    id: "leaf-fix-ci-guardrail:fix-ci/SKILL.md",
    rel: "fix-ci/SKILL.md",
    alreadyApplied: (content) => content.includes("`origin pr checks`"),
    required: true,
    anchor: "- Keep `gh pr checks` as the source of truth for overall PR CI state.",
    replacement:
      "- Keep `gh pr checks` (on `github.com`) or `origin pr checks` / `origin pr view <PR> --checks` (on `origin.cursor.com`) as the source of truth for overall PR CI state.",
  }),
  makeAnchorRule({
    id: "leaf-make-pr-easy-step1:make-pr-easy-to-review/SKILL.md",
    rel: "make-pr-easy-to-review/SKILL.md",
    alreadyApplied: (content) => content.includes("`origin pr` (`origin.cursor.com`)"),
    required: true,
    anchor: "1. Resolve the target PR from the user-provided URL or current branch.",
    replacement:
      "1. Detect the repository forge (`scripts/origin-cli.sh detect` or `git remote get-url origin`) and resolve the target PR from the user-provided URL or current branch via `gh pr` (`github.com`) or `origin pr` (`origin.cursor.com`).",
  }),
  makeAnchorRule({
    id: "leaf-make-pr-easy-history:make-pr-easy-to-review/SKILL.md",
    rel: "make-pr-easy-to-review/SKILL.md",
    alreadyApplied: (content) => content.includes("origin pr view <PR> --checks"),
    required: true,
    anchor: "Only rewrite history when the user asks for it or agrees to the plan. Before rewriting:",
    replacement:
      "Only rewrite history when the user asks for it or agrees to the plan. Before rewriting (on `origin.cursor.com`, inspect the PR with `origin pr view <PR> --checks` instead of `gh pr view`):",
  }),
  makeAnchorRule({
    id: "leaf-thermo-nuclear-review-forge:thermo-nuclear-review/SKILL.md",
    rel: "thermo-nuclear-review/SKILL.md",
    alreadyApplied: (content) => content.includes("origin.cursor.com"),
    required: true,
    anchor:
      "IF you have medium-to-high priority / risk findings, and there is a PR for this branch, then check the PR/MR discussion using gh/glab cli to see if there are comments from BugBot or others present.",
    replacement:
      "IF you have medium-to-high priority / risk findings, and there is a PR for this branch, then detect the forge (`scripts/origin-cli.sh detect` or `git remote get-url origin`) and check the PR/MR discussion using `gh`/`glab` (or `origin pr view <PR> --checks` / `origin pr` on `origin.cursor.com`) to see if there are comments from BugBot or others present.",
  }),
  makeAnchorRule({
    id: "leaf-thermo-nuclear-subagent-forge:thermos/references/thermo-nuclear-review-subagent.md",
    rel: "thermos/references/thermo-nuclear-review-subagent.md",
    alreadyApplied: (content) => content.includes("origin.cursor.com"),
    required: true,
    anchor:
      "3. After the audit, **if** there is a PR for this branch **and** you have medium-or-higher findings: use `gh` or `glab` to read PR/MR discussion. Incorporate BugBot or human threads — validate, dedupe, and attribute sourced items in your report.",
    replacement:
      "3. After the audit, **if** there is a PR for this branch **and** you have medium-or-higher findings: detect the forge (`scripts/origin-cli.sh detect` or `git remote get-url origin`) and use `gh`/`glab` (or `origin pr view <PR> --checks` / `origin pr` on `origin.cursor.com`) to read PR/MR discussion. Incorporate BugBot or human threads — validate, dedupe, and attribute sourced items in your report.",
  }),
  {
    id: "leaf-thermos-refs:thermos/SKILL.md",
    rel: "thermos/SKILL.md",
    alreadyApplied: (content) => content.includes("references/thermo-nuclear-review-subagent.md"),
    required: false,
    apply(content) {
      return (
        content.trimEnd() +
        "\n\n## Antigravity Subagent References\n\n" +
        "In Google Antigravity, launch two parallel `research` subagents (or a 2-task `swarm`) and point each to its bundled prompt rubric at `references/thermo-nuclear-review-subagent.md` and `references/thermo-nuclear-code-quality-review-subagent.md` (alongside `../thermo-nuclear-review/SKILL.md` and `../thermo-nuclear-code-quality-review/SKILL.md`) so no extra custom agent files are needed.\n"
      );
    },
  },
  makeAnchorRule({
    id: "leaf-worktree-audit-path:poteto-mode/scripts/worktree-audit.sh",
    rel: "poteto-mode/scripts/worktree-audit.sh",
    alreadyApplied: (content) => content.includes(WORKTREE_AUDIT_PATH_SNIPPET),
    required: true,
    anchor: "set -u\n",
    replacement: `set -u\n${WORKTREE_AUDIT_PATH_SNIPPET}\n`,
  }),
  makeAnchorRule({
    id: "leaf-worktree-audit-forge:poteto-mode/scripts/worktree-audit.sh",
    rel: "poteto-mode/scripts/worktree-audit.sh",
    alreadyApplied: (content) =>
      content.includes('remote_url=$(git -C "$main_wt" remote get-url origin') &&
      content.includes("origin pr list --mine"),
    required: true,
    anchor: [
      "prs=$(mktemp)",
      "if command -v origin >/dev/null 2>&1 \\",
      '\t&& raw=$(origin pr list --author "@me" --state all --limit 1000 \\',
      "\t\t--json number,status,headRef 2>/dev/null); then",
      '\tprintf \'%s\' "$raw" | jq \'[.[] | {number, state: .status, head: .headRef}]\' > "$prs" 2>/dev/null',
      'elif raw=$(gh pr list --author "@me" --state all --limit 1000 \\',
      "\t--json number,state,headRefName 2>/dev/null); then",
      '\tprintf \'%s\' "$raw" | jq \'[.[] | {number, state: (.state | ascii_downcase), head: .headRefName}]\' > "$prs" 2>/dev/null',
      "fi",
      '[ -s "$prs" ] || echo "[]" > "$prs"',
    ].join("\n"),
    replacement: [
      "prs=$(mktemp)",
      'remote_url=$(git -C "$main_wt" remote get-url origin 2>/dev/null || git -C "$main_wt" remote -v 2>/dev/null || true)',
      "if printf '%s' \"$remote_url\" | grep -qi 'origin\\.cursor\\.com'; then",
      "\tif command -v origin >/dev/null 2>&1 \\",
      "\t\t&& raw=$(origin pr list --mine --state all --limit 1000 \\",
      "\t\t\t--json number,status,headRef 2>/dev/null); then",
      '\t\tprintf \'%s\' "$raw" | jq \'[.[] | {number, state: .status, head: .headRef}]\' > "$prs" 2>/dev/null',
      "\tfi",
      "elif command -v gh >/dev/null 2>&1 \\",
      '\t&& raw=$(gh pr list --author "@me" --state all --limit 1000 \\',
      "\t\t--json number,state,headRefName 2>/dev/null); then",
      '\tprintf \'%s\' "$raw" | jq \'[.[] | {number, state: (.state | ascii_downcase), head: .headRefName}]\' > "$prs" 2>/dev/null',
      "fi",
      '[ -s "$prs" ] || echo "[]" > "$prs"',
    ].join("\n"),
  }),
  makeAnchorRule({
    id: "leaf-worktree-audit-transcripts-setup:poteto-mode/scripts/worktree-audit.sh",
    rel: "poteto-mode/scripts/worktree-audit.sh",
    alreadyApplied: (content) =>
      content.includes("agy_transcripts=$(mktemp)") && content.includes("has_rg="),
    required: true,
    anchor: [
      'slug=$(printf \'%s\' "$main_wt" | sed \'s#^/##; s#/#-#g\')',
      'transcripts="$HOME/.cursor/projects/$slug/agent-transcripts"',
      "now=$(date +%s)",
    ].join("\n"),
    replacement: [
      'slug=$(printf \'%s\' "$main_wt" | sed \'s#^/##; s#/#-#g\')',
      'transcripts="$HOME/.cursor/projects/$slug/agent-transcripts"',
      "has_rg=0",
      "command -v rg >/dev/null 2>&1 && rg --version >/dev/null 2>&1 && has_rg=1",
      "agy_brains=()",
      'for bdir in "$HOME/.gemini/antigravity/brain" "$HOME/.gemini/antigravity-cli/brain"; do',
      '\t[ -d "$bdir" ] && agy_brains+=("$bdir")',
      "done",
      "agy_transcripts=$(mktemp)",
      'if [ "${#agy_brains[@]}" -gt 0 ]; then',
      "\trg_pats=()",
      "\twhile IFS= read -r cand_wt; do",
      '\t\tif [ -n "$cand_wt" ] && [ "$cand_wt" != "$main_wt" ]; then',
      '\t\t\trg_pats+=(-e "${cand_wt}/" -e "${cand_wt}\\"")',
      "\t\tfi",
      "\tdone < <(git worktree list --porcelain | awk '/^worktree /{sub(/^worktree /, \"\"); print}')",
      '\tif [ "${#rg_pats[@]}" -gt 0 ]; then',
      '\t\tif [ "$has_rg" -eq 1 ]; then',
      "\t\t\trg -l --hidden --no-ignore -g '**/.system_generated/logs/transcript.jsonl' -F \"${rg_pats[@]}\" \"${agy_brains[@]}\" > \"$agy_transcripts\" 2>/dev/null || true",
      "\t\telse",
      "\t\t\tfind \"${agy_brains[@]}\" -path '*/.system_generated/logs/transcript.jsonl' -type f -exec grep -l -F \"${rg_pats[@]}\" {} + > \"$agy_transcripts\" 2>/dev/null || true",
      "\t\tfi",
      "\tfi",
      "fi",
      "now=$(date +%s)",
    ].join("\n"),
  }),
  makeAnchorRule({
    id: "leaf-worktree-audit-transcripts-lookup:poteto-mode/scripts/worktree-audit.sh",
    rel: "poteto-mode/scripts/worktree-audit.sh",
    alreadyApplied: (content) =>
      content.includes("wt_matches=$(") && content.includes("grep -r -l -F"),
    required: true,
    anchor: [
      '\tlast="-"; last_ts=0',
      '\tif [ -d "$transcripts" ]; then',
      '\t\tf=$(rg -l -e "${wt}/" -e "${wt}\\"" "$transcripts" 2>/dev/null \\',
      '\t\t\t| xargs stat "${stat_fmt[@]}" 2>/dev/null | sort -rn | head -1)',
      '\t\tif [ -n "$f" ]; then last_ts=$(echo "$f" | awk \'{print $1}\')',
      '\t\t\tlast=$(fmt_day "$last_ts" 2>/dev/null); fi',
      "\tfi",
    ].join("\n"),
    replacement: [
      '\tlast="-"; last_ts=0',
      "\twt_matches=$(",
      "\t\t{",
      '\t\t\tif [ -d "$transcripts" ]; then',
      '\t\t\t\tif [ "$has_rg" -eq 1 ]; then',
      '\t\t\t\t\trg -l -F -e "${wt}/" -e "${wt}\\"" "$transcripts" 2>/dev/null || true',
      "\t\t\t\telse",
      '\t\t\t\t\tgrep -r -l -F -e "${wt}/" -e "${wt}\\"" "$transcripts" 2>/dev/null || true',
      "\t\t\t\tfi",
      "\t\t\tfi",
      '\t\t\tif [ -s "$agy_transcripts" ]; then',
      '\t\t\t\tif [ "$has_rg" -eq 1 ]; then',
      '\t\t\t\t\ttr \'\\n\' \'\\0\' < "$agy_transcripts" | xargs -0 rg -l -F -e "${wt}/" -e "${wt}\\"" 2>/dev/null || true',
      "\t\t\t\telse",
      '\t\t\t\t\ttr \'\\n\' \'\\0\' < "$agy_transcripts" | xargs -0 grep -l -F -e "${wt}/" -e "${wt}\\"" 2>/dev/null || true',
      "\t\t\t\tfi",
      "\t\t\tfi",
      "\t\t}",
      "\t)",
      '\tif [ -n "$wt_matches" ]; then',
      '\t\tf=$(printf \'%s\\n\' "$wt_matches" | while IFS= read -r tf; do',
      '\t\t\t[ -n "$tf" ] && stat "${stat_fmt[@]}" "$tf" 2>/dev/null',
      "\t\tdone | sort -rn | head -1)",
      '\t\tif [ -n "$f" ]; then',
      '\t\t\tlast_ts=$(printf \'%s\\n\' "$f" | awk \'{print $1}\')',
      '\t\t\tlast=$(fmt_day "$last_ts" 2>/dev/null)',
      "\t\tfi",
      "\tfi",
    ].join("\n"),
  }),
  makeAnchorRule({
    id: "leaf-worktree-audit-cleanup:poteto-mode/scripts/worktree-audit.sh",
    rel: "poteto-mode/scripts/worktree-audit.sh",
    alreadyApplied: (content) => content.includes('rm -f "$prs" "$agy_transcripts"'),
    required: true,
    anchor: 'rm -f "$prs"',
    replacement: 'rm -f "$prs" "$agy_transcripts"',
  }),
];

function patchLeafSkills(outSkillsDir, dryRun, { syncedTeamKit = false, syncedThermos = false } = {}) {
  const patched = [];
  const contentByRel = new Map();
  const ruleIdsByRel = new Map();

  for (const rule of LEAF_PATCH_RULES) {
    const skillName = rule.rel.split("/")[0];
    const owner = classifySkillOwner(skillName);
    if (owner === "team-kit" && !syncedTeamKit) continue;
    if (owner === "thermos" && !syncedThermos) continue;

    const filePath = join(outSkillsDir, rule.rel);
    if (!existsSync(filePath)) continue;
    const current = contentByRel.has(rule.rel) ? contentByRel.get(rule.rel) : readFileSync(filePath, "utf8");
    if (rule.alreadyApplied(current)) continue;
    const next = rule.apply(current);
    if (next !== current) {
      contentByRel.set(rule.rel, next);
      ruleIdsByRel.set(rule.rel, [...(ruleIdsByRel.get(rule.rel) ?? []), rule.id]);
    }
  }

  for (const [rel, nextContent] of contentByRel) {
    const filePath = join(outSkillsDir, rel);
    if (writeIfChanged(filePath, nextContent, dryRun, ruleIdsByRel.get(rel).join(","))) {
      patched.push(rel);
    }
  }

  return patched;
}

function applyWatchPrPatch(outSkillsDir, dryRun) {
  const watchDir = join(outSkillsDir, "poteto-mode/scripts/watch-pr");
  if (!existsSync(watchDir)) return false;

  const githubPath = join(watchDir, "github.ts");
  if (existsSync(githubPath)) {
    let content = readFileSync(githubPath, "utf8");
    if (!content.includes("const downSeen = new Set")) {
      const anchor = [
        "  const byHead = new Map(",
        "    open.filter((pr) => !pr.isCrossRepository).map((pr) => [pr.headRefName, pr])",
        "  );",
        "  const children = new Map<string, T.OpenPullRequest[]>();",
        "  for (const pr of open)",
        "    children.set(pr.baseRefName, [...(children.get(pr.baseRefName) ?? []), pr]);",
        "  for (const values of children.values())",
        "    values.sort((a, b) => a.number - b.number);",
        "  const start = byNumber.get(context.number);",
        "  if (start === undefined) return [context];",
        "  const down: T.OpenPullRequest[] = [];",
        "  let current = start;",
        "  while (byHead.has(current.baseRefName)) {",
        "    const parent = byHead.get(current.baseRefName);",
        "    if (parent === undefined) break;",
        "    down.push(parent);",
        "    current = parent;",
        "  }",
      ].join("\n");
      const replacement = [
        "  const sameRepo = open.filter((pr) => !pr.isCrossRepository);",
        "  const byHead = new Map(sameRepo.map((pr) => [pr.headRefName, pr]));",
        "  const children = new Map<string, T.OpenPullRequest[]>();",
        "  for (const pr of sameRepo)",
        "    children.set(pr.baseRefName, [...(children.get(pr.baseRefName) ?? []), pr]);",
        "  for (const values of children.values())",
        "    values.sort((a, b) => a.number - b.number);",
        "  const start = byNumber.get(context.number);",
        "  if (start === undefined || start.isCrossRepository) return [context];",
        "  const down: T.OpenPullRequest[] = [];",
        "  const downSeen = new Set<T.PrNumber>([start.number]);",
        "  let current = start;",
        "  while (byHead.has(current.baseRefName)) {",
        "    const parent = byHead.get(current.baseRefName);",
        "    if (parent === undefined || downSeen.has(parent.number)) break;",
        "    downSeen.add(parent.number);",
        "    down.push(parent);",
        "    current = parent;",
        "  }",
      ].join("\n");
      content = replaceRequired(content, anchor, replacement, "watch-pr/github.ts orderStack");
      writeIfChanged(githubPath, content, dryRun, "carried-patch:watch-pr/github.ts");
    }
  }

  const renderPath = join(watchDir, "render.ts");
  if (existsSync(renderPath)) {
    let content = readFileSync(renderPath, "utf8");
    if (!content.includes("export function sanitizeText")) {
      const sanitizerBlock = [
        'import type * as T from "./types.ts";',
        "const ANSI_ESCAPE_RE =",
        "  /\\x1b\\][^\\x07\\x1b]*(?:\\x07|\\x1b\\\\)|\\x1b\\[[0-9;?]*[ -/]*[@-~]|\\x1b[PX^_][^\\x1b]*\\x1b\\\\|\\x1b[@-Z\\\\-_]|\\x9b[0-9;?]*[ -/]*[@-~]|\\x9d[^\\x07\\x9c\\x1b]*(?:\\x07|\\x9c|\\x1b\\\\)/g;",
        "const CONTROL_CHARS_RE = /[\\x00-\\x08\\x0b-\\x1f\\x7f-\\x9f]/g;",
        "const SINGLE_LINE_CONTROL_RE = /[\\x00-\\x08\\x0a-\\x1f\\x7f-\\x9f]/g;",
        "export function sanitizeText(",
        "  value: string,",
        "  options?: { readonly singleLine?: boolean }",
        "): string {",
        '  const stripped = value.replace(ANSI_ESCAPE_RE, "");',
        "  if (options?.singleLine) {",
        "    return stripped",
        '      .replace(/\\r?\\n/g, " ")',
        '      .replace(SINGLE_LINE_CONTROL_RE, "");',
        "  }",
        '  return stripped.replace(CONTROL_CHARS_RE, "");',
        "}",
      ].join("\n");
      content = replaceRequired(
        content,
        'import type * as T from "./types.ts";',
        sanitizerBlock,
        "watch-pr/render.ts import"
      );

      content = replaceRequired(
        content,
        "    const url = `https://github.com/${row.context.owner}/${row.context.repo}/pull/${row.context.number}`;",
        "    const owner = sanitizeText(row.context.owner, { singleLine: true });\n    const repo = sanitizeText(row.context.repo, { singleLine: true });\n    const url = `https://github.com/${owner}/${repo}/pull/${row.context.number}`;",
        "watch-pr/render.ts renderStatusTable"
      );

      const oldThreadLine = [
        "function threadLine(thread: T.ReviewThread): string {",
        "  const comment = thread.firstComment;",
        "  return [",
        "    thread.id,",
        '    comment?.path ?? "None",',
        '    comment?.line ?? "None",',
        '    comment?.authorLogin ?? "None",',
        "    `isBugBot=${thread.isBugbot}`,",
        "    `bugbotReviewPasses=${thread.bugbotReviewPasses}`,",
        '    (comment?.body ?? "").split(/\\r?\\n/, 1)[0]?.slice(0, 180) ?? "",',
        '  ].join(" ");',
        "}",
      ].join("\n");
      const newThreadLine = [
        "function threadLine(thread: T.ReviewThread): string {",
        "  const comment = thread.firstComment;",
        '  const firstBodyLine = (comment?.body ?? "").split(/\\r?\\n/, 1)[0] ?? "";',
        "  return [",
        "    sanitizeText(thread.id, { singleLine: true }),",
        '    sanitizeText(comment?.path ?? "None", { singleLine: true }),',
        '    comment?.line ?? "None",',
        '    sanitizeText(comment?.authorLogin ?? "None", { singleLine: true }),',
        "    `isBugBot=${thread.isBugbot}`,",
        "    `bugbotReviewPasses=${thread.bugbotReviewPasses}`,",
        "    sanitizeText(firstBodyLine, { singleLine: true }).slice(0, 180),",
        '  ].join(" ");',
        "}",
      ].join("\n");
      content = replaceRequired(content, oldThreadLine, newThreadLine, "watch-pr/render.ts threadLine");

      content = replaceRequired(
        content,
        "          `${check.name} ${check.reportedState} ${check.description} ${check.link}`",
        "          `${sanitizeText(check.name, { singleLine: true })} ${sanitizeText(check.reportedState, { singleLine: true })} ${sanitizeText(check.description, { singleLine: true })} ${sanitizeText(check.link, { singleLine: true })}`",
        "watch-pr/render.ts failing-checks"
      );

      content = replaceRequired(
        content,
        "        `detail=${blocker.failure.detail}`,",
        "        `detail=${sanitizeText(blocker.failure.detail, { singleLine: true })}`,",
        "watch-pr/render.ts status-query detail"
      );

      content = replaceRequired(
        content,
        "      return `RETRY: GitHub status query failed; retrying in ${verdict.retryInSeconds}s\\ndetail=${verdict.failure.detail}\\n`;",
        "      return `RETRY: GitHub status query failed; retrying in ${verdict.retryInSeconds}s\\ndetail=${sanitizeText(verdict.failure.detail, { singleLine: true })}\\n`;",
        "watch-pr/render.ts RETRY detail"
      );

      writeIfChanged(renderPath, content, dryRun, "carried-patch:watch-pr/render.ts");
    }
  }

  const githubTestPath = join(watchDir, "github.test.ts");
  if (existsSync(githubTestPath)) {
    let content = readFileSync(githubTestPath, "utf8");
    if (!content.includes("does not attach a fork child PR")) {
      const anchor = "    } finally {\n      rmSync(directory, { recursive: true, force: true });\n    }\n  });\n\n});";
      const extraTests = [
        "    } finally {",
        "      rmSync(directory, { recursive: true, force: true });",
        "    }",
        "  });",
        "",
        '  it("does not attach a fork child PR to a same-repo stack", () => {',
        "    const ordered = orderStack(context, [",
        '      { number: context.number, headRefName: "feature", baseRefName: "main", isCrossRepository: false },',
        '      { number: parsePrNumber(43), headRefName: "fork-child", baseRefName: "feature", isCrossRepository: true },',
        "    ]);",
        "    expect(ordered.map((item) => Number(item.number))).toEqual([42]);",
        "  });",
        "",
        '  it("isolates a fork PR even when its base branch matches a same-repo PR", () => {',
        "    const ordered = orderStack(context, [",
        '      { number: parsePrNumber(41), headRefName: "base-feature", baseRefName: "main", isCrossRepository: false },',
        '      { number: context.number, headRefName: "fork-work", baseRefName: "base-feature", isCrossRepository: true },',
        "    ]);",
        "    expect(ordered.map((item) => Number(item.number))).toEqual([42]);",
        "  });",
        "",
        '  it("terminates on a same-repo base/head cycle", () => {',
        "    const ordered = orderStack(context, [",
        '      { number: parsePrNumber(41), headRefName: "branch-a", baseRefName: "branch-b", isCrossRepository: false },',
        '      { number: context.number, headRefName: "branch-b", baseRefName: "branch-a", isCrossRepository: false },',
        "    ]);",
        "    expect(ordered.map((item) => Number(item.number))).toEqual([41, 42]);",
        "  });",
        "",
        "});",
      ].join("\n");
      content = replaceRequired(content, anchor, extraTests, "watch-pr/github.test.ts");
      writeIfChanged(githubTestPath, content, dryRun, "carried-patch:watch-pr/github.test.ts");
    }
  }

  const cliTestPath = join(watchDir, "cli.test.ts");
  if (existsSync(cliTestPath)) {
    let content = readFileSync(cliTestPath, "utf8");
    if (!content.includes("strips ANSI escape sequences")) {
      content = replaceRequired(
        content,
        'import { renderJson, renderPretty } from "./render.ts";',
        'import { renderJson, renderPretty, sanitizeText } from "./render.ts";',
        "watch-pr/cli.test.ts import"
      );
      const anchor = [
        '  it("renders the Markdown table from the same verdict only", () => {',
        "    const rendered = renderPretty(status);",
        '    expect(rendered).toContain("| PR | CI | Review | Merge |");',
        "    expect(rendered).toContain(",
        '      "| [#1](https://github.com/owner/repo/pull/1) | \\u2014 | \\u2014 | ✅ merged |"',
        "    );",
        "  });",
        "});",
      ].join("\n");
      const extraTests = [
        '  it("renders the Markdown table from the same verdict only", () => {',
        "    const rendered = renderPretty(status);",
        '    expect(rendered).toContain("| PR | CI | Review | Merge |");',
        "    expect(rendered).toContain(",
        '      "| [#1](https://github.com/owner/repo/pull/1) | \\u2014 | \\u2014 | ✅ merged |"',
        "    );",
        "  });",
        "",
        '  it("strips ANSI escape sequences and unsafe control chars while preserving safe whitespace", () => {',
        '    const title = "\\x1b[31mfeat\\x1b[0m: \\x1b]8;;https://evil.test\\x07spoof\\x1b]8;;\\x07\\x00\\x07\\r\\n\\tok";',
        '    expect(sanitizeText(title)).toBe("feat: spoof\\n\\tok");',
        '    expect(sanitizeText(title, { singleLine: true })).toBe("feat: spoof \\tok");',
        '    expect(sanitizeText("\\x9b31mC1\\x9b0m\\x7f\\x85clean")).toBe("C1clean");',
        "  });",
        "",
        '  it("sanitizes ANSI and control characters in review threads and failing checks", () => {',
        "    const reviewBlocker = {",
        "      schemaVersion: 1,",
        "      sequence: 2,",
        '      observedAt: "2026-07-26T00:00:00.000Z",',
        '      mode: "single",',
        '      kind: "BLOCKER",',
        "      terminal: true,",
        "      exitCode: 3,",
        "      blocker: {",
        '        kind: "review-threads",',
        "        pr: context,",
        "        threads: [",
        "          {",
        '            id: "T_1\\x1b[31m",',
        "            isBugbot: false,",
        "            bugbotReviewPasses: 0,",
        "            firstComment: {",
        '              authorLogin: "evil\\x1b[32muser\\x07",',
        '              path: "src/\\x1b]0;title\\x07app.ts\\r",',
        "              line: 12,",
        '              body: "\\x1b[31mFix\\x1b[0m \\x00now\\rFAKE\\nsecond line",',
        '              createdAt: "now",',
        "            },",
        "          },",
        "        ],",
        "      },",
        "    } satisfies WatcherVerdict;",
        "    const rendered = renderPretty(reviewBlocker);",
        '    expect(rendered).not.toContain("\\x1b");',
        '    expect(rendered).not.toContain("\\x07");',
        '    expect(rendered).not.toContain("\\x00");',
        '    expect(rendered).not.toContain("\\r");',
        '    expect(rendered).toContain("T_1 src/app.ts 12 eviluser isBugBot=false bugbotReviewPasses=0 Fix nowFAKE");',
        "  });",
        "});",
      ].join("\n");
      content = replaceRequired(content, anchor, extraTests, "watch-pr/cli.test.ts rendering tests");
      writeIfChanged(cliTestPath, content, dryRun, "carried-patch:watch-pr/cli.test.ts");
    }
  }

  return true;
}

function applyNoCommentsPatch(outSkillsDir, dryRun) {
  const filePath = join(outSkillsDir, "no-comments/SKILL.md");
  if (!existsSync(filePath)) return false;

  let content = readFileSync(filePath, "utf8");
  const currentStep1 =
    "in `--no-custom-agents` built-in-only mode, spawn a `self` subagent pointed at `references/comment-sicko.md`";

  if (content.includes("mark it `REVIEW`") && content.includes(currentStep1)) return true;

  content = replaceRequired(
    content,
    '1. Spawn `Task` with `subagent_type: "comment-sicko"`. Pass the scope. Pick each subagent\'s reasoning level for the job, per the Subagents section of the **poteto-mode** skill. Do not restate its rules.',
    `1. Spawn \`Task\` with \`subagent_type: "comment-sicko"\` (or, ${currentStep1}). Pass the scope. Pick each subagent's reasoning level for the job, per the Subagents section of the **poteto-mode** skill. Do not restate its rules.`,
    "no-comments step 1"
  );

  content = replaceRequired(
    content,
    "If a kill is ambiguous, do not restore. If a keep is refuted or still ambiguous, delete it. Revert and rerun one rejected report with the failure named. Reject a second, report it open, and fail `/no-comments`.",
    "If a kill is ambiguous, do not restore. If a keep is refuted, delete it. If a comment claims an external constraint (vendor, platform, compliance, or downstream contract) that cannot be verified from repo code or git history alone, mark it `REVIEW` and preserve it for human confirmation instead of deleting it blindly. Revert and rerun one rejected report with the failure named; if a second report still contains rejected items, keep the valid accepted findings and report the remaining rejected items open instead of aborting the whole `/no-comments` run.",
    "no-comments step 2"
  );

  content = replaceRequired(
    content,
    "Leave keeps about things we cannot change.",
    "Leave keeps about things we cannot change and preserve `REVIEW`-marked unverifiable external-constraint comments for human confirmation.",
    "no-comments step 5"
  );

  content = replaceRequired(
    content,
    "6. Report the deletion count, restored comments, reruns, architect sketch, fixes, encoding offers, encodings, unenforced constraints, and other open work.",
    "6. Report the deletion count, restored comments, `REVIEW`-marked unverifiable external constraints, reruns, remaining rejected items, architect sketch, fixes, encoding offers, encodings, unenforced constraints, and other open work.",
    "no-comments step 6"
  );

  writeIfChanged(filePath, content, dryRun, "carried-patch:no-comments/SKILL.md");
  return true;
}

function walkFiles(dir) {
  const results = [];
  if (!existsSync(dir)) return results;
  for (const entry of readdirSync(dir)) {
    const abs = join(dir, entry);
    const st = statSync(abs);
    if (st.isDirectory()) {
      results.push(...walkFiles(abs));
    } else if (st.isFile() && TEXT_EXTENSIONS.has(extname(entry).toLowerCase())) {
      results.push(abs);
    }
  }
  return results;
}

function auditCursorLeaks(skillsDir) {
  const summary = Object.fromEntries(CURSOR_LEAK_TERMS.map((term) => [term, { matches: 0, files: 0 }]));
  for (const file of walkFiles(skillsDir)) {
    const content = readFileSync(file, "utf8");
    for (const term of CURSOR_LEAK_TERMS) {
      let idx = 0;
      let count = 0;
      while ((idx = content.indexOf(term, idx)) !== -1) {
        count++;
        idx += term.length;
      }
      if (count > 0) {
        summary[term].matches += count;
        summary[term].files += 1;
      }
    }
  }
  return summary;
}

function main() {
  const { source, teamKit, teamKitExplicit, thermos, thermosExplicit, out, dryRun, forceAdapted, prune } = parseArgs(
    process.argv.slice(2)
  );
  const writingRepoPlugin = resolve(out) === DEFAULT_OUT;

  const upstreamManifestPath = join(source, "plugin.json");
  if (!existsSync(upstreamManifestPath)) {
    console.error(`Upstream pstack manifest not found at: ${upstreamManifestPath}`);
    console.error("Clone https://github.com/cursor/plugins (sparse checkout pstack) and pass --source <path>.");
    process.exit(1);
  }
  if (teamKitExplicit && !existsSync(teamKit)) {
    console.error(`Upstream cursor-team-kit directory not found at: ${teamKit}`);
    process.exit(1);
  }
  if (thermosExplicit && !existsSync(thermos)) {
    console.error(`Upstream thermos directory not found at: ${thermos}`);
    process.exit(1);
  }

  const upstreamManifest = JSON.parse(readFileSync(upstreamManifestPath, "utf8"));
  const upstreamVersion = upstreamManifest.version || "unknown";
  const upstreamCommit = detectGitSha(source);
  console.log(
    `Syncing upstream pstack v${upstreamVersion}${upstreamCommit ? ` @ ${upstreamCommit.slice(0, 7)}` : ""} from ${source} -> ${out}`
  );

  if (!dryRun) {
    mkdirSync(out, { recursive: true });
  }

  const staticEntries = [
    ["LICENSE", "LICENSE"],
    ["assets/logo.png", "assets/logo.png"],
    ["docs/guide", "docs/guide"],
    ["docs/harness/claude-code.md", "docs/harness/claude-code.md"],
    ["automations/benny", "automations/benny"],
  ];

  for (const [relSrc, relDst] of staticEntries) {
    const absSrc = join(source, relSrc);
    const absDst = join(out, relDst);
    if (existsSync(absSrc)) {
      copyTree(absSrc, absDst, dryRun);
    }
  }

  const upstreamSkillsDir = join(source, "skills");
  const outSkillsDir = join(out, "skills");
  const upstreamPresent = new Set();
  let copiedSkills = 0;
  let skippedSkills = 0;

  for (const entry of readdirSync(upstreamSkillsDir).sort()) {
    const absSrc = join(upstreamSkillsDir, entry);
    if (!statSync(absSrc).isDirectory()) continue;
    upstreamPresent.add(entry);

    const absDst = join(outSkillsDir, entry);
    if (PROTECTED_SKILLS.has(entry) && existsSync(absDst) && !forceAdapted) {
      skippedSkills++;
      continue;
    }

    copyTree(absSrc, absDst, dryRun);
    copiedSkills++;
  }

  const syncedTeamKitSkills = [];
  if (teamKit) {
    for (const skill of CURATED_TEAM_KIT_SKILLS) {
      const absSrc = join(teamKit, "skills", skill);
      if (!existsSync(absSrc)) {
        console.error(`Curated cursor-team-kit skill missing: ${absSrc}`);
        process.exit(1);
      }
      copyTree(absSrc, join(outSkillsDir, skill), dryRun);
      syncedTeamKitSkills.push(skill);
    }
    const teamKitLicense = join(teamKit, "LICENSE");
    if (existsSync(teamKitLicense)) {
      copyTree(teamKitLicense, join(out, "LICENSE-cursor-team-kit"), dryRun);
      if (writingRepoPlugin) {
        copyTree(teamKitLicense, join(REPO_ROOT, "LICENSE-cursor-team-kit"), dryRun);
      }
    }
  }

  const syncedThermosSkills = [];
  const syncedThermosAgentRefs = [];
  if (thermos) {
    for (const skill of CURATED_THERMOS_SKILLS) {
      const absSrc = join(thermos, "skills", skill);
      if (!existsSync(absSrc)) {
        console.error(`Curated thermos skill missing: ${absSrc}`);
        process.exit(1);
      }
      copyTree(absSrc, join(outSkillsDir, skill), dryRun);
      syncedThermosSkills.push(skill);
    }
    for (const refFile of THERMOS_AGENT_REFS) {
      const absSrc = join(thermos, "agents", refFile);
      if (existsSync(absSrc)) {
        copyTree(absSrc, join(outSkillsDir, "thermos/references", refFile), dryRun);
        syncedThermosAgentRefs.push(refFile);
      }
    }
    const thermosLicense = join(thermos, "LICENSE");
    if (existsSync(thermosLicense)) {
      copyTree(thermosLicense, join(out, "LICENSE-thermos"), dryRun);
      if (writingRepoPlugin) {
        copyTree(thermosLicense, join(REPO_ROOT, "LICENSE-thermos"), dryRun);
      }
    }
  }

  const prunedSkills = [];
  if (prune && existsSync(outSkillsDir)) {
    for (const entry of readdirSync(outSkillsDir).sort()) {
      const absDst = join(outSkillsDir, entry);
      if (!statSync(absDst).isDirectory()) continue;
      if (classifySkillOwner(entry) === "upstream" && !upstreamPresent.has(entry)) {
        if (dryRun) {
          console.log(`[dry-run] prune ${absDst}`);
        } else {
          rmSync(absDst, { recursive: true, force: true });
        }
        prunedSkills.push(entry);
      }
    }
  }

  const commentSickoSrc = join(out, "agents/comment-sicko.md");
  const commentSickoDst = join(outSkillsDir, "no-comments/references/comment-sicko.md");
  if (existsSync(commentSickoSrc)) {
    copyTree(commentSickoSrc, commentSickoDst, dryRun);
  }

  const patchedLeafSkills = patchLeafSkills(outSkillsDir, dryRun, {
    syncedTeamKit: syncedTeamKitSkills.length > 0,
    syncedThermos: syncedThermosSkills.length > 0,
  });
  const carriedPatches = [];
  if (applyWatchPrPatch(outSkillsDir, dryRun)) carriedPatches.push("watch-pr-fork-and-ansi");
  if (applyNoCommentsPatch(outSkillsDir, dryRun)) carriedPatches.push("no-comments-review-category");

  const cursorLeakAudit = auditCursorLeaks(outSkillsDir);
  console.log("\nCursor-leak audit (remaining raw terms in synced skills/):");
  for (const [term, counts] of Object.entries(cursorLeakAudit)) {
    console.log(`  - ${term}: ${counts.matches} match(es) across ${counts.files} file(s)`);
  }

  const provenancePath = join(out, "docs/harness/UPSTREAM_SYNC.json");
  const provenance = {
    upstreamRepo: "https://github.com/cursor/plugins",
    upstreamPath: "pstack",
    upstreamVersion,
    ...(upstreamCommit ? { upstreamCommit } : {}),
    syncedAt: new Date().toISOString(),
    copiedSkills,
    preservedAdaptedSkills: skippedSkills,
    prunedSkills,
    teamKitSkills: syncedTeamKitSkills,
    thermosSkills: syncedThermosSkills,
    thermosAgentRefs: syncedThermosAgentRefs,
    patchedLeafSkills,
    carriedPatches,
    cursorLeakAudit,
  };
  if (dryRun) {
    console.log(`[dry-run] write ${provenancePath}`);
  } else {
    mkdirSync(dirname(provenancePath), { recursive: true });
    writeFileSync(provenancePath, `${JSON.stringify(provenance, null, 2)}\n`, "utf8");
  }

  console.log(
    `\nDone${dryRun ? " (dry-run)" : ""}. Synced ${copiedSkills} upstream pstack skills (preserved ${skippedSkills} Antigravity-adapted skills, pruned ${prunedSkills.length}), ${syncedTeamKitSkills.length} cursor-team-kit skills, and ${syncedThermosSkills.length} thermos skills.`
  );
}

main();
