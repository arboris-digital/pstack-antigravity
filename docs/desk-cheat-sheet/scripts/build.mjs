#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AGENTS,
  ALWAYS_ON_SUMMARY,
  AUTO_STARTUP_CARDS,
  CLOSE_CALLS,
  GLOSSARY,
  META,
  OPT_OUT_NOTE,
  PLAYBOOK_FAMILIES,
  PLUGIN_INVENTORY_STRIP,
  PRINCIPLE_PILLARS,
  SKILL_GROUPS_PAGE_2,
  SKILL_GROUPS_PAGE_3,
  TRIAGE_GROUPS,
} from "../content.mjs";
import { extractInventory } from "./extract-inventory.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CHEAT_SHEET_DIR = resolve(__dirname, "..");
const REPO_ROOT = resolve(CHEAT_SHEET_DIR, "..", "..");
const PLUGIN_ROOT = join(REPO_ROOT, "pstack-antigravity");
const DIST_DIR = join(CHEAT_SHEET_DIR, "dist");
const HTML_PATH = join(DIST_DIR, "pstack-antigravity-desk-cheat-sheet.html");
const PDF_PATH = join(DIST_DIR, "pstack-antigravity-desk-cheat-sheet.pdf");
const METRICS_PATH = join(DIST_DIR, "build-metrics.json");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const toRepoRelPosix = (targetPath) => relative(REPO_ROOT, targetPath).split("\\").join("/");

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function checkExactCoverage(label, items, expectedSet, errors, unknownPrefix = `Unknown ${label} in content.mjs`) {
  const seen = new Set();
  for (const name of items) {
    if (seen.has(name)) {
      errors.push(`Duplicate ${label} in content.mjs: ${name}`);
    }
    seen.add(name);
    if (!expectedSet.has(name)) {
      errors.push(`${unknownPrefix}: ${name}`);
    }
  }
  for (const name of expectedSet) {
    if (!seen.has(name)) {
      errors.push(`Missing ${label} in content.mjs: ${name}`);
    }
  }
}

