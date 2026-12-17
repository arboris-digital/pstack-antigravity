#!/usr/bin/env node
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SELF_PATH = fileURLToPath(import.meta.url);
const __dirname = dirname(SELF_PATH);
const DEFAULT_REPO_ROOT = resolve(__dirname, "../../..");
const DEFAULT_PLUGIN_ROOT = join(DEFAULT_REPO_ROOT, "pstack-antigravity");

function parseArgs(argv) {
  let outPath = null;
  let pluginRoot = DEFAULT_PLUGIN_ROOT;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--out" && argv[i + 1]) {
      outPath = resolve(argv[++i]);
    } else if (arg === "--plugin-root" && argv[i + 1]) {
      pluginRoot = resolve(argv[++i]);
    } else if (arg === "-h" || arg === "--help") {
      console.log(
        [
          "Usage: node docs/desk-cheat-sheet/scripts/extract-inventory.mjs [options]",
          "",
          "Options:",
          "  --out <path>          Write formatted JSON to file (defaults to stdout)",
          "  --plugin-root <path>  Path to pstack-antigravity root (default: <repo>/pstack-antigravity)",
        ].join("\n")
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }

  return { outPath, pluginRoot };
}

function unquoteScalar(raw) {
  const s = raw.trim();
  if (s === "true") return true;
  if (s === "false") return false;
  if (s === "null" || s === "~") return null;
  if (s.startsWith("[") && s.endsWith("]")) {
    try {
      return JSON.parse(s);
    } catch {
      return s
        .slice(1, -1)
        .split(",")
        .map((item) => unquoteScalar(item))
        .filter((item) => item !== "");
    }
  }
  if (
    (s.startsWith('"') && s.endsWith('"') && s.length >= 2) ||
    (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
  ) {
    const inner = s.slice(1, -1);
    return s.startsWith('"')
      ? inner.replace(/\\"/g, '"').replace(/\\\\/g, "\\")
      : inner.replace(/''/g, "'");
  }
  return s;
}

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) {
    return { data: {}, body: content };
  }

  const lines = match[1].split(/\r?\n/);
  const data = {};

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith("#")) continue;

    const keyMatch = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!keyMatch) continue;

    const key = keyMatch[1];
    const rest = keyMatch[2].trim();

    if (rest === ">" || rest === ">-" || rest === "|" || rest === "|-") {
      const folded = rest.startsWith(">");
      const blockLines = [];
      while (i + 1 < lines.length && (/^\s+/.test(lines[i + 1]) || lines[i + 1].trim() === "")) {
        i++;
        blockLines.push(lines[i]);
      }
      const nonEmpty = blockLines.filter((l) => l.trim() !== "");
      const minIndent = nonEmpty.reduce(
        (min, l) => Math.min(min, l.match(/^(\s*)/)[1].length),
        Infinity
      );
      const dedented = blockLines.map((l) => (minIndent < Infinity ? l.slice(minIndent) : l));
      const trimmed = dedented.join("\n").trim();
      data[key] = folded
        ? trimmed
            .replace(/\n{2,}/g, "\u0000")
            .replace(/\n/g, " ")
            .replace(/\u0000/g, "\n\n")
            .replace(/[ \t]+/g, " ")
            .trim()
        : trimmed;
      continue;
    }

    if (rest === "") {
      const items = [];
      while (i + 1 < lines.length && /^\s*-\s+/.test(lines[i + 1])) {
        i++;
        items.push(unquoteScalar(lines[i].replace(/^\s*-\s+/, "")));
      }
      data[key] = items.length > 0 ? items : "";
      continue;
    }

    data[key] = unquoteScalar(rest);
  }

  return { data, body: content.slice(match[0].length) };
}

function stripMarkdown(text) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/^#+\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractFirstHeading(body) {
  for (const line of body.split(/\r?\n/)) {
    const m = line.match(/^#{1,6}\s+(.+)$/);
    if (m) return stripMarkdown(m[1]);
  }
  return null;
}

function parseSkills(pluginRoot) {
  const skillsDir = join(pluginRoot, "skills");
  const entries = readdirSync(skillsDir)
    .filter((entry) => statSync(join(skillsDir, entry)).isDirectory())
    .sort();

  const skills = [];
  for (const dirName of entries) {
    const filePath = join(skillsDir, dirName, "SKILL.md");
    if (!existsSync(filePath)) continue;

    const { data, body } = parseFrontmatter(readFileSync(filePath, "utf8"));
    const name = typeof data.name === "string" && data.name.trim() ? data.name.trim() : dirName;

    skills.push({
      dirName,
      name,
      description: typeof data.description === "string" ? data.description.trim() : "",
      disableModelInvocation: data["disable-model-invocation"] === true,
      isPrinciple: name.startsWith("principle-"),
      firstHeading: extractFirstHeading(body),
      sourcePath: `skills/${dirName}/SKILL.md`,
    });
  }

  return skills;
}

