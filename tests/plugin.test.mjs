import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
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
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, relative, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");
const PLUGIN_ROOT = join(REPO_ROOT, "pstack-antigravity");

const SESSION_HOOK = join(PLUGIN_ROOT, "hooks/session-start.mjs");
const ORIGIN_CLI = join(PLUGIN_ROOT, "scripts/origin-cli.sh");
const CONFIGURE_MODELS = join(PLUGIN_ROOT, "scripts/configure-models.mjs");
const REMOTE_DISPATCH = join(PLUGIN_ROOT, "scripts/remote-dispatch.sh");
const WORKTREE_AUDIT = join(PLUGIN_ROOT, "skills/poteto-mode/scripts/worktree-audit.sh");
const INSTALL_PLUGIN = join(REPO_ROOT, "scripts/install-plugin.sh");
const SYNC_SCRIPT = join(REPO_ROOT, "scripts/sync-from-upstream.mjs");
const VALIDATE_SCRIPT = join(REPO_ROOT, "scripts/validate-plugin.mjs");
const RULES_AGENTS = join(PLUGIN_ROOT, "rules/AGENTS.md");

const LIVE_20_SWARM_MODELS = new Set([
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

function runSessionHookPayload(processCwd, payloadObj, envOverrides = {}) {
  const env = { ...process.env, ...envOverrides };
  if (envOverrides.PSTACK_SESSION_HOOK === undefined) {
    delete env.PSTACK_SESSION_HOOK;
  }

  const res = spawnSync(process.execPath, [SESSION_HOOK], {
    cwd: processCwd,
    env,
    input: JSON.stringify(payloadObj),
    encoding: "utf8",
  });
  assert.equal(res.status, 0, `session-start exited ${res.status}: ${res.stderr}`);
  return JSON.parse(res.stdout);
}

function runSessionHook(cwd, envOverrides = {}) {
  return runSessionHookPayload(
    cwd,
    {
      conversationId: "test-conv",
      workspacePaths: [cwd],
      hookEventName: "SessionStart",
      cwd,
    },
    envOverrides
  );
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

test("hooks/session-start.mjs emits {} on workspace-less sessions and child subagents", (t) => {
  const repo = makeTempDir(t, "pstack-hook-bounds-");
  const xdg = makeTempDir(t, "pstack-xdg-");
  initGitRepo(repo, "https://github.com/example/demo.git");
  writeFileSync(join(repo, "decisions.tsv"), "ts\tphase\n");

  const workspaceLess = runSessionHookPayload(
    repo,
    { hookEventName: "SessionStart", cwd: "", workspacePaths: [] },
    { XDG_CONFIG_HOME: xdg, HOME: xdg }
  );
  assert.deepEqual(workspaceLess, {});

  const childSubagent = runSessionHookPayload(
    repo,
    {
      hookEventName: "SessionStart",
      conversationId: "child-conv-2",
      rootConversationId: "root-conv-1",
      cwd: repo,
      workspacePaths: [repo],
    },
    { XDG_CONFIG_HOME: xdg, HOME: xdg }
  );
  assert.deepEqual(childSubagent, {});

  const rootSession = runSessionHookPayload(
    repo,
    {
      hookEventName: "SessionStart",
      conversationId: "root-conv-1",
      rootConversationId: "root-conv-1",
      cwd: repo,
      workspacePaths: [repo],
    },
    { XDG_CONFIG_HOME: xdg, HOME: xdg }
  );
  assert.ok(Array.isArray(rootSession.injectSteps) && rootSession.injectSteps.length === 1);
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

test("configure-models.mjs enforces live 20-model swarmPanels, merge-patch preservation, read-only --show, CRLF frontmatter, and silent legacy migration", (t) => {
  const tmpRoot = makeTempDir(t, "pstack-models-v2-");
  const expectedPanelKeys = [
    "arena runners",
    "arena cross-judge pool",
    "interrogate reviewers",
    "trail and code review",
    "swarm workers",
  ];

  for (const budget of ["large", "medium", "small"]) {
    const cfgPath = join(tmpRoot, `budget-${budget}.json`);
    execFileSync(process.execPath, [CONFIGURE_MODELS, "--config", cfgPath, "--budget", budget], {
      encoding: "utf8",
    });
    const parsed = JSON.parse(readFileSync(cfgPath, "utf8"));
    for (const key of expectedPanelKeys) {
      assert.ok(
        Array.isArray(parsed.swarmPanels[key]) && parsed.swarmPanels[key].length > 0,
        `missing swarmPanels["${key}"] on budget=${budget}`
      );
      for (const slug of parsed.swarmPanels[key]) {
        assert.ok(
          LIVE_20_SWARM_MODELS.has(slug),
          `invalid swarm model slug '${slug}' in ${budget} swarmPanels["${key}"]`
        );
      }
    }
  }

  const missingShowPath = join(tmpRoot, "missing-show.json");
  const missingShowOut = JSON.parse(
    execFileSync(process.execPath, [CONFIGURE_MODELS, "--config", missingShowPath, "--show"], {
      encoding: "utf8",
    })
  );
  assert.equal(existsSync(missingShowPath), false);
  assert.equal(missingShowOut.configured, false);
  assert.equal(missingShowOut.updatedAt, null);

  const mergeCfgPath = join(tmpRoot, "merge-preserve.json");
  const pinnedTimestamp = "2026-02-03T04:05:06.000Z";
  writeFileSync(
    mergeCfgPath,
    `${JSON.stringify(
      {
        budget: "large",
        sessionHook: false,
        customPreference: "keep",
        updatedAt: pinnedTimestamp,
      },
      null,
      2
    )}\n`
  );
  const rawBeforeShow = readFileSync(mergeCfgPath, "utf8");
  const existingShowOut = JSON.parse(
    execFileSync(process.execPath, [CONFIGURE_MODELS, "--config", mergeCfgPath, "--show"], {
      encoding: "utf8",
    })
  );
  assert.equal(readFileSync(mergeCfgPath, "utf8"), rawBeforeShow);
  assert.equal(existingShowOut.configured, true);
  assert.equal(existingShowOut.updatedAt, pinnedTimestamp);
  assert.equal(existingShowOut.sessionHook, false);

  execFileSync(
    process.execPath,
    [CONFIGURE_MODELS, "--config", mergeCfgPath, "--budget", "medium"],
    { encoding: "utf8" }
  );
  const mergedAfterBudget = JSON.parse(readFileSync(mergeCfgPath, "utf8"));
  assert.equal(mergedAfterBudget.budget, "medium");
  assert.equal(mergedAfterBudget.sessionHook, false);
  assert.equal(mergedAfterBudget.customPreference, "keep");
  assert.notEqual(mergedAfterBudget.updatedAt, pinnedTimestamp);
  assert.ok(mergedAfterBudget.swarmPanels["trail and code review"].includes("claude-sonnet-5-5-high"));

  const legacyCfgPath = join(tmpRoot, "legacy-coarse.json");
  writeFileSync(
    legacyCfgPath,
    JSON.stringify({
      budget: "large",
      swarmPanels: {
        "arena runners": ["pro", "flash"],
        "swarm workers": "flash_lite",
      },
    })
  );
  const legacyRes = spawnSync(
    process.execPath,
    [CONFIGURE_MODELS, "--config", legacyCfgPath, "--show"],
    { encoding: "utf8" }
  );
  assert.equal(legacyRes.status, 0);
  assert.equal(legacyRes.stderr, "");
  const migrated = JSON.parse(legacyRes.stdout);
  for (const key of ["arena runners", "swarm workers", "trail and code review"]) {
    assert.ok(Array.isArray(migrated.swarmPanels[key]) && migrated.swarmPanels[key].length > 0);
    for (const slug of migrated.swarmPanels[key]) {
      assert.ok(LIVE_20_SWARM_MODELS.has(slug), `expected live slug after migration, got ${slug}`);
    }
  }

  const crlfPlugin = join(tmpRoot, "crlf-plugin");
  mkdirSync(join(crlfPlugin, "scripts"), { recursive: true });
  mkdirSync(join(crlfPlugin, "agents"), { recursive: true });
  cpSync(CONFIGURE_MODELS, join(crlfPlugin, "scripts/configure-models.mjs"));
  const crlfAgentFile = join(crlfPlugin, "agents/poteto-agent.md");
  writeFileSync(
    crlfAgentFile,
    "---\r\nname: poteto-agent\r\ndescription: CRLF agent\r\nmodel: inherit\r\n---\r\n\r\n# Body line\r\n"
  );
  execFileSync(
    process.execPath,
    [
      join(crlfPlugin, "scripts/configure-models.mjs"),
      "--config",
      join(tmpRoot, "crlf-cfg.json"),
      "--budget",
      "small",
      "--apply",
    ],
    { encoding: "utf8" }
  );
  const updatedCrlf = readFileSync(crlfAgentFile, "utf8");
  assert.ok(updatedCrlf.includes("model: flash\r\n---\r\n\r\n# Body line\r\n"));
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

test("remote-dispatch.sh doctor escapes JSON fields and kickoff emits stderr note in non-vendored repo", (t) => {
  const tmpRoot = makeTempDir(t, "pstack-remote-doc-");
  const binDir = join(tmpRoot, "bin");
  mkdirSync(binDir, { recursive: true });
  const stubAgy = join(binDir, "agy");

  writeFileSync(
    stubAgy,
    [
      "#!/usr/bin/env bash",
      'if [ "${1:-}" = "--version" ]; then',
      '  printf \'agy 1.5.32 "build\\\\42"\\tbeta\\n\'',
      "  exit 0",
      "fi",
      'if [ "${1:-}" = "login" ] && [ "${2:-}" = "--status" ]; then',
      '  if [ "${STUB_AUTH_FAIL:-0}" = "1" ]; then',
      '    printf \'Not authenticated: run "agy login"\\\\now\\n\' >&2',
      "    exit 1",
      "  fi",
      '  printf \'Authenticated as "user@example.com"\\t(team\\\\eng)\\nextra line\\n\'',
      "  exit 0",
      "fi",
      "exit 0",
      "",
    ].join("\n")
  );
  chmodSync(stubAgy, 0o755);

  const authOkOut = execFileSync(REMOTE_DISPATCH, ["doctor"], {
    env: { ...process.env, PATH: `${binDir}${delimiter}${process.env.PATH}` },
    encoding: "utf8",
  });
  const authOkJson = JSON.parse(authOkOut);
  assert.equal(authOkJson.agyInstalled, true);
  assert.equal(authOkJson.authenticated, true);
  assert.match(authOkJson.agyVersion, /1\.5\.32 "build\\42"/);
  assert.match(authOkJson.authStatus, /Authenticated as "user@example\.com"/);

  const authFailOut = execFileSync(REMOTE_DISPATCH, ["doctor"], {
    env: {
      ...process.env,
      PATH: `${binDir}${delimiter}${process.env.PATH}`,
      STUB_AUTH_FAIL: "1",
    },
    encoding: "utf8",
  });
  const authFailJson = JSON.parse(authFailOut);
  assert.equal(authFailJson.agyInstalled, true);
  assert.equal(authFailJson.authenticated, false);
  assert.match(authFailJson.authStatus, /Not authenticated: run "agy login"\\now/);

  const nonVendoredRepo = join(tmpRoot, "plain-repo");
  mkdirSync(nonVendoredRepo, { recursive: true });
  initGitRepo(nonVendoredRepo, "https://github.com/example/plain.git");

  const kickoffImplicit = spawnSync(
    REMOTE_DISPATCH,
    ["kickoff", "--branch", "main", "--goal", "Audit remote kickoff"],
    { cwd: nonVendoredRepo, encoding: "utf8" }
  );
  assert.equal(kickoffImplicit.status, 0);
  assert.match(kickoffImplicit.stderr, /is not vendored in/);
  assert.equal(
    kickoffImplicit.stdout.split(/\r?\n/)[0],
    "Read .agents/plugins/pstack/skills/poteto-mode/worker.md before anything else."
  );

  const kickoffExplicit = spawnSync(
    REMOTE_DISPATCH,
    [
      "kickoff",
      "--branch",
      "main",
      "--goal",
      "Audit remote kickoff",
      "--worker-path",
      "/home/antigravity/worker.md",
    ],
    { cwd: nonVendoredRepo, encoding: "utf8" }
  );
  assert.equal(kickoffExplicit.status, 0);
  assert.equal(kickoffExplicit.stderr, "");
});

test("worktree-audit.sh enforces dual-forge isolation and workspace-scoped Antigravity brain transcript detection", (t) => {
  const rawRoot = makeTempDir(t, "pstack-wt-audit-");
  const tmpRoot = realpathSync(rawRoot);
  const tmpHome = join(tmpRoot, "home");
  const binDir = join(tmpRoot, "bin");
  const logDir = join(tmpRoot, "logs");
  const mainRepo = join(tmpRoot, "main-repo");
  const wtOne = join(tmpRoot, "wt-one");
  const wtTwo = join(tmpRoot, "wt-two");
  mkdirSync(tmpHome, { recursive: true });
  mkdirSync(binDir, { recursive: true });
  mkdirSync(logDir, { recursive: true });
  mkdirSync(mainRepo, { recursive: true });

  initGitRepo(mainRepo, "https://github.com/example/wt-demo.git");
  execFileSync("git", ["-C", mainRepo, "checkout", "-q", "-b", "main"], { stdio: "ignore" });
  writeFileSync(join(mainRepo, "README.md"), "# Demo\n");
  execFileSync("git", ["-C", mainRepo, "add", "README.md"], { stdio: "ignore" });
  execFileSync(
    "git",
    [
      "-C",
      mainRepo,
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "commit",
      "-q",
      "--no-gpg-sign",
      "-m",
      "init",
    ],
    { stdio: "ignore" }
  );
  execFileSync("git", ["-C", mainRepo, "worktree", "add", "-q", "-b", "feat-one", wtOne, "main"], {
    stdio: "ignore",
  });
  execFileSync("git", ["-C", mainRepo, "worktree", "add", "-q", "-b", "feat-two", wtTwo, "main"], {
    stdio: "ignore",
  });

  const stubOrigin = join(binDir, "origin");
  writeFileSync(
    stubOrigin,
    [
      "#!/usr/bin/env bash",
      'printf "%s\\n" "$*" >> "$STUB_LOG_DIR/origin.called"',
      "has_mine=0",
      'for arg in "$@"; do',
      '  if [ "$arg" = "--author" ]; then',
      '    echo "Unknown argument: author" >&2',
      "    exit 1",
      "  fi",
      '  if [ "$arg" = "--mine" ]; then',
      "    has_mine=1",
      "  fi",
      "done",
      'if [ "$has_mine" -ne 1 ]; then',
      '  echo "Missing expected --mine flag" >&2',
      "  exit 1",
      "fi",
      'printf \'[{"number":88,"status":"open","headRef":"feat-one"}]\'',
      "",
    ].join("\n")
  );
  chmodSync(stubOrigin, 0o755);

  const stubGh = join(binDir, "gh");
  writeFileSync(
    stubGh,
    [
      "#!/usr/bin/env bash",
      'printf "%s\\n" "$*" >> "$STUB_LOG_DIR/gh.called"',
      'if [ -n "${STUB_GH_JSON:-}" ]; then',
      '  printf "%s\\n" "$STUB_GH_JSON"',
      "else",
      '  printf \'%s\\n\' \'[{"number":44,"state":"OPEN","headRefName":"feat-one"}]\'',
      "fi",
      "",
    ].join("\n")
  );
  chmodSync(stubGh, 0o755);

  const baseEnv = {
    ...process.env,
    HOME: tmpHome,
    STUB_LOG_DIR: logDir,
    PATH: `${binDir}${delimiter}${process.env.PATH}`,
  };

  const ghAuditOut = execFileSync(WORKTREE_AUDIT, ["-b", "main", mainRepo], {
    env: baseEnv,
    encoding: "utf8",
  });
  assert.equal(existsSync(join(logDir, "origin.called")), false, "github.com remote must never invoke origin");
  assert.equal(existsSync(join(logDir, "gh.called")), true, "github.com remote must invoke gh pr list");
  assert.match(readFileSync(join(logDir, "gh.called"), "utf8"), /--author @me/);
  assert.match(ghAuditOut, /#44\/open/);

  rmSync(join(logDir, "gh.called"), { force: true });
  execFileSync(
    "git",
    ["-C", mainRepo, "remote", "set-url", "origin", "https://origin.cursor.com/example/wt-demo.git"],
    { stdio: "ignore" }
  );
  const originAuditOut = execFileSync(WORKTREE_AUDIT, ["-b", "main", mainRepo], {
    env: baseEnv,
    encoding: "utf8",
  });
  assert.equal(existsSync(join(logDir, "origin.called")), true, "origin.cursor.com remote must invoke origin pr list");
  assert.equal(existsSync(join(logDir, "gh.called")), false, "origin.cursor.com remote must not invoke gh pr list");
  const originArgs = readFileSync(join(logDir, "origin.called"), "utf8");
  assert.match(originArgs, /--mine/, "origin pr list must pass --mine");
  assert.doesNotMatch(originArgs, /--author/, "origin pr list must not pass --author");
  assert.match(originAuditOut, /#88\/open/);

  execFileSync(
    "git",
    ["-C", mainRepo, "remote", "set-url", "origin", "https://github.com/example/wt-demo.git"],
    { stdio: "ignore" }
  );

  const matchLogDir = join(tmpHome, ".gemini/antigravity/brain/conv-matching/.system_generated/logs");
  const unrelatedLogDir = join(tmpHome, ".gemini/antigravity/brain/conv-unrelated/.system_generated/logs");
  mkdirSync(matchLogDir, { recursive: true });
  mkdirSync(unrelatedLogDir, { recursive: true });

  const matchTranscript = join(matchLogDir, "transcript.jsonl");
  writeFileSync(matchTranscript, `${JSON.stringify({ path: `${wtOne}/README.md` })}\n`);
  const recentDate = new Date(Date.now() - 3600 * 1000);
  utimesSync(matchTranscript, recentDate, recentDate);

  const unrelatedTranscript = join(unrelatedLogDir, "transcript.jsonl");
  writeFileSync(
    unrelatedTranscript,
    [
      JSON.stringify({ path: "/tmp/completely-unrelated-workspace/app.js" }),
      JSON.stringify({ path: `${wtTwo}-other-project/app.js` }),
    ].join("\n") + "\n"
  );
  utimesSync(unrelatedTranscript, recentDate, recentDate);

  const transcriptAuditOut = execFileSync(WORKTREE_AUDIT, ["-b", "main", mainRepo], {
    env: { ...baseEnv, STUB_GH_JSON: "[]" },
    encoding: "utf8",
  });

  const rows = transcriptAuditOut
    .trim()
    .split(/\r?\n/)
    .filter((line) => !line.startsWith("#") && !line.startsWith("SIZE\t"))
    .map((line) => line.split("\t"));

  const wtOneRow = rows.find((cols) => cols[8] === wtOne);
  const wtTwoRow = rows.find((cols) => cols[8] === wtTwo);
  assert.ok(wtOneRow, "missing audit row for wt-one");
  assert.ok(wtTwoRow, "missing audit row for wt-two");
  assert.match(wtOneRow[6], /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(wtOneRow[7], "verify-recent-chat");
  assert.equal(wtTwoRow[6], "-");
  assert.notEqual(wtTwoRow[7], "verify-recent-chat");

  const noRgBinDir = join(tmpRoot, "bin-no-rg");
  mkdirSync(noRgBinDir, { recursive: true });
  symlinkSync(stubGh, join(noRgBinDir, "gh"));
  symlinkSync(stubOrigin, join(noRgBinDir, "origin"));

  const searchDirs = [
    ...(process.env.PATH ?? "").split(delimiter).filter(Boolean),
    "/usr/bin",
    "/bin",
    "/usr/local/bin",
    "/opt/homebrew/bin",
  ];
  const coreTools = [
    "awk",
    "bash",
    "cat",
    "date",
    "du",
    "env",
    "find",
    "git",
    "grep",
    "head",
    "jq",
    "mktemp",
    "printf",
    "rm",
    "sed",
    "sh",
    "sort",
    "stat",
    "tr",
    "xargs",
  ];
  for (const tool of coreTools) {
    const foundDir = searchDirs.find((dir) => existsSync(join(dir, tool)));
    if (foundDir) {
      symlinkSync(join(foundDir, tool), join(noRgBinDir, tool));
    }
  }
  assert.equal(existsSync(join(noRgBinDir, "rg")), false);

  const parseAuditRows = (output) =>
    output
      .trim()
      .split(/\r?\n/)
      .filter((line) => !line.startsWith("#") && !line.startsWith("SIZE\t"))
      .map((line) => line.split("\t"));

  const noRgAuditOut = execFileSync(WORKTREE_AUDIT, ["-b", "main", mainRepo], {
    env: { ...baseEnv, PATH: noRgBinDir, STUB_GH_JSON: "[]" },
    encoding: "utf8",
  });
  const noRgRows = parseAuditRows(noRgAuditOut);
  const noRgWtOne = noRgRows.find((cols) => cols[8] === wtOne);
  const noRgWtTwo = noRgRows.find((cols) => cols[8] === wtTwo);
  assert.ok(noRgWtOne, "missing no-rg audit row for wt-one");
  assert.ok(noRgWtTwo, "missing no-rg audit row for wt-two");
  assert.match(noRgWtOne[6], /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(noRgWtOne[7], "verify-recent-chat");
  assert.equal(noRgWtTwo[6], "-");
  assert.notEqual(noRgWtTwo[7], "verify-recent-chat");

  const unavailableRgDir = join(tmpRoot, "bin-unavailable-rg");
  mkdirSync(unavailableRgDir, { recursive: true });
  const unavailableRg = join(unavailableRgDir, "rg");
  writeFileSync(
    unavailableRg,
    [
      "#!/usr/bin/env bash",
      'if [ "${1:-}" != "--version" ]; then',
      '  printf "%s\\n" "$*" >> "$STUB_LOG_DIR/rg.search_called"',
      "fi",
      "exit 127",
      "",
    ].join("\n")
  );
  chmodSync(unavailableRg, 0o755);

  const cursorSlug = mainRepo.replace(/^\//, "").replaceAll("/", "-");
  const cursorTranscriptsDir = join(tmpHome, ".cursor/projects", cursorSlug, "agent-transcripts");
  mkdirSync(cursorTranscriptsDir, { recursive: true });
  const cursorTranscript = join(cursorTranscriptsDir, "cursor-chat.jsonl");
  writeFileSync(cursorTranscript, `${JSON.stringify({ cwd: `${wtOne}/src` })}\n`);
  utimesSync(cursorTranscript, recentDate, recentDate);

  const fallbackAuditOut = execFileSync(WORKTREE_AUDIT, ["-b", "main", mainRepo], {
    env: {
      ...baseEnv,
      PATH: `${unavailableRgDir}${delimiter}${noRgBinDir}`,
      STUB_GH_JSON: "[]",
    },
    encoding: "utf8",
  });
  assert.equal(existsSync(join(logDir, "rg.search_called")), false, "grep fallback must never call rg -l");
  const fallbackRows = parseAuditRows(fallbackAuditOut);
  const fallbackWtOne = fallbackRows.find((cols) => cols[8] === wtOne);
  const fallbackWtTwo = fallbackRows.find((cols) => cols[8] === wtTwo);
  assert.ok(fallbackWtOne, "missing fallback audit row for wt-one");
  assert.ok(fallbackWtTwo, "missing fallback audit row for wt-two");
  assert.match(fallbackWtOne[6], /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(fallbackWtOne[7], "verify-recent-chat");
  assert.equal(fallbackWtTwo[6], "-");
  assert.notEqual(fallbackWtTwo[7], "verify-recent-chat");
});

test("install-plugin.sh handles --global --symlink, --repo, --no-custom-agents, and invalid flag combinations", (t) => {
  const helpOut = execFileSync(INSTALL_PLUGIN, ["--help"], { encoding: "utf8" });
  assert.match(helpOut, /agy plugin install \.\/pstack-antigravity/);
  assert.match(helpOut, /built-in-only/i);
  assert.doesNotMatch(helpOut, /#1890|quota-saver|\b1x\b/i);

  const tmpHomeSymlink = makeTempDir(t, "pstack-home-sym-");
  const symOut = execFileSync(INSTALL_PLUGIN, ["--global", "--symlink"], {
    env: { ...process.env, HOME: tmpHomeSymlink },
    encoding: "utf8",
  });
  assert.match(symOut, /agy plugin install \.\/pstack-antigravity/);
  const symDest = join(tmpHomeSymlink, ".gemini/config/plugins/pstack");
  assert.equal(lstatSync(symDest).isSymbolicLink(), true);
  assert.equal(realpathSync(symDest), realpathSync(PLUGIN_ROOT));

  const tmpRepo = makeTempDir(t, "pstack-repo-inst-");
  execFileSync(INSTALL_PLUGIN, ["--repo", tmpRepo], { encoding: "utf8" });
  const repoDest = join(tmpRepo, ".agents/plugins/pstack");
  assert.equal(lstatSync(repoDest).isDirectory(), true);
  assert.equal(existsSync(join(repoDest, "plugin.json")), true);
  assert.equal(existsSync(join(repoDest, "agents/poteto-agent.md")), true);

  const tmpHomeBuiltIn = makeTempDir(t, "pstack-home-builtin-");
  const builtInOut = execFileSync(INSTALL_PLUGIN, ["--global", "--no-custom-agents"], {
    env: { ...process.env, HOME: tmpHomeBuiltIn },
    encoding: "utf8",
  });
  assert.match(builtInOut, /built-in-only mode/i);
  assert.doesNotMatch(builtInOut, /#1890|quota-saver|\b1x\b/i);
  const builtInDest = join(tmpHomeBuiltIn, ".gemini/config/plugins/pstack");
  assert.equal(existsSync(join(builtInDest, "plugin.json")), true);
  assert.equal(existsSync(join(builtInDest, "agents")), false);
  assert.equal(
    existsSync(join(builtInDest, "skills/no-comments/references/comment-sicko.md")),
    true
  );
  assert.equal(
    existsSync(join(builtInDest, "skills/thermos/references/thermo-nuclear-review-subagent.md")),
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
  const teamKitDir = join(tmpRoot, "upstream-team-kit");
  const thermosDir = join(tmpRoot, "upstream-thermos");
  const outDir = join(tmpRoot, "out-plugin");

  mkdirSync(join(srcDir, "skills/show-me-your-work"), { recursive: true });
  mkdirSync(join(srcDir, "skills/no-prose"), { recursive: true });
  mkdirSync(join(srcDir, "skills/recall"), { recursive: true });
  mkdirSync(join(srcDir, "skills/reflect"), { recursive: true });
  mkdirSync(join(srcDir, "skills/automate-me"), { recursive: true });
  mkdirSync(join(srcDir, "skills/no-comments"), { recursive: true });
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
    join(srcDir, "skills/recall/SKILL.md"),
    [
      "---",
      "name: recall",
      'description: "Recall context"',
      "---",
      "",
      "Transcripts live at `~/.cursor/projects/<slug>/agent-transcripts/<uuid>/<uuid>.jsonl`, with one JSON object per line.",
      "",
      "Take the PRs, branches, and tickets that the mining and the sweep surfaced and check them with `git` and `gh`.",
      "",
    ].join("\n")
  );

  writeFileSync(
    join(srcDir, "skills/reflect/SKILL.md"),
    [
      "---",
      "name: reflect",
      'description: "Reflect on skill"',
      "---",
      "",
      "Never edit a skill under `plugins/cache/`. Before approval, show its destination, `.cursor/skills/<skill>/` or `~/.cursor/skills/<skill>/`. After approval, copy the skill folder there and edit the copy. Never open a PR or push.",
      "",
    ].join("\n")
  );

  writeFileSync(
    join(srcDir, "skills/automate-me/SKILL.md"),
    [
      "---",
      "name: automate-me",
      'description: "Automate personal style"',
      "---",
      "",
      "This skill orchestrates three others: an inline mining pass (see step 1), Cursor's built-in `create-skill` (authoring), and the **unslop** skill (prose discipline).",
      "",
      'Look recursively for `.cursor/skills/**/*-mode/SKILL.md` and `~/.cursor/skills/*-mode/SKILL.md` matching the user\'s handle. Mode skills can live in a personal category directory (`.cursor/skills/<handle>/`), not only at the top level. If one exists, confirm intent with `AskQuestion` (unless they already said "update my skill" or similar):',
      "",
      "The system prompt names the workspace's `agent-transcripts/` directory. Use only that path.",
      "",
      "Mining misses intent that hasn't come up yet. Use the `AskQuestion` tool (structured multi-choice) rather than asking the user to type from scratch.",
      "",
      "Use Cursor's built-in `create-skill` skill to author the skill. Placement:",
      "",
      "- Path: preserve an existing mode skill's category. For a new mode, use `.cursor/skills/<handle>/<handle>-mode/SKILL.md` when the repo has an established personal category for that handle. Otherwise default to `.cursor/skills/<handle>-mode/SKILL.md` in the project (or `~/.cursor/skills/<handle>-mode/` if the user prefers a personal skill).",
      "- Handle: the user's first name or chosen identifier.",
      '- Frontmatter `description`: trigger on their name + `/<handle>-mode` + "work in their style", not on generic keywords like "write code" or "review PR".',
      "- Frontmatter formatting: follow `create-skill`'s YAML rules. Keep `description` as one YAML scalar. Quote it or use `description: >-` with indented continuation lines when punctuation or wrapping requires it.",
      "- Frontmatter `disable-model-invocation: true` by default. Opt out only if the user explicitly wants their mode to apply on every turn.",
      "",
      "### 5. Iterate on prose",
      "",
      "Apply the **unslop** skill and `create-skill`'s writing guidelines to every line.",
      "",
      "- User wants a task-specific skill (not working conventions): `create-skill` alone, no mining required.",
      "",
    ].join("\n")
  );

  writeFileSync(
    join(srcDir, "skills/no-comments/SKILL.md"),
    [
      "---",
      "name: no-comments",
      'description: "Spawn Comment Sicko"',
      "---",
      "",
      '1. Spawn `Task` with `subagent_type: "comment-sicko"`. Pass the scope. Pick each subagent\'s reasoning level for the job, per the Subagents section of the **poteto-mode** skill. Do not restate its rules.',
      "2. If a kill is ambiguous, do not restore. If a keep is refuted or still ambiguous, delete it. Revert and rerun one rejected report with the failure named. Reject a second, report it open, and fail `/no-comments`.",
      "5. Leave keeps about things we cannot change.",
      "6. Report the deletion count, restored comments, reruns, architect sketch, fixes, encoding offers, encodings, unenforced constraints, and other open work.",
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

  for (const tkSkill of [
    "fix-ci",
    "fix-merge-conflicts",
    "get-pr-comments",
    "make-pr-easy-to-review",
    "what-did-i-get-done",
  ]) {
    mkdirSync(join(teamKitDir, "skills", tkSkill), { recursive: true });
    writeFileSync(
      join(teamKitDir, "skills", tkSkill, "SKILL.md"),
      `---\nname: ${tkSkill}\ndescription: ${tkSkill}\n---\n`
    );
  }
  writeFileSync(
    join(teamKitDir, "skills/fix-ci/SKILL.md"),
    [
      "---",
      "name: fix-ci",
      "description: Fix CI",
      "---",
      "",
      "1. Resolve the active PR and inspect `gh pr checks --json name,bucket,state,workflow,link`.",
      "- Keep `gh pr checks` as the source of truth for overall PR CI state.",
      "",
    ].join("\n")
  );
  writeFileSync(
    join(teamKitDir, "skills/make-pr-easy-to-review/SKILL.md"),
    [
      "---",
      "name: make-pr-easy-to-review",
      "description: Tidy PR",
      "---",
      "",
      "1. Resolve the target PR from the user-provided URL or current branch.",
      "Only rewrite history when the user asks for it or agrees to the plan. Before rewriting:",
      "",
    ].join("\n")
  );

  for (const thSkill of ["thermos", "thermo-nuclear-review", "thermo-nuclear-code-quality-review"]) {
    mkdirSync(join(thermosDir, "skills", thSkill), { recursive: true });
    writeFileSync(
      join(thermosDir, "skills", thSkill, "SKILL.md"),
      `---\nname: ${thSkill}\ndescription: ${thSkill}\n---\n`
    );
  }
  mkdirSync(join(thermosDir, "agents"), { recursive: true });
  writeFileSync(
    join(thermosDir, "skills/thermo-nuclear-review/SKILL.md"),
    [
      "---",
      "name: thermo-nuclear-review",
      "description: Deep review",
      "---",
      "",
      "IF you have medium-to-high priority / risk findings, and there is a PR for this branch, then check the PR/MR discussion using gh/glab cli to see if there are comments from BugBot or others present.",
      "",
    ].join("\n")
  );
  writeFileSync(
    join(thermosDir, "agents/thermo-nuclear-review-subagent.md"),
    [
      "# Subagent",
      "",
      "3. After the audit, **if** there is a PR for this branch **and** you have medium-or-higher findings: use `gh` or `glab` to read PR/MR discussion. Incorporate BugBot or human threads — validate, dedupe, and attribute sourced items in your report.",
      "",
    ].join("\n")
  );

  const syncArgs = [
    SYNC_SCRIPT,
    "--source",
    srcDir,
    "--team-kit",
    teamKitDir,
    "--thermos",
    thermosDir,
    "--out",
    outDir,
  ];
  execFileSync(process.execPath, syncArgs, { encoding: "utf8" });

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
  assert.ok(syncedEval.includes("handle.conversation_id"));

  const syncedPickup = readFileSync(join(outDir, "skills/poteto-mode/playbooks/session-pickup.md"), "utf8");
  assert.ok(syncedPickup.includes(".system_generated/logs/transcript.jsonl"));
  assert.ok(syncedPickup.includes("~/.gemini/antigravity-cli/brain/<id>/.system_generated/logs/transcript.jsonl"));

  const syncedRecall = readFileSync(join(outDir, "skills/recall/SKILL.md"), "utf8");
  assert.ok(syncedRecall.includes("never read unrelated workspace chats"));
  assert.ok(syncedRecall.includes("origin.cursor.com"));
  assert.ok(syncedRecall.includes("origin pr"));

  const syncedReflect = readFileSync(join(outDir, "skills/reflect/SKILL.md"), "utf8");
  assert.ok(syncedReflect.includes(".agents/skills/<skill>/"));
  assert.ok(syncedReflect.includes("~/.gemini/config/plugins/"));

  const syncedAutomateMe = readFileSync(join(outDir, "skills/automate-me/SKILL.md"), "utf8");
  assert.ok(syncedAutomateMe.includes(".agents/skills/<handle>-mode/SKILL.md"));
  assert.ok(syncedAutomateMe.includes("ask_question"));
  assert.ok(syncedAutomateMe.includes("verifying the active repository path first"));

  const syncedNoComments = readFileSync(join(outDir, "skills/no-comments/SKILL.md"), "utf8");
  assert.ok(
    syncedNoComments.includes(
      "in `--no-custom-agents` built-in-only mode, spawn a `self` subagent pointed at `references/comment-sicko.md`"
    )
  );
  assert.ok(syncedNoComments.includes("mark it `REVIEW`"));

  const syncedFixCi = readFileSync(join(outDir, "skills/fix-ci/SKILL.md"), "utf8");
  assert.ok(syncedFixCi.includes("origin pr view <PR> --checks"));
  assert.ok(syncedFixCi.includes("`origin pr checks`"));

  const syncedMakePrEasy = readFileSync(join(outDir, "skills/make-pr-easy-to-review/SKILL.md"), "utf8");
  assert.ok(syncedMakePrEasy.includes("`origin pr` (`origin.cursor.com`)"));
  assert.ok(syncedMakePrEasy.includes("origin pr view <PR> --checks"));

  const syncedThermoReview = readFileSync(join(outDir, "skills/thermo-nuclear-review/SKILL.md"), "utf8");
  assert.ok(syncedThermoReview.includes("origin.cursor.com"));
  assert.ok(syncedThermoReview.includes("origin pr view <PR> --checks"));

  const syncedThermoSubagent = readFileSync(
    join(outDir, "skills/thermos/references/thermo-nuclear-review-subagent.md"),
    "utf8"
  );
  assert.ok(syncedThermoSubagent.includes("origin.cursor.com"));
  assert.ok(syncedThermoSubagent.includes("origin pr view <PR> --checks"));

  const pass1Snap = snapshotTree(outDir);
  execFileSync(process.execPath, syncArgs, { encoding: "utf8" });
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
  assert.match(baseline.stdout, /catalog tokens/);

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

test("validate-plugin.mjs enforces 1.5.32 manifest schema, multiline >1024 descriptions, custom-agent tools safety, bundle hygiene, and doc-lint gates", (t) => {
  const tmpRoot = makeTempDir(t, "pstack-validate-v2-");
  const tmpPlugin = join(tmpRoot, "plugin");
  cpSync(PLUGIN_ROOT, tmpPlugin, { recursive: true });

  const runValidate = () =>
    spawnSync(process.execPath, [VALIDATE_SCRIPT, "--plugin-root", tmpPlugin], {
      encoding: "utf8",
    });

  const manifestPath = join(tmpPlugin, "plugin.json");
  const origManifest = readFileSync(manifestPath, "utf8");

  const badNameManifest = JSON.parse(origManifest);
  badNameManifest.name = "bad--name";
  writeFileSync(manifestPath, JSON.stringify(badNameManifest, null, 2));
  const badNameRes = runValidate();
  assert.notEqual(badNameRes.status, 0);
  assert.match(badNameRes.stderr, /strict lowercase kebab-case/);

  const badFieldManifest = JSON.parse(origManifest);
  badFieldManifest.source = "./src";
  badFieldManifest.$schema = "https://agent-plugins.org/schemas/plugin.json";
  writeFileSync(manifestPath, JSON.stringify(badFieldManifest, null, 2));
  const badFieldRes = runValidate();
  assert.notEqual(badFieldRes.status, 0);
  assert.match(badFieldRes.stderr, /deprecated\/unsupported top-level field: 'source'/);
  assert.match(badFieldRes.stderr, /must not target agent-plugins\.org/);
  writeFileSync(manifestPath, origManifest);

  const skillPath = join(tmpPlugin, "skills/deslop/SKILL.md");
  const origSkill = readFileSync(skillPath, "utf8");
  const chunk = "a".repeat(600);
  writeFileSync(
    skillPath,
    `---\nname: deslop\ndescription: >-\n  ${chunk}\n  ${chunk}\n---\n\n# Deslop\n`
  );
  const foldedTooLong = runValidate();
  assert.notEqual(foldedTooLong.status, 0);
  assert.match(foldedTooLong.stderr, /exceeds 1024-character Antigravity limit/);

  writeFileSync(
    skillPath,
    `---\nname: deslop\ndescription: |\n  ${chunk}\n  ${chunk}\n---\n\n# Deslop\n`
  );
  const literalTooLong = runValidate();
  assert.notEqual(literalTooLong.status, 0);
  assert.match(literalTooLong.stderr, /exceeds 1024-character Antigravity limit/);
  writeFileSync(skillPath, origSkill);

  const agentPath = join(tmpPlugin, "agents/poteto-agent.md");
  const origAgent = readFileSync(agentPath, "utf8");
  for (const forbiddenTool of ["swarm", "call_mcp_tool"]) {
    writeFileSync(
      agentPath,
      origAgent.replace("  - read_file\n", `  - read_file\n  - ${forbiddenTool}\n`)
    );
    const badToolRes = runValidate();
    assert.notEqual(badToolRes.status, 0);
    assert.match(badToolRes.stderr, new RegExp(`forbidden uninjected tool '${forbiddenTool}'`));
  }
  writeFileSync(agentPath, origAgent);

  const strayDotfile = join(tmpPlugin, "skills/.DS_Store");
  writeFileSync(strayDotfile, "junk");
  const dotfileRes = runValidate();
  assert.notEqual(dotfileRes.status, 0);
  assert.match(dotfileRes.stderr, /Forbidden dot-prefixed entry inside plugin bundle/);
  rmSync(strayDotfile, { force: true });

  const strayPycache = join(tmpPlugin, "scripts/__pycache__");
  mkdirSync(strayPycache, { recursive: true });
  writeFileSync(join(strayPycache, "mod.cpython-311.pyc"), "bytecode");
  const pycacheRes = runValidate();
  assert.notEqual(pycacheRes.status, 0);
  assert.match(pycacheRes.stderr, /Forbidden Python bytecode entry inside plugin bundle/);
  rmSync(strayPycache, { recursive: true, force: true });

  const pluginReadme = join(tmpPlugin, "README.md");
  const origReadme = readFileSync(pluginReadme, "utf8");

  writeFileSync(pluginReadme, `${origReadme}\nSee issue #1890 for details.\n`);
  const docLint1890 = runValidate();
  assert.notEqual(docLint1890.status, 0);
  assert.match(docLint1890.stderr, /Doc-lint violation.*#1890/);

  writeFileSync(pluginReadme, `${origReadme}\nCustom agents consume 4x standard Gemini quota.\n`);
  const docLint4x = runValidate();
  assert.notEqual(docLint4x.status, 0);
  assert.match(docLint4x.stderr, /Doc-lint violation.*4x custom-agent quota/);

  writeFileSync(pluginReadme, `${origReadme}\nRun \`export PATH="$HOME/.local/bin:$PATH"\` first.\n`);
  const docLintPath = runValidate();
  assert.notEqual(docLintPath.status, 0);
  assert.match(docLintPath.stderr, /Doc-lint violation.*export PATH=/);

  writeFileSync(pluginReadme, origReadme);
  const restored = runValidate();
  assert.equal(restored.status, 0, `restored validation failed: ${restored.stderr}`);
});
