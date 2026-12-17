#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = resolve(__dirname, "..");

const VALID_SUBAGENT_TIERS = new Set(["inherit", "pro", "flash", "flash_lite"]);

const VALID_SWARM_MODELS = new Set([
  "gemini-4-neon-low",
  "gemini-4-neon-medium",
  "gemini-4-neon-high",
  "gemini-4-neon-xhigh",
  "gemini-4-carbon-low",
  "gemini-4-carbon-medium",
  "gemini-4-carbon-high",
  "gemini-4-hydrogen-low",
  "gemini-4-hydrogen-medium",
  "gemini-4-hydrogen-high",
  "gemini-4-hydrogen-xhigh",
  "gemini-pro-orchestrator-neon",
  "gemini-pro-orchestrator",
  "gemini-pro-orchestrator-argon",
  "claude-opus-5-5-low",
  "claude-opus-5-5-medium",
  "claude-opus-5-5-high",
  "claude-sonnet-5-5-low",
  "claude-sonnet-5-5-medium",
  "claude-sonnet-5-5-high",
]);

const BUDGET_PRESETS = {
  large: {
    budget: "large",
    description: "Max rigor (pro/inherit for code, judgment, and verification; live Carbon/Neon/Opus 5.5 swarm panels)",
    agents: {
      "poteto-agent": "inherit",
      "pstack-orchestrator": "pro",
      "pstack-verifier": "pro",
      "pstack-designer": "inherit",
      "comment-sicko": "flash",
    },
    swarmPanels: {
      "arena runners": ["gemini-4-neon-xhigh", "gemini-4-carbon-high", "claude-opus-5-5-high"],
      "arena cross-judge pool": ["claude-opus-5-5-high", "gemini-4-carbon-high", "gemini-4-neon-xhigh"],
      "interrogate reviewers": ["gemini-4-neon-xhigh", "gemini-4-carbon-high", "claude-opus-5-5-high"],
      "trail and code review": ["claude-opus-5-5-high", "gemini-4-carbon-high", "gemini-4-neon-xhigh"],
      "swarm workers": ["gemini-4-neon-high", "gemini-4-carbon-high"],
    },
  },
  medium: {
    budget: "medium",
    description: "Balanced cost/speed (pro orchestrator & code, flash verifiers; Carbon/Neon/Sonnet 5.5 swarm panels)",
    agents: {
      "poteto-agent": "inherit",
      "pstack-orchestrator": "pro",
      "pstack-verifier": "flash",
      "pstack-designer": "inherit",
      "comment-sicko": "flash",
    },
    swarmPanels: {
      "arena runners": ["gemini-4-carbon-high", "gemini-4-neon-high", "claude-sonnet-5-5-high"],
      "arena cross-judge pool": ["claude-opus-5-5-medium", "gemini-4-carbon-high", "claude-sonnet-5-5-high"],
      "interrogate reviewers": ["gemini-4-carbon-high", "gemini-4-neon-high", "claude-sonnet-5-5-high"],
      "trail and code review": ["claude-sonnet-5-5-high", "gemini-4-carbon-high", "gemini-4-neon-high"],
      "swarm workers": ["gemini-4-hydrogen-high", "gemini-4-carbon-medium"],
    },
  },
  small: {
    budget: "small",
    description: "Fast & economical (flash/flash_lite across delegates; Hydrogen/Carbon/Sonnet 5.5 Medium swarm panels)",
    agents: {
      "poteto-agent": "flash",
      "pstack-orchestrator": "inherit",
      "pstack-verifier": "flash",
      "pstack-designer": "flash",
      "comment-sicko": "flash_lite",
    },
    swarmPanels: {
      "arena runners": ["gemini-4-hydrogen-high", "gemini-4-carbon-medium", "claude-sonnet-5-5-medium"],
      "arena cross-judge pool": ["claude-sonnet-5-5-medium", "gemini-4-carbon-medium", "gemini-4-hydrogen-high"],
      "interrogate reviewers": ["gemini-4-hydrogen-high", "gemini-4-carbon-medium", "claude-sonnet-5-5-medium"],
      "trail and code review": ["claude-sonnet-5-5-medium", "gemini-4-carbon-medium", "gemini-4-hydrogen-high"],
      "swarm workers": ["gemini-4-hydrogen-medium", "gemini-4-hydrogen-low"],
    },
  },
};

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function mergePatch(target, patch) {
  if (!isPlainObject(patch)) {
    return structuredClone(patch);
  }
  const base = isPlainObject(target) ? structuredClone(target) : {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) {
      delete base[key];
    } else {
      base[key] = mergePatch(base[key], value);
    }
  }
  return base;
}

function normalizeSwarmPanels(cfg) {
  const preset = BUDGET_PRESETS[cfg.budget] || BUDGET_PRESETS.large;
  const panels = isPlainObject(cfg.swarmPanels) ? { ...cfg.swarmPanels } : {};

  if (panels["trail and code review"] === undefined) {
    panels["trail and code review"] = structuredClone(preset.swarmPanels["trail and code review"]);
  }

  for (const [panelName, entry] of Object.entries(panels)) {
    const fallback = structuredClone(
      preset.swarmPanels[panelName] ?? preset.swarmPanels["swarm workers"]
    );
    if (typeof entry === "string") {
      if (VALID_SUBAGENT_TIERS.has(entry)) {
        panels[panelName] = fallback;
      } else if (!VALID_SWARM_MODELS.has(entry)) {
        console.warn(`warn: unrecognized swarm model slug '${entry}' in swarmPanels["${panelName}"]`);
      }
    } else if (Array.isArray(entry)) {
      const cleaned = entry.filter((m) => typeof m === "string" && !VALID_SUBAGENT_TIERS.has(m));
      if (cleaned.length === 0) {
        panels[panelName] = fallback;
      } else {
        panels[panelName] = cleaned;
        for (const slug of cleaned) {
          if (!VALID_SWARM_MODELS.has(slug)) {
            console.warn(`warn: unrecognized swarm model slug '${slug}' in swarmPanels["${panelName}"]`);
          }
        }
      }
    }
  }

  cfg.swarmPanels = panels;
  return cfg;
}

