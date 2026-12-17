#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { extractInventory } from "./extract-inventory.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CHEAT_SHEET_DIR = resolve(__dirname, "..");
const REPO_ROOT = resolve(CHEAT_SHEET_DIR, "..", "..");
const PLUGIN_ROOT = join(REPO_ROOT, "pstack-antigravity");
const SWIFT_SRC = join(__dirname, "inspect-pdf.swift");
const DIST_DIR = join(CHEAT_SHEET_DIR, "dist");
const DEFAULT_HTML = join(DIST_DIR, "pstack-antigravity-desk-cheat-sheet.html");
const DEFAULT_PDF = join(DIST_DIR, "pstack-antigravity-desk-cheat-sheet.pdf");
const DEFAULT_METRICS = join(DIST_DIR, "build-metrics.json");
const PERSONAL_PATH_RE = /\/(?:Users|home)\/[^\s"'<>)]*/g;

const CURSOR_DRIFT_TERMS = [
  "Bugbot",
  "Opt+Enter",
  "Option+Enter",
  "Custom Mode",
  "Cloud Agent",
  "pstack-models.mdc",
  "not in pstack",
  "/loop",
  "control-ui",
  "control-cli",
  "Graphite",
  "benny",
  "update_state",
  "SendToUser",
];

const FORBIDDEN_JARGON = [
  { label: "dmi", re: /\bdmi\b/i },
  { label: "disableModelInvocation", re: /disableModelInvocation|disable-model-invocation/i },
  { label: "frontmatter", re: /\bfrontmatter\b/i },
  { label: "ablation", re: /\bablation\b/i },
  { label: "devex", re: /\bdevex\b/i },
  { label: "slug", re: /\bslugs?\b/i },
  { label: "TSV", re: /\bTSV\b/ },
  { label: "SDK", re: /\bSDK\b/i },
  { label: "MCP", re: /\bMCP\b/i },
  { label: "CLI", re: /\bCLI\b/i },
  { label: "repo", re: /\brepos?\b/i },
  { label: "boilerplate", re: /\bboilerplate\b/i },
  { label: "idiomatic", re: /\bidiomatic\b/i },
  { label: "spaghetti", re: /\bspaghetti\b/i },
  { label: "harness", re: /\bharness\b/i },
  { label: "substrate", re: /\bsubstrate\b/i },
  { label: "primitive", re: /\bprimitives?\b/i },
  { label: "TLA+", re: /TLA\+/i },
  { label: "Lean 4", re: /Lean\s*4/i },
  { label: "Mermaid", re: /\bMermaid\b/i },
  { label: "Tailscale", re: /\bTailscale\b/i },
  { label: "feature flags", re: /\bfeature flags?\b/i },
  { label: "blind tests", re: /\bblind tests?\b/i },
  { label: "em-dash", re: /\u2014/ },
  { label: "en-dash", re: /\u2013/ },
];

const GLOSSARY_TRACKED_TERMS = [
  { term: "diff", bodyRe: /\bdiff\b/i, glossaryRe: /\bdiff\b/i },
  { term: "PR", bodyRe: /\bPRs?\b/, glossaryRe: /\bPR\s*\(Pull Request\)/i },
  { term: "CI", bodyRe: /\bCI\b/, glossaryRe: /\bCI\s*\(automated checks\)/i },
  { term: "subagent", bodyRe: /\bsubagents?\b/i, glossaryRe: /\bsubagent\b/i },
  { term: "forge", bodyRe: /\bforge\b/i, glossaryRe: /\bforge\b/i },
  { term: "worktree", bodyRe: /\bworktrees?\b/i, glossaryRe: /\bworktree\b/i },
  { term: "branch", bodyRe: /\bbranch(?:es)?\b/i, glossaryRe: /\bbranch\b/i },
  { term: "commit", bodyRe: /\bcommits?\b/i, glossaryRe: /\bcommit\b/i },
  { term: "merge conflict", bodyRe: /\bmerge conflicts?\b/i, glossaryRe: /\bmerge conflict\b/i },
  { term: "lint", bodyRe: /\blints?\b/i, glossaryRe: /\blint\b/i },
  { term: "type check", bodyRe: /\btype checks?\b/i, glossaryRe: /\btype check\b/i },
  { term: "suppression", bodyRe: /\bsuppressions?\b/i, glossaryRe: /\bsuppression\b/i },
  { term: "comment audit", bodyRe: /\bcomment audit\b/i, glossaryRe: /\bcomment audit\b/i },
  {
    term: "formal verification",
    bodyRe: /\bformal verification\b/i,
    glossaryRe: /\bformal verification\b/i,
  },
  { term: "transcript", bodyRe: /\btranscripts?\b/i, glossaryRe: /\btranscript\b/i },
  { term: "hook", bodyRe: /\bhooks?\b/i, glossaryRe: /\bhook\b/i },
  { term: "skill", bodyRe: /\bskills?\b/i, glossaryRe: /\bskill\b/i },
  { term: "playbook", bodyRe: /\bplaybooks?\b/i, glossaryRe: /\bplaybook\b/i },
  { term: "prompt", bodyRe: /\bprompts?\b/i, glossaryRe: /\bprompt\b/i },
  { term: "decisions.tsv", bodyRe: /decisions\.tsv/i, glossaryRe: /decisions\.tsv/i },
];

const IGNORED_SLASH_TOKENS = new Set([
  "cmd",
  "bug",
  "automation",
  "schedule",
  "session-start",
  "antigravity-models",
  "resume",
  "plans",
  "pstack",
  "config",
]);

function resolveFromRepoRoot(recordedPath, fallbackPath) {
  if (typeof recordedPath !== "string" || !recordedPath.trim()) return fallbackPath;
  return isAbsolute(recordedPath) ? recordedPath : resolve(REPO_ROOT, recordedPath);
}

function formatDisplayPath(targetPath) {
  const rel = relative(REPO_ROOT, targetPath).split("\\").join("/");
  return rel && !rel.startsWith("..") && !isAbsolute(rel) ? rel : targetPath;
}

function collectPersonalPathHits(label, text) {
  if (!text) return [];
  const matches = text.match(PERSONAL_PATH_RE) ?? [];
  return [...new Set(matches)].map((sample) => ({ source: label, sample }));
}

function parseArgs(argv) {
  let pdfPath = null;
  let qaDir = null;
  let dpi = "180";

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--pdf" && argv[i + 1]) {
      pdfPath = resolve(argv[++i]);
    } else if (arg === "--qa-dir" && argv[i + 1]) {
      qaDir = resolve(argv[++i]);
    } else if (arg === "--dpi" && argv[i + 1]) {
      dpi = argv[++i];
    } else if (arg === "-h" || arg === "--help") {
      console.log(
        "Usage: node docs/desk-cheat-sheet/scripts/verify.mjs [--pdf <path>] [--qa-dir <dir>] [--dpi 180]"
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }

  return { pdfPath, qaDir, dpi };
}

function splitPagesFromExtracted(extractedText) {
  const pages = new Map();
  const parts = extractedText.split(/^=== PAGE (\d+) ===\n/m);
  for (let i = 1; i < parts.length; i += 2) {
    pages.set(Number(parts[i]), parts[i + 1] ?? "");
  }
  return pages;
}

function main() {
  const parsed = parseArgs(process.argv.slice(2));
  const metricsRaw = existsSync(DEFAULT_METRICS) ? readFileSync(DEFAULT_METRICS, "utf8") : null;
  const buildMetrics = metricsRaw ? JSON.parse(metricsRaw) : null;
  const pdfPath = parsed.pdfPath ?? resolveFromRepoRoot(buildMetrics?.pdfPath, DEFAULT_PDF);
  const htmlPath = resolveFromRepoRoot(buildMetrics?.htmlPath, DEFAULT_HTML);

  if (!existsSync(pdfPath)) {
    console.error(`PDF not found at ${pdfPath}. Run build.mjs first.`);
    process.exit(1);
  }

  const qaDir = parsed.qaDir ?? mkdtempSync(join(tmpdir(), "pstack-desk-cheat-sheet-qa-"));
  mkdirSync(qaDir, { recursive: true });

  const binTmpDir = mkdtempSync(join(tmpdir(), "pstack-desk-cheat-sheet-bin-"));
  let allPass = false;

  try {
    const inspectorBin = join(binTmpDir, "inspect-pdf");
    execFileSync("swiftc", ["-O", SWIFT_SRC, "-o", inspectorBin], { stdio: "pipe" });

    execFileSync(
      inspectorBin,
      ["--pdf", pdfPath, "--out-dir", qaDir, "--dpi", parsed.dpi, "--grayscale"],
      { stdio: "pipe" }
    );

    const report = JSON.parse(readFileSync(join(qaDir, "report.json"), "utf8"));
    const extractedText = readFileSync(join(qaDir, "extracted.txt"), "utf8").normalize("NFKC");
    const htmlRaw = existsSync(htmlPath) ? readFileSync(htmlPath, "utf8") : null;
    const inv = extractInventory(PLUGIN_ROOT);

    const skillNames = new Set(inv.skills.map((s) => s.name));
    const normText = extractedText.replace(/\s+/g, "");

    const missingSkills = inv.skills
      .filter((s) => !normText.includes(s.name.replace(/\s+/g, "")))
      .map((s) => s.name);
    const missingPlaybooks = inv.playbooks
      .filter((p) => !normText.includes(p.slug.replace(/\s+/g, "")))
      .map((p) => p.slug);
    const missingAgents = inv.agents
      .filter((a) => !normText.includes(a.name.replace(/\s+/g, "")))
      .map((a) => a.name);

    const unknownSlashCommands = [];
    const slashMatches = extractedText.matchAll(/(?:^|[\s("'])\/([a-z][a-z0-9-]{1,42})(?=$|[\s)"',.:;!?])/g);
    const seenSlash = new Set();
    for (const m of slashMatches) {
      const token = m[1];
      if (seenSlash.has(token) || IGNORED_SLASH_TOKENS.has(token)) continue;
      seenSlash.add(token);
      if (!skillNames.has(token)) {
        unknownSlashCommands.push(`/${token}`);
      }
    }

    const driftHits = [];
    for (const term of CURSOR_DRIFT_TERMS) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = term.startsWith("/") ? new RegExp(`${escaped}(?=$|[\\s)"',.:;!?])`, "i") : new RegExp(`\\b${escaped}\\b`, "i");
      if (re.test(extractedText)) {
        driftHits.push(term);
      }
    }

    const check1Pass =
      missingSkills.length === 0 &&
      missingPlaybooks.length === 0 &&
      missingAgents.length === 0 &&
      unknownSlashCommands.length === 0 &&
      driftHits.length === 0;

    const badPageSizes = report.pages.filter(
      (p) => Math.abs(p.widthIn - 8.5) > 0.01 || Math.abs(p.heightIn - 11.0) > 0.01
    );
    const dom = buildMetrics?.domMetrics ?? null;
    const check2Pass =
      report.pageCount === 6 &&
      badPageSizes.length === 0 &&
      dom !== null &&
      !dom.anyPageOverflows &&
      dom.bodyFontPt >= 9.5 &&
      dom.minFontPt >= 8.5 &&
      (dom.wrappedCmdPills?.length ?? 0) === 0;

    const pagesMap = splitPagesFromExtracted(extractedText);
    const pages1to5Text = [1, 2, 3, 4, 5]
      .map((n) => pagesMap.get(n) ?? "")
      .join("\n")
      .replace(/\s+/g, " ");
    const page6Text = (pagesMap.get(6) ?? "").replace(/\s+/g, " ");

    const jargonHits = [];
    for (const rule of FORBIDDEN_JARGON) {
      const m = extractedText.match(rule.re);
      if (m) {
        jargonHits.push({ term: rule.label, sample: m[0] });
      }
    }

    const missingGlossaryEntries = [];
    const presentGlossaryEntries = [];
    for (const item of GLOSSARY_TRACKED_TERMS) {
      const usedInBody = item.bodyRe.test(pages1to5Text);
      const definedInGlossary = item.glossaryRe.test(page6Text);
      if (definedInGlossary) presentGlossaryEntries.push(item.term);
      if (usedInBody && !definedInGlossary) {
        missingGlossaryEntries.push(item.term);
      }
    }

    const check3Pass = jargonHits.length === 0 && missingGlossaryEntries.length === 0;

    const personalPathHits = [
      ...collectPersonalPathHits(formatDisplayPath(DEFAULT_METRICS), metricsRaw),
      ...collectPersonalPathHits(formatDisplayPath(htmlPath), htmlRaw),
      ...collectPersonalPathHits(formatDisplayPath(pdfPath), extractedText),
    ];
    const metricsPathsRepoRelative =
      typeof buildMetrics?.htmlPath === "string" &&
      !isAbsolute(buildMetrics.htmlPath) &&
      typeof buildMetrics?.pdfPath === "string" &&
      !isAbsolute(buildMetrics.pdfPath);
    const resolvedHtmlExists = existsSync(htmlPath);
    const resolvedPdfExists = existsSync(pdfPath);
    const pluginVersionMatchesInventory = buildMetrics?.pluginVersion === inv.plugin.version;

    const check4Pass =
      buildMetrics !== null &&
      pluginVersionMatchesInventory &&
      metricsPathsRepoRelative &&
      resolvedHtmlExists &&
      resolvedPdfExists &&
      personalPathHits.length === 0;

    allPass = check1Pass && check2Pass && check3Pass && check4Pass;

    const summary = {
      status: allPass ? "PASS" : "FAIL",
      pluginVersion: buildMetrics?.pluginVersion ?? null,
      pdfPath: formatDisplayPath(pdfPath),
      htmlPath: formatDisplayPath(htmlPath),
      qaDir,
      check1_inventoryAndDrift: {
        pass: check1Pass,
        skillsPresent: `${inv.skills.length - missingSkills.length}/${inv.skills.length}`,
        playbooksPresent: `${inv.playbooks.length - missingPlaybooks.length}/${inv.playbooks.length}`,
        agentsPresent: `${inv.agents.length - missingAgents.length}/${inv.agents.length}`,
        missingSkills,
        missingPlaybooks,
        missingAgents,
        unknownSlashCommands,
        cursorDriftHits: driftHits,
      },
      check2_printGeometry: {
        pass: check2Pass,
        pageCount: report.pageCount,
        allLetterSize: badPageSizes.length === 0,
        marginIn: dom?.marginIn ?? null,
        bodyFontPt: dom?.bodyFontPt ?? null,
        minFontPt: dom?.minFontPt ?? null,
        anyDomOverflow: dom?.anyPageOverflows ?? null,
        wrappedCmdPills: dom?.wrappedCmdPills ?? [],
        pages: report.pages.map((p, idx) => ({
          page: p.pageNumber,
          sizeIn: `${p.widthIn}x${p.heightIn}`,
          domFillPct: dom?.pages?.[idx]?.fillPct ?? null,
          words: p.wordCount,
          inkPct: p.inkCoveragePct,
          whitespacePct: p.whitespacePct,
          colorPng: p.colorPng,
          grayscalePng: p.grayscalePng,
        })),
      },
      check3_jargonLint: {
        pass: check3Pass,
        forbiddenJargonHits: jargonHits,
        glossaryTermsDefined: presentGlossaryEntries.length,
        missingGlossaryEntries,
      },
      check4_pathHygiene: {
        pass: check4Pass,
        pluginVersionMatchesInventory,
        metricsPathsRepoRelative,
        resolvedHtmlExists,
        resolvedPdfExists,
        personalPathHits,
      },
    };

    writeFileSync(join(qaDir, "verify-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, "utf8");
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    rmSync(binTmpDir, { recursive: true, force: true });
  }

  if (!allPass) {
    process.exit(1);
  }
}

main();
