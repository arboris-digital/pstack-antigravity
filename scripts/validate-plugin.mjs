#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");

function parseArgs(argv) {
  let pluginRoot = resolve(REPO_ROOT, "pstack-antigravity");
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--plugin-root") {
      const next = argv[++i];
      if (!next || next.startsWith("-")) {
        console.error("--plugin-root requires a directory path");
        process.exit(2);
      }
      pluginRoot = resolve(next);
    } else if (arg === "-h" || arg === "--help") {
      console.log("Usage: node scripts/validate-plugin.mjs [--plugin-root <dir>]");
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  return { pluginRoot };
}

const { pluginRoot: PLUGIN_ROOT } = parseArgs(process.argv.slice(2));
const relPluginToRepo = relative(REPO_ROOT, PLUGIN_ROOT);
const IS_INSIDE_REPO =
  relPluginToRepo === "" || (!relPluginToRepo.startsWith("..") && !isAbsolute(relPluginToRepo));

const MAX_CONTEXT_BYTES = 24000;
const SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ALLOWED_MANIFEST_FIELDS = new Set([
  "name",
  "displayName",
  "version",
  "description",
  "logo",
  "suggestedPrompts",
  "author",
  "homepage",
  "repository",
  "disabled",
]);
const ALLOWED_LOGO_EXTS = new Set([".png", ".svg", ".jpg", ".jpeg", ".webp"]);
const ALLOWED_HOOK_EVENTS = new Set([
  "SessionStart",
  "PreToolUse",
  "PostToolUse",
  "PreInvocation",
  "PostInvocation",
  "Stop",
]);
const ALLOWED_AGENT_MODELS = new Set(["inherit", "pro", "flash", "flash_lite"]);

const REQUIRED_NON_EMPTY_REFERENCES = [
  "skills/no-comments/references/comment-sicko.md",
  "skills/thermos/references/thermo-nuclear-review-subagent.md",
  "skills/thermos/references/thermo-nuclear-code-quality-review-subagent.md",
];

const PLUGIN_REQUIRED_EXECUTABLES = [
  "hooks/session-start.mjs",
  "scripts/origin-cli.sh",
  "scripts/configure-models.mjs",
  "scripts/remote-dispatch.sh",
  "skills/poteto-mode/scripts/watch-pr/watch-pr",
  "skills/poteto-mode/scripts/worktree-audit.sh",
  "skills/show-me-your-work/scripts/log.sh",
];

const REPO_REQUIRED_EXECUTABLES = [
  "scripts/install-plugin.sh",
  "scripts/sync-from-upstream.mjs",
  "scripts/validate-plugin.mjs",
];

