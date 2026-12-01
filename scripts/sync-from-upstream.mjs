#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");

const PROTECTED_SKILLS = new Set([
  "origin-forge",
  "remote-agent-dispatch",
  "automate-goal",
  "deslop",
  "setup-pstack",
  "make-bot-ui",
]);

function parseArgs(argv) {
  let source = "/tmp/cursor-plugins/pstack";
  let out = join(REPO_ROOT, "pstack-antigravity");
  let dryRun = false;
  let forceAdapted = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--source" && argv[i + 1]) {
      source = resolve(argv[++i]);
    } else if (arg === "--out" && argv[i + 1]) {
      out = resolve(argv[++i]);
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--force-adapted") {
      forceAdapted = true;
    } else if (arg === "-h" || arg === "--help") {
      console.log(
        "Usage: node scripts/sync-from-upstream.mjs [--source <path>] [--out <path>] [--dry-run] [--force-adapted]"
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  return { source, out, dryRun, forceAdapted };
}

function copyTree(src, dst, dryRun) {
  if (dryRun) {
    console.log(`[dry-run] copy ${src} -> ${dst}`);
    return;
  }
  mkdirSync(dirname(dst), { recursive: true });
  cpSync(src, dst, { recursive: true, force: true });
}

function main() {
  const { source, out, dryRun, forceAdapted } = parseArgs(process.argv.slice(2));

  const upstreamManifestPath = join(source, "plugin.json");
  if (!existsSync(upstreamManifestPath)) {
    console.error(`Upstream pstack manifest not found at: ${upstreamManifestPath}`);
    console.error("Clone https://github.com/cursor/plugins (sparse checkout pstack) and pass --source <path>.");
    process.exit(1);
  }

  const upstreamManifest = JSON.parse(readFileSync(upstreamManifestPath, "utf8"));
  const upstreamVersion = upstreamManifest.version || "unknown";
  console.log(`Syncing upstream pstack v${upstreamVersion} from ${source} -> ${out}`);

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
  let copiedSkills = 0;
  let skippedSkills = 0;

  for (const entry of readdirSync(upstreamSkillsDir).sort()) {
    const absSrc = join(upstreamSkillsDir, entry);
    if (!statSync(absSrc).isDirectory()) continue;

    const absDst = join(outSkillsDir, entry);
    if (PROTECTED_SKILLS.has(entry) && existsSync(absDst) && !forceAdapted) {
      skippedSkills++;
      continue;
    }

    copyTree(absSrc, absDst, dryRun);
    copiedSkills++;
  }

  const auditScript = join(outSkillsDir, "poteto-mode/scripts/worktree-audit.sh");
  if (!dryRun && existsSync(auditScript)) {
    let content = readFileSync(auditScript, "utf8");
    const pathSnippet = 'export PATH="$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"';
    if (!content.includes(pathSnippet)) {
      content = content.replace("set -u\n", `set -u\n${pathSnippet}\n`);
      writeFileSync(auditScript, content, "utf8");
    }
  }

  const provenancePath = join(out, "docs/harness/UPSTREAM_SYNC.json");
  const provenance = {
    upstreamRepo: "https://github.com/cursor/plugins",
    upstreamPath: "pstack",
    upstreamVersion,
    syncedAt: new Date().toISOString(),
    copiedSkills,
    preservedAdaptedSkills: skippedSkills,
  };
  if (!dryRun) {
    mkdirSync(dirname(provenancePath), { recursive: true });
    writeFileSync(provenancePath, `${JSON.stringify(provenance, null, 2)}\n`, "utf8");
  }

  console.log(
    `Done. Synced ${copiedSkills} upstream skills (preserved ${skippedSkills} Antigravity-adapted skills).`
  );
}

main();