function validateContentAgainstInventory(inv) {
  const errors = [];
  const rawSkillMap = new Map(inv.skills.map((s) => [s.name, s]));
  const rawNonPrinciple = inv.skills.filter((s) => !s.isPrinciple);
  const rawPrincipleNames = new Set(inv.skills.filter((s) => s.isPrinciple).map((s) => s.name));
  const rawPlaybookSlugs = new Set(inv.playbooks.map((p) => p.slug));
  const rawAgentNames = new Set(inv.agents.map((a) => a.name));

  const seenNonPrinciple = new Set();
  for (const group of [...SKILL_GROUPS_PAGE_2, ...SKILL_GROUPS_PAGE_3]) {
    for (const item of group.skills) {
      if (seenNonPrinciple.has(item.name)) {
        errors.push(`Duplicate non-principle skill in content.mjs: ${item.name}`);
      }
      seenNonPrinciple.add(item.name);
      const raw = rawSkillMap.get(item.name);
      if (!raw) {
        errors.push(`Unknown skill in content.mjs: ${item.name}`);
        continue;
      }
      if (raw.isPrinciple) {
        errors.push(`Principle skill placed in non-principle catalog: ${item.name}`);
      }
      const expectedAuto = !raw.disableModelInvocation;
      if (item.autoEligible !== expectedAuto) {
        errors.push(
          `autoEligible mismatch for ${item.name}: content=${item.autoEligible}, inventory=${expectedAuto}`
        );
      }
    }
  }
  for (const raw of rawNonPrinciple) {
    if (!seenNonPrinciple.has(raw.name)) {
      errors.push(`Missing non-principle skill in content.mjs: ${raw.name}`);
    }
  }

  checkExactCoverage(
    "principle",
    PRINCIPLE_PILLARS.flatMap((p) => p.skills),
    rawPrincipleNames,
    errors,
    "Unknown or non-principle skill in PRINCIPLE_PILLARS"
  );
  checkExactCoverage(
    "playbook",
    PLAYBOOK_FAMILIES.flatMap((f) => f.slugs),
    rawPlaybookSlugs,
    errors
  );
  checkExactCoverage(
    "agent",
    AGENTS.map((a) => a.name),
    rawAgentNames,
    errors
  );

  for (const grp of TRIAGE_GROUPS) {
    for (const row of grp.rows) {
      const cmdName = row.command.replace(/^\//, "");
      if (!rawSkillMap.has(cmdName)) {
        errors.push(`Unknown triage command: ${row.command}`);
      }
      if (!row.starter.startsWith(row.command)) {
        errors.push(`Starter prompt missing command prefix for ${row.command}: "${row.starter}"`);
      }
    }
  }

  for (const cc of CLOSE_CALLS) {
    for (const opt of cc.options) {
      const cmdName = opt.cmd.replace(/^\//, "");
      if (!rawSkillMap.has(cmdName)) {
        errors.push(`Unknown close-call command: ${opt.cmd}`);
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(`Inventory cross-check failed:\n- ${errors.join("\n- ")}`);
  }
}

function renderSkillTable(group, cmdColPct, badgeColPct = 14) {
  const descColPct = 100 - cmdColPct - badgeColPct;
  const rows = group.skills
    .map((s) => {
      const badge = s.autoEligible
        ? `<span class="badge badge-auto">Auto or /cmd</span>`
        : `<span class="badge badge-type">Type /cmd</span>`;
      return `
        <tr>
          <td class="cmd-cell"><code class="cmd-pill">/${esc(s.name)}</code></td>
          <td class="badge-cell">${badge}</td>
          <td class="desc-cell">${esc(s.when)}</td>
        </tr>`;
    })
    .join("");

  return `
    <section class="cat-block">
      <div class="cat-header">
        <span class="cat-title">${esc(group.title)} (${group.skills.length})</span>
        <span class="cat-subtitle">${esc(group.subtitle)}</span>
      </div>
      <table class="catalog-table">
        <colgroup>
          <col style="width: ${cmdColPct}%;">
          <col style="width: ${badgeColPct}%;">
          <col style="width: ${descColPct}%;">
        </colgroup>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </section>`;
}

function renderPageHeader(title, sheetTag) {
  return `
    <header class="page-header">
      <div class="ph-title">${esc(title)}</div>
      <div class="ph-sheet">${esc(sheetTag)}</div>
    </header>`;
}

const MEASURE_SCRIPT = `
<script>
(function() {
  if (!window.location.search.includes('measure=1')) return;
  const targetMarginIn = parseFloat(document.documentElement.dataset.marginIn || '0.45');
  const targetPages = parseInt(document.documentElement.dataset.targetPages || '6', 10);
  const printableWIn = +(8.5 - 2 * targetMarginIn).toFixed(4);
  const printableHIn = +(11.0 - 2 * targetMarginIn).toFixed(4);
  const PX_PER_IN = 96;

  document.body.style.width = printableWIn + 'in';
  document.body.style.margin = '0';
  document.body.style.padding = '0';

  const bodyStyle = getComputedStyle(document.body);
  const bodyFontPx = parseFloat(bodyStyle.fontSize);
  const bodyFontPt = +(bodyFontPx * 72 / 96).toFixed(2);

  let minFontPx = Infinity;
  let minFontInfo = null;
  let maxFontPx = 0;

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (!node.nodeValue || !node.nodeValue.trim()) continue;
    const el = node.parentElement;
    if (!el || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const px = parseFloat(cs.fontSize);
    const pt = +(px * 72 / 96).toFixed(2);
    if (px < minFontPx) {
      minFontPx = px;
      minFontInfo = {
        pt,
        tag: el.tagName.toLowerCase(),
        className: el.className || '',
        sample: node.nodeValue.trim().slice(0, 48)
      };
    }
    if (px > maxFontPx) maxFontPx = px;
  }

  const pageEls = Array.from(document.querySelectorAll('.print-page'));
  const pageMetrics = pageEls.map((el, idx) => {
    const rect = el.getBoundingClientRect();
    const hIn = +(rect.height / PX_PER_IN).toFixed(3);
    const overflowIn = +(hIn - printableHIn).toFixed(3);
    return {
      logicalPage: idx + 1,
      heightPx: Math.round(rect.height),
      heightIn: hIn,
      printableHIn,
      overflowIn,
      overflows: overflowIn > 0.01,
      fillPct: +((hIn / printableHIn) * 100).toFixed(1)
    };
  });

  const wrappedCmdPills = [];
  for (const pill of document.querySelectorAll('.cmd-pill')) {
    const rects = pill.getClientRects();
    if (rects.length > 1) {
      wrappedCmdPills.push(pill.textContent.trim());
    }
  }

  const metrics = {
    targetPages,
    marginIn: targetMarginIn,
    printableWIn,
    printableHIn,
    bodyFontPt,
    minFontPt: +(minFontPx * 72 / 96).toFixed(2),
    minFontInfo,
    maxFontPt: +(maxFontPx * 72 / 96).toFixed(2),
    anyPageOverflows: pageMetrics.some(p => p.overflows),
    wrappedCmdPills,
    pages: pageMetrics
  };

  const pre = document.createElement('pre');
  pre.id = '__PRINT_METRICS__';
  pre.textContent = JSON.stringify(metrics, null, 2);
  document.body.appendChild(pre);
})();
</script>
`;

function buildHtml(inv) {
  const version = inv.plugin.version;

  const triageBody = TRIAGE_GROUPS.map((grp) => {
    const groupRow = `<tr class="group-row"><td colspan="3">${esc(grp.title)}</td></tr>`;
    const rows = grp.rows
      .map(
        (r) => `
        <tr>
          <td class="thought-cell">"${esc(r.thought)}"</td>
          <td class="cmd-cell"><code class="cmd-pill">${esc(r.command)}</code></td>
          <td class="starter-cell"><code class="starter-code">${esc(r.starter)}</code></td>
        </tr>`
      )
      .join("");
    return groupRow + rows;
  }).join("");

  const alwaysOnItems = ALWAYS_ON_SUMMARY.map(
    (item) => `<li><strong>${esc(item.label)}.</strong> ${esc(item.text)}</li>`
  ).join("");

  const pageMapItems = META.pageMap
    .map((m) => `<span><strong>${esc(m.label)}:</strong> ${esc(m.text)}</span>`)
    .join(" &middot; ");

  const page2Groups = SKILL_GROUPS_PAGE_2.map((g) => renderSkillTable(g, 23, 13)).join("");
  const page3Groups = SKILL_GROUPS_PAGE_3.map((g) => renderSkillTable(g, 35, 13)).join("");

  const startupCardsHtml = AUTO_STARTUP_CARDS.map(
    (c) => `
      <div class="auto-card">
        <div class="auto-card-title">${esc(c.title)}</div>
        <p>${esc(c.detail)}</p>
      </div>`
  ).join("");

  const agentRowsHtml = AGENTS.map(
    (a) => `
      <tr>
        <td class="agent-name-cell"><code class="cmd-pill">${esc(a.name)}</code></td>
        <td>${esc(a.role)}</td>
      </tr>`
  ).join("");

  const playbookRowsHtml = PLAYBOOK_FAMILIES.map(
    (f) => `
      <tr>
        <td class="pb-fam-cell"><strong>${esc(f.title)}</strong><div class="pb-summary">${esc(f.summary)}</div></td>
        <td class="pb-chips-cell">${f.slugs.map((s) => `<code class="inline-chip">${esc(s)}</code>`).join(" ")}</td>
      </tr>`
  ).join("");

  const principleBlocksHtml = PRINCIPLE_PILLARS.map(
    (p) => `
      <div class="pillar-row">
        <div class="pillar-head"><strong>${esc(p.title)}:</strong> ${esc(p.summary)}</div>
        <div class="pillar-chips">${p.skills.map((s) => `<code class="inline-chip">${esc(s)}</code>`).join(" ")}</div>
      </div>`
  ).join("");

  const closeCallCardsHtml = CLOSE_CALLS.map(
    (cc) => `
      <section class="cc-card">
        <div class="cc-title">${esc(cc.title)}</div>
        <table class="cc-table">
          <tbody>
            ${cc.options
              .map(
                (o) => `
              <tr>
                <td class="cc-cmd"><code class="cmd-pill">${esc(o.cmd)}</code></td>
                <td class="cc-text">${esc(o.text)}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </section>`
  ).join("");

  const glossaryMid = Math.ceil(GLOSSARY.length / 2);
  const glossaryLeft = GLOSSARY.slice(0, glossaryMid);
  const glossaryRight = GLOSSARY.slice(glossaryMid);

  const renderGlossaryCol = (items) => `
    <table class="glossary-table">
      <tbody>
        ${items
          .map(
            (g) => `
          <tr>
            <td class="g-term">${esc(g.term)}</td>
            <td class="g-def">${esc(g.definition)}</td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>`;

  const favoriteRows = Array.from({ length: 5 }, (_, idx) => {
    const num = idx + 1;
    return `
      <tr>
        <td class="fav-num">${num}.</td>
        <td class="fav-cmd"></td>
        <td class="fav-when"></td>
      </tr>`;
  }).join("");

  const noteLines = Array.from({ length: 6 }, () => `<div class="note-line"></div>`).join("");

  return `<!doctype html>
<html lang="en" data-margin-in="0.45" data-target-pages="6">
<head>
<meta charset="utf-8">
<title>${esc(META.title)} (${esc(META.subtitle)})</title>
<style>
  @page {
    size: letter portrait;
    margin: 0.45in;
    @bottom-left {
      content: "pstack-antigravity v${esc(version)} · Plain-English desk field manual";
      font-family: "Helvetica Neue", Helvetica, Arial, sans-serif;
      font-size: 8.5pt;
      color: #475569;
    }
    @bottom-right {
      content: "Page " counter(page) " of " counter(pages);
      font-family: "Helvetica Neue", Helvetica, Arial, sans-serif;
      font-size: 8.5pt;
      font-weight: 600;
      color: #1e293b;
    }
  }

  * {
    box-sizing: border-box;
  }

  html, body {
    margin: 0;
    padding: 0;
    font-family: "Helvetica Neue", Helvetica, Arial, sans-serif;
    font-size: 9.5pt;
    line-height: 1.32;
    color: #0f172a;
    background: #ffffff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .print-page {
    break-after: page;
    page-break-after: always;
  }

  .print-page:last-of-type {
    break-after: auto;
    page-break-after: auto;
  }

  code {
    font-family: "SF Mono", ui-monospace, Menlo, Monaco, Consolas, monospace;
    font-size: 8.5pt;
  }

  .cmd-pill {
    display: inline-block;
    white-space: nowrap;
    font-size: 8.5pt;
    font-weight: 600;
    line-height: 1.28;
    color: #0f2942;
    background: #f1f5f9;
    border: 0.6pt solid #cbd5e1;
    border-radius: 2.5pt;
    padding: 0.5pt 3.5pt;
  }

  .starter-code {
    font-size: 8.5pt;
    line-height: 1.32;
    color: #1e293b;
  }

  .inline-chip {
    display: inline-block;
    white-space: nowrap;
    font-size: 8.5pt;
    line-height: 1.18;
    color: #0f172a;
    background: #f4f6f9;
    border: 0.5pt solid #cbd5e1;
    border-radius: 2pt;
    padding: 0.2pt 2.6pt;
    margin: 0.5pt 1.2pt 0.5pt 0;
  }

  .masthead {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    border-bottom: 2pt solid #1e3a5f;
    padding-bottom: 6pt;
    margin-bottom: 8pt;
  }

  .masthead h1 {
    margin: 0;
    font-size: 18pt;
    font-weight: 700;
    letter-spacing: -0.3pt;
    color: #0f2942;
    line-height: 1.08;
  }

  .masthead .subtitle {
    font-size: 10pt;
    color: #334155;
    margin-top: 2pt;
  }

  .masthead .meta {
    text-align: right;
    font-size: 8.5pt;
    color: #334155;
    line-height: 1.35;
  }

  .masthead .meta strong {
    color: #0f2942;
  }

  .intro-lead {
    margin: 0 0 9pt 0;
    font-size: 9.5pt;
    line-height: 1.38;
    color: #1e293b;
  }

  .page-header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    border-bottom: 1.5pt solid #1e3a5f;
    padding-bottom: 3pt;
    margin-bottom: 5.5pt;
  }

  .ph-title {
    font-size: 12.5pt;
    font-weight: 700;
    color: #0f2942;
    letter-spacing: -0.15pt;
  }

  .ph-sheet {
    font-size: 8.5pt;
    font-weight: 600;
    color: #475569;
    letter-spacing: 0.2pt;
  }

  .triage-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 10pt;
  }

  .triage-table th {
    background: #1e3a5f;
    color: #ffffff;
    font-size: 8.5pt;
    font-weight: 600;
    text-align: left;
    padding: 4.5pt 6pt;
    border: 0.6pt solid #1e3a5f;
  }

  .triage-table td {
    padding: 4pt 6pt;
    border-bottom: 0.5pt solid #cbd5e1;
    vertical-align: middle;
    font-size: 9pt;
    line-height: 1.3;
  }

  .triage-table tr.group-row td {
    background: #edf2f7;
    color: #0f2942;
    font-weight: 700;
    font-size: 8.8pt;
    padding: 3.5pt 6pt;
    border-top: 0.9pt solid #94a3b8;
    border-bottom: 0.7pt solid #94a3b8;
  }

  .thought-cell {
    width: 41%;
    color: #0f172a;
  }

  .triage-table .cmd-cell {
    width: 21%;
  }

  .starter-cell {
    width: 38%;
  }

  .always-on-box {
    border: 0.9pt solid #94a3b8;
    border-left: 3.5pt solid #0f5c6e;
    background: #f4f9fa;
    border-radius: 2.5pt;
    padding: 7.5pt 10pt;
    margin-bottom: 9pt;
  }

  .always-on-title {
    font-size: 10pt;
    font-weight: 700;
    color: #0f2942;
    margin-bottom: 4pt;
  }

  .always-on-list {
    margin: 0;
    padding-left: 13pt;
    font-size: 9pt;
    line-height: 1.36;
  }

  .always-on-list li {
    margin-bottom: 2.5pt;
  }

  .always-on-list li:last-child {
    margin-bottom: 0;
  }

  .map-strip {
    border-top: 0.8pt solid #cbd5e1;
    padding-top: 6pt;
    font-size: 8.6pt;
    line-height: 1.38;
    color: #334155;
  }

  .badge-key {
    display: flex;
    align-items: center;
    gap: 10pt;
    background: #f8fafc;
    border: 0.6pt solid #cbd5e1;
    border-radius: 2.5pt;
    padding: 2.8pt 6pt;
    margin-bottom: 4.5pt;
    font-size: 8.5pt;
    color: #1e293b;
  }

  .badge-key-item {
    display: inline-flex;
    align-items: center;
    gap: 4pt;
  }

  .badge {
    display: inline-block;
    white-space: nowrap;
    font-size: 8.5pt;
    font-weight: 600;
    line-height: 1.15;
    padding: 0.5pt 3.5pt;
    border-radius: 2pt;
  }

  .badge-type {
    color: #1e293b;
    background: #ffffff;
    border: 0.7pt solid #64748b;
  }

  .badge-auto {
    color: #ffffff;
    background: #0f5c6e;
    border: 0.7pt solid #0f5c6e;
  }

  .cat-block {
    margin-bottom: 4.5pt;
  }

  #page-2 .badge-key {
    margin-bottom: 7.5pt;
  }

  #page-2 .cat-block {
    margin-bottom: 9.5pt;
  }

  #page-2 .catalog-table td {
    padding: 2.9pt 3pt;
  }

  .cat-block:last-child {
    margin-bottom: 0;
  }

  .cat-header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 6pt;
    border-bottom: 1pt solid #1e3a5f;
    padding-bottom: 1.2pt;
    margin-bottom: 1.5pt;
  }

  .cat-title {
    font-size: 9.2pt;
    font-weight: 700;
    color: #0f2942;
    white-space: nowrap;
  }

  .cat-subtitle {
    font-size: 8.5pt;
    font-style: italic;
    color: #475569;
    text-align: right;
  }

  .catalog-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }

  .catalog-table td {
    padding: 1.45pt 3pt;
    border-bottom: 0.45pt solid #e2e8f0;
    vertical-align: top;
    font-size: 8.5pt;
    line-height: 1.22;
  }

  .catalog-table tr:last-child td {
    border-bottom: none;
  }

  .catalog-table .cmd-cell {
    padding-left: 0;
  }

  .catalog-table .badge-cell {
    text-align: left;
  }

  .catalog-table .desc-cell {
    color: #1e293b;
    padding-right: 0;
  }

  .auto-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6pt;
    margin-bottom: 5pt;
  }

  .auto-card {
    border: 0.7pt solid #94a3b8;
    border-top: 2pt solid #1e3a5f;
    background: #f8fafc;
    border-radius: 2pt;
    padding: 4pt 6pt;
  }

  .auto-card-title {
    font-size: 8.8pt;
    font-weight: 700;
    color: #0f2942;
    margin-bottom: 1.5pt;
  }

  .auto-card p {
    margin: 0;
    font-size: 8.5pt;
    line-height: 1.24;
    color: #1e293b;
  }

  .section-bar {
    font-size: 9.1pt;
    font-weight: 700;
    color: #0f2942;
    border-bottom: 1pt solid #1e3a5f;
    padding-bottom: 1pt;
    margin: 4.5pt 0 2.5pt 0;
  }

  .agents-table, .playbooks-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 3.5pt;
  }

  .agents-table td, .playbooks-table td {
    padding: 1.5pt 3.5pt;
    border-bottom: 0.45pt solid #e2e8f0;
    vertical-align: top;
    font-size: 8.5pt;
    line-height: 1.22;
  }

  .agents-table tr:last-child td, .playbooks-table tr:last-child td {
    border-bottom: none;
  }

  .agent-name-cell {
    width: 23%;
    padding-left: 0 !important;
  }

  .pb-fam-cell {
    width: 43%;
    padding-left: 0 !important;
  }

  .pb-summary {
    font-size: 8.5pt;
    color: #334155;
    margin-top: 0.4pt;
    line-height: 1.2;
  }

  .pb-chips-cell {
    width: 57%;
    line-height: 1.34 !important;
    padding-right: 0 !important;
  }

  .pillar-row {
    border-bottom: 0.45pt solid #e2e8f0;
    padding: 1.8pt 0;
  }

  .pillar-row:last-child {
    border-bottom: none;
  }

  .pillar-head {
    font-size: 8.5pt;
    line-height: 1.2;
    color: #1e293b;
    margin-bottom: 1pt;
  }

  .pillar-chips {
    line-height: 1.32;
  }

  .cc-intro {
    margin: 0 0 4.5pt 0;
    font-size: 9pt;
    color: #334155;
  }

  .cc-card {
    border: 0.65pt solid #cbd5e1;
    border-left: 2.8pt solid #1e3a5f;
    border-radius: 2pt;
    padding: 4pt 7pt;
    margin-bottom: 5pt;
    background: #ffffff;
  }

  .cc-title {
    font-size: 9pt;
    font-weight: 700;
    color: #0f2942;
    margin-bottom: 2pt;
  }

  .cc-table {
    width: 100%;
    border-collapse: collapse;
  }

  .cc-table td {
    padding: 1.5pt 3pt;
    vertical-align: top;
    font-size: 8.6pt;
    line-height: 1.26;
  }

  .cc-cmd {
    width: 21%;
    padding-left: 0 !important;
  }

  .cc-text {
    color: #1e293b;
  }

  .inventory-strip {
    background: #f4f6f9;
    border: 0.7pt solid #94a3b8;
    border-radius: 2.5pt;
    padding: 4.5pt 7pt;
    margin-top: 4.5pt;
    font-size: 8.5pt;
    line-height: 1.28;
    color: #0f172a;
  }

  .opt-out-line {
    margin-top: 3.5pt;
    font-size: 8.5pt;
    line-height: 1.28;
    color: #334155;
  }

  .glossary-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10pt;
    margin-bottom: 8pt;
  }

  .glossary-table {
    width: 100%;
    border-collapse: collapse;
  }

  .glossary-table td {
    padding: 2.2pt 3pt;
    border-bottom: 0.45pt solid #e2e8f0;
    vertical-align: top;
    font-size: 8.5pt;
    line-height: 1.26;
  }

  .glossary-table tr:last-child td {
    border-bottom: none;
  }

  .g-term {
    width: 38%;
    font-weight: 700;
    color: #0f2942;
    padding-left: 0 !important;
    padding-right: 10pt !important;
  }

  .g-def {
    width: 62%;
    color: #1e293b;
    padding-right: 0 !important;
  }

  .notes-box {
    border: 1pt solid #64748b;
    border-top: 2.5pt solid #1e3a5f;
    border-radius: 3pt;
    padding: 7pt 10pt 8.5pt 10pt;
    background: #ffffff;
  }

  .notes-title {
    font-size: 10pt;
    font-weight: 700;
    color: #0f2942;
    margin-bottom: 1.5pt;
  }

  .notes-subtitle {
    font-size: 8.5pt;
    color: #475569;
    margin-bottom: 5pt;
  }

  .fav-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 7pt;
  }

  .fav-table th {
    text-align: left;
    font-size: 8.5pt;
    font-weight: 600;
    color: #334155;
    padding: 1.5pt 4pt 2.5pt 4pt;
    border-bottom: 0.8pt solid #94a3b8;
  }

  .fav-table td {
    height: 19pt;
    border-bottom: 0.6pt solid #cbd5e1;
    padding: 1.5pt 4pt;
    font-size: 8.6pt;
    color: #475569;
    vertical-align: bottom;
  }

  .fav-num {
    width: 6%;
  }

  .fav-cmd {
    width: 32%;
    border-right: 0.6pt dashed #cbd5e1;
  }

  .fav-when {
    width: 62%;
  }

  .notes-subhead {
    font-size: 8.5pt;
    font-weight: 600;
    color: #334155;
    margin-bottom: 3pt;
  }

  .note-line {
    height: 19pt;
    border-bottom: 0.6pt solid #cbd5e1;
  }
</style>
</head>
<body>

<div class="print-page" id="page-1">
  <header class="masthead">
    <div>
      <h1>${esc(META.title)}</h1>
      <div class="subtitle">${esc(META.subtitle)}</div>
    </div>
    <div class="meta">
      <div><strong>Version ${esc(version)}</strong> &middot; 6 pages (3 double-sided sheets)</div>
      <div>US Letter &middot; Prints cleanly in color or grayscale</div>
    </div>
  </header>

  <p class="intro-lead">${esc(META.intro)}</p>

  <table class="triage-table">
    <thead>
      <tr>
        <th>If you are thinking...</th>
        <th>Type this</th>
        <th>Copy-paste starter</th>
      </tr>
    </thead>
    <tbody>
      ${triageBody}
    </tbody>
  </table>

  <section class="always-on-box">
    <div class="always-on-title">Already on automatically (nothing to type)</div>
    <ul class="always-on-list">
      ${alwaysOnItems}
    </ul>
  </section>

  <div class="map-strip">
    <strong>Inside this guide:</strong> ${pageMapItems}
  </div>
</div>

<div class="print-page" id="page-2">
  ${renderPageHeader("What you type: commands by goal (Part 1 of 2)", "Sheet 1 Back · Page 2")}
  <div class="badge-key">
    <span class="badge-key-item"><span class="badge badge-type">Type /cmd</span> You type the command when you want it.</span>
    <span class="badge-key-item"><span class="badge badge-auto">Auto or /cmd</span> Runs when relevant, or type it anytime.</span>
  </div>
  ${page2Groups}
</div>

<div class="print-page" id="page-3">
  ${renderPageHeader("What you type: commands by goal (Part 2 of 2)", "Sheet 2 Front · Page 3")}
  <div class="badge-key">
    <span class="badge-key-item"><span class="badge badge-type">Type /cmd</span> You type the command when you want it.</span>
    <span class="badge-key-item"><span class="badge badge-auto">Auto or /cmd</span> Runs when relevant, or type it anytime.</span>
  </div>
  ${page3Groups}
</div>

<div class="print-page" id="page-4">
  ${renderPageHeader("What is it doing right now? (Automatic behavior decoder)", "Sheet 2 Back · Page 4")}

  <div class="auto-grid">
    ${startupCardsHtml}
  </div>

  <div class="section-bar">Meet the 5 specialist helpers (subagents)</div>
  <table class="agents-table">
    <tbody>
      ${agentRowsHtml}
    </tbody>
  </table>

  <div class="section-bar">The 22 built-in playbooks (picked automatically to match your task)</div>
  <table class="playbooks-table">
    <tbody>
      ${playbookRowsHtml}
    </tbody>
  </table>

  <div class="section-bar">The 24 built-in engineering principles (loaded on demand and cited in replies)</div>
  <div class="pillars-wrap">
    ${principleBlocksHtml}
  </div>
</div>

<div class="print-page" id="page-5">
  ${renderPageHeader("Close calls: which command should I pick?", "Sheet 3 Front · Page 5")}
  <p class="cc-intro">Some commands sound similar. Use these side-by-side rules to pick the right one on the first try.</p>
  ${closeCallCardsHtml}
  <div class="inventory-strip">${esc(PLUGIN_INVENTORY_STRIP)}</div>
  <div class="opt-out-line">${esc(OPT_OUT_NOTE)}</div>
</div>

<div class="print-page" id="page-6">
  ${renderPageHeader("Plain-English glossary & your desk notes", "Sheet 3 Back · Page 6")}

  <div class="glossary-grid">
    <div>${renderGlossaryCol(glossaryLeft)}</div>
    <div>${renderGlossaryCol(glossaryRight)}</div>
  </div>

  <section class="notes-box">
    <div class="notes-title">My favorites and notes</div>
    <div class="notes-subtitle">Write down the commands you reach for most and any project-specific reminders.</div>
    <table class="fav-table">
      <thead>
        <tr>
          <th>#</th>
          <th>Command</th>
          <th>When I use it</th>
        </tr>
      </thead>
      <tbody>
        ${favoriteRows}
      </tbody>
    </table>
    <div class="notes-subhead">Personal notes</div>
    ${noteLines}
  </section>
</div>

${MEASURE_SCRIPT}
</body>
</html>
`;
}

function measureDom(htmlPath) {
  const domOut = execFileSync(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--virtual-time-budget=2000",
      "--dump-dom",
      `file://${htmlPath}?measure=1`,
    ],
    { encoding: "utf8", maxBuffer: 20 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }
  );

  const match = domOut.match(/<pre id="__PRINT_METRICS__">([\s\S]*?)<\/pre>/);
  if (!match) {
    throw new Error("Failed to extract __PRINT_METRICS__ from Chrome DOM dump");
  }
  const jsonText = match[1]
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
  return JSON.parse(jsonText);
}

function main() {
  const inv = extractInventory(PLUGIN_ROOT);
  validateContentAgainstInventory(inv);

  mkdirSync(DIST_DIR, { recursive: true });
  const html = buildHtml(inv);
  writeFileSync(HTML_PATH, html, "utf8");

  const t0 = Date.now();
  execFileSync(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-pdf-header-footer",
      `--print-to-pdf=${PDF_PATH}`,
      `file://${HTML_PATH}`,
    ],
    { stdio: "pipe" }
  );
  const renderMs = Date.now() - t0;

  const domMetrics = measureDom(HTML_PATH);
  const relHtmlPath = toRepoRelPosix(HTML_PATH);
  const relPdfPath = toRepoRelPosix(PDF_PATH);
  const outputMetrics = {
    pluginVersion: inv.plugin.version,
    renderMs,
    htmlPath: relHtmlPath,
    pdfPath: relPdfPath,
    domMetrics,
  };
  const metricsJson = `${JSON.stringify(outputMetrics, null, 2)}\n`;
  writeFileSync(METRICS_PATH, metricsJson, "utf8");

  console.log(`Built ${relPdfPath} in ${renderMs}ms`);
  console.log(
    `Margins: ${domMetrics.marginIn}in | Body font: ${domMetrics.bodyFontPt}pt | Min font: ${domMetrics.minFontPt}pt (${domMetrics.minFontInfo?.sample ?? ""})`
  );
  for (const p of domMetrics.pages) {
    const flag = p.overflows ? " [OVERFLOW]" : "";
    console.log(
      `  Page ${p.logicalPage}: ${p.heightIn}in / ${p.printableHIn}in (${p.fillPct}% fill)${flag}`
    );
  }

  const failures = [];
  if (domMetrics.bodyFontPt < 9.5) failures.push(`Body font ${domMetrics.bodyFontPt}pt < 9.5pt`);
  if (domMetrics.minFontPt < 8.5) failures.push(`Min font ${domMetrics.minFontPt}pt < 8.5pt`);
  if (domMetrics.marginIn !== 0.45) failures.push(`Margin ${domMetrics.marginIn}in !== 0.45in`);
  if (domMetrics.pages.length !== 6) failures.push(`Logical pages ${domMetrics.pages.length} !== 6`);
  if (domMetrics.anyPageOverflows) failures.push("One or more pages overflow printable height");
  if (domMetrics.wrappedCmdPills.length > 0) {
    failures.push(`Wrapped command pills: ${domMetrics.wrappedCmdPills.join(", ")}`);
  }
  const personalPathRe = /\/(?:Users|home)\//;
  if (personalPathRe.test(html)) {
    failures.push(`Personal absolute path found in ${relHtmlPath}`);
  }
  if (personalPathRe.test(metricsJson)) {
    failures.push(`Personal absolute path found in ${toRepoRelPosix(METRICS_PATH)}`);
  }

  if (failures.length > 0) {
    console.error("DOM geometry check failed:");
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
}

main();