const ADAPTER_TERM_RULES = [
  { key: "`Task`", skillRe: /`Task`|\bTask (tool|subagent|call)/, adapterRe: /`Task`/, agentsRe: /`Task`/ },
  { key: "`AskQuestion`", skillRe: /AskQuestion/, adapterRe: /`AskQuestion`/, agentsRe: /`AskQuestion`/ },
  { key: "todolist", skillRe: /\btodo ?list\b/i, adapterRe: /\btodo ?list\b/i, agentsRe: /\btodo ?list\b/i },
  { key: "generalPurpose", skillRe: /generalPurpose/, adapterRe: /generalPurpose/, agentsRe: /generalPurpose/ },
  { key: "poteto-agent", skillRe: /poteto-agent/, adapterRe: /poteto-agent/, agentsRe: /poteto-agent/ },
  { key: "comment-sicko", skillRe: /comment-sicko/, adapterRe: /comment-sicko/, agentsRe: /comment-sicko/ },
  {
    key: "`readonly: true`",
    skillRe: /readonly: (true|false)|readonly\/Ask/,
    adapterRe: /readonly:\s*true/,
    agentsRe: /readonly:\s*true/,
  },
  {
    key: '`environment: "cloud"`',
    skillRe: /environment: "(cloud|local)"/,
    adapterRe: /environment:\s*"cloud"/,
    agentsRe: /environment:\s*"cloud"/,
  },
  { key: "cloud_base_branch", skillRe: /cloud_base_branch/, adapterRe: /cloud_base_branch/, agentsRe: /cloud_base_branch/ },
  {
    key: "`run_in_background: true`",
    skillRe: /run_in_background/,
    adapterRe: /run_in_background/,
    agentsRe: /run_in_background/,
  },
  { key: "`resume`", skillRe: /`resume`/, adapterRe: /`resume`/, agentsRe: /`resume`/ },
  { key: "`file_attachments`", skillRe: /file_attachments/, adapterRe: /file_attachments/, agentsRe: /file_attachments/ },
  {
    key: "claude-",
    skillRe: /\bclaude-[a-z]+-\d/,
    adapterRe: /claude-[a-z]+-\d|Cursor model slugs/,
    agentsRe: /claude-[a-z]+-\d|Cursor model slugs/,
  },
  {
    key: "grok-",
    skillRe: /\bgrok-\d/,
    adapterRe: /\bgrok-\d|Cursor model slugs/,
    agentsRe: /\bgrok-\d|Cursor model slugs/,
  },
  {
    key: "gpt-",
    skillRe: /\bgpt-\d/,
    adapterRe: /\bgpt-\d|Cursor model slugs/,
    agentsRe: /\bgpt-\d|Cursor model slugs/,
  },
  { key: "inherit-parent", skillRe: /inherit-parent/, adapterRe: /inherit-parent/, agentsRe: /inherit-parent/ },
  { key: "pstack-models.mdc", skillRe: /pstack-models\.mdc/, adapterRe: /pstack-models\.mdc/, agentsRe: /pstack-models\.mdc/ },
  { key: ".cursor/skills/", skillRe: /\.cursor\/skills/, adapterRe: /\.cursor\/skills/, agentsRe: /\.cursor\/skills/ },
  {
    key: "~/.cursor/plugins/",
    skillRe: /\.cursor\/plugins|\.cursor-plugin/,
    adapterRe: /\.cursor\/plugins|\.cursor-plugin/,
    agentsRe: null,
  },
  {
    key: ".cursor/rules/",
    skillRe: /\.cursor\/rules|always-applied rule/,
    adapterRe: /\.cursor\/rules/,
    agentsRe: /\.cursor\/rules/,
  },
  {
    key: "agent-transcripts",
    skillRe: /agent-transcripts|\.cursor\/projects/,
    adapterRe: /agent-transcripts/,
    agentsRe: /agent-transcripts/,
  },
  {
    key: "Cursor-only features",
    skillRe: /Bugbot|Cursor [Aa]utomation|cursor\.(sh|com)\/automations|[Cc]loud [Aa]gent|built-in PR tool/,
    adapterRe: /Cursor-only features[\s\S]*Bugbot[\s\S]*built-in PR tool/,
    agentsRe: /Cursor-only features[\s\S]*Bugbot[\s\S]*built-in PR tool/,
  },
];

const DOC_FILES_TO_CHECK = [
  "README.md",
  "pstack-antigravity/README.md",
  "NOTICE.md",
  "SYNC-LOG.md",
  "docs/architecture.md",
  "docs/cross-harness-interop.md",
  "sdk-orchestrator/README.md",
];

const errors = [];
const stats = { skills: 0, agents: 0, playbooks: 0, linksChecked: 0 };

function fail(msg) {
  errors.push(msg);
}

function parseFrontmatter(content) {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const fm = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kv) fm[kv[1]] = kv[2].trim();
  }
  return fm;
}