function configPath() {
  const base = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  return join(base, "pstack", "antigravity-models.json");
}

function loadConfig(path) {
  if (existsSync(path)) {
    const raw = JSON.parse(readFileSync(path, "utf8"));
    const merged = isPlainObject(raw) ? raw : {};
    if (!merged.budget) merged.budget = "large";
    if (!isPlainObject(merged.agents)) {
      const preset = BUDGET_PRESETS[merged.budget] || BUDGET_PRESETS.large;
      merged.agents = structuredClone(preset.agents);
    }
    return { cfg: normalizeSwarmPanels(merged), exists: true };
  }
  const fresh = structuredClone(BUDGET_PRESETS.large);
  fresh.updatedAt = null;
  return { cfg: fresh, exists: false };
}

function parseArgs(argv) {
  const opts = {
    show: false,
    apply: false,
    dryRun: false,
    budget: null,
    sets: [],
    configFile: configPath(),
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--show") opts.show = true;
    else if (a === "--apply") opts.apply = true;
    else if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--budget" && argv[i + 1]) opts.budget = argv[++i];
    else if (a === "--set" && argv[i + 1]) opts.sets.push(argv[++i]);
    else if (a === "--config" && argv[i + 1]) opts.configFile = resolve(argv[++i]);
    else if (a === "-h" || a === "--help") {
      console.log(`Usage: configure-models.mjs [options]

Options:
  --show                     Print current configuration (JSON)
  --budget large|medium|small  Apply a preset reasoning/cost budget
  --set <agent>=<tier>       Override one agent tier (inherit|pro|flash|flash_lite)
  --apply                    Write config file and update agents/*.md frontmatter
  --dry-run                  Show planned changes without writing files
  --config <path>            Override config file path`);
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${a}`);
      process.exit(2);
    }
  }
  return opts;
}

function updateAgentFrontmatter(agentFile, newModel, dryRun, warnIfMissing = false) {
  if (!existsSync(agentFile)) {
    if (warnIfMissing) {
      console.warn(`warn: agent file not found, skipping: ${agentFile}`);
    }
    return false;
  }
  const src = readFileSync(agentFile, "utf8");
  const lineEnding = src.includes("\r\n") ? "\r\n" : "\n";
  const fmMatch = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!fmMatch) {
    console.warn(`warn: no YAML frontmatter in ${agentFile}, skipping`);
    return false;
  }

  const fmBody = fmMatch[1];
  let updatedFm;
  if (/^model:[ \t]*[^\r\n]*$/m.test(fmBody)) {
    updatedFm = fmBody.replace(/^model:[ \t]*[^\r\n]*$/m, `model: ${newModel}`);
  } else {
    updatedFm = `${fmBody}${lineEnding}model: ${newModel}`;
  }

  const next = `---${lineEnding}${updatedFm}${lineEnding}---${lineEnding}${src.slice(fmMatch[0].length)}`;
  if (next === src) return false;

  if (dryRun) {
    console.log(`[dry-run] would update ${agentFile} -> model: ${newModel}`);
  } else {
    writeFileSync(agentFile, next, "utf8");
    console.log(`Updated ${agentFile} -> model: ${newModel}`);
  }
  return true;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  let { cfg, exists } = loadConfig(opts.configFile);
  const mutating = Boolean(opts.apply || opts.budget || opts.sets.length > 0);

  if (opts.show && !mutating && !opts.dryRun) {
    const out = {
      configFile: opts.configFile,
      configured: exists,
      ...cfg,
      updatedAt: cfg.updatedAt ?? null,
    };
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  if (opts.budget) {
    if (!BUDGET_PRESETS[opts.budget]) {
      console.error(`Invalid budget '${opts.budget}'. Expected: large, medium, small.`);
      process.exit(2);
    }
    cfg = normalizeSwarmPanels(mergePatch(cfg, BUDGET_PRESETS[opts.budget]));
  }

  const explicitSetAgents = new Set();
  for (const pair of opts.sets) {
    const [agent, tier] = pair.split("=");
    if (!agent || !tier || !VALID_SUBAGENT_TIERS.has(tier)) {
      console.error(
        `Invalid --set '${pair}'. Expected <agent>=<inherit|pro|flash|flash_lite>.`
      );
      process.exit(2);
    }
    cfg.agents[agent] = tier;
    explicitSetAgents.add(agent);
  }

  if (mutating || opts.dryRun) {
    cfg.updatedAt = new Date().toISOString();
  }

  if (opts.dryRun) {
    console.log(`[dry-run] would write ${opts.configFile}:`);
    console.log(JSON.stringify(cfg, null, 2));
  } else if (mutating) {
    mkdirSync(dirname(opts.configFile), { recursive: true });
    writeFileSync(opts.configFile, `${JSON.stringify(cfg, null, 2)}\n`, "utf8");
    console.log(`Wrote ${opts.configFile}`);
  }

  if (opts.apply || opts.dryRun) {
    for (const [agentName, tier] of Object.entries(cfg.agents)) {
      const agentFile = join(PLUGIN_ROOT, "agents", `${agentName}.md`);
      updateAgentFrontmatter(agentFile, tier, opts.dryRun, explicitSetAgents.has(agentName));
    }
  }

  if (opts.show && mutating) {
    console.log(JSON.stringify({ configFile: opts.configFile, configured: true, ...cfg }, null, 2));
  }
}

main();
