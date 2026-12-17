# Commands, playbooks, and daily workflows in Antigravity

This chapter adapts [Lauren Tan's (`@poteto`)](https://x.com/poteto) [The Complete Guide to pstack Pt. 2](https://x.com/poteto/status/2097732320606507506) and her [upstream pstack guide](https://github.com/cursor/plugins/tree/main/pstack/docs/guide) (`02-poteto-mode` through `10-recipes-and-pitfalls`) as the command and workflow reference for `pstack-antigravity` `0.15.51-agy.2` (Antigravity CLI `1.5.32`, Desktop App `v2.41.2`, IDE `agy acp`, Hosted Remote Agents, and `google-antigravity` `0.1.24`).

## Choose the right command

Start with `/poteto-mode` when you want full playbook selection, subagent delegation, and verification gates. Invoke an individual skill directly when you want one specific check or phase.

### Start and frame work

| Command | When to use it | What it produces |
| --- | --- | --- |
| `/poteto-mode` | Default for any non-trivial engineering task | Matches one of 22 playbooks, delegates edits to fresh subagents, enforces `/deslop`, `/no-comments`, and live verification |
| `/in-your-own-words` | Before starting an ambiguous bug or feature | Plain restatement of your goal and problem without biasing hypotheses |
| `/reframe` | Starting an unfamiliar problem or seeking domain terms | 8 to 12 ranked expert terms with verified references, analogies from neighboring fields, missing concerns, and a rewritten problem statement |
| `/sharpen` | Before sending a high-stakes or complex prompt | A deeper prompt with concrete raw material, methods, and checks without running the task |
| `/poteto-help` | Looking up a command, playbook, or setup step | A short answer, one copy-pasteable prompt, and the source file link without starting work |

### Understand the codebase before touching it

| Command | When to use it | What it produces |
| --- | --- | --- |
| `/how` | Finding runtime mechanics or where new code belongs | Concrete file paths, call flows, and data shapes from current source |
| `/why` | Tracing why code or a constant has its current shape | Evidence from git history, PRs, tickets, and docs |
| `/recall` | Rebuilding context across recent sessions on a topic | Timeline merged from workspace-scoped Antigravity Desktop App, Antigravity CLI or ACP, and Cursor transcripts plus shared logs |
| `/teach` | Building a clear mental model of a subsystem or change | Runs `/how` and `/why` together and explains the result plainly |
| `/blast-radius` | Checking external breakage on a small diff | Callers outside the diff and the one check that proves the change is safe |

### Design and stress-test before committing

| Command | When to use it | What it produces |
| --- | --- | --- |
| `/technical-writing` | Writing a tutorial-first spec, README, RFC, PR body, or commit message | Diátaxis-structured, unslopped documentation that tests the caller API first |
| `/architect` | A change crosses a function or module boundary | Traces touched systems, sketches competing shapes, and picks one owner per piece of state |
| `/arena` | One attempt at a design or implementation could lock in the wrong shape | Spawns parallel candidates across distinct models, cross-judges on another model family, picks a base, and grafts the best ideas |
| `/interrogate` | Running adversarial multi-model review on a runnable diff or prototype | Drops style nits and keeps only bugs proven by a command or test run |
| `/poteto-mode` (`prototype` playbook) | Resolving an open layout, UX, or timing fork | Throwaway app in a scratch directory with two or three labeled variants behind one switcher plus screenshots |

Following the five-phase `/architect` and `/arena` sequence in [The Complete Guide to pstack Pt. 2](https://x.com/poteto/status/2097732320606507506), ground in the codebase first, fan out competing sketches in parallel, cross-judge them on another model family, implement the winning shape, and scrap the attempt if live proof shows the shape is wrong.

### Build, clean, verify, and ship

| Command | When to use it | What it produces |
| --- | --- | --- |
| `/tdd` | A bug or feature has a cheap local test path | Failing repro test committed before the fix |
| `/deslop` | Before committing any branch diff | Removes defensive bloat, redundant wrappers, swallowed errors, dead branches, and style drift |
| `/no-comments` | Before PR review | Spawns `comment-sicko` (or `self` pointed at `skills/no-comments/references/comment-sicko.md` under `--no-custom-agents`) to delete non-exempt comments directly via `edit_file` (upstream PR `#1517`), flag `MUST KILL` refactor targets and bad suppressions, and preserve unverifiable external constraints marked `REVIEW` |
| `/no-prose` | Auditing bloated `GEMINI.md`, `AGENTS.md`, `.agents/**`, or `.cursor/**` instructions | Inventories unstructured agent-facing markdown with byte counts, replaces enforceable rules with code, types, lints, tests, or `hooks.json` runtime checks, and prunes surviving prose via 3-arm blinded ablation |
| `/thermos` | Combined security, bug, and code-quality review on a branch | Runs both thermo-nuclear review passes in parallel via `skills/thermos/references/` and returns one deduplicated findings report |
| `/thermo-nuclear-review` | Deep branch audit for bugs, breakages, security holes, or feature-gate leaks | Prioritized, evidence-backed correctness, security, and devex findings scoped strictly to the diff |
| `/thermo-nuclear-code-quality-review` | Maintainability and abstraction review on a diff | Concrete restructuring proposals targeting giant files, tangled conditionals, and redundant layers without changing behavior |
| `/fix-ci` | Branch or PR checks are failing | Inspects failing checks and logs, applies the smallest fix one failure at a time, pushes, and repeats until green |
| `/fix-merge-conflicts` | A branch has unresolved git merge conflicts | Resolves conflicts non-interactively, regenerates lockfiles, validates build and tests, and stages resolved files |
| `/get-pr-comments` | Summarizing active PR feedback into an ordered action list | Fetches review and discussion comments, groups them by severity and actionability, and lists open questions |
| `/make-pr-easy-to-review` | A PR diff is noisy or hard for reviewers to navigate | Proposes commit cleanup before any history rewrite, tightens the PR description, and adds reviewer guidance without changing behavior |
| `/what-did-i-get-done` | Generating a status update for a date range | Summarizes authored non-merge commits over an exact date window into high-signal bullets |
| `/unslop` | Before sharing docs, RFCs, or long replies | Strips AI vocabulary, hedging, filler, and formatting tells |
| `/bro` | A technical explanation is too dense | Rewrites the last reply in plain everyday words |
| `/benchmark-checklist` | Before reporting or acting on a speed, latency, or eval number | Audits methodology, limits, and confounders against real measurements |
| `/origin-forge` | Opening, checking, restacking, or merging PRs | Reads `git remote get-url origin` and runs `gh` plus `watch-pr` (with fork-PR isolation and ANSI sanitization per `cursor/plugins#1194`) on `github.com` repos or `origin pr` and `origin stack` via `origin-cli.sh exec` on `origin.cursor.com` repos |
| `/show-me-your-work` | Long, multi-phase, or overnight runs | Append-only `decisions.tsv` trail audited against workspace-scoped session transcripts and cross-reviewed on a distinct model |
| `/ketchup` | Returning after an autonomous or parallel run | Plain summary with inline visuals and every decision waiting on you |
| `/ketchup-video` | Short visual catch-up after a long run | Subtitled slide video plus waiting decisions as text underneath |

### Scale out and automate in Antigravity

| Command | When to use it | What it produces |
| --- | --- | --- |
| `/swarm` | Splitting work into independent slices, checks, or a race (Desktop App, CLI, and Remote Agents `1.5.28+`) | Parallel workers in isolated `share` or `branch` workspaces with per-worker model pinning and one combined report (inspect active cloud or local workers with `/swarm board`) |
| `/remote-agent-dispatch` | Heavy builds, full UI runs, or laptop-closed queues | Standardized kickoff prompt and cloud launch on Hosted Remote Agents via `agy --remote-agent` |
| `/automate-goal` | Turning a messy manual process into an automated routine | Five-phase interview with `pstack-designer` yielding a goal-driven agent, skill, and `/automation`, `/schedule`, or `pstack-agy webhook` trigger |
| `/make-bot-ui` | Building a web page whose buttons trigger agent turns | Local dashboard backed by `pstack-agy webhook` over Tailscale with a server-side `0600` key |
| `/create-verification-skill` | A repository has no scripted way to drive the real app | Project-local `verify-<app>` CLI, `SKILL.md`, and feature map proven end to end |
| `/maintain-verification-skill` | Keeping an existing `verify-<app>` skill and feature map honest | Source wave plus one live pass over every feature, opening at most one PR of proven fixes |
| `/create-formal-verification-skill` | Checking a race condition or state invariant tests rarely hit | Project-local formal model and check workflow |
| `/maintain-formal-verification-skill` | Syncing a formal model after covered code changes | Reconciles model drift versus real product bugs |
| `/statechart` | Explaining user-visible states to product or design partners | TLA+-checked statechart showing the shortest path to each rule violation |
| `/figure-it-out` | Large or cross-cutting work that no single playbook fits | Custom rigorous execution plan with verification gates |
| `/reflect` | After a session reveals repeatable workflow lessons | Proposed edits to your skills for your approval |
| `/correct` | Agents keep making the same repo-specific mistake | Structural guardrail or rule edit so the mistake stops repeating |
| `/automate-me` | Turning your own working habits into a personal skill | Personal mode skill drafted from workspace-scoped session transcripts |

### Antigravity built-ins, native agents, and live model catalog

| Antigravity built-in | How it pairs with `pstack` |
| --- | --- |
| `/automation` | Persistent background schedules in Desktop App `v2.41.2` supporting **Same conversation** or **New conversation each run**. Use for unattended daily `/maintain-verification-skill` sweeps or Benny triage polling. |
| `/schedule` | In-session `schedule` tool timer (`DurationSeconds`) or recurring cron (`CronExpression`) with `TimerCondition` early wakeup. Fires only while the active chat session stays open. |
| `/projects` (`setup.sh`) | Persistent Remote Project VM bootstrap script (`1.5.25+`, stored at `/home/antigravity/env-setup.sh`), complementing committed `.agents/environment.json` files. |
| `/credentials` (`/creds`) | Masked Network secrets and Environment variables (`1.5.26+`) inside Hosted Remote Agents. |
| `/swarm` and `/swarm board` | Parallel worker dispatch and live status board on Desktop App, CLI, and Hosted Remote Agents (`1.5.28+`). Unavailable on IDE `agy acp` sessions, which fall back to `invoke_subagent`. |
| `/plan` | Quick single-PR outlines. Switch to `/poteto-mode` (`multi-phase-plan` playbook) for checkboxed unit, live, and perf gates across stacked PRs. |
| `/goal` | Checkable finish predicate for autonomous loops alongside `decisions.tsv`. |
| `/teamwork` | Coordinates parallel Antigravity agents during `/swarm` or multi-PR ownership queues. |
| `/boost` | Raises reasoning depth on a single hard debugging or architecture turn. |
| `/compact` | Run `/poteto-mode pause safely` before `/compact` so `.pstack/resume.md` and `decisions.tsv` record state off-context. |

The plugin defines five native Antigravity agents under `pstack-antigravity/agents/`:

| Agent | Default tier (`large`) | Invocation | Responsibility |
| --- | --- | --- | --- |
| `pstack-orchestrator` | `pro` | Main agent (`agy --agent pstack-orchestrator`) or subagent | Persistent coordinator that keeps `/poteto-mode` active across turns, owns playbooks, gates, and `decisions.tsv`, and fans out via `run_workflow` or `invoke_subagent` |
| `poteto-agent` | `inherit` | Spawned automatically by `/poteto-mode` playbooks | Code-writing delegate (`inheritMcp: true`) that reads `worker.md` and `poteto-mode/SKILL.md`, proves changes on the real artifact, and never asks reversible questions |
| `pstack-verifier` | `pro` | Spawned automatically for PR verification, `shipping`, and autopilot swarms | Independent read-only verifier (`inheritMcp: true`) that never wrote the code and emits `PASS`, `PASS+NOTES`, or `FAIL` with head SHA and real command output |
| `pstack-designer` | `inherit` | Main agent (`agy --agent pstack-designer`) or `/automate-goal` | Runs the five-phase Goal, Process, Tacit Knowledge, IDs, and Routines interview to ship agents, skills, and `/automation`, `/schedule`, or webhook routines |
| `comment-sicko` | `flash` | Spawned automatically by `/no-comments` | Direct comment-deletion reviewer (`edit_file` enabled, `inheritMcp: false`, upstream PR `#1517`) that deletes non-exempt comments, flags `MUST KILL` refactor targets, and never edits application code |

Under `--no-custom-agents`, the installer omits `agents/` for a minimal built-in-only setup: `poteto-agent` and `comment-sicko` route to built-in `self` (reading `skills/no-comments/references/comment-sicko.md` for `/no-comments`), and `pstack-verifier` and `thermos` reviewers route to built-in `research` (reading `skills/thermos/references/`). Set `PSTACK_SESSION_HOOK=off` or `"sessionHook": false` in `~/.config/pstack/antigravity-models.json` to disable the `SessionStart` orientation banner.

Model identifiers split by execution tool:

- **`invoke_subagent` and `agents/*.md` frontmatter tiers (4 values).** `inherit`, `pro`, `flash`, `flash_lite`.
- **`swarm(action="models", all=true)` and `agy models` live catalog (20 slugs).**
  - Gemini 4 Neon: `gemini-4-neon-low`, `gemini-4-neon-medium`, `gemini-4-neon-high`, `gemini-4-neon-xhigh`
  - Gemini 4 Carbon: `gemini-4-carbon-low`, `gemini-4-carbon-medium`, `gemini-4-carbon-high`
  - Gemini 4 Hydrogen: `gemini-4-hydrogen-low`, `gemini-4-hydrogen-medium`, `gemini-4-hydrogen-high`, `gemini-4-hydrogen-xhigh`
  - Gemini Pro Orchestrator: `gemini-pro-orchestrator-neon`, `gemini-pro-orchestrator`, `gemini-pro-orchestrator-argon`
  - Claude Opus 5.5: `claude-opus-5-5-low`, `claude-opus-5-5-medium`, `claude-opus-5-5-high`
  - Claude Sonnet 5.5: `claude-sonnet-5-5-low`, `claude-sonnet-5-5-medium`, `claude-sonnet-5-5-high`

### Playbook trigger reference (22 playbooks)

Playbooks live under [pstack-antigravity/skills/poteto-mode/playbooks/](../../pstack-antigravity/skills/poteto-mode/playbooks/) and trigger automatically from your goal description under `/poteto-mode`:

| Category | Playbooks (22 total) | Direct trigger examples |
| --- | --- | --- |
| Understand and debug | `investigation`, `bug-fix`, `perf-issue`, `hillclimb`, `runtime-forensics`, `trace-forensics` | "reproduce and fix this bug", "profile this regression", "trace this memory spike" |
| Build and design | `feature`, `refactoring`, `prototype`, `visual-parity`, `authoring-a-skill`, `eval`, `multi-phase-plan` | "prototype three layouts", "write a multi-phase plan", "run the eval playbook" |
| Ship and autopilot | `opening-a-pr`, `babysit`, `shipping`, `autonomous-run`, `autopilot-stack`, `autopilot-full` | "babysit this pr", "land the stack", "full autopilot on this queue", "autopilot, don't merge" |
| Session and workspace | `session-pickup`, `pause-safely`, `worktree-cleanup` | "take over this branch", "pause safely", "clean up stale worktrees" |

### CLI and helper script reference

#### Antigravity CLI (`agy` `1.5.32`) and bundled scripts

| Command | Purpose |
| --- | --- |
| `agy plugin validate ./pstack-antigravity --strict --json` | Validates plugin manifest, agents, skills, and hooks against the Antigravity `1.5.32` schema |
| `agy plugin install ./pstack-antigravity` | Installs the plugin natively through the Antigravity CLI |
| `agy login --status` | Reports CLI OAuth status (`1.5.28+`) required for Hosted Remote Agents and headless `agy` runs |
| `agy models` | Prints live model slugs entitled on the signed-in Antigravity account |
| `node pstack-antigravity/scripts/configure-models.mjs --show` | Prints current model presets and `configured` state as JSON without writing to disk |
| `node pstack-antigravity/scripts/configure-models.mjs --budget <large\|medium\|small> [--set <agent>=<tier>] --apply` | Merges preset into `~/.config/pstack/antigravity-models.json` (JSON Merge Patch preserving `"sessionHook"`) and updates `agents/*.md` |
| `./pstack-antigravity/scripts/origin-cli.sh detect [--repo <path>]` | Detects `github.com` (`gh`) versus `origin.cursor.com` (`origin`) remote and CLI auth status as JSON |
| `./pstack-antigravity/scripts/origin-cli.sh ensure [--dry-run]` | Installs `~/.local/bin/origin` when missing and returns exit code `0` (authenticated) or `10` (needs `origin auth login`) |
| `./pstack-antigravity/scripts/origin-cli.sh exec <args...>` | Invokes the resolved `origin` binary directly without inline environment prefixes |
| `./pstack-antigravity/scripts/remote-dispatch.sh doctor` | Outputs JSON readiness for `agy` binary, version (`>= 1.4.12`), and `agy login --status` |
| `./pstack-antigravity/scripts/remote-dispatch.sh kickoff --branch <ref> --goal <text> [--verify <cmd>] [--worker-path <path>]` | Emits a Remote Agent kickoff starting with `Read <worker-path> before anything else.` |
| `./pstack-antigravity/scripts/remote-dispatch.sh launch [--new-project] [agy flags...]` | Launches `agy --remote-agent` with the supplied flags |

#### Python SDK orchestrator CLI (`pstack-agy`, `google-antigravity >= 0.1.24`)

Place all global options **before** the subcommand (`pstack-agy [global-options] <subcommand> [subcommand-options]`):

| Option or subcommand | Arguments and behavior |
| --- | --- |
| `--workspace <path>` | Target repository workspace path (default: current working directory) |
| `--plugin-root <path>` | Explicit path to `pstack-antigravity/` (auto-detected when omitted) |
| `--model <slug>` | Explicit Gemini SDK model slug for `LocalAgentConfig` (defaults to `~/.config/pstack/antigravity-models.json` or `gemini-4-hydrogen`) |
| `--no-sandbox` | Disables OS-level `run_command` sandboxing (`enable_sandbox=False`) inside restricted containers while preserving workspace confinement |
| `--vertex` | Routes `google-antigravity` through Vertex AI or Gemini Enterprise (ADC with `--gcp-project` and `--gcp-location`, or Express API key) instead of `GEMINI_API_KEY` on the Gemini Developer API |
| `--gcp-project <id>` and `--gcp-location <region>` | Google Cloud project ID and location when running with `--vertex` |
| `doctor` | Prints JSON readiness for SDK `0.1.24`, authentication mode, resolved model, `skills_paths`, `agy` CLI, and git forge CLIs |
| `origin-status [--list-prs]` | Prints active git forge (`gh` or `origin`), remote URL, auth state, and optional PR list as JSON |
| `run <prompt> [--playbook <name>]` | Executes one `/poteto-mode` orchestrated task through `google-antigravity` |
| `autopilot --goal <text> --verify <cmd> [--max-iterations <n>]` | Runs a closed-loop verification autopilot until `--verify` exits `0` (default `--max-iterations 8`) |
| `babysit --pr <number> [--mode check\|threads-only\|drive]` | Inspects or drives CI checks and review threads on GitHub or Cursor Origin (default `--mode check`) |
| `remote-kickoff [--branch <ref>] --goal <text> [--verify <cmd>]` | Generates a standardized Remote Project kickoff prompt (default `--branch main`) |
| `webhook [--host 0.0.0.0] [--port 8787] --key-file <path> [--queue-file <path>] [--drain-failed \| --no-drain-on-start]` | Starts the Tailscale-ready HTTP webhook server and drains queued events from `failed-events.jsonl` on startup unless `--no-drain-on-start` is passed |
| `drain-failed [--queue-file <path>]` | Idempotently replays queued webhook events from `failed-events.jsonl` and exits `0` when zero remain |

## Six end-to-end Antigravity workflows

Each workflow below lists the exact prompt, execution sequence, and expected artifacts.

### Workflow 1. Bootstrap verification on an existing web or desktop app

Use once per project before running parallel coding agents. Adapts the verification bootstrap from Lauren Tan's [The Complete Guide to pstack Pt. 1](https://x.com/poteto/status/2094457600259842065) and [poteto/verification-skill-example](https://github.com/poteto/verification-skill-example).

Prompt in Antigravity:

```text
/create-verification-skill for this repository. Store the canonical skill in
.agents/skills/verify-<app>/ and build a small CLI driver with doctor, snapshot,
screenshot, wait-settle, cleanup, and --dry-run subcommands. Prove one mapped
feature end to end and confirm the screenshot survives cleanup.
```

Execution sequence:

1. Antigravity inspects package scripts, routes, build commands, and existing test runners before asking questions.
2. It writes `.agents/skills/verify-<app>/SKILL.md`, the executable CLI script, and initial feature files under `references/features/` (or `features/`).
3. It runs the generated skill once on one feature, confirms the captured evidence survives `cleanup`, and reports exact command output.
4. Mirror the skill for Cursor and Grok Bot from your terminal:

```bash
mkdir -p .cursor/skills
ln -s ../../.agents/skills/verify-<app> .cursor/skills/verify-<app>
```

5. Configure unattended weekday upkeep in Desktop App `v2.41.2` with `/automation` (**New conversation each run**, every weekday at 09:00 running `/maintain-verification-skill` on `.agents/skills/verify-<app>/`), or use `/schedule` for timers scoped to an active session.

**Expected output.** A working `verify-<app>` CLI, a seeded feature map, one verified evidence file on disk, a committed `.cursor/skills/verify-<app>` symlink, and an active weekday `/automation` routine.

### Workflow 2. Investigate, reproduce, and fix a live bug with proof

Adapts the indirect prompting pattern (`/in-your-own-words`) and live bug reproduction flow from Lauren Tan's [The Complete Guide to pstack Pt. 2](https://x.com/poteto/status/2097732320606507506).

Step 1 prompt in Antigravity:

```text
/in-your-own-words Users report that saving filter settings in the billing view
resets the date range back to 7 days after a page reload. Do not edit code yet.
```

Confirm or correct the restatement, then send Step 2:

```text
/poteto-mode Reproduce and fix the billing filter reload bug. Verify the fix
live with our verify-<app> skill (or the browser subagent if no CLI exists yet),
commit the failing test before the fix, run /deslop and /no-comments, and open
a ready PR.
```

Execution sequence:

1. `/poteto-mode` loads [bug-fix.md](../../pstack-antigravity/skills/poteto-mode/playbooks/bug-fix.md) and reproduces the bug on the running app first.
2. It traces the root cause using runtime logs and `/why` for regression history.
3. A fresh `poteto-agent` commits a failing repro test via `/tdd`, then commits the smallest fix on top.
4. Before pushing, `/deslop` strips defensive bloat and `/no-comments` spawns `comment-sicko` to delete non-exempt comments directly via `edit_file` and audit suppressions.
5. It reads `git remote get-url origin` and opens a ready PR with `gh pr create` on GitHub repositories or `origin-cli.sh exec pr create --status open` on Cursor Origin repositories, using a `fix(<scope>): <subject>` title and a 40-line-max body (`Why`, `What changed`, `Scope`, `Tradeoffs`, `Blast Radius`, `Verification`).

**Expected output.** Verbatim failing-then-passing reproduction output, a diff with the failing test committed before the fix, and a ready GitHub or Cursor Origin PR URL.

### Workflow 3. Design and ship a new subsystem or service boundary

Adapts the compounding design prompt (`/recall`, `/how`, `/why`, Diátaxis `/technical-writing`, five-phase `/architect` and `/arena`, and `/teach`) from Lauren Tan's [The Complete Guide to pstack Pt. 2](https://x.com/poteto/status/2097732320606507506).

Prompt in Antigravity:

```text
/poteto-mode We need a new webhook retry subsystem for outbound notifications.
1. Run /recall, /how, and /why on our current notification queue.
2. Write a Diátaxis tutorial-first spec with /technical-writing showing how a
   caller registers and tests a retry policy before designing internals.
3. Run /architect and /arena across distinct models from swarm(action="models")
   (such as gemini-4-neon-xhigh, gemini-4-carbon-high, and claude-opus-5-5-high)
   to compare two boundary designs and cross-judge them.
4. For the operator retry inspector UI, run the prototype playbook with two
   labeled layouts behind one switcher and screenshot both.
5. Pause after /teach explains the winning design so I can approve before build.
```

Execution sequence:

1. Read-only subagents gather workspace-scoped transcripts, current queue mechanics, and historical constraints.
2. `/technical-writing` produces a caller tutorial that exposes awkward API names before implementation starts.
3. `/arena` fans out competing architecture sketches across isolated workspaces (using `swarm` on Desktop App and CLI, or concurrent `invoke_subagent` calls on `agy acp`), runs a cross-vendor judge, picks one base, and grafts the best ideas.
4. The [prototype.md](../../pstack-antigravity/skills/poteto-mode/playbooks/prototype.md) playbook renders two throwaway UI variants in a scratch directory and captures screenshots.
5. `/teach` summarizes the recommended boundary and tradeoffs. After approval, a fresh `poteto-agent` implements the design, `pstack-verifier` proves it live, and `gh pr create` or `origin pr create --status open` publishes the PR.

**Expected output.** A tutorial-first spec, a cross-judged architecture note, side-by-side prototype screenshots in a scratch directory, and a clean handoff ready for implementation.

### Workflow 4. Run a multi-PR refactor and overnight autopilot on Hosted Remote Agents

Adapts the overnight autopilot, `decisions.tsv` audit trail, and morning `/ketchup` flow from Lauren Tan's upstream [07-overnight.md](https://github.com/cursor/plugins/blob/main/pstack/docs/guide/07-overnight.md) guide for Hosted Remote Agents and `pstack-agy`.

Step 1 prompt in Antigravity (plan only, no code):

```text
/poteto-mode Write a multi-phase plan in .pstack/plans/parser-migration.md to
migrate all callers from parserV1 to parserV2 and delete parserV1. Include PR
IDs, dependency order, touched files, and unit, live, and perf verification
checkboxes for each PR. Stop after writing the plan.
```

Review `.pstack/plans/parser-migration.md`. For an interactive run that stops at verified PRs without merging, send:

```text
/poteto-mode Run autopilot-stack on .pstack/plans/parser-migration.md. Spawn an
independent pstack-verifier swarm at each code-ready SHA and log every
checkpoint to decisions.tsv.
```

To run the same refactor on a Hosted Remote Agent VM (configured with `.agents/environment.json` or `/projects` `setup.sh`, `/credentials`, and `proceed-in-sandbox` or `always-proceed (turbo)`), check CLI login status and launch with [remote-dispatch.sh](../../pstack-antigravity/scripts/remote-dispatch.sh):

```bash
./pstack-antigravity/scripts/remote-dispatch.sh doctor
./pstack-antigravity/scripts/remote-dispatch.sh kickoff \
	--branch main \
	--goal "Execute .pstack/plans/parser-migration.md using autopilot-stack." \
	--verify "npm test && ./.agents/skills/verify-app/control-app.mjs doctor"
./pstack-antigravity/scripts/remote-dispatch.sh launch --new-project
```

Inside the Remote Agent session (`1.5.28+`), monitor parallel cloud workers with `/swarm board`.

To run a headless API-key or Vertex loop via `pstack-agy` (`google-antigravity >= 0.1.24`), pass `--workspace` before the subcommand:

```bash
pstack-agy --workspace /path/to/repo autopilot \
	--goal "Complete PR 1 of .pstack/plans/parser-migration.md and pass all checks." \
	--verify "npm test" \
	--max-iterations 10
```

While PRs are open, `autopilot-stack` and `babysit` watch CI and review threads according to `git remote get-url origin`:

- On GitHub repositories, they run `pstack-antigravity/skills/poteto-mode/scripts/watch-pr/watch-pr` and `gh`.
- On Cursor Origin repositories, they run `origin pr checks <pr> --watch` and `origin pr view <pr> --checks` via `origin-cli.sh exec`.

In the morning, review status and audit the trail:

```text
/ketchup
```

```bash
column -s$'\t' -t decisions.tsv
```

Once every PR in the bottom contiguous run holds a `PASS` or `PASS+NOTES` verdict from `pstack-verifier`, land bottom-up with `/poteto-mode land the stack` ([shipping.md](../../pstack-antigravity/skills/poteto-mode/playbooks/shipping.md)):

- On GitHub repositories, it merges with `gh pr merge <pr> --squash`, retargets the next PR with `gh pr edit <pr> --base main`, and tracks checks with `watch-pr`.
- On Cursor Origin repositories, it merges with `origin pr merge <pr>`, confirms merge state with `origin pr view <pr> --checks`, and retargets the next PR with `origin pr edit <pr> --base main`.

On either forge, it checks `git patch-id` to confirm whether existing verdicts survive the rebase and stops cleanly at the first unverified PR.

**Expected output.** Green, independently verified PRs on GitHub or Cursor Origin, an append-only `decisions.tsv` trail, and a concise `/ketchup` morning briefing.

### Workflow 5. Alternate cleanly between Cursor, Grok Bot, and Antigravity

1. Before switching away from Cursor or Antigravity, trigger a clean stop:

```text
/poteto-mode pause safely
```

The [pause-safely.md](../../pstack-antigravity/skills/poteto-mode/playbooks/pause-safely.md) playbook finishes the current atomic step, commits uncommitted edits as one `wip:` commit, writes `.pstack/resume.md` with intent, verified progress, and next steps, and appends a checkpoint to `decisions.tsv`. Push the branch to GitHub or Cursor Origin if it is not pushed yet.
2. Open the repository (or Remote Project) in Antigravity. The `SessionStart` hook in [session-start.mjs](../../pstack-antigravity/hooks/session-start.mjs) announces your git remote (`github.com` or `origin.cursor.com`) and flags `.pstack/resume.md` and `decisions.tsv`.
3. Resume without repeating finished work:

```text
/poteto-mode take over this branch
```

The [session-pickup.md](../../pstack-antigravity/skills/poteto-mode/playbooks/session-pickup.md) playbook reads `.pstack/resume.md`, `decisions.tsv`, workspace-scoped Desktop App (`~/.gemini/antigravity/brain/<id>/...`), CLI or ACP (`~/.gemini/antigravity-cli/brain/<id>/...`), and Cursor (`~/.cursor/projects/<slug>/agent-transcripts/`) transcripts, and `git log`, skips finished steps, and verifies inherited claims against the real artifact before shipping.
4. When handing back to Cursor or Grok Bot, run `/poteto-mode pause safely` again, push to GitHub or Cursor Origin, and open the same branch or PR URL with the instruction to resume from `.pstack/resume.md` and `decisions.tsv`.

**Expected output.** Zero duplicated investigation, one continuous `decisions.tsv` log across tools, and every checkpoint stored on a single GitHub or Cursor Origin branch.

### Workflow 6. Turn a recurring manual process into an automated Antigravity routine

Adapts Lauren Tan's five-phase goal-versus-process method from [Automate Anything with Grok Bot](https://x.com/poteto/status/2123159537016533493) and her clean v2 migration approach from [Dr Eggbot v2](https://x.com/poteto/status/2123159763626430464).

Prompt in Antigravity:

```text
/automate-goal I spend two hours every Friday triaging open bugs, checking
which PRs fix them, and posting a release readiness summary. Help me turn this
into an automated Antigravity routine.
```

Execution sequence across the five phases in [the automate-goal skill](../../pstack-antigravity/skills/automate-goal/SKILL.md):

1. **Separate Goal from Process.** `pstack-designer` interviews you until you agree on one measurable end result rather than a raw manual step.
2. **Capture and simplify the process.** You list steps, signals watched, tools used, verification checks, information sources, and feedback sources. `pstack-designer` restates both goal and process, waits for confirmation, and cuts manual-only steps.
3. **Uncover tacit knowledge one question at a time.** It asks about source-of-truth conflicts, completion criteria, pending-state tracking, reversible versus irreversible boundaries, and two or three real examples.
4. **Instrument unique IDs and feedback loops.** You pick one stable join key across tools (such as PR number or issue ID) and connect downstream feedback back into `decisions.tsv`.
5. **Ship as native Antigravity structure.** `pstack-designer` creates an agent or skill, proves one dry run end to end, and wires the trigger (installing clean templates on v2 upgrades and migrating only user-owned config and state):
   - For persistent unattended Desktop App background schedules, configure `/automation` (**New conversation each run** or **Same conversation**). Use `/schedule` only for timers inside an active chat session.
   - For button-driven or event-driven HTTP triggers, follow `/make-bot-ui` and start the Tailscale webhook receiver:

```bash
pstack-agy --workspace /path/to/repo webhook \
	--host 0.0.0.0 \
	--port 8787 \
	--key-file ~/.config/pstack/bot-ui/sender.key
```

If any webhook dispatch fails while the model API is unreachable, `pstack-agy webhook` queues the event to `failed-events.jsonl` and replays it on startup. Run `pstack-agy --workspace /path/to/repo drain-failed` to replay manually, or pass `--no-drain-on-start` to skip startup replay.

**Expected output.** A dedicated Antigravity agent or skill, a proven dry-run report, a unique cross-tool ID schema, and either a live `/automation` schedule or a probed Tailscale `pstack-agy webhook` endpoint returning HTTP `200`.

## Common pitfalls in Antigravity and how to fix them

### Giving a duration instead of a checkable finish predicate

**Symptom.** As Lauren Tan notes in upstream [07-overnight.md](https://github.com/cursor/plugins/blob/main/pstack/docs/guide/07-overnight.md), "a duration is not a finish condition". Prompting "work on this refactor for four hours" produces churn, speculative refactors, or an agent that stops early without proving anything.

**Fix.** State an objective finish predicate that exits `0` or produces a concrete artifact, such as `--verify "npm test && ./.agents/skills/verify-app/control-app.mjs doctor"`. Pass that predicate to `/goal`, `/poteto-mode`, or `pstack-agy --workspace /path/to/repo autopilot --verify`.

### Letting an author agent self-verify its own PR

**Symptom.** The agent that wrote the patch runs tests it wrote itself, declares the PR ready, and misses a broken user flow.

**Fix.** Keep authoring and verification separate. Spawn a fresh `pstack-verifier` (or a verification `swarm`) against the code-ready commit SHA. Require `PASS` or `PASS+NOTES` backed by live command output or screenshots from `verify-<app>` before merging.

### Assuming Remote Project VMs mount local workstation files

**Symptom.** A Remote Project VM cannot find `/poteto-mode`, loses toolchains after a reboot, fails an upload over 8 MiB, or on an `origin.cursor.com` repository fails on `git push` because `origin` is missing.

**Fix.** Remote Project VMs do not mount `~/.gemini/config/plugins/` or `~/.local/bin/origin`. Vendor the plugin with `./scripts/install-plugin.sh --repo /path/to/app` (or install via `agy plugin install` in `setup.sh`), bootstrap VM tools in `.agents/environment.json` or `/projects` `setup.sh` (`/home/antigravity/env-setup.sh`), store masked tokens in `/credentials` (`/creds`), and keep direct file uploads within 8 MiB per file (50 files and 100 MiB per project). GitHub repositories connect via native OAuth automatically. On `origin.cursor.com` repositories, pre-install `origin` in `setup.sh` or run `./.agents/plugins/pstack/scripts/origin-cli.sh ensure` and `origin auth login`. See [02-project-setup-and-verification.md](./02-project-setup-and-verification.md) for the complete setup checklist.

### Using `/schedule` instead of `/automation`, or prepending inline `PATH=` prefixes

**Symptom.** A recurring job stops firing when you close the chat tab, or Antigravity CLI `1.5.30+` prompts for exact-match confirmation on every `origin` command.

**Fix.** Use `/automation` in Desktop App `v2.41.2` (**Same conversation** or **New conversation each run**) for persistent background schedules, and reserve `/schedule` for in-session timers. When calling CLIs such as `origin`, invoke `./pstack-antigravity/scripts/origin-cli.sh exec ...` or `~/.local/bin/origin` directly without inline `PATH=`, `HOME=`, or `PYTHONPATH=` assignments so CLI `1.5.30+` POSIX command prefix allow rules continue matching.

### Committing local model overrides from a symlinked global install

**Symptom.** Running `/setup-pstack` or `configure-models.mjs --apply` marks `pstack-antigravity/agents/*.md` as modified inside your `pstack-antigravity` checkout.

**Fix.** `--apply` updates both `~/.config/pstack/antigravity-models.json` and the `model:` frontmatter in the installed plugin's `agents/*.md` files. If you installed globally with `--global --symlink`, review `git diff` in your `pstack-antigravity` checkout before committing, or install a non-symlinked copy with `agy plugin install ./pstack-antigravity` or `./scripts/install-plugin.sh --global`.

### Running `/interrogate` on abstract plans, or calling `swarm` inside `agy acp`

**Symptom.** `/interrogate` returns "no verified findings" on a markdown plan because adversaries must prove every claim by running a command, or a session inside an IDE `agy acp` extension cannot call `swarm` or `run_workflow`.

**Fix.** Use `/architect`, `/arena`, and the `prototype` playbook while the design is still open, and save `/interrogate` for runnable branch diffs or prototypes. Inside IDE `agy acp` sessions (where `swarm` and `run_workflow` are absent), fan out parallel workers with concurrent `invoke_subagent` calls, or run multi-model `swarm` panels from the Antigravity Desktop App or `agy` CLI.

### Exceeding Antigravity's `update_steps` 12-item cap or the 24,000-byte skill cap

**Symptom.** A multi-phase plan overflows `update_steps`, or an edited skill fails validation because its `SKILL.md` body exceeds 24,000 bytes.

**Fix.** Keep `update_steps` at 12 items or fewer and track detailed checklists in `todo.md` or `.pstack/plans/<slug>.md`. Run `/no-prose` to keep instruction files under the 24,000-byte per-file cap and 20,000-token `defaultRulesBudget`. Move long rubrics and feature maps into `references/`, and verify plugin changes with `agy plugin validate ./pstack-antigravity --strict --json`, `node scripts/validate-plugin.mjs`, and `node --test tests/plugin.test.mjs` (matching [.github/workflows/ci.yml](../../.github/workflows/ci.yml), [NOTICE.md](../../NOTICE.md), and [SYNC-LOG.md](../../SYNC-LOG.md)).
