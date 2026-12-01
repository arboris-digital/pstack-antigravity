import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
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
