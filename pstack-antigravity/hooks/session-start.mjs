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

function findOriginBinary() {
  const home = homedir();
  const candidates = [
    join(home, ".local/bin/origin"),
    "/usr/local/bin/origin",
    "/opt/homebrew/bin/origin",
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  try {
    const resolved = execFileSync("which", ["origin"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (resolved) return resolved;
  } catch {
  }
  return null;
}

function getGitRemotes(cwd) {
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

function main() {
  const input = readStdin();
  const cwd =
    input.cwd ||
    (Array.isArray(input.workspacePaths) && input.workspacePaths[0]) ||
    process.cwd();

  const notes = [];

  const originBin = findOriginBinary();
  const remotes = getGitRemotes(cwd);
  const hasOriginRemote = /origin\.cursor\.com/i.test(remotes);

  if (hasOriginRemote && originBin) {
    notes.push(
      `[pstack] Cursor Origin remote detected; Origin CLI available at ${originBin}. Prefer 'origin pr' / 'origin stack' over 'gh' for PR operations.`
    );
  } else if (hasOriginRemote && !originBin) {
    notes.push(
      `[pstack] Cursor Origin remote detected, but 'origin' CLI is not installed in this environment. Use skills/origin-forge/SKILL.md (scripts/origin-cli.sh ensure) to install and prompt user for 'origin auth login'.`
    );
  } else if (originBin) {
    notes.push(`[pstack] Cursor Origin CLI detected at ${originBin}.`);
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
