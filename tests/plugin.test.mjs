import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");
const PLUGIN_ROOT = join(REPO_ROOT, "pstack-antigravity");

const SESSION_HOOK = join(PLUGIN_ROOT, "hooks/session-start.mjs");
const ORIGIN_CLI = join(PLUGIN_ROOT, "scripts/origin-cli.sh");
const CONFIGURE_MODELS = join(PLUGIN_ROOT, "scripts/configure-models.mjs");
const REMOTE_DISPATCH = join(PLUGIN_ROOT, "scripts/remote-dispatch.sh");
const INSTALL_PLUGIN = join(REPO_ROOT, "scripts/install-plugin.sh");
const SYNC_SCRIPT = join(REPO_ROOT, "scripts/sync-from-upstream.mjs");
const VALIDATE_SCRIPT = join(REPO_ROOT, "scripts/validate-plugin.mjs");
const RULES_AGENTS = join(PLUGIN_ROOT, "rules/AGENTS.md");

function makeTempDir(t, prefix = "pstack-test-") {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

function initGitRepo(dir, remoteUrl) {
  execFileSync("git", ["init", "-q", dir], { stdio: "ignore" });
  if (remoteUrl) {
    execFileSync("git", ["-C", dir, "remote", "add", "origin", remoteUrl], {
      stdio: "ignore",
    });
  }
}

function runSessionHook(cwd, envOverrides = {}) {
  const env = { ...process.env };
  delete env.PSTACK_SESSION_HOOK;
  Object.assign(env, envOverrides);
  if (envOverrides.PSTACK_SESSION_HOOK === undefined) {
    delete env.PSTACK_SESSION_HOOK;
  }

  const payload = JSON.stringify({
    conversationId: "test-conv",
    workspacePaths: [cwd],
    hookEventName: "SessionStart",
    cwd,
  });

  const res = spawnSync(process.execPath, [SESSION_HOOK], {
    cwd,
    env,
    input: payload,
    encoding: "utf8",
  });
  assert.equal(res.status, 0, `session-start exited ${res.status}: ${res.stderr}`);
  return JSON.parse(res.stdout);
}

test("hooks/session-start.mjs detects GitHub remote with zero mention of origin", (t) => {
  const repo = makeTempDir(t, "pstack-gh-");
  const xdg = makeTempDir(t, "pstack-xdg-");
  initGitRepo(repo, "https://github.com/example/demo.git");

  const out = runSessionHook(repo, { XDG_CONFIG_HOME: xdg, HOME: xdg });
  assert.ok(Array.isArray(out.injectSteps) && out.injectSteps.length === 1);
  const message = out.injectSteps[0].systemMessage.systemMessage;
  assert.match(message, /GitHub remote detected/);
  assert.match(message, /gh pr/);
  assert.doesNotMatch(message, /origin/i);
});

test("hooks/session-start.mjs detects Cursor Origin remote", (t) => {
  const repo = makeTempDir(t, "pstack-origin-");
  const xdg = makeTempDir(t, "pstack-xdg-");
  initGitRepo(repo, "https://origin.cursor.com/example/demo.git");

  const out = runSessionHook(repo, { XDG_CONFIG_HOME: xdg, HOME: xdg });
  assert.ok(Array.isArray(out.injectSteps) && out.injectSteps.length === 1);
  const message = out.injectSteps[0].systemMessage.systemMessage;
  assert.match(message, /Cursor Origin remote detected/);
  assert.match(message, /origin/);
});

test("hooks/session-start.mjs returns empty object in non-git directory without handoff files", (t) => {
  const dir = makeTempDir(t, "pstack-nogit-");
  const xdg = makeTempDir(t, "pstack-xdg-");

  const out = runSessionHook(dir, { XDG_CONFIG_HOME: xdg, HOME: xdg });
  assert.deepEqual(out, {});
});

test("hooks/session-start.mjs detects decisions.tsv and .pstack/resume.md handoff artifacts", (t) => {
  const dir = makeTempDir(t, "pstack-handoff-");
  const xdg = makeTempDir(t, "pstack-xdg-");
  writeFileSync(join(dir, "decisions.tsv"), "ts\tphase\tdecision\twhy\tevidence\tresult\n");
  mkdirSync(join(dir, ".pstack"), { recursive: true });
  writeFileSync(join(dir, ".pstack/resume.md"), "# Resume\n");

  const out = runSessionHook(dir, { XDG_CONFIG_HOME: xdg, HOME: xdg });
  assert.ok(Array.isArray(out.injectSteps) && out.injectSteps.length === 1);
  const message = out.injectSteps[0].systemMessage.systemMessage;
  assert.match(message, /Cross-harness handoff artifacts present/);
  assert.match(message, /decisions\.tsv/);
  assert.match(message, /\.pstack\/resume\.md/);
});

test("hooks/session-start.mjs honors PSTACK_SESSION_HOOK opt-out values", (t) => {
  const repo = makeTempDir(t, "pstack-env-off-");
  const xdg = makeTempDir(t, "pstack-xdg-");
  initGitRepo(repo, "https://github.com/example/demo.git");
  writeFileSync(join(repo, "decisions.tsv"), "ts\tphase\n");

  const enabled = runSessionHook(repo, { XDG_CONFIG_HOME: xdg, HOME: xdg });
  assert.ok(Array.isArray(enabled.injectSteps) && enabled.injectSteps.length === 1);

  for (const val of ["off", "OFF", "0", "false", "False"]) {
    const disabled = runSessionHook(repo, {
      XDG_CONFIG_HOME: xdg,
      HOME: xdg,
      PSTACK_SESSION_HOOK: val,
    });
    assert.deepEqual(disabled, {}, `expected {} for PSTACK_SESSION_HOOK=${val}`);
  }
});

test("hooks/session-start.mjs honors sessionHook: false in XDG_CONFIG_HOME config", (t) => {
  const repo = makeTempDir(t, "pstack-cfg-off-");
  const xdg = makeTempDir(t, "pstack-xdg-");
  initGitRepo(repo, "https://github.com/example/demo.git");
  writeFileSync(join(repo, "decisions.tsv"), "ts\tphase\n");

  const cfgDir = join(xdg, "pstack");
  mkdirSync(cfgDir, { recursive: true });
  const cfgPath = join(cfgDir, "antigravity-models.json");

  writeFileSync(cfgPath, JSON.stringify({ sessionHook: false }));
  const disabled = runSessionHook(repo, { XDG_CONFIG_HOME: xdg, HOME: xdg });
  assert.deepEqual(disabled, {});

  writeFileSync(cfgPath, JSON.stringify({ sessionHook: true }));
  const enabled = runSessionHook(repo, { XDG_CONFIG_HOME: xdg, HOME: xdg });
  assert.ok(Array.isArray(enabled.injectSteps) && enabled.injectSteps.length === 1);
});

test("origin-cli.sh detect routes GitHub and Cursor Origin remotes accurately", (t) => {
  const ghRepo = makeTempDir(t, "pstack-cli-gh-");
  initGitRepo(ghRepo, "https://github.com/example/project.git");

  const ghOut = execFileSync(ORIGIN_CLI, ["detect", "--repo", ghRepo], {
    encoding: "utf8",
  });
  const ghJson = JSON.parse(ghOut);
  assert.equal(ghJson.recommendedForge, "gh");
  assert.equal(ghJson.isGitHubRemote, true);
  assert.equal(ghJson.isOriginRemote, false);

  const originRepo = makeTempDir(t, "pstack-cli-origin-");
  initGitRepo(originRepo, "https://origin.cursor.com/example/project.git");

  const originOut = execFileSync(ORIGIN_CLI, ["detect", "--repo", originRepo], {
    encoding: "utf8",
  });
  const originJson = JSON.parse(originOut);
  assert.equal(originJson.recommendedForge, "origin");
  assert.equal(originJson.isOriginRemote, true);
  assert.equal(originJson.isGitHubRemote, false);
});

test("configure-models.mjs supports --dry-run without writing files and --apply inside temp plugin dir", (t) => {
  const tmpRoot = makeTempDir(t, "pstack-models-");
  const dryConfig = join(tmpRoot, "dry-config.json");

  const dryOut = execFileSync(
    process.execPath,
    [CONFIGURE_MODELS, "--config", dryConfig, "--budget", "medium", "--dry-run"],
    { encoding: "utf8" }
  );
  assert.match(dryOut, /\[dry-run\] would write/);
  assert.match(dryOut, /"budget": "medium"/);
  assert.equal(existsSync(dryConfig), false);

  const tmpPlugin = join(tmpRoot, "plugin");
  mkdirSync(join(tmpPlugin, "scripts"), { recursive: true });
  cpSync(CONFIGURE_MODELS, join(tmpPlugin, "scripts/configure-models.mjs"));
  cpSync(join(PLUGIN_ROOT, "agents"), join(tmpPlugin, "agents"), { recursive: true });

  const appliedConfig = join(tmpRoot, "applied-config.json");
  execFileSync(
    process.execPath,
    [
      join(tmpPlugin, "scripts/configure-models.mjs"),
      "--config",
      appliedConfig,
      "--budget",
      "small",
      "--apply",
    ],
    { encoding: "utf8" }
  );

  assert.equal(existsSync(appliedConfig), true);
  const cfg = JSON.parse(readFileSync(appliedConfig, "utf8"));
  assert.equal(cfg.budget, "small");
  assert.equal(cfg.agents["poteto-agent"], "flash");
  assert.equal(cfg.agents["comment-sicko"], "flash_lite");

  const potetoAgent = readFileSync(join(tmpPlugin, "agents/poteto-agent.md"), "utf8");
  const commentSicko = readFileSync(join(tmpPlugin, "agents/comment-sicko.md"), "utf8");
  assert.match(potetoAgent, /^model:\s*flash$/m);
  assert.match(commentSicko, /^model:\s*flash_lite$/m);
});

test("remote-dispatch.sh kickoff emits default VM-relative worker.md and supports --worker-path override", () => {
  const defaultOut = execFileSync(
    REMOTE_DISPATCH,
    ["kickoff", "--branch", "main", "--goal", "Fix flaky integration test"],
    { encoding: "utf8" }
  );
  const defaultFirstLine = defaultOut.split(/\r?\n/)[0];
  assert.equal(
    defaultFirstLine,
    "Read .agents/plugins/pstack/skills/poteto-mode/worker.md before anything else."
  );
  assert.match(defaultOut, /Fix flaky integration test/);
  assert.match(defaultOut, /`main`/);

  const overrideOut = execFileSync(
    REMOTE_DISPATCH,
    [
      "kickoff",
      "--branch",
      "feat/custom-worker",
      "--goal",
      "Validate custom worker path",
      "--worker-path",
      "/custom/plugin/worker.md",
      "--verify",
      "node --test tests/plugin.test.mjs",
    ],
    { encoding: "utf8" }
  );
  const overrideFirstLine = overrideOut.split(/\r?\n/)[0];
  assert.equal(
    overrideFirstLine,
    "Read /custom/plugin/worker.md before anything else."
  );
  assert.match(overrideOut, /feat\/custom-worker/);
  assert.match(overrideOut, /node --test tests\/plugin\.test\.mjs/);
});

test("install-plugin.sh handles --global --symlink, --repo, --no-custom-agents, and invalid flag combinations", (t) => {
  const tmpHomeSymlink = makeTempDir(t, "pstack-home-sym-");
  execFileSync(INSTALL_PLUGIN, ["--global", "--symlink"], {
    env: { ...process.env, HOME: tmpHomeSymlink },
    encoding: "utf8",
  });
  const symDest = join(tmpHomeSymlink, ".gemini/config/plugins/pstack");
  assert.equal(lstatSync(symDest).isSymbolicLink(), true);
  assert.equal(realpathSync(symDest), realpathSync(PLUGIN_ROOT));

  const tmpRepo = makeTempDir(t, "pstack-repo-inst-");
  execFileSync(INSTALL_PLUGIN, ["--repo", tmpRepo], { encoding: "utf8" });
  const repoDest = join(tmpRepo, ".agents/plugins/pstack");
  assert.equal(lstatSync(repoDest).isDirectory(), true);
  assert.equal(existsSync(join(repoDest, "plugin.json")), true);
  assert.equal(existsSync(join(repoDest, "agents/poteto-agent.md")), true);

  const tmpHomeQuota = makeTempDir(t, "pstack-home-quota-");
  execFileSync(INSTALL_PLUGIN, ["--global", "--no-custom-agents"], {
    env: { ...process.env, HOME: tmpHomeQuota },
    encoding: "utf8",
  });
  const quotaDest = join(tmpHomeQuota, ".gemini/config/plugins/pstack");
  assert.equal(existsSync(join(quotaDest, "plugin.json")), true);
  assert.equal(existsSync(join(quotaDest, "agents")), false);
  assert.equal(
    existsSync(join(quotaDest, "skills/no-comments/references/comment-sicko.md")),
    true
  );
  assert.equal(
    existsSync(join(quotaDest, "skills/thermos/references/thermo-nuclear-review-subagent.md")),
    true
  );
  assert.equal(existsSync(join(PLUGIN_ROOT, "agents/poteto-agent.md")), true);

  const tmpHomeBad = makeTempDir(t, "pstack-home-bad-");
  const badRes = spawnSync(
    INSTALL_PLUGIN,
    ["--global", "--symlink", "--no-custom-agents"],
    {
      env: { ...process.env, HOME: tmpHomeBad },
      encoding: "utf8",
    }
  );
  assert.equal(badRes.status, 2);
  assert.match(badRes.stderr, /--no-custom-agents.*--symlink|--symlink.*--no-custom-agents/);
  assert.equal(existsSync(join(tmpHomeBad, ".gemini/config/plugins/pstack")), false);
});

test("rules/AGENTS.md stays under 24,000 bytes and documents all required Antigravity primitives", () => {
  const bytes = statSync(RULES_AGENTS).size;
  assert.ok(bytes > 0 && bytes < 24000, `expected 0 < bytes < 24000, got ${bytes}`);

  const text = readFileSync(RULES_AGENTS, "utf8");
  assert.equal(text.startsWith("---\n"), false);
  assert.equal(text.startsWith("---\r\n"), false);

  const requiredPrimitives = [
    "invoke_subagent",
    "swarm",
    "run_workflow",
    "ask_question",
    "schedule",
    "browser",
    "update_steps",
    "self",
    "research",
    "gh",
    "origin",
    "PSTACK_SESSION_HOOK",
  ];
  for (const primitive of requiredPrimitives) {
    assert.ok(
      text.includes(primitive),
      `rules/AGENTS.md missing required Antigravity primitive: ${primitive}`
    );
  }
});

function walkAllFiles(dir, base = dir) {
  const out = [];
  for (const entry of readdirSync(dir).sort()) {
    const abs = join(dir, entry);
    const st = statSync(abs);
    if (st.isDirectory()) {
      out.push(...walkAllFiles(abs, base));
    } else if (st.isFile()) {
      out.push(relative(base, abs));
    }
  }
  return out;
}

function snapshotTree(dir) {
  const map = new Map();
  for (const rel of walkAllFiles(dir)) {
    map.set(rel, readFileSync(join(dir, rel), "utf8"));
  }
  return map;
}

test("sync-from-upstream.mjs applies Antigravity leaf patches and is idempotent across two passes", (t) => {
  const tmpRoot = makeTempDir(t, "pstack-sync-idem-");
  const srcDir = join(tmpRoot, "upstream-pstack");
  const outDir = join(tmpRoot, "out-plugin");

  mkdirSync(join(srcDir, "skills/show-me-your-work"), { recursive: true });
  mkdirSync(join(srcDir, "skills/no-prose"), { recursive: true });
  mkdirSync(join(srcDir, "skills/poteto-mode/playbooks"), { recursive: true });

  writeFileSync(join(srcDir, "plugin.json"), JSON.stringify({ name: "pstack", version: "0.15.51" }));

  writeFileSync(
    join(srcDir, "skills/show-me-your-work/SKILL.md"),
    [
      "---",
      "name: show-me-your-work",
      'description: "Decision trail"',
      "---",
      "",
      "At the end of the run, before handing back, check the log told the truth. Read this run's transcript under the active workspace's `agent-transcripts/` directory (the system prompt names the path). Don't glob across `~/.cursor/projects/*/`.",
      "",
      "## Cross-model review of the trail",
      "",
      "Before handing back, spawn a subagent on another vendor's model than the one that did the work. Self-review is not a substitute. The subagent reads the audit trail and the run's transcript, then flags what the user should pay attention to. Not a redo of the work, a scan for what's suboptimal or risky. Pick each subagent's reasoning level for the job, per the Subagents section of the **poteto-mode** skill.",
      "",
    ].join("\n")
  );

  writeFileSync(
    join(srcDir, "skills/no-prose/SKILL.md"),
    [
      "---",
      "name: no-prose",
      'description: "Audit prose"',
      "---",
      "",
      "List every unstructured agent-facing file in scope, including `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/**`, `.cursor/skills/**`, and architecture or spec docs.",
      "",
      "Score with automated probe tests plus a separate judge model from another vendor, counterbalancing order for pairwise comparisons.",
      "",
    ].join("\n")
  );

  writeFileSync(
    join(srcDir, "skills/poteto-mode/playbooks/eval.md"),
    [
      "### Eval",
      "",
      "4. **Spawn N parallel candidates** on different models per the **arena** skill's Phase B. An agent that only dispatches, polls, or packs results runs on `claude-opus-5-5-medium-fast`.",
      "5. **Grade deterministically first, then spawn one blinded judge** from a vendor other than yours, per the **arena** skill's Phase C (skip the judge when deterministic checks decide the outcome). Judge sees outputs by sanitized label and the subjective rubric only.",
      "6. **Verify manipulation adherence and zero contamination from transcripts, not self-report.** Read each candidate's local transcript under the active workspace's `agent-transcripts/` directory (the system prompt names this path). Do not glob across `~/.cursor/projects/*/`. That crosses workspace boundaries and reads private chats from unrelated projects.",
      "",
    ].join("\n")
  );

  writeFileSync(
    join(srcDir, "skills/poteto-mode/playbooks/session-pickup.md"),
    [
      "### Session pickup",
      "",
      "1. Locate the prior trail. A local transcript under the active workspace's `agent-transcripts/` directory (the system prompt names the path. Do not glob across `~/.cursor/projects/*/`, that crosses workspace boundaries and reads private chats from unrelated projects), a cloud-agent URL, or a pushed branch.",
      "",
    ].join("\n")
  );

  execFileSync(process.execPath, [SYNC_SCRIPT, "--source", srcDir, "--out", outDir], { encoding: "utf8" });

  const realShowMeLines = readFileSync(join(PLUGIN_ROOT, "skills/show-me-your-work/SKILL.md"), "utf8").split(/\r?\n/);
  const reviewHeadingIdx = realShowMeLines.findIndex((line) => line.trim() === "## Cross-model review of the trail");
  assert.notEqual(reviewHeadingIdx, -1, "show-me-your-work missing '## Cross-model review of the trail' heading");
  const realShowMeReviewLine = realShowMeLines.slice(reviewHeadingIdx + 1).find((line) => line.trim().length > 0);
  assert.ok(
    realShowMeReviewLine && !realShowMeReviewLine.startsWith("#"),
    "show-me-your-work missing content under '## Cross-model review of the trail'"
  );
  const syncedShowMe = readFileSync(join(outDir, "skills/show-me-your-work/SKILL.md"), "utf8");
  assert.ok(
    syncedShowMe.includes(realShowMeReviewLine),
    "show-me-your-work review line must match repo '## Cross-model review of the trail' byte-for-byte"
  );
  assert.ok(syncedShowMe.includes(".system_generated/logs/transcript.jsonl"));

  const syncedNoProse = readFileSync(join(outDir, "skills/no-prose/SKILL.md"), "utf8");
  assert.ok(syncedNoProse.includes("GEMINI.md"));
  assert.ok(syncedNoProse.includes(".agents/rules/**"));
  assert.ok(syncedNoProse.includes("24,000-byte"));
  assert.ok(syncedNoProse.includes("hooks.json"));
  assert.ok(syncedNoProse.includes('swarm(action="models")'));

  const syncedEval = readFileSync(join(outDir, "skills/poteto-mode/playbooks/eval.md"), "utf8");
  assert.ok(syncedEval.includes("agy --model <slug> --output-format json -p"));
  assert.ok(syncedEval.includes("post-hoc blinded cross-vendor judge"));
  assert.ok(syncedEval.includes("logAbsoluteUri"));

  const syncedPickup = readFileSync(join(outDir, "skills/poteto-mode/playbooks/session-pickup.md"), "utf8");
  assert.ok(syncedPickup.includes(".system_generated/logs/transcript.jsonl"));
  assert.ok(syncedPickup.includes("~/.gemini/antigravity-cli/brain/<id>/.system_generated/logs/transcript.jsonl"));

  const pass1Snap = snapshotTree(outDir);
  execFileSync(process.execPath, [SYNC_SCRIPT, "--source", srcDir, "--out", outDir], { encoding: "utf8" });
  const pass2Snap = snapshotTree(outDir);

  assert.deepEqual([...pass2Snap.keys()], [...pass1Snap.keys()]);
  for (const [rel, content1] of pass1Snap) {
    const content2 = pass2Snap.get(rel);
    if (rel === "docs/harness/UPSTREAM_SYNC.json") {
      const parsed1 = JSON.parse(content1);
      const parsed2 = JSON.parse(content2);
      delete parsed1.syncedAt;
      delete parsed2.syncedAt;
      assert.deepEqual(parsed2, parsed1, "UPSTREAM_SYNC.json must match outside syncedAt on pass 2");
    } else {
      assert.equal(content2, content1, `Pass 2 changed ${rel}`);
    }
  }
});

test("sync-from-upstream.mjs --prune deletes only removed upstream skills and preserves protected and curated skills", (t) => {
  const tmpRoot = makeTempDir(t, "pstack-sync-prune-");
  const srcDir = join(tmpRoot, "upstream-pstack");
  const outDir = join(tmpRoot, "out-plugin");

  mkdirSync(join(srcDir, "skills/keep-upstream"), { recursive: true });
  writeFileSync(join(srcDir, "plugin.json"), JSON.stringify({ name: "pstack", version: "0.15.51" }));
  writeFileSync(join(srcDir, "skills/keep-upstream/SKILL.md"), "---\nname: keep-upstream\ndescription: keep\n---\n");

  const seedSkill = (name, body) => {
    mkdirSync(join(outDir, "skills", name), { recursive: true });
    writeFileSync(join(outDir, "skills", name, "SKILL.md"), body);
  };
  seedSkill("removed-upstream", "---\nname: removed-upstream\ndescription: stale\n---\n");
  seedSkill("setup-pstack", "---\nname: setup-pstack\ndescription: adapted\n---\nANTIGRAVITY_SENTINEL\n");
  seedSkill("fix-ci", "---\nname: fix-ci\ndescription: curated team-kit\n---\n");
  seedSkill("thermos", "---\nname: thermos\ndescription: curated thermos\n---\n");

  execFileSync(process.execPath, [SYNC_SCRIPT, "--source", srcDir, "--out", outDir, "--prune"], {
    encoding: "utf8",
  });

  assert.equal(existsSync(join(outDir, "skills/removed-upstream")), false);
  assert.equal(existsSync(join(outDir, "skills/keep-upstream/SKILL.md")), true);
  assert.equal(existsSync(join(outDir, "skills/fix-ci/SKILL.md")), true);
  assert.equal(existsSync(join(outDir, "skills/thermos/SKILL.md")), true);
  assert.match(readFileSync(join(outDir, "skills/setup-pstack/SKILL.md"), "utf8"), /ANTIGRAVITY_SENTINEL/);

  const syncJson = JSON.parse(readFileSync(join(outDir, "docs/harness/UPSTREAM_SYNC.json"), "utf8"));
  assert.deepEqual(syncJson.prunedSkills, ["removed-upstream"]);
});

test("validate-plugin.mjs --plugin-root enforces adapter coverage, skill frontmatter name, and UPSTREAM_SYNC version alignment", (t) => {
  const tmpRoot = makeTempDir(t, "pstack-validate-");
  const tmpPlugin = join(tmpRoot, "plugin");
  cpSync(PLUGIN_ROOT, tmpPlugin, { recursive: true });

  const runValidate = () =>
    spawnSync(process.execPath, [VALIDATE_SCRIPT, "--plugin-root", tmpPlugin], {
      encoding: "utf8",
    });

  const baseline = runValidate();
  assert.equal(baseline.status, 0, `baseline validation failed: ${baseline.stderr}`);

  const adapterPath = join(tmpPlugin, "docs/harness/antigravity.md");
  const origAdapter = readFileSync(adapterPath, "utf8");

  writeFileSync(adapterPath, origAdapter.replace(/todolist/gi, "removed-item"));
  const missingTodolist = runValidate();
  assert.notEqual(missingTodolist.status, 0);
  assert.match(missingTodolist.stderr, /antigravity\.md missing mapping for todolist/);

  writeFileSync(
    adapterPath,
    origAdapter
      .replace(/Cursor model slugs/g, "vendor identifiers")
      .replace(/claude-opus-5-5-xhigh-fast/g, "model-a")
      .replace(/claude-fable-5-2-high/g, "model-b")
  );
  const missingClaude = runValidate();
  assert.notEqual(missingClaude.status, 0);
  assert.match(missingClaude.stderr, /antigravity\.md missing mapping for claude-/);
  writeFileSync(adapterPath, origAdapter);

  const skillPath = join(tmpPlugin, "skills/deslop/SKILL.md");
  const origSkill = readFileSync(skillPath, "utf8");
  writeFileSync(skillPath, origSkill.replace(/^name:\s*deslop$/m, "name: wrong-name"));
  const badFrontmatter = runValidate();
  assert.notEqual(badFrontmatter.status, 0);
  assert.match(badFrontmatter.stderr, /frontmatter name 'wrong-name' does not match folder name 'deslop'/);
  writeFileSync(skillPath, origSkill);

  const manifestPath = join(tmpPlugin, "plugin.json");
  const origManifest = readFileSync(manifestPath, "utf8");
  const badManifest = JSON.parse(origManifest);
  badManifest.version = "0.99.0-agy.1";
  writeFileSync(manifestPath, JSON.stringify(badManifest, null, 2));
  const badVersion = runValidate();
  assert.notEqual(badVersion.status, 0);
  assert.match(badVersion.stderr, /UPSTREAM_SYNC\.json/);
  writeFileSync(manifestPath, origManifest);
});
