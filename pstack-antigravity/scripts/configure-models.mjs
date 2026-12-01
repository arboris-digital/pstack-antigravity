#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = resolve(__dirname, "..");

const VALID_SUBAGENT_TIERS = new Set(["inherit", "pro", "flash", "flash_lite"]);

const BUDGET_PRESETS = {
  large: {
    budget: "large",
    description: "Max rigor (pro/inherit for code, judgment, and verification)",
    agents: {
      "poteto-agent": "inherit",
      "pstack-orchestrator": "pro",
      "pstack-verifier": "pro",
      "pstack-designer": "inherit",
      "comment-sicko": "flash",
    },
    swarmPanels: {
      "arena runners": ["inherit", "pro", "flash"],
      "arena cross-judge pool": ["pro", "inherit"],
      "interrogate reviewers": ["inherit", "pro", "flash"],
      "swarm workers": "pro",
    },
  },
  medium: {
    budget: "medium",
    description: "Balanced cost/speed (pro orchestrator & code, flash verifiers/workers)",
    agents: {
      "poteto-agent": "inherit",
      "pstack-orchestrator": "pro",
      "pstack-verifier": "flash",
      "pstack-designer": "inherit",
      "comment-sicko": "flash",
    },
    swarmPanels: {
      "arena runners": ["inherit", "flash"],
      "arena cross-judge pool": ["pro", "inherit"],
      "interrogate reviewers": ["inherit", "flash"],
      "swarm workers": "flash",
    },
  },
  small: {
    budget: "small",
    description: "Fast & economical (flash/flash_lite across delegates)",
    agents: {
      "poteto-agent": "flash",
      "pstack-orchestrator": "inherit",
      "pstack-verifier": "flash",
      "pstack-designer": "flash",
      "comment-sicko": "flash_lite",
    },
    swarmPanels: {
      "arena runners": ["inherit", "flash"],
      "arena cross-judge pool": ["flash", "inherit"],
      "interrogate reviewers": ["flash", "flash"],
      "swarm workers": "flash_lite",
    },
  },
};

function configPath() {
  const base = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  return join(base, "pstack", "antigravity-models.json");
}

function loadConfig(path) {
  if (existsSync(path)) {
    return JSON.parse(readFileSync(path, "utf8"));
  }
  return structuredClone(BUDGET_PRESETS.large);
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

function updateAgentFrontmatter(agentFile, newModel, dryRun) {
  if (!existsSync(agentFile)) {
    console.warn(`warn: agent file not found, skipping: ${agentFile}`);
    return false;
  }
  const src = readFileSync(agentFile, "utf8");
  const fmMatch = src.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fmMatch) {
    console.warn(`warn: no YAML frontmatter in ${agentFile}, skipping`);
    return false;
  }

  const fmBody = fmMatch[1];
  let updatedFm;
  if (/^model:\s*.*$/m.test(fmBody)) {
    updatedFm = fmBody.replace(/^model:\s*.*$/m, `model: ${newModel}`);
  } else {
    updatedFm = `${fmBody}\nmodel: ${newModel}`;
  }

  const next = `---\n${updatedFm}\n---\n${src.slice(fmMatch[0].length)}`;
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
  let cfg = loadConfig(opts.configFile);

  if (opts.budget) {
    if (!BUDGET_PRESETS[opts.budget]) {
      console.error(`Invalid budget '${opts.budget}'. Expected: large, medium, small.`);
      process.exit(2);
    }
    cfg = structuredClone(BUDGET_PRESETS[opts.budget]);
  }

  for (const pair of opts.sets) {
    const [agent, tier] = pair.split("=");
    if (!agent || !tier || !VALID_SUBAGENT_TIERS.has(tier)) {
      console.error(
        `Invalid --set '${pair}'. Expected <agent>=<inherit|pro|flash|flash_lite>.`
      );
      process.exit(2);
    }
    cfg.agents = cfg.agents || {};
    cfg.agents[agent] = tier;
  }

  cfg.updatedAt = new Date().toISOString();

  if (opts.show && !opts.apply && !opts.budget && opts.sets.length === 0) {
    console.log(JSON.stringify({ configFile: opts.configFile, ...cfg }, null, 2));
    return;
  }

  if (opts.dryRun) {
    console.log(`[dry-run] would write ${opts.configFile}:`);
    console.log(JSON.stringify(cfg, null, 2));
  } else if (opts.apply || opts.budget || opts.sets.length > 0) {
    mkdirSync(dirname(opts.configFile), { recursive: true });
    writeFileSync(opts.configFile, `${JSON.stringify(cfg, null, 2)}\n`, "utf8");
    console.log(`Wrote ${opts.configFile}`);
  }

  if (opts.apply || opts.dryRun) {
    for (const [agentName, tier] of Object.entries(cfg.agents || {})) {
      const agentFile = join(PLUGIN_ROOT, "agents", `${agentName}.md`);
      updateAgentFrontmatter(agentFile, tier, opts.dryRun);
    }
  }
}

main();
