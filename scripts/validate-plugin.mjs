#!/usr/bin/env node
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from "node:fs";
import { delimiter, dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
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
const MAX_SKILL_DESCRIPTION_CHARS = 1024;
const MAX_CUSTOMIZATION_TOKENS = 20000;
const STRICT_KEBAB_NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ALLOWED_MANIFEST_FIELDS = new Set([
  "$schema",
  "name",
  "displayName",
  "display_name",
  "version",
  "description",
  "logo",
  "suggestedPrompts",
  "suggested_prompts",
  "skills",
  "author",
  "homepage",
  "repository",
  "license",
  "keywords",
  "extensions",
  "disabled",
]);
const DEPRECATED_MANIFEST_FIELDS = new Set(["source", "sourcePath", "source_path"]);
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
const FORBIDDEN_CUSTOM_AGENT_TOOLS = new Set([
  "swarm",
  "call_mcp_tool",
  "list_resources",
  "read_resource",
]);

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
  "skills/statechart/scripts/statechart",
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

const PLUGIN_DOC_FILES_TO_CHECK = [
  "README.md",
  "NOTICE.md",
  "docs/harness/antigravity.md",
  "automations/benny/ANTIGRAVITY.md",
];

const REPO_DOC_FILES_TO_CHECK = [
  "README.md",
  "pstack-antigravity/README.md",
  "NOTICE.md",
  "SYNC-LOG.md",
  "docs/architecture.md",
  "docs/cross-harness-interop.md",
  "docs/desk-cheat-sheet/README.md",
  "sdk-orchestrator/README.md",
];

const ARCHITECTURE_SVGS = [
  "docs/assets/architecture-dark.svg",
  "docs/assets/architecture-light.svg",
];

const DOC_LINT_RULES = [
  {
    id: "retracted #1890 reference",
    re: /#1890\b/,
  },
  {
    id: "retracted 4x custom-agent quota / quota-saver claim",
    re: /\b4x\b[^.\n]{0,50}\bquota\b|\bquota[^.\n]{0,50}\b4x\b|\bquota-saver\b/i,
  },
  {
    id: "inline 'export PATH=' command",
    re: /\bexport\s+PATH=/,
  },
];

const errors = [];
const stats = {
  skills: 0,
  agents: 0,
  playbooks: 0,
  linksChecked: 0,
  catalogChars: 0,
  catalogTokens: 0,
  agyValidated: false,
};

function fail(msg) {
  errors.push(msg);
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isClosedQuotedScalar(str) {
  if (str.startsWith('"')) return str.slice(1).replace(/\\./g, "").endsWith('"');
  if (str.startsWith("'")) return str.slice(1).replace(/''/g, "").endsWith("'");
  return false;
}

function unquoteYamlScalar(raw) {
  const trimmed = raw.trim();
  if (trimmed.startsWith('"') && isClosedQuotedScalar(trimmed)) {
    return trimmed
      .slice(1, -1)
      .replace(/\\(["\\\/bfnrt])/g, (_, ch) => {
        switch (ch) {
          case "n":
            return "\n";
          case "r":
            return "\r";
          case "t":
            return "\t";
          case "b":
            return "\b";
          case "f":
            return "\f";
          default:
            return ch;
        }
      });
  }
  if (trimmed.startsWith("'") && isClosedQuotedScalar(trimmed)) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  return trimmed;
}

function parseInlineYamlArray(raw) {
  const inner = raw.slice(1, -1).trim();
  if (!inner) return [];
  const items = [];
  let current = "";
  let quote = null;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (quote) {
      current += ch;
      if (quote === '"' && ch === "\\" && i + 1 < inner.length) {
        current += inner[++i];
      } else if (ch === quote) {
        quote = null;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
    } else if (ch === ",") {
      const cleaned = unquoteYamlScalar(current);
      if (cleaned) items.push(cleaned);
      current = "";
    } else {
      current += ch;
    }
  }
  const tail = unquoteYamlScalar(current);
  if (tail) items.push(tail);
  return items;
}

function foldYamlBlockLines(lines, style, chomp) {
  let minIndent = Infinity;
  for (const line of lines) {
    if (/^[ \t]*$/.test(line)) continue;
    const indent = line.match(/^[ \t]*/)[0].length;
    if (indent < minIndent) minIndent = indent;
  }
  if (!Number.isFinite(minIndent)) return "";

  const stripped = lines.map((line) => (/^[ \t]*$/.test(line) ? "" : line.slice(minIndent)));
  let trailingBlanks = 0;
  while (stripped.length > 0 && stripped[stripped.length - 1] === "") {
    stripped.pop();
    trailingBlanks++;
  }
  if (stripped.length === 0) {
    return chomp === "+" ? "\n".repeat(trailingBlanks) : "";
  }

  let body;
  if (style === "|") {
    body = stripped.join("\n");
  } else {
    let folded = "";
    let pendingBlanks = 0;
    let prevMoreIndented = false;
    for (const cur of stripped) {
      if (cur === "") {
        pendingBlanks++;
        continue;
      }
      const moreIndented = cur.startsWith(" ") || cur.startsWith("\t");
      if (folded.length === 0) {
        folded = cur;
      } else if (pendingBlanks > 0) {
        const extra = prevMoreIndented || moreIndented ? 1 : 0;
        folded += "\n".repeat(pendingBlanks + extra) + cur;
      } else if (prevMoreIndented || moreIndented) {
        folded += "\n" + cur;
      } else {
        folded += ` ${cur}`;
      }
      pendingBlanks = 0;
      prevMoreIndented = moreIndented;
    }
    body = folded;
  }

  if (chomp === "+") {
    return `${body}${"\n".repeat(1 + trailingBlanks)}`;
  }
  return body;
}

function parseFrontmatter(content) {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!m) return null;
  const fm = {};
  const lines = m[1].split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^[ \t]*(?:#.*)?$/.test(line)) continue;
    const kv = line.match(/^([A-Za-z0-9_-]+):[ \t]*(.*)$/);
    if (!kv) continue;

    const key = kv[1];
    const rest = kv[2].trim();

    const blockMatch = rest.match(/^([>|])([+-]|\d+[+-]?|[+-]\d+)?[ \t]*(?:#.*)?$/);
    if (blockMatch) {
      const style = blockMatch[1];
      const modifier = blockMatch[2] || "";
      const chomp = modifier.includes("-") ? "-" : modifier.includes("+") ? "+" : "clip";
      const blockLines = [];
      let j = i + 1;
      while (j < lines.length && (/^[ \t]*$/.test(lines[j]) || /^[ \t]+/.test(lines[j]))) {
        blockLines.push(lines[j]);
        j++;
      }
      fm[key] = foldYamlBlockLines(blockLines, style, chomp);
      i = j - 1;
      continue;
    }

    if (rest.startsWith("[") && rest.endsWith("]")) {
      fm[key] = parseInlineYamlArray(rest);
      continue;
    }

    if (rest === "") {
      let probe = i + 1;
      while (probe < lines.length && /^[ \t]*(?:#.*)?$/.test(lines[probe])) {
        probe++;
      }
      if (probe < lines.length && /^[ \t]*-(?:[ \t]+.*)?$/.test(lines[probe])) {
        const items = [];
        let j = i + 1;
        while (j < lines.length) {
          if (/^[ \t]*(?:#.*)?$/.test(lines[j])) {
            j++;
            continue;
          }
          const itemMatch = lines[j].match(/^[ \t]*-(?:[ \t]+(.*))?$/);
          if (!itemMatch) break;
          items.push(unquoteYamlScalar(itemMatch[1] ?? ""));
          j++;
        }
        fm[key] = items;
        i = j - 1;
        continue;
      }
      if (probe < lines.length && /^[ \t]+\S/.test(lines[probe])) {
        const parts = [];
        let j = i + 1;
        while (j < lines.length && (/^[ \t]*$/.test(lines[j]) || /^[ \t]+\S/.test(lines[j]))) {
          const trimmed = lines[j].trim();
          if (trimmed) parts.push(trimmed);
          j++;
        }
        fm[key] = parts.join(" ");
        i = j - 1;
        continue;
      }
      fm[key] = "";
      continue;
    }

    if ((rest.startsWith('"') || rest.startsWith("'")) && !isClosedQuotedScalar(rest)) {
      let combined = rest;
      let j = i + 1;
      while (j < lines.length) {
        combined += ` ${lines[j++].trim()}`;
        if (isClosedQuotedScalar(combined)) break;
      }
      fm[key] = unquoteYamlScalar(combined);
      i = j - 1;
      continue;
    }

    const parts = [unquoteYamlScalar(rest)];
    let j = i + 1;
    while (
      j < lines.length &&
      /^[ \t]+\S/.test(lines[j]) &&
      !/^[ \t]*#/.test(lines[j])
    ) {
      parts.push(lines[j].trim());
      j++;
    }
    fm[key] = parts.join(" ");
    i = j - 1;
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

function formatDisplayPath(absPath) {
  return IS_INSIDE_REPO ? relative(REPO_ROOT, absPath) : relative(PLUGIN_ROOT, absPath);
}

function checkRelativeMarkdownLinks() {
  const absFiles = new Set([
    ...PLUGIN_DOC_FILES_TO_CHECK.map((rel) => join(PLUGIN_ROOT, rel)),
    ...walkMarkdownFiles(join(PLUGIN_ROOT, "docs/guide")),
  ]);
  if (IS_INSIDE_REPO) {
    for (const rel of REPO_DOC_FILES_TO_CHECK) absFiles.add(join(REPO_ROOT, rel));
    for (const f of walkMarkdownFiles(join(REPO_ROOT, "docs/guide"))) absFiles.add(f);
  }

  const baseRoot = IS_INSIDE_REPO ? REPO_ROOT : PLUGIN_ROOT;
  for (const absFile of absFiles) {
    if (!existsSync(absFile)) continue;

    const label = formatDisplayPath(absFile);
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
          `Broken relative link in ${label}: '${target}' -> missing '${relative(baseRoot, resolved)}'`
        );
      }
    }
  }
}

function walkMarkdownFiles(dir) {
  const results = [];
  if (!existsSync(dir)) return results;
  for (const entry of readdirSync(dir).sort()) {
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

function checkBundleHygiene(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir).sort()) {
    if (entry === "node_modules") continue;
    const abs = join(dir, entry);
    const rel = relative(PLUGIN_ROOT, abs);
    if (entry.startsWith(".")) {
      fail(`Forbidden dot-prefixed entry inside plugin bundle: ${rel}`);
      continue;
    }
    if (entry === "__pycache__" || entry.endsWith(".pyc")) {
      fail(`Forbidden Python bytecode entry inside plugin bundle: ${rel}`);
      continue;
    }
    const st = lstatSync(abs);
    if (st.isDirectory()) {
      checkBundleHygiene(abs);
    }
  }
}

function checkDocLintGates() {
  const targets = new Set([
    join(PLUGIN_ROOT, "rules/AGENTS.md"),
    join(PLUGIN_ROOT, "docs/harness/antigravity.md"),
    join(PLUGIN_ROOT, "README.md"),
    join(PLUGIN_ROOT, "automations/benny/ANTIGRAVITY.md"),
    ...walkMarkdownFiles(join(PLUGIN_ROOT, "agents")),
    ...walkMarkdownFiles(join(PLUGIN_ROOT, "skills")),
  ]);

  if (IS_INSIDE_REPO) {
    targets.add(join(REPO_ROOT, "README.md"));
    targets.add(join(REPO_ROOT, "sdk-orchestrator/README.md"));
    for (const f of walkMarkdownFiles(join(REPO_ROOT, "docs"))) targets.add(f);
    targets.add(join(REPO_ROOT, "scripts/install-plugin.sh"));
  }

  for (const absFile of targets) {
    if (!existsSync(absFile)) continue;
    const relRepo = IS_INSIDE_REPO ? relative(REPO_ROOT, absFile) : "";
    if (relRepo === "SYNC-LOG.md" || relRepo === "decisions.tsv") continue;

    const text = readFileSync(absFile, "utf8");
    const label = formatDisplayPath(absFile);
    for (const rule of DOC_LINT_RULES) {
      if (rule.re.test(text)) {
        fail(`Doc-lint violation in ${label}: forbidden ${rule.id}`);
      }
    }
  }
}

function checkRepoParity(manifestVersion) {
  const rootNotice = join(REPO_ROOT, "NOTICE.md");
  const pluginNotice = join(REPO_ROOT, "pstack-antigravity/NOTICE.md");
  if (!existsSync(rootNotice)) {
    fail("Missing root NOTICE.md");
  } else if (!existsSync(pluginNotice)) {
    fail("Missing pstack-antigravity/NOTICE.md");
  } else if (!readFileSync(rootNotice).equals(readFileSync(pluginNotice))) {
    fail("NOTICE.md and pstack-antigravity/NOTICE.md are not byte-identical");
  }

  for (const relSvg of ARCHITECTURE_SVGS) {
    const absSvg = join(REPO_ROOT, relSvg);
    if (!existsSync(absSvg)) {
      fail(`Missing architecture SVG: ${relSvg}`);
      continue;
    }
    const svgText = readFileSync(absSvg, "utf8");
    if (manifestVersion) {
      if (!svgText.includes(manifestVersion)) {
        fail(`${relSvg} missing current plugin.json version '${manifestVersion}'`);
      }
      const foundVersions = svgText.match(/\b\d+\.\d+\.\d+-agy\.\d+\b/g) || [];
      for (const v of new Set(foundVersions)) {
        if (v !== manifestVersion) {
          fail(`${relSvg} contains stale plugin version '${v}' (expected '${manifestVersion}')`);
        }
      }
    }
    if (/1x mode|\b4x\b/i.test(svgText)) {
      fail(`${relSvg} contains retracted '1x mode' or '4x' badge text`);
    }
  }
}

function findOnPath(binName) {
  const pathEnv = process.env.PATH || "";
  for (const dir of pathEnv.split(delimiter)) {
    if (!dir) continue;
    const candidate = join(dir, binName);
    try {
      const st = statSync(candidate);
      if (st.isFile() && (st.mode & 0o111) !== 0) return candidate;
    } catch {
    }
  }
  return null;
}

function runAgyPluginValidate() {
  const agyBin = findOnPath("agy");
  if (!agyBin) return;

  stats.agyValidated = true;
  const res = spawnSync(agyBin, ["plugin", "validate", PLUGIN_ROOT, "--strict", "--json"], {
    encoding: "utf8",
    timeout: 15000,
  });

  if (res.error) {
    fail(`agy plugin validate failed to execute: ${res.error.message}`);
    return;
  }

  let parsed = null;
  if (res.stdout && res.stdout.trim()) {
    try {
      parsed = JSON.parse(res.stdout);
    } catch {
    }
  }

  if (parsed && Array.isArray(parsed.findings)) {
    const badFindings = parsed.findings.filter(
      (f) => f && (f.severity === "error" || f.severity === "warning")
    );
    for (const f of badFindings) {
      const loc = f.file ? ` (${f.file})` : "";
      fail(`agy plugin validate [${f.severity}]${loc}: ${f.message}`);
    }
    if (res.status !== 0 && badFindings.length === 0) {
      fail(
        `agy plugin validate exited with status ${res.status}: ${(res.stderr || res.stdout || "").trim()}`
      );
    }
    return;
  }

  if (res.status !== 0) {
    fail(
      `agy plugin validate exited with status ${res.status}: ${(res.stderr || res.stdout || "").trim()}`
    );
  } else {
    fail("agy plugin validate returned unparseable JSON output");
  }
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

let manifestVersion = null;
const manifestPath = join(PLUGIN_ROOT, "plugin.json");
if (!existsSync(manifestPath)) {
  fail("Missing plugin.json");
} else {
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (typeof manifest.version === "string") {
    manifestVersion = manifest.version;
  }

  for (const key of Object.keys(manifest)) {
    if (!ALLOWED_MANIFEST_FIELDS.has(key)) {
      const reason = DEPRECATED_MANIFEST_FIELDS.has(key) ? "deprecated/unsupported" : "unsupported";
      fail(`plugin.json has ${reason} top-level field: '${key}'`);
    }
  }

  if (typeof manifest.name !== "string" || !STRICT_KEBAB_NAME_RE.test(manifest.name)) {
    fail(
      `plugin.json 'name' must be strict lowercase kebab-case (^[a-z0-9]+(-[a-z0-9]+)*$), got: ${manifest.name}`
    );
  }
  if (!isNonEmptyString(manifest.description)) {
    fail("plugin.json missing non-empty string 'description'");
  }

  if (manifest.$schema !== undefined) {
    if (!isNonEmptyString(manifest.$schema)) {
      fail("plugin.json '$schema' must be a non-empty string");
    } else if (/agent-plugins\.org/i.test(manifest.$schema)) {
      fail(
        "plugin.json '$schema' must not target agent-plugins.org (disables Antigravity native hooks.json richness)"
      );
    }
  }

  if (manifest.license !== undefined && !isNonEmptyString(manifest.license)) {
    fail("plugin.json 'license' must be a non-empty string");
  }

  if (manifest.keywords !== undefined) {
    if (!Array.isArray(manifest.keywords) || !manifest.keywords.every(isNonEmptyString)) {
      fail("plugin.json 'keywords' must be an array of non-empty strings");
    }
  }

  if (manifest.skills !== undefined) {
    const validSkillsField =
      isNonEmptyString(manifest.skills) ||
      (Array.isArray(manifest.skills) && manifest.skills.every(isNonEmptyString));
    if (!validSkillsField) {
      fail("plugin.json 'skills' must be a non-empty string or an array of non-empty strings");
    }
  }

  if (manifest.extensions !== undefined) {
    if (
      !isPlainObject(manifest.extensions) ||
      !Object.values(manifest.extensions).every(isPlainObject)
    ) {
      fail("plugin.json 'extensions' must be a plain object of plain objects");
    }
  }

  if (manifest.logo !== undefined) {
    if (
      !isNonEmptyString(manifest.logo) ||
      manifest.logo.startsWith("/") ||
      /^https?:\/\//.test(manifest.logo)
    ) {
      fail(`plugin.json 'logo' must be a relative path, got: ${manifest.logo}`);
    } else {
      if (!ALLOWED_LOGO_EXTS.has(extname(manifest.logo).toLowerCase())) {
        fail(`plugin.json 'logo' extension not supported: ${manifest.logo}`);
      }
      if (!existsSync(join(PLUGIN_ROOT, manifest.logo))) {
        fail(`plugin.json 'logo' file does not exist: ${manifest.logo}`);
      }
    }
  }

  for (const promptField of ["suggestedPrompts", "suggested_prompts"]) {
    if (manifest[promptField] !== undefined) {
      if (
        !Array.isArray(manifest[promptField]) ||
        manifest[promptField].length > 3 ||
        !manifest[promptField].every(isNonEmptyString)
      ) {
        fail(`plugin.json '${promptField}' must be an array of at most 3 non-empty strings`);
      }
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
    const relAgentPath = `agents/${entry}`;
    const p = join(agentsDir, entry);
    const fm = parseFrontmatter(readFileSync(p, "utf8"));
    if (!fm) {
      fail(`Agent missing YAML frontmatter: ${relAgentPath}`);
      continue;
    }
    const agentName = typeof fm.name === "string" ? fm.name.trim() : "";
    const agentDesc = typeof fm.description === "string" ? fm.description : "";
    if (!agentName) fail(`Agent missing 'name': ${relAgentPath}`);
    if (!agentDesc.trim()) fail(`Agent missing 'description': ${relAgentPath}`);
    if (fm.model && (typeof fm.model !== "string" || !ALLOWED_AGENT_MODELS.has(fm.model))) {
      fail(`Agent ${relAgentPath} has invalid Antigravity model tier '${fm.model}'`);
    }
    if (fm.tools !== undefined) {
      const toolsList = Array.isArray(fm.tools)
        ? fm.tools
        : typeof fm.tools === "string" && fm.tools.trim()
          ? fm.tools.split(/[,\s]+/).filter(Boolean)
          : [];
      for (const toolName of toolsList) {
        if (FORBIDDEN_CUSTOM_AGENT_TOOLS.has(toolName)) {
          fail(
            `Agent ${relAgentPath} lists forbidden uninjected tool '${toolName}' in tools: (crashes agy 1.5.32 with 'tool not found in registry')`
          );
        }
      }
    }
    stats.catalogChars += agentName.length + relAgentPath.length + agentDesc.length;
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
    const relSkillPath = `skills/${entry}/SKILL.md`;
    const skillFile = join(dir, "SKILL.md");
    if (!existsSync(skillFile)) {
      fail(`Skill directory missing SKILL.md: skills/${entry}`);
      continue;
    }
    const skillBytes = statSync(skillFile).size;
    if (skillBytes > MAX_CONTEXT_BYTES) {
      fail(
        `Skill exceeds ${MAX_CONTEXT_BYTES}-byte Antigravity cap (${skillBytes} bytes): ${relSkillPath}`
      );
    }
    const fm = parseFrontmatter(readFileSync(skillFile, "utf8"));
    const skillName = typeof fm?.name === "string" ? fm.name.trim() : "";
    const skillDesc = typeof fm?.description === "string" ? fm.description : "";
    if (!fm || !skillName || skillDesc.trim().length === 0) {
      fail(`Skill missing valid YAML frontmatter (name + description): ${relSkillPath}`);
      continue;
    }
    if (skillDesc.length > MAX_SKILL_DESCRIPTION_CHARS) {
      fail(
        `Skill description exceeds ${MAX_SKILL_DESCRIPTION_CHARS}-character Antigravity limit (${skillDesc.length} chars): ${relSkillPath}`
      );
    }
    if (skillName !== entry) {
      fail(`Skill frontmatter name '${skillName}' does not match folder name '${entry}': ${relSkillPath}`);
    }
    if (!STRICT_KEBAB_NAME_RE.test(entry) || entry.length > 64) {
      fail(`Skill folder name must be lowercase kebab-case at most 64 chars: skills/${entry}`);
    }
    stats.catalogChars += skillName.length + relSkillPath.length + skillDesc.length;
    stats.skills++;
  }
  checkAdapterTermCoverage(skillsDir, rulesText);
}

stats.catalogTokens = Math.ceil(stats.catalogChars / 4);
if (stats.catalogTokens > MAX_CUSTOMIZATION_TOKENS) {
  fail(
    `Customization catalog token estimate (${stats.catalogTokens} tokens across ${stats.skills} skills and ${stats.agents} agents) exceeds ${MAX_CUSTOMIZATION_TOKENS}-token Antigravity budget`
  );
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
checkBundleHygiene(PLUGIN_ROOT);
checkRelativeMarkdownLinks();
checkDocLintGates();

if (IS_INSIDE_REPO) {
  checkRequiredExecutables(REPO_ROOT, REPO_REQUIRED_EXECUTABLES);
  checkRepoParity(manifestVersion);
}

runAgyPluginValidate();

const playbooksDir = join(PLUGIN_ROOT, "skills/poteto-mode/playbooks");
if (existsSync(playbooksDir)) {
  stats.playbooks = readdirSync(playbooksDir).filter((f) => f.endsWith(".md")).length;
}

if (errors.length > 0) {
  console.error("Plugin validation FAILED:");
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

const agyNote = stats.agyValidated ? ", agy plugin validate --strict" : "";
console.log(
  `Plugin validation PASSED: ${stats.skills} skills, ${stats.playbooks} playbooks, ${stats.agents} agents, ${stats.catalogTokens}/${MAX_CUSTOMIZATION_TOKENS} catalog tokens, ${stats.linksChecked} doc links, valid plugin.json, rules/AGENTS.md, executable modes, and SessionStart hook${agyNote}.`
);
