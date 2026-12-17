# pstack-antigravity desk cheat sheet

Print-ready, 6-page plain-English desk field manual for `pstack-antigravity` on 3 double-sided US Letter sheets.

## Output

- PDF: [dist/pstack-antigravity-desk-cheat-sheet.pdf](dist/pstack-antigravity-desk-cheat-sheet.pdf)
- HTML source: [dist/pstack-antigravity-desk-cheat-sheet.html](dist/pstack-antigravity-desk-cheat-sheet.html)
- Build metrics: [dist/build-metrics.json](dist/build-metrics.json)

Print on US Letter (`8.5 x 11 in`) double-sided, flipped on the long edge. The layout reads cleanly in color and in black-and-white grayscale.

## Rebuild and verify

Requires Node.js, Google Chrome at `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, and macOS `swiftc` for PDF rasterization checks.

```bash
node docs/desk-cheat-sheet/scripts/build.mjs
node docs/desk-cheat-sheet/scripts/verify.mjs
```

[scripts/build.mjs](scripts/build.mjs) extracts live inventory from `pstack-antigravity/` via [scripts/extract-inventory.mjs](scripts/extract-inventory.mjs), cross-checks [content.mjs](content.mjs) against every skill, playbook, agent, and auto-trigger flag, renders the HTML and PDF, and records repo-relative metrics in [dist/build-metrics.json](dist/build-metrics.json).

[scripts/verify.mjs](scripts/verify.mjs) rasterizes every PDF page to color and grayscale PNGs in an isolated temporary directory via [scripts/inspect-pdf.swift](scripts/inspect-pdf.swift) and enforces:

1. Complete inventory coverage (72 skills, 22 playbooks, 5 agents) and zero Cursor-only drift.
2. Exact 6-page US Letter layout with 0.45 in margins, 9.5 pt body font, 8.5 pt minimum text, zero overflow, and zero wrapped command pills.
3. Plain-English jargon checks and glossary coverage on page 6 for every technical term used.
4. Repo-relative paths in `dist/build-metrics.json` and zero absolute home-directory paths across `dist/`.
