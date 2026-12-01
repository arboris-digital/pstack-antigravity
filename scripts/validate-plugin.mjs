#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");
const PLUGIN_ROOT = resolve(REPO_ROOT, "pstack-antigravity");

const MAX_CONTEXT_BYTES = 24000;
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
  "pstack-antigravity/skills/no-comments/references/comment-sicko.md",
  "pstack-antigravity/skills/thermos/references/thermo-nuclear-review-subagent.md",
];

const REQUIRED_EXECUTABLES = [
  "scripts/install-plugin.sh",
  "scripts/sync-from-upstream.mjs",
  "scripts/validate-plugin.mjs",
  "pstack-antigravity/hooks/session-start.mjs",
  "pstack-antigravity/scripts/origin-cli.sh",
  "pstack-antigravity/scripts/configure-models.mjs",
  "pstack-antigravity/scripts/remote-dispatch.sh",
  "pstack-antigravity/skills/poteto-mode/scripts/watch-pr/watch-pr",
  "pstack-antigravity/skills/poteto-mode/scripts/worktree-audit.sh",
  "pstack-antigravity/skills/show-me-your-work/scripts/log.sh",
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
  if (bytes > MAX_CONTEXT_BYTES) {
    fail(`rules/AGENTS.md exceeds ${MAX_CONTEXT_BYTES}-byte Antigravity cap (${bytes} bytes)`);
  }
  const text = readFileSync(rulesPath, "utf8");
  if (text.startsWith("---\n") || text.startsWith("---\r\n")) {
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
    stats.skills++;
  }
}

for (const relRef of REQUIRED_NON_EMPTY_REFERENCES) {
  const absRef = join(REPO_ROOT, relRef);
  if (!existsSync(absRef)) {
    fail(`Missing required reference file: ${relRef}`);
  } else if (readFileSync(absRef, "utf8").trim().length === 0) {
    fail(`Required reference file is empty: ${relRef}`);
  }
}

for (const relExec of REQUIRED_EXECUTABLES) {
  const absExec = join(REPO_ROOT, relExec);
  if (!existsSync(absExec)) {
    fail(`Missing required executable script: ${relExec}`);
  } else if ((statSync(absExec).mode & 0o111) === 0) {
    fail(`Required script is not executable (+x): ${relExec}`);
  }
}

checkRelativeMarkdownLinks();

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