function stripCodeAndComments(markdown) {
  return markdown
    .replace(/```[\s\S]*?```/g, "")
    .replace(/~~~[\s\S]*?~~~/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/`[^`\n]+`/g, "");
}

function extractRelativeTargets(markdown) {
  const cleaned = stripCodeAndComments(markdown);
  const targets = [];

  const mdLinkRe = /!?\[[^\]]*\]\(([^)\r\n]+)\)/g;
  let match;
  while ((match = mdLinkRe.exec(cleaned)) !== null) {
    let raw = match[1].trim();
    if (raw.startsWith("<") && raw.endsWith(">")) {
      raw = raw.slice(1, -1).trim();
    } else {
      raw = raw.split(/\s+/)[0];
    }
    if (raw) targets.push(raw);
  }

  const htmlSrcRe = /<(?:img|source)\b[^>]*?\b(?:src|srcset)=["']([^"']+)["']/gi;
  while ((match = htmlSrcRe.exec(cleaned)) !== null) {
    for (const candidate of match[1].split(",")) {
      const token = candidate.trim().split(/\s+/)[0];
      if (token) targets.push(token);
    }
  }

  return targets;
}

function checkRelativeMarkdownLinks() {
  const files = [...DOC_FILES_TO_CHECK];
  const guideDir = join(REPO_ROOT, "docs/guide");
  if (existsSync(guideDir)) {
    for (const entry of readdirSync(guideDir).sort()) {
      if (entry.endsWith(".md")) {
        files.push(join("docs/guide", entry));
      }
    }
  }

  for (const relFile of files) {
    const absFile = join(REPO_ROOT, relFile);
    if (!existsSync(absFile)) continue;

    const text = readFileSync(absFile, "utf8");
    const targets = extractRelativeTargets(text);

    for (const target of targets) {
      if (/^(?:https?:|mailto:|tel:|data:|#|\/)/i.test(target)) continue;
      let pathPart = target.split("#")[0].split("?")[0];
      if (!pathPart) continue;
      try {
        pathPart = decodeURIComponent(pathPart);
      } catch {
      }
      const resolved = resolve(dirname(absFile), pathPart);
      stats.linksChecked++;
      if (!existsSync(resolved)) {
        fail(
          `Broken relative link in ${relFile}: '${target}' -> missing '${relative(REPO_ROOT, resolved)}'`
        );
      }
    }
  }
}

function walkMarkdownFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    if (entry === ".DS_Store" || entry === "node_modules") continue;
    const abs = join(dir, entry);
    const st = statSync(abs);
    if (st.isDirectory()) {
      results.push(...walkMarkdownFiles(abs));
    } else if (st.isFile() && entry.endsWith(".md")) {
      results.push(abs);
    }
  }
  return results;
}

function checkAdapterTermCoverage(skillsDir, rulesText) {
  const adapterPath = join(PLUGIN_ROOT, "docs/harness/antigravity.md");
  if (!existsSync(adapterPath)) {
    fail("Missing docs/harness/antigravity.md");
    return;
  }
  const adapterText = readFileSync(adapterPath, "utf8");

  const matchedSkills = new Map();
  for (const skill of readdirSync(skillsDir).sort()) {
    const dir = join(skillsDir, skill);
    if (!statSync(dir).isDirectory()) continue;
    for (const file of walkMarkdownFiles(dir)) {
      const content = readFileSync(file, "utf8");
      for (const rule of ADAPTER_TERM_RULES) {
        let seen = matchedSkills.get(rule.key);
        if (seen?.has(skill)) continue;
        if (rule.skillRe.test(content)) {
          if (!seen) {
            seen = new Set();
            matchedSkills.set(rule.key, seen);
          }
          seen.add(skill);
        }
      }
    }
  }

  for (const rule of ADAPTER_TERM_RULES) {
    const using = matchedSkills.get(rule.key);
    if (!using || using.size === 0) continue;
    const sample = [...using].slice(0, 5).join(", ") + (using.size > 5 ? ` (+${using.size - 5})` : "");
    if (!rule.adapterRe.test(adapterText)) {
      fail(`docs/harness/antigravity.md missing mapping for ${rule.key}, used by: ${sample}`);
    }
    if (rule.agentsRe && rulesText !== null && !rule.agentsRe.test(rulesText)) {
      fail(`rules/AGENTS.md missing mapping for ${rule.key}, used by: ${sample}`);
    }
  }

  if (!/Run another pstack skill/.test(adapterText)) {
    fail("docs/harness/antigravity.md missing mapping for Run another pstack skill");
  }
  if (rulesText !== null && !/Run another pstack skill/.test(rulesText)) {
    fail("rules/AGENTS.md missing mapping for Run another pstack skill");
  }
}

function checkRequiredExecutables(baseDir, relPaths) {
  for (const relExec of relPaths) {
    const absExec = join(baseDir, relExec);
    if (!existsSync(absExec)) {
      fail(`Missing required executable script: ${relExec}`);
    } else if ((statSync(absExec).mode & 0o111) === 0) {
      fail(`Required script is not executable (+x): ${relExec}`);
    }
  }
}

const manifestPath = join(PLUGIN_ROOT, "plugin.json");
if (!existsSync(manifestPath)) {
  fail("Missing plugin.json");
} else {
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  for (const key of Object.keys(manifest)) {
    if (!ALLOWED_MANIFEST_FIELDS.has(key)) {
      fail(`plugin.json has unsupported top-level field: '${key}'`);
    }
  }
  if (!manifest.name || !/^[a-z0-9-]+$/.test(manifest.name)) {
    fail(`plugin.json 'name' must be lowercase kebab-case, got: ${manifest.name}`);
  }
  if (!manifest.description || typeof manifest.description !== "string") {
    fail("plugin.json missing string 'description'");
  }
  if (manifest.logo) {
    if (manifest.logo.startsWith("/") || /^https?:\/\//.test(manifest.logo)) {
      fail(`plugin.json 'logo' must be a relative path, got: ${manifest.logo}`);
    }
    if (!ALLOWED_LOGO_EXTS.has(extname(manifest.logo).toLowerCase())) {
      fail(`plugin.json 'logo' extension not supported: ${manifest.logo}`);
    }
    if (!existsSync(join(PLUGIN_ROOT, manifest.logo))) {
      fail(`plugin.json 'logo' file does not exist: ${manifest.logo}`);
    }
  }
  if (manifest.suggestedPrompts) {
    if (!Array.isArray(manifest.suggestedPrompts) || manifest.suggestedPrompts.length > 3) {
      fail("plugin.json 'suggestedPrompts' must be an array of at most 3 strings");
    }
  }

  const syncPath = join(PLUGIN_ROOT, "docs/harness/UPSTREAM_SYNC.json");
  if (existsSync(syncPath)) {
    const sync = JSON.parse(readFileSync(syncPath, "utf8"));
    if (sync.upstreamVersion) {
      const expectedPrefix = `${sync.upstreamVersion}-agy.`;
      if (typeof manifest.version !== "string" || !manifest.version.startsWith(expectedPrefix)) {
        fail(
          `plugin.json version '${manifest.version ?? ""}' does not align with UPSTREAM_SYNC.json upstreamVersion '${sync.upstreamVersion}' (expected prefix '${expectedPrefix}')`
        );
      }
    }
  }
}

const rulesPath = join(PLUGIN_ROOT, "rules/AGENTS.md");
let rulesText = null;
if (!existsSync(rulesPath)) {
  fail("Missing rules/AGENTS.md");
} else {
  const bytes = statSync(rulesPath).size;
  if (bytes > MAX_CONTEXT_BYTES) {
    fail(`rules/AGENTS.md exceeds ${MAX_CONTEXT_BYTES}-byte Antigravity cap (${bytes} bytes)`);
  }
  rulesText = readFileSync(rulesPath, "utf8");
  if (rulesText.startsWith("---\n") || rulesText.startsWith("---\r\n")) {
    fail("rules/AGENTS.md must NOT contain YAML frontmatter");
  }
}

const hooksPath = join(PLUGIN_ROOT, "hooks.json");
if (existsSync(hooksPath)) {
  const hooks = JSON.parse(readFileSync(hooksPath, "utf8"));
  for (const [hookName, spec] of Object.entries(hooks)) {
    for (const key of Object.keys(spec)) {
      if (key === "enabled") continue;
      if (!ALLOWED_HOOK_EVENTS.has(key)) {
        fail(`hooks.json '${hookName}' has invalid event '${key}'`);
      }
    }
  }
  try {
    const samplePayload = JSON.stringify({
      conversationId: "test-conv",
      workspacePaths: [PLUGIN_ROOT],
      hookEventName: "SessionStart",
      cwd: PLUGIN_ROOT,
    });
    const hookEnv = { ...process.env };
    delete hookEnv.PSTACK_SESSION_HOOK;
    const out = execFileSync(process.execPath, ["./hooks/session-start.mjs"], {
      cwd: PLUGIN_ROOT,
      env: hookEnv,
      input: samplePayload,
      encoding: "utf8",
      timeout: 4000,
    });
    const parsed = JSON.parse(out);
    if (parsed.injectSteps && !Array.isArray(parsed.injectSteps)) {
      fail("SessionStart hook injectSteps must be an array");
    }
  } catch (err) {
    fail(`SessionStart hook failed smoke test: ${err.message}`);
  }
}

const agentsDir = join(PLUGIN_ROOT, "agents");
if (!existsSync(agentsDir)) {
  fail("Missing agents/ directory");
} else {
  for (const entry of readdirSync(agentsDir).sort()) {
    if (!entry.endsWith(".md")) continue;
    const p = join(agentsDir, entry);
    const fm = parseFrontmatter(readFileSync(p, "utf8"));
    if (!fm) {
      fail(`Agent missing YAML frontmatter: agents/${entry}`);
      continue;
    }
    if (!fm.name) fail(`Agent missing 'name': agents/${entry}`);
    if (!fm.description) fail(`Agent missing 'description': agents/${entry}`);
    if (fm.model && !ALLOWED_AGENT_MODELS.has(fm.model)) {
      fail(`Agent agents/${entry} has invalid Antigravity model tier '${fm.model}'`);
    }
    stats.agents++;
  }
}

const skillsDir = join(PLUGIN_ROOT, "skills");
if (!existsSync(skillsDir)) {
  fail("Missing skills/ directory");
} else {
  for (const entry of readdirSync(skillsDir).sort()) {
    const dir = join(skillsDir, entry);
    if (!statSync(dir).isDirectory()) continue;
    const skillFile = join(dir, "SKILL.md");
    if (!existsSync(skillFile)) {
      fail(`Skill directory missing SKILL.md: skills/${entry}`);
      continue;
    }
    const skillBytes = statSync(skillFile).size;
    if (skillBytes > MAX_CONTEXT_BYTES) {
      fail(
        `Skill exceeds ${MAX_CONTEXT_BYTES}-byte Antigravity cap (${skillBytes} bytes): skills/${entry}/SKILL.md`
      );
    }
    const fm = parseFrontmatter(readFileSync(skillFile, "utf8"));
    if (!fm || !fm.name || !fm.description) {
      fail(`Skill missing valid YAML frontmatter (name + description): skills/${entry}/SKILL.md`);
      continue;
    }
    const skillName = fm.name.replace(/^(["'])(.*)\1$/, "$2");
    if (skillName !== entry) {
      fail(`Skill frontmatter name '${skillName}' does not match folder name '${entry}': skills/${entry}/SKILL.md`);
    }
    if (!SKILL_NAME_RE.test(entry) || entry.length > 64) {
      fail(`Skill folder name must be lowercase kebab-case at most 64 chars: skills/${entry}`);
    }
    stats.skills++;
  }
  checkAdapterTermCoverage(skillsDir, rulesText);
}

for (const relRef of REQUIRED_NON_EMPTY_REFERENCES) {
  const absRef = join(PLUGIN_ROOT, relRef);
  if (!existsSync(absRef)) {
    fail(`Missing required reference file: ${relRef}`);
  } else if (readFileSync(absRef, "utf8").trim().length === 0) {
    fail(`Required reference file is empty: ${relRef}`);
  }
}

checkRequiredExecutables(PLUGIN_ROOT, PLUGIN_REQUIRED_EXECUTABLES);

if (IS_INSIDE_REPO) {
  checkRequiredExecutables(REPO_ROOT, REPO_REQUIRED_EXECUTABLES);
  checkRelativeMarkdownLinks();
}

const playbooksDir = join(PLUGIN_ROOT, "skills/poteto-mode/playbooks");
if (existsSync(playbooksDir)) {
  stats.playbooks = readdirSync(playbooksDir).filter((f) => f.endsWith(".md")).length;
}

if (errors.length > 0) {
  console.error("Plugin validation FAILED:");
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(
  `Plugin validation PASSED: ${stats.skills} skills, ${stats.playbooks} playbooks, ${stats.agents} agents, ${stats.linksChecked} doc links, valid plugin.json, rules/AGENTS.md, executable modes, and SessionStart hook.`
);
