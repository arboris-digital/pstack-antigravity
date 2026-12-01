#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

function readStdin() {
  try {
    const raw = readFileSync(0, "utf8").trim();
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function findBinary(name, extraCandidates = []) {
  for (const p of extraCandidates) {
    if (existsSync(p)) return p;
  }
  try {
    const resolved = execFileSync("which", [name], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (resolved) return resolved;
  } catch {
  }
  return null;
}

function findOriginBinary() {
  const home = homedir();
  return findBinary("origin", [
    join(home, ".local/bin/origin"),
    "/usr/local/bin/origin",
    "/opt/homebrew/bin/origin",
  ]);
}

function getGitRemoteText(cwd) {
  try {
    const originUrl = execFileSync("git", ["-C", cwd, "remote", "get-url", "origin"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 1500,
    }).trim();
    if (originUrl) return originUrl;
  } catch {
  }
  try {
    return execFileSync("git", ["-C", cwd, "remote", "-v"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 1500,
    });
  } catch {
    return "";
  }
}

function isHookDisabledByEnv() {
  const raw = process.env.PSTACK_SESSION_HOOK;
  if (typeof raw !== "string") return false;
  const normalized = raw.trim().toLowerCase();
  return normalized === "off" || normalized === "0" || normalized === "false";
}

function isHookDisabledByConfig() {
  const configBase = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  const configFile = join(configBase, "pstack", "antigravity-models.json");
  try {
    const parsed = JSON.parse(readFileSync(configFile, "utf8"));
    return parsed?.sessionHook === false;
  } catch {
    return false;
  }
}

function main() {
  if (isHookDisabledByEnv() || isHookDisabledByConfig()) {
    process.stdout.write("{}\n");
    return;
  }

  const input = readStdin();
  const cwd =
    input.cwd ||
    (Array.isArray(input.workspacePaths) && input.workspacePaths[0]) ||
    process.cwd();

  const notes = [];

  const remoteText = getGitRemoteText(cwd);
  const hasOriginRemote = /origin\.cursor\.com/i.test(remoteText);
  const hasGitHubRemote = !hasOriginRemote && /github\.com/i.test(remoteText);

  if (hasOriginRemote) {
    const originBin = findOriginBinary();
    if (originBin) {
      notes.push(
        `[pstack] Cursor Origin remote detected; Origin CLI available at ${originBin}. Use 'origin pr' / 'origin stack' for PR operations.`
      );
    } else {
      notes.push(
        `[pstack] Cursor Origin remote detected, but 'origin' CLI is not installed in this environment. Use skills/origin-forge/SKILL.md (scripts/origin-cli.sh ensure) to install and prompt user for 'origin auth login'.`
      );
    }
  } else if (hasGitHubRemote) {
    const ghBin = findBinary("gh", ["/opt/homebrew/bin/gh", "/usr/local/bin/gh"]);
    if (ghBin) {
      notes.push(
        `[pstack] GitHub remote detected; use 'gh pr' and watch-pr for PR operations.`
      );
    } else {
      notes.push(
        `[pstack] GitHub remote detected; install or authenticate 'gh' to use 'gh pr' and watch-pr for PR operations.`
      );
    }
  }

  const handoffPaths = [];
  if (existsSync(join(cwd, "decisions.tsv"))) handoffPaths.push("decisions.tsv");
  if (existsSync(join(cwd, ".pstack/resume.md"))) handoffPaths.push(".pstack/resume.md");
  const plansDir = join(cwd, ".pstack/plans");
  if (existsSync(plansDir)) {
    try {
      const plans = readdirSync(plansDir).filter((f) => f.endsWith(".md"));
      if (plans.length > 0) handoffPaths.push(`.pstack/plans/ (${plans.length})`);
    } catch {
    }
  }
  const auditDir = join(cwd, ".audit");
  if (existsSync(auditDir)) {
    try {
      const logs = readdirSync(auditDir).filter((f) => f.endsWith(".tsv"));
      if (logs.length > 0) handoffPaths.push(`.audit/ (${logs.length} logs)`);
    } catch {
    }
  }

  if (handoffPaths.length > 0) {
    notes.push(
      `[pstack] Cross-harness handoff artifacts present: ${handoffPaths.join(", ")}. Read before starting new work.`
    );
  }

  if (notes.length === 0) {
    process.stdout.write("{}\n");
    return;
  }

  const out = {
    injectSteps: [
      {
        systemMessage: {
          systemMessage: notes.join("\n"),
        },
      },
    ],
  };
  process.stdout.write(`${JSON.stringify(out)}\n`);
}

main();
