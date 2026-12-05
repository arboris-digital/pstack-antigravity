# Commands, playbooks, and daily workflows in Antigravity

This chapter adapts [Lauren Tan's (`@poteto`)](https://x.com/poteto) [The Complete Guide to pstack Pt. 2](https://x.com/poteto/status/2097732320606507506) and her [upstream pstack guide](https://github.com/cursor/plugins/tree/main/pstack/docs/guide) (`02-poteto-mode` through `10-recipes-and-pitfalls`) for Google Antigravity. It maps each `pstack` command, native agent, and playbook to the task it solves, walks through six Antigravity workflows with copy-pasteable prompts, and lists common Antigravity pitfalls with exact fixes.

## Choose the right command

When you are unsure which skill to type, start with `/poteto-mode`. It selects a playbook and invokes most of the skills below at the right step. Name a skill directly when you want a specific check or when you want to stop after one phase.

### Start and frame work

Use these commands before editing code so you and the agent agree on the real goal:

| Command | When to use it | What it produces |
| --- | --- | --- |
| `/poteto-mode` | Default for any non-trivial engineering task | Matches a playbook, delegates edits to fresh subagents, enforces `/deslop`, `/no-comments`, and live verification |
| `/in-your-own-words` | Before starting an ambiguous bug or feature | Plain restatement of your goal and problem without biasing hypotheses |
| `/reframe` | You are starting an unfamiliar problem or want sharper domain terms | 8 to 12 ranked expert terms with verified references, analogies from neighboring fields, missing concerns, and a rewritten problem statement |
| `/sharpen` | Before sending a high-stakes or complex prompt | A deeper prompt with concrete raw material, methods, and checks without running the task |
| `/poteto-help` | When you need the right command, playbook, or setup fix | A short answer, one copy-pasteable prompt, and the source file link without starting work |

### Understand the codebase before touching it

Read the code and its history before designing a change:

| Command | When to use it | What it produces |
| --- | --- | --- |
| `/how` | You need runtime mechanics or where new code belongs | Concrete file paths, call flows, and data shapes from current source |
| `/why` | You need to know why code or a constant has its current shape | Evidence from git history, PRs, tickets, and docs |
| `/recall` | You want to rebuild context across recent sessions on a topic | Timeline merged from Antigravity transcripts, Cursor transcripts, and shared logs |
| `/teach` | You want a clear mental model of a subsystem or change | Runs `/how` and `/why` together and explains the result plainly |
| `/blast-radius` | You have a small diff and want to check external breakage | Callers outside the diff and the one check that proves the change is safe |

### Design and stress-test before committing

Settle types, APIs, and interactions cheaply before writing production code:

| Command | When to use it | What it produces |
| --- | --- | --- |
| `/technical-writing` | You are writing a tutorial-first spec, README, RFC, PR body, or commit message | Diátaxis-structured, unslopped documentation that tests the caller API first |
| `/architect` | A change crosses a function or module boundary | Traces touched systems, sketches competing shapes, and picks one owner per piece of state |
| `/arena` | One attempt at a design or implementation could lock in the wrong shape | Spawns parallel candidates, cross-judges on another model family, picks a base, and grafts the best ideas |
| `/interrogate` | You want adversarial multi-model review on a runnable diff or prototype | Drops style nits and keeps only bugs proven by a command or test run |
| `/poteto-mode` (`prototype` playbook) | You have an open layout, UX, or timing fork | Throwaway app in a scratch directory with two or three labeled variants behind one switcher plus screenshots |

Following the five-phase `/architect` and `/arena` flow in [The Complete Guide to pstack Pt. 2](https://x.com/poteto/status/2097732320606507506), ground in the codebase first, fan out competing sketches in parallel, cross-judge them on another model family, implement the winning shape, and scrap the attempt if live proof shows the shape is wrong.

### Build, clean, verify, and ship

Run these skills to tighten code, check numbers, maintain trails, and land PRs on GitHub or Cursor Origin:

| Command | When to use it | What it produces |
| --- | --- | --- |
| `/tdd` | A bug or feature has a cheap local test path | Failing repro test committed before the fix |
| `/deslop` | Before committing any branch diff | Removes defensive bloat, redundant wrappers, swallowed errors, dead branches, and style drift |
| `/no-comments` | Before PR review | Spawns read-only `comment-sicko` (or `research` with `skills/no-comments/references/comment-sicko.md` in `--no-custom-agents` mode) to kill narration comments and bad lint or type suppressions while preserving unverifiable external constraints marked `REVIEW` |
| `/no-prose` | Auditing bloated `GEMINI.md`, `AGENTS.md`, `.agents/**`, or `.cursor/**` instructions | Inventories unstructured agent-facing markdown with byte counts, replaces enforceable rules with code, types, lints, tests, or `hooks.json` runtime checks, and prunes surviving prose via 3-arm blinded ablation |
| `/thermos` | You want combined security, bug, and code-quality review on a branch | Runs both thermo-nuclear review passes in parallel via `skills/thermos/references/` and returns one deduplicated findings report |
| `/thermo-nuclear-review` | You want a deep branch audit for bugs, breakages, security holes, or feature-gate leaks | Prioritized, evidence-backed correctness, security, and devex findings scoped strictly to the diff |
| `/thermo-nuclear-code-quality-review` | You want a strict maintainability and abstraction review on a diff | Concrete restructuring proposals targeting giant files, tangled conditionals, and redundant layers without changing behavior |
| `/fix-ci` | Branch or PR checks are failing and need a direct path to green | Inspects failing checks and logs, applies the smallest fix one failure at a time, pushes, and repeats until green |
| `/fix-merge-conflicts` | A branch has unresolved git merge conflicts | Resolves conflicts non-interactively, regenerates lockfiles, validates build and tests, and stages resolved files |
| `/get-pr-comments` | You want an ordered action list from active PR feedback | Fetches review and discussion comments, groups them by severity and actionability, and lists open questions |
| `/make-pr-easy-to-review` | A PR diff is noisy or hard for reviewers to navigate | Proposes commit cleanup before any history rewrite, tightens the PR description, and adds reviewer guidance without changing behavior |
| `/what-did-i-get-done` | You need a concise status update for a date range | Summarizes authored non-merge commits over an exact date window into high-signal bullets |
| `/unslop` | Before sharing docs, RFCs, or long replies | Strips AI vocabulary, hedging, filler, and formatting tells |
| `/bro` | A technical explanation is too dense | Rewrites the last reply in plain everyday words |
| `/benchmark-checklist` | Before reporting or acting on a speed, latency, or eval number | Audits methodology, limits, and confounders against real measurements |
| `/origin-forge` | Opening, checking, restacking, or merging PRs | Reads `git remote get-url origin` and runs `gh` plus `watch-pr` (with fork-PR isolation and ANSI sanitization per `cursor/plugins#1194`) on `github.com` repos or `origin pr` and `origin stack` on `origin.cursor.com` repos |
| `/show-me-your-work` | Long, multi-phase, or overnight runs | Append-only `decisions.tsv` trail audited against the session transcript |
| `/ketchup` | Returning after an autonomous or parallel run | Plain summary with inline visuals and every decision waiting on you |
| `/ketchup-video` | You prefer a short visual catch-up after a long run | Subtitled slide video plus waiting decisions as text underneath |

### Scale out and automate in Antigravity

Use these commands to fan out parallel work, dispatch cloud VMs, verify invariants, and turn manual processes into routines:

| Command | When to use it | What it produces |
| --- | --- | --- |
| `/swarm` | Splitting work into independent slices, checks, or a race | Parallel workers in isolated `share` or `branch` workspaces with one combined report |
| `/remote-agent-dispatch` | Heavy builds, full UI runs, or laptop-closed queues | Kickoff prompt and cloud launch on Antigravity Remote Projects via `agy --remote-agent` |
| `/automate-goal` | Turning a messy manual process into an automated routine | Five-phase interview with `pstack-designer` yielding a goal-driven agent, skill, and schedule or webhook |
| `/make-bot-ui` | Building a web page whose buttons trigger agent turns | Local dashboard backed by `pstack-agy webhook` over Tailscale with a server-side `0600` key |
| `/create-verification-skill` | A repository has no scripted way to drive the real app | Project-local `verify-<app>` CLI, `SKILL.md`, and feature map proven end to end |
| `/maintain-verification-skill` | Keeping an existing `verify-<app>` skill and feature map honest | Source wave plus one live pass over every feature, opening at most one PR of proven fixes |
| `/create-formal-verification-skill` | Checking a race condition or state invariant tests rarely hit | Project-local formal model and check workflow |
| `/maintain-formal-verification-skill` | Syncing a formal model after covered code changes | Reconciles model drift versus real product bugs |
| `/statechart` | Explaining user-visible states to product or design partners | TLA+-checked statechart showing the shortest path to each rule violation |
| `/figure-it-out` | Large or cross-cutting work that no single playbook fits | Custom rigorous execution plan with verification gates |
| `/reflect` | After a session reveals repeatable workflow lessons | Proposed edits to your skills for your approval |
| `/correct` | Agents keep making the same repo-specific mistake | Structural guardrail or rule edit so the mistake stops repeating |
| `/automate-me` | Turning your own working habits into a personal skill | Personal mode skill drafted from your session transcripts |

### Pair pstack with Antigravity built-ins and native agents

Antigravity ships built-in slash commands that complement `pstack` directly:

| Antigravity built-in | How to combine it with `pstack` |
| --- | --- |
| `/plan` | Use for quick single-PR outlines. Switch to `/poteto-mode` (`multi-phase-plan` playbook) when you need checkboxed unit, live, and perf gates across stacked PRs. |
| `/goal` | Give Antigravity a checkable finish predicate for autonomous loops alongside `decisions.tsv`. |
| `/schedule` | Replace Cursor's `/loop` and Grok Bot cron routines. Schedule daily `/maintain-verification-skill` runs or hourly autopilot audits. |
| `/teamwork` | Coordinate parallel Antigravity agents when running `/swarm` or multi-PR ownership queues. |
| `/boost` | Raise reasoning depth on a hard debugging or architecture turn before dropping back to your normal budget. |
| `/compact` | Before compacting a long session, run `/poteto-mode pause safely` so `.pstack/resume.md` and `decisions.tsv` capture durable state off-context. |

The plugin defines five native Antigravity agents under `pstack-antigravity/agents/`:

| Agent | How you invoke it | Responsibility |
| --- | --- | --- |
| `pstack-orchestrator` | Select as main agent (`agy --agent pstack-orchestrator`) or delegate to it | Persistent coordinator that keeps `/poteto-mode` active across turns, owns playbooks, gates, and `decisions.tsv`, and delegates edits |
| `poteto-agent` | Spawned automatically by `/poteto-mode` playbooks | Code-writing delegate that reads `worker.md` and `poteto-mode/SKILL.md`, proves changes on the real artifact, and never asks reversible questions |
| `pstack-verifier` | Spawned automatically for PR verification, `shipping`, and autopilot swarms | Independent read-only verifier that never wrote the code and emits `PASS`, `PASS+NOTES`, or `FAIL` with head SHA and real command output |
| `pstack-designer` | Select as main agent (`agy --agent pstack-designer`) or run `/automate-goal` | Runs the five-phase Goal, Process, Tacit Knowledge, IDs, and Routines interview to ship new agents, skills, and schedules |
| `comment-sicko` | Spawned automatically by `/no-comments` | Read-only auditor that flags narration comments and bad lint or type suppressions as `MUST KILL` |

If you installed with `--no-custom-agents` (`google-antigravity/antigravity-cli#1890`), Antigravity omits those five custom agent files and routes workers to built-in `self` and `research` subagents at 1x standard Gemini quota instead of 4x custom agent quota. Both `/no-comments` and `/thermos` continue to work in 1x mode by reading their bundled rubrics from `skills/no-comments/references/comment-sicko.md` and `skills/thermos/references/`. To silence the `SessionStart` orientation hook as well, set `PSTACK_SESSION_HOOK=off` or add `"sessionHook": false` to `~/.config/pstack/antigravity-models.json`.

### How the 22 playbooks trigger under `/poteto-mode`

Playbooks live under [the playbooks directory](../../pstack-antigravity/skills/poteto-mode/playbooks/). They have no slash commands. Under `/poteto-mode`, describing your goal selects the matching playbook automatically:

| Category | Playbooks (22 total) | Direct trigger examples |
| --- | --- | --- |
| Understand and debug | `investigation`, `bug-fix`, `perf-issue`, `hillclimb`, `runtime-forensics`, `trace-forensics` | "reproduce and fix this bug", "profile this regression", "trace this memory spike" |
| Build and design | `feature`, `refactoring`, `prototype`, `visual-parity`, `authoring-a-skill`, `eval`, `multi-phase-plan` | "prototype three layouts", "write a multi-phase plan", "run the eval playbook" |
| Ship and autopilot | `opening-a-pr`, `babysit`, `shipping`, `autonomous-run`, `autopilot-stack`, `autopilot-full` | "babysit this pr", "land the stack", "full autopilot on this queue", "autopilot, don't merge" |
| Session and workspace | `session-pickup`, `pause-safely`, `worktree-cleanup` | "take over this branch", "pause safely", "clean up stale worktrees" |

## Six end-to-end Antigravity workflows

Each workflow below gives a concrete prompt you can paste into Antigravity, the steps that run, and what you should see when it finishes.

### Workflow 1. Bootstrap verification on an existing web or desktop app

Use this workflow once per project before running parallel coding agents. It adapts the verification bootstrap from Lauren Tan's [The Complete Guide to pstack Pt. 1](https://x.com/poteto/status/2094457600259842065) and [poteto/verification-skill-example](https://github.com/poteto/verification-skill-example) for Antigravity.

Prompt in Antigravity:

```text
/create-verification-skill for this repository. Store the canonical skill in
.agents/skills/verify-<app>/ and build a small CLI driver with doctor, snapshot,
screenshot, wait-settle, cleanup, and --dry-run subcommands. Prove one mapped
feature end to end and confirm the screenshot survives cleanup.
```

What happens next:

1. Antigravity inspects package scripts, routes, build commands, and existing test runners before asking you anything.
2. It writes `.agents/skills/verify-<app>/SKILL.md`, the executable CLI script, and initial feature files under `references/features/` (or `features/`).
3. It runs the generated skill once from start to finish on one feature, verifies the captured evidence still exists after `cleanup`, and reports exact command output.
4. Mirror the skill for Cursor and Grok Bot from your terminal:

```bash
mkdir -p .cursor/skills
ln -s ../../.agents/skills/verify-<app> .cursor/skills/verify-<app>
```

5. Schedule daily maintenance inside Antigravity using `/schedule`:

```text
/schedule every weekday at 09:00 run /maintain-verification-skill on
.agents/skills/verify-<app>/ and report clean, changed, or blocked.
```

**Expected output.** You get a working `verify-<app>` CLI, a seeded feature map, one verified evidence file on disk, a committed `.cursor/skills/verify-<app>` symlink, and an active weekday upkeep schedule.

### Workflow 2. Investigate, reproduce, and fix a live bug with proof

This workflow adapts the indirect prompting pattern (`/in-your-own-words`) and live bug reproduction flow from Lauren Tan's [The Complete Guide to pstack Pt. 2](https://x.com/poteto/status/2097732320606507506). Ask the agent to restate the problem first so it does not anchor on your initial guess.

Step 1 prompt in Antigravity:

```text
/in-your-own-words Users report that saving filter settings in the billing view
resets the date range back to 7 days after a page reload. Do not edit code yet.
```

Confirm or correct the agent's restatement. Then send Step 2:

```text
/poteto-mode Reproduce and fix the billing filter reload bug. Verify the fix
live with our verify-<app> skill (or the browser subagent if no CLI exists yet),
commit the failing test before the fix, run /deslop and /no-comments, and open
a ready PR.
```

What happens next:

1. `/poteto-mode` loads [bug-fix.md](../../pstack-antigravity/skills/poteto-mode/playbooks/bug-fix.md) and reproduces the bug on the running app first.
2. It binary-searches the root cause using runtime logs and `/why` for regression history.
3. A fresh `poteto-agent` commits a failing repro test via `/tdd`, then commits the smallest fix on top.
4. Before pushing, it runs `/deslop` to strip extra defensive code and `/no-comments` (`comment-sicko`) to remove narration comments.
5. It reads `git remote get-url origin` and opens a ready PR with `gh pr create` on GitHub repositories or `origin pr create --status open` on Cursor Origin repositories. Both use a `fix(<scope>): <subject>` title and a 40-line-max body covering `Why`, `What changed`, `Scope`, `Tradeoffs`, `Blast Radius`, and `Verification`.

**Expected output.** You get verbatim failing-then-passing reproduction output, a clean diff with the failing test committed before the fix, and a ready GitHub or Cursor Origin PR URL.

### Workflow 3. Design and ship a new subsystem or service boundary

This workflow adapts the compounding design prompt (`/recall`, `/how`, `/why`, Diátaxis `/technical-writing`, five-phase `/architect` and `/arena`, and `/teach`) from Lauren Tan's [The Complete Guide to pstack Pt. 2](https://x.com/poteto/status/2097732320606507506). Use it when a change introduces new APIs, state ownership, or cross-module contracts.

Prompt in Antigravity:

```text
/poteto-mode We need a new webhook retry subsystem for outbound notifications.
1. Run /recall, /how, and /why on our current notification queue.
2. Write a Diátaxis tutorial-first spec with /technical-writing showing how a
   caller registers and tests a retry policy before designing internals.
3. Run /architect and /arena across distinct models from swarm(action="models")
   to compare two boundary designs and cross-judge them.
4. For the operator retry inspector UI, run the prototype playbook with two
   labeled layouts behind one switcher and screenshot both.
5. Pause after /teach explains the winning design so I can approve before build.
```

What happens next:

1. Read-only subagents gather recent transcripts, current queue mechanics, and historical constraints.
2. `/technical-writing` produces a concrete caller tutorial that exposes awkward API names before implementation starts.
3. `/arena` fans out competing architecture sketches across isolated workspaces, runs a cross-vendor judge, picks one base, and grafts the best ideas from the other candidates.
4. The [prototype.md](../../pstack-antigravity/skills/poteto-mode/playbooks/prototype.md) playbook renders two throwaway UI variants in a scratch directory and captures screenshots for comparison.
5. `/teach` summarizes the recommended boundary and tradeoffs plainly. Once you approve, a fresh `poteto-agent` implements the design, `pstack-verifier` proves it live, and `gh pr create` (on GitHub) or `origin pr create --status open` (on Cursor Origin) publishes the PR.

**Expected output.** You get a tutorial-first spec, a cross-judged architecture note, side-by-side prototype screenshots in a scratch directory, and a clean handoff ready for implementation.

### Workflow 4. Run a multi-PR refactor and overnight autopilot on Remote Projects

This workflow adapts the overnight autopilot, `decisions.tsv` audit trail, and morning `/ketchup` flow from Lauren Tan's upstream [07-overnight.md](https://github.com/cursor/plugins/blob/main/pstack/docs/guide/07-overnight.md) guide for Antigravity Remote Projects and `pstack-agy`. Use it when a refactor spans multiple PRs and you want unattended overnight progress on either GitHub or Cursor Origin.

Step 1 prompt in Antigravity (plan only, no code):

```text
/poteto-mode Write a multi-phase plan in .pstack/plans/parser-migration.md to
migrate all callers from parserV1 to parserV2 and delete parserV1. Include PR
IDs, dependency order, touched files, and unit, live, and perf verification
checkboxes for each PR. Stop after writing the plan.
```

Review `.pstack/plans/parser-migration.md`. For an interactive Antigravity run that stops at verified PRs without merging, send:

```text
/poteto-mode Run autopilot-stack on .pstack/plans/parser-migration.md. Spawn an
independent pstack-verifier swarm at each code-ready SHA and log every
checkpoint to decisions.tsv.
```

To run the same refactor on a Remote Project VM (laptop closed), generate a standardized kickoff and launch with [remote-dispatch.sh](../../pstack-antigravity/scripts/remote-dispatch.sh):

```bash
./pstack-antigravity/scripts/remote-dispatch.sh kickoff \
	--branch main \
	--goal "Execute .pstack/plans/parser-migration.md using autopilot-stack." \
	--verify "npm test && ./.agents/skills/verify-app/control-app.mjs doctor"
./pstack-antigravity/scripts/remote-dispatch.sh launch --new-project
```

Alternatively, run a headless local loop via `pstack-agy`:

```bash
pstack-agy --workspace /path/to/repo autopilot \
	--goal "Complete PR 1 of .pstack/plans/parser-migration.md and pass all checks." \
	--verify "npm test" \
	--max-iterations 10
```

While PRs are open, `autopilot-stack` and `babysit` watch CI and review threads automatically according to `git remote get-url origin`:

- On GitHub repositories, they run `pstack-antigravity/skills/poteto-mode/scripts/watch-pr/watch-pr` (hardened for cross-repository fork-PR isolation and ANSI escape sanitization per `cursor/plugins#1194`) and `gh`.
- On Cursor Origin repositories, they run `origin pr checks <pr> --watch` and `origin pr view <pr> --checks`.

When you return in the morning, review status and audit the trail:

```text
/ketchup
```

```bash
column -s$'\t' -t decisions.tsv
```

Once every PR in the bottom contiguous run holds a `PASS` or `PASS+NOTES` verdict from `pstack-verifier`, land bottom-up with `/poteto-mode land the stack` ([shipping.md](../../pstack-antigravity/skills/poteto-mode/playbooks/shipping.md)):

- On GitHub repositories, it merges with `gh pr merge <pr> --squash`, retargets the next PR with `gh pr edit <pr> --base main`, and tracks checks with `watch-pr`.
- On Cursor Origin repositories, it merges with `origin pr merge <pr>`, confirms the merge state with `origin pr view <pr> --checks`, and retargets the next PR with `origin pr edit <pr> --base main`.

On either forge, it checks `git patch-id` to see whether existing verdicts survive the rebase and stops cleanly at the first unverified PR.

**Expected output.** You get green, independently verified PRs on GitHub or Cursor Origin, an append-only `decisions.tsv` trail, and a concise `/ketchup` morning briefing.

### Workflow 5. Alternate cleanly between Cursor, Grok Bot, and Antigravity

Use this workflow when you start a task in Cursor, switch to Antigravity for a verification swarm or Remote Project, and return to Cursor or Grok Bot later. It works identically over GitHub or Cursor Origin.

1. Before switching away from Cursor or Antigravity, trigger a clean stop:

```text
/poteto-mode pause safely
```

The [pause-safely.md](../../pstack-antigravity/skills/poteto-mode/playbooks/pause-safely.md) playbook finishes the current atomic step, commits uncommitted edits as one `wip:` commit, writes `.pstack/resume.md` with intent, verified progress, and next steps, and appends a checkpoint to `decisions.tsv`. Because `pause-safely.md` does not push a brand-new branch on its own, push the branch to your shared GitHub or Cursor Origin remote if it is not pushed yet.

2. Open the repository (or Remote Project) in Antigravity. The `SessionStart` hook in [session-start.mjs](../../pstack-antigravity/hooks/session-start.mjs) announces your git remote (`github.com` or `origin.cursor.com`) and flags `.pstack/resume.md` and `decisions.tsv`.
3. Resume without repeating finished work:

```text
/poteto-mode take over this branch
```

The [session-pickup.md](../../pstack-antigravity/skills/poteto-mode/playbooks/session-pickup.md) playbook reads `.pstack/resume.md`, `decisions.tsv`, recent transcripts, and `git log`, skips re-running finished steps, routes remaining work to the matching playbook, and verifies inherited claims against the real artifact before shipping.

4. When handing back to Cursor or Grok Bot, run `/poteto-mode pause safely` again, push to GitHub or Cursor Origin, and open the exact same branch or PR URL with the instruction to resume from `.pstack/resume.md` and `decisions.tsv`.

**Expected output.** You avoid duplicated investigation, keep one continuous `decisions.tsv` log across tools, and carry every checkpoint on a single GitHub or Cursor Origin branch.

### Workflow 6. Turn a recurring manual process into an automated Antigravity routine

This workflow adapts Lauren Tan's five-phase goal-versus-process method from [Automate Anything with Grok Bot](https://x.com/poteto/status/2123159537016533493) and her clean v2 migration approach from [Dr Eggbot v2](https://x.com/poteto/status/2123159763626430464). Use `pstack-designer` and `/automate-goal` when you have a messy recurring workflow (weekly release prep, PR triage, support escalations, or QA sweeps).

Prompt in Antigravity:

```text
/automate-goal I spend two hours every Friday triaging open bugs, checking
which PRs fix them, and posting a release readiness summary. Help me turn this
into an automated Antigravity routine.
```

Follow the five phases defined in [the automate-goal skill](../../pstack-antigravity/skills/automate-goal/SKILL.md):

1. **Separate Goal from Process.** `pstack-designer` interviews you until you agree on one measurable end result (such as "every release blocker has an owner and verified status by Friday 15:00") rather than a raw step like "send a Slack summary".
2. **Capture and simplify the process.** You brain-dump six buckets (steps, signals watched, tools used, verification checks, information sources, and feedback sources). `pstack-designer` restates both goal and process in plain English, waits for your confirmation, and proposes cutting steps that only existed because a human ran them manually.
3. **Uncover tacit knowledge one question at a time.** It asks focused questions about source-of-truth conflicts, real completion criteria, pending-state tracking so recurring runs never duplicate work, reversible versus irreversible boundaries, and two or three messy real examples.
4. **Instrument unique IDs and feedback loops.** You lock in one stable join key across tools (such as PR number or issue ID) and connect downstream feedback (CI failures, post-release bugs) back into `decisions.tsv`.
5. **Ship as native Antigravity structure.** `pstack-designer` creates an agent or skill, proves one dry run end to end, and wires the trigger. When upgrading an existing automation to a new template (following [Dr Eggbot v2](https://x.com/poteto/status/2123159763626430464)), install the new template alongside the old one and migrate only user-owned config and state instead of patching stale instructions in place:
   - For time-based runs, wire `/schedule` with a cron expression.
   - For button-driven or event-driven runs, follow `/make-bot-ui` and start the Tailscale webhook receiver:

```bash
pstack-agy --workspace /path/to/repo webhook \
	--host 0.0.0.0 --port 8787 \
	--key-file ~/.config/pstack/bot-ui/sender.key
```

**Expected output.** You get a dedicated Antigravity agent or skill, a proven dry-run report, a unique cross-tool ID schema, and either a live `/schedule` cron job or a probed Tailscale webhook endpoint returning HTTP `200`.

## Common pitfalls in Antigravity and how to fix them

Watch for these seven failure modes and apply the exact fix shown below.

### Giving a duration instead of a checkable finish predicate

**Symptom.** As Lauren Tan notes in upstream [07-overnight.md](https://github.com/cursor/plugins/blob/main/pstack/docs/guide/07-overnight.md), "a duration is not a finish condition". Prompting "work on this refactor for four hours" produces churn, speculative refactors, or an agent that stops early without proving anything.

**Fix.** Always state an objective finish predicate that exits `0` or produces a concrete artifact, such as `--verify "npm test && ./.agents/skills/verify-app/control-app.mjs doctor"`. Pass that predicate to `/goal`, `/poteto-mode`, or `pstack-agy autopilot --verify`.

### Letting an author agent self-verify its own PR

**Symptom.** The agent that wrote the patch runs tests it wrote itself, declares the PR ready, and misses a broken user flow.

**Fix.** Keep authoring and verification separate. Spawn a fresh `pstack-verifier` (or a verification `swarm`) against the code-ready commit SHA. Require `PASS` or `PASS+NOTES` backed by live command output or screenshots from `verify-<app>` before merging.

### Assuming Remote Project VMs mount local plugin and Cursor Origin state

**Symptom.** A Remote Project VM cannot find `/poteto-mode`, or on an `origin.cursor.com` repository it fails on `git push` because `origin` is missing.

**Fix.** Remote Project VMs do not read `~/.gemini/config/plugins/` or `~/.local/bin/origin`. Install the plugin into the repository with `./scripts/install-plugin.sh --repo /path/to/app`. GitHub repositories connect via native OAuth automatically with no extra forge setup. On `origin.cursor.com` repositories, also run `./pstack-antigravity/scripts/origin-cli.sh ensure` and `origin auth login` once per VM. See [02-project-setup-and-verification.md](02-project-setup-and-verification.md) for the full bootstrap steps.

### Committing local model overrides from a symlinked global install

**Symptom.** Running `/setup-pstack` or `configure-models.mjs --apply` marks `pstack-antigravity/agents/*.md` as modified inside your `pstack-antigravity` checkout.

**Fix.** `--apply` updates both `~/.config/pstack/antigravity-models.json` and the `model:` frontmatter in the installed plugin's `agents/*.md` files. If you installed globally with `--global --symlink`, review `git diff` in your `pstack-antigravity` checkout before committing, or switch to a non-symlinked copy with `./scripts/install-plugin.sh --global`.

### Running `/interrogate` on abstract plans instead of runnable code

**Symptom.** `/interrogate` returns "no verified findings" on an architecture markdown document because adversaries must prove every claim by running a command.

**Fix.** Use `/architect`, `/arena`, and the `prototype` playbook while the design is still open. Save `/interrogate` for runnable branch diffs, working prototypes, or reproduction scripts where adversaries can execute commands and prove real failures.

### Exceeding Antigravity's `update_steps` 12-item cap or the 24,000-byte skill cap

**Symptom.** A long multi-phase plan overflows `update_steps`, or a newly authored skill fails validation or loads truncated because its `SKILL.md` file exceeds 24,000 bytes.

**Fix.** Keep `update_steps` at 12 items or fewer and track detailed phase checklists in `todo.md` or `.pstack/plans/<slug>.md`. Run `/no-prose` to cut bloated agent instructions and stay under the 24,000-byte per-file cap and 20,000-token `defaultRulesBudget`. Split long feature maps and subagent rubrics into `references/`, and check your plugin changes with `node scripts/validate-plugin.mjs` (which enforces the 24,000-byte cap, the 22-term `ADAPTER_TERM_RULES` coverage gate, `frontmatter.name === folderName`, and `UPSTREAM_SYNC.json` version alignment) and `node --test tests/plugin.test.mjs` (the same suite run by [.github/workflows/ci.yml](../../.github/workflows/ci.yml)).

### Burning 4x Gemini quota on custom plugin agents during high-volume loops

**Symptom.** Heavy parallel runs or long autopilot queues exhaust Gemini quota faster than expected because custom plugin agents in `agents/*.md` count at 4x quota (`google-antigravity/antigravity-cli#1890`).

**Fix.** Reinstall in 1x quota-saver mode with `./scripts/install-plugin.sh --global --no-custom-agents` or `./scripts/install-plugin.sh --repo /path/to/app --no-custom-agents`. Omit `--symlink` because `--no-custom-agents` requires a copied install. Antigravity then routes workers to built-in `self` and `research` subagents at 1x quota while `/no-comments` and `/thermos` read `skills/no-comments/references/comment-sicko.md` and `skills/thermos/references/`. If you also want to turn off the session orientation banner, set `PSTACK_SESSION_HOOK=off` or `"sessionHook": false` in `~/.config/pstack/antigravity-models.json`. See [NOTICE.md](../../NOTICE.md) and [SYNC-LOG.md](../../SYNC-LOG.md) for the exact bundled skills and carried fixes.