function parsePlaybooks(pluginRoot) {
  const potetoRaw = readFileSync(join(pluginRoot, "skills/poteto-mode/SKILL.md"), "utf8");
  const playbooksSection = potetoRaw.split(/^##\s+Playbooks\s*$/m)[1] ?? "";
  const listedPlaybooks = new Set(
    playbooksSection
      .split(/\r?\n/)
      .filter((line) => line.trim() && !line.startsWith("Match the task"))
      .join(" ")
      .replace(/\.$/, "")
      .split(",")
      .map((s) => s.trim().toLowerCase().replace(/\s+/g, "-"))
      .filter(Boolean)
  );

  const playbooksDir = join(pluginRoot, "skills/poteto-mode/playbooks");
  return readdirSync(playbooksDir)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .map((file) => {
      const slug = file.replace(/\.md$/, "");
      const raw = readFileSync(join(playbooksDir, file), "utf8");
      return {
        slug,
        title: extractFirstHeading(raw) ?? slug,
        listedInPotetoMode: listedPlaybooks.has(slug),
        sourcePath: `skills/poteto-mode/playbooks/${file}`,
      };
    });
}

function parseAgents(pluginRoot) {
  const agentsDir = join(pluginRoot, "agents");
  return readdirSync(agentsDir)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .map((file) => {
      const { data } = parseFrontmatter(readFileSync(join(agentsDir, file), "utf8"));
      const tools = Array.isArray(data.tools) ? data.tools : [];
      return {
        name: typeof data.name === "string" ? data.name : file.replace(/\.md$/, ""),
        description: typeof data.description === "string" ? data.description.trim() : "",
        model: typeof data.model === "string" ? data.model : null,
        readonly: typeof data.readonly === "boolean" ? data.readonly : null,
        canModifyFiles: tools.includes("edit_file") || tools.includes("write_file"),
        tools,
        sourcePath: `agents/${file}`,
      };
    });
}

function parseHooks(pluginRoot) {
  const hooksJson = JSON.parse(readFileSync(join(pluginRoot, "hooks.json"), "utf8"));
  const entries = [];

  for (const [groupName, events] of Object.entries(hooksJson)) {
    for (const [eventName, handlers] of Object.entries(events)) {
      if (!Array.isArray(handlers)) continue;
      for (const handler of handlers) {
        entries.push({
          group: groupName,
          event: eventName,
          type: handler.type,
          command: handler.command,
          timeoutSeconds: handler.timeout ?? null,
        });
      }
    }
  }

  return { entries };
}

function buildCounts(skills, playbooks, agents, hooks) {
  let principlesCount = 0;
  let disableModelInvocationTrue = 0;

  for (const s of skills) {
    if (s.isPrinciple) principlesCount++;
    if (s.disableModelInvocation) disableModelInvocationTrue++;
  }

  return {
    skillsTotal: skills.length,
    principlesCount,
    nonPrincipleSkillsCount: skills.length - principlesCount,
    disableModelInvocationTrue,
    disableModelInvocationFalse: skills.length - disableModelInvocationTrue,
    playbooksTotal: playbooks.length,
    agentsTotal: agents.length,
    hooksTotal: hooks.entries.length,
  };
}

export function extractInventory(pluginRoot = DEFAULT_PLUGIN_ROOT) {
  const pluginJson = JSON.parse(readFileSync(join(pluginRoot, "plugin.json"), "utf8"));
  const skills = parseSkills(pluginRoot);
  const playbooks = parsePlaybooks(pluginRoot);
  const agents = parseAgents(pluginRoot);
  const hooks = parseHooks(pluginRoot);

  return {
    plugin: {
      name: pluginJson.name,
      displayName: pluginJson.displayName,
      version: pluginJson.version,
      description: pluginJson.description,
      author: pluginJson.author,
      homepage: pluginJson.homepage,
      repository: pluginJson.repository,
      suggestedPrompts: pluginJson.suggestedPrompts ?? [],
    },
    counts: buildCounts(skills, playbooks, agents, hooks),
    skills,
    playbooks,
    agents,
    hooks,
  };
}

function main() {
  const { outPath, pluginRoot } = parseArgs(process.argv.slice(2));
  const json = `${JSON.stringify(extractInventory(pluginRoot), null, 2)}\n`;
  if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, json, "utf8");
  } else {
    process.stdout.write(json);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === SELF_PATH) {
  main();
}
