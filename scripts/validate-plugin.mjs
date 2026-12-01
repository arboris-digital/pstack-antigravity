#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = resolve(__dirname, "..", "pstack-antigravity");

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

const errors = [];
const stats = { skills: 0, agents: 0, playbooks: 0 };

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
}

const rulesPath = join(PLUGIN_ROOT, "rules/AGENTS.md");
if (!existsSync(rulesPath)) {
  fail("Missing rules/AGENTS.md");
} else {
  const bytes = statSync(rulesPath).size;
  if (bytes > 24000) {
    fail(`rules/AGENTS.md exceeds 24,000-byte Antigravity cap (${bytes} bytes)`);
  }
  const text = readFileSync(rulesPath, "utf8");
  if (text.startsWith("---\n")) {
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
    const out = execFileSync(process.execPath, ["./hooks/session-start.mjs"], {
      cwd: PLUGIN_ROOT,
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
    const fm = parseFrontmatter(readFileSync(skillFile, "utf8"));
    if (!fm || !fm.name || !fm.description) {
      fail(`Skill missing valid YAML frontmatter (name + description): skills/${entry}/SKILL.md`);
      continue;
    }
    stats.skills++;
  }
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
  `Plugin validation PASSED: ${stats.skills} skills, ${stats.playbooks} playbooks, ${stats.agents} agents, valid plugin.json, rules/AGENTS.md, and SessionStart hook.`
);
