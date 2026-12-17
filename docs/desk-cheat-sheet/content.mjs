export const META = {
  title: "pstack for Antigravity",
  subtitle: "Plain-English desk field manual",
  intro:
    "You do not need to memorize commands. Describe your goal in plain English, or pick a row below when you want a specific result. A PR (Pull Request) is a proposed code change, and CI means automated checks.",
  pageMap: [
    { label: "Pages 2 to 3", text: "All 48 commands grouped by goal" },
    { label: "Page 4", text: "What runs automatically (5 helpers, 22 playbooks, 24 principles)" },
    { label: "Page 5", text: "Close calls (which command to pick)" },
    { label: "Page 6", text: "Plain-English glossary + favorites & notes" },
  ],
};

export const TRIAGE_GROUPS = [
  {
    title: "Plan and clarify before building",
    rows: [
      {
        thought: "My idea feels vague. Make it deeper first.",
        command: "/sharpen",
        starter: "/sharpen [rough idea]",
      },
      {
        thought: "Teach me the real industry terms for this.",
        command: "/reframe",
        starter: "/reframe [plain description]",
      },
      {
        thought: "Prove you understood me before coding.",
        command: "/in-your-own-words",
        starter: "/in-your-own-words before you write code",
      },
      {
        thought: "This is big. Plan the structure first.",
        command: "/architect",
        starter: "/architect [feature] before building",
      },
    ],
  },
  {
    title: "Confused or catching up",
    rows: [
      {
        thought: "Too much tech jargon. Say that plainly.",
        command: "/bro",
        starter: "/bro",
      },
      {
        thought: "I stepped away from this same chat.",
        command: "/ketchup",
        starter: "/ketchup",
      },
      {
        thought: "I closed my chat yesterday. Where was I?",
        command: "/recall",
        starter: "/recall my work on [project or topic]",
      },
      {
        thought: "Help me understand how this works and why.",
        command: "/teach",
        starter: "/teach me [part of the app]",
      },
    ],
  },
  {
    title: "Compare options and check before shipping",
    rows: [
      {
        thought: "Try 2 to 3 approaches and blend the best.",
        command: "/arena",
        starter: "/arena [task]",
      },
      {
        thought: "Could this quietly break something else?",
        command: "/blast-radius",
        starter: "/blast-radius of my current changes",
      },
      {
        thought: "Try hard to poke holes in this change.",
        command: "/interrogate",
        starter: "/interrogate this change",
      },
    ],
  },
  {
    title: "Fix PRs, teach the AI, or get unstuck",
    rows: [
      {
        thought: "Automated checks (CI) failed on my PR.",
        command: "/fix-ci",
        starter: "/fix-ci",
      },
      {
        thought: "Stop repeating this same project mistake.",
        command: "/correct",
        starter: "/correct so helpers stop [mistake]",
      },
      {
        thought: "I still do not know which command fits.",
        command: "/poteto-help",
        starter: "/poteto-help I want to [goal]",
      },
    ],
  },
];

export const ALWAYS_ON_SUMMARY = [
  {
    label: "Workflow discipline (/poteto-mode)",
    text: "Starts on its own for every non-trivial task. Picks a playbook and splits coding across specialist helpers.",
  },
  {
    label: "GitHub vs. Cursor Origin",
    text: "Detected automatically at chat start. Uses gh for GitHub projects and origin for Cursor Origin projects.",
  },
  {
    label: "Pre-finish cleanup and proof",
    text: "Trims AI bloat (/deslop), runs a normal comment audit (comment-sicko deletes pointless comments without changing app behavior), and proves real behavior.",
  },
  {
    label: "Safety pause",
    text: "Stops and asks you before deploys, deleting data, force-pushing shared branches, or sending outside messages.",
  },
];

export const SKILL_GROUPS_PAGE_2 = [
  {
    title: "Plan and shape before building",
    subtitle: "Clarify rough ideas, pick structure, or choose the right tool before coding.",
    skills: [
      {
        name: "poteto-mode",
        autoEligible: false,
        when: "Active by default on non-trivial work via global rules, or type it to enforce structured proof.",
      },
      {
        name: "poteto-help",
        autoEligible: false,
        when: "Ask which command or playbook fits your goal. Gives back a ready-to-send prompt.",
      },
      {
        name: "setup-pstack",
        autoEligible: true,
        when: "Set your model budget, check GitHub (gh) and Cursor Origin (origin), and check Remote Agent readiness.",
      },
      {
        name: "sharpen",
        autoEligible: false,
        when: "Make a vague idea deeper rather than bigger, then rewrite your prompt.",
      },
      {
        name: "reframe",
        autoEligible: false,
        when: "Teach you real industry terms for what you are building and rewrite your request.",
      },
      {
        name: "in-your-own-words",
        autoEligible: false,
        when: "Make the AI restate your goal in plain words so you catch misunderstandings early.",
      },
      {
        name: "architect",
        autoEligible: false,
        when: "Compare two code designs and data shapes before coding, then guide the build.",
      },
      {
        name: "figure-it-out",
        autoEligible: false,
        when: "Build a custom auditable plan when a large or unusual job fits no standard playbook.",
      },
    ],
  },
  {
    title: "Understand code and catch up",
    subtitle: "Cut jargon, learn how or why code works, or pick up where you left off.",
    skills: [
      {
        name: "bro",
        autoEligible: false,
        when: "Repeat the AI's last reply in plain everyday English with zero technical jargon.",
      },
      {
        name: "ketchup",
        autoEligible: false,
        when: "Catch up on what changed in this chat since your last message plus waiting decisions.",
      },
      {
        name: "ketchup-video",
        autoEligible: false,
        when: "Same catch-up as /ketchup, delivered as a short subtitled slide video plus decisions.",
      },
      {
        name: "recall",
        autoEligible: false,
        when: "Rebuild your context in a new chat from past transcripts, live project state, and logs.",
      },
      {
        name: "how",
        autoEligible: false,
        when: "Trace how a feature runs step by step, or ask which folder should own new code.",
      },
      {
        name: "why",
        autoEligible: false,
        when: "Check project history to explain why a past decision, threshold, or workaround exists.",
      },
      {
        name: "teach",
        autoEligible: false,
        when: "Combine /how and /why into one clear, paced lesson so you truly understand the code.",
      },
    ],
  },
  {
    title: "Run work in parallel or in the cloud",
    subtitle: "Compare drafts, split big jobs, offload heavy runs, or keep a decision log.",
    skills: [
      {
        name: "arena",
        autoEligible: false,
        when: "Run 2 to 3 competing drafts on the same task, pick the best base, and blend top ideas.",
      },
      {
        name: "swarm",
        autoEligible: false,
        when: "Split different independent items across parallel helpers and merge into one report.",
      },
      {
        name: "remote-agent-dispatch",
        autoEligible: true,
        when: "Run heavy builds, overnight jobs, or parallel PRs in Remote Agent cloud workspaces with your laptop closed (Google AI Pro, Google AI Ultra, Gemini Team, or Google Workspace pay-as-you-go with remote agents turned on).",
      },
      {
        name: "show-me-your-work",
        autoEligible: false,
        when: "Log each major decision, reason, proof, and outcome in decisions.tsv for long runs.",
      },
    ],
  },
  {
    title: "Teach the AI and automate repeat work",
    subtitle: "Block repeated errors, update existing skills, or turn manual habits into routines.",
    skills: [
      {
        name: "correct",
        autoEligible: false,
        when: "Stop repeated project mistakes by adding real code, type checks, lints, or tests.",
      },
      {
        name: "reflect",
        autoEligible: false,
        when: "Scan this chat transcript for lessons and propose edits to update an existing skill.",
      },
      {
        name: "no-prose",
        autoEligible: false,
        when: "Audit long AI instruction files, replace rules with checks, and trim text, checking that every cut still works.",
      },
      {
        name: "automate-me",
        autoEligible: false,
        when: "Capture your personal working style from recent transcripts into a reusable mode skill.",
      },
      {
        name: "automate-goal",
        autoEligible: true,
        when: "Interviews you to turn a repeat manual job into a goal-driven helper or skill, wired to /automation (persistent background schedules in the Antigravity desktop app) or /schedule (timers inside an active chat).",
      },
      {
        name: "make-bot-ui",
        autoEligible: false,
        when: "Build a web dashboard on your private network whose buttons wake an automation coordinator.",
      },
    ],
  },
];

export const SKILL_GROUPS_PAGE_3 = [
  {
    title: "Review, test, and verify work",
    subtitle: "Spot hidden breakage, challenge designs, verify numbers, and prove real behavior.",
    skills: [
      {
        name: "blast-radius",
        autoEligible: false,
        when: "Find what a small change could break outside the diff and prove safety by running code.",
      },
      {
        name: "interrogate",
        autoEligible: false,
        when: "Adversarial multi-model review. Critics try to break your change; only proven bugs survive.",
      },
      {
        name: "thermos",
        autoEligible: false,
        when: "Run both deep branch audits (/thermo-nuclear-review and code quality) together and merge results.",
      },
      {
        name: "thermo-nuclear-review",
        autoEligible: false,
        when: "Strict branch audit for bugs, breaking changes, security holes, and leftover rollout switches.",
      },
      {
        name: "thermo-nuclear-code-quality-review",
        autoEligible: false,
        when: "Harsh maintainability audit flagging giant files, weak structure, and tangled logic.",
      },
      {
        name: "benchmark-checklist",
        autoEligible: false,
        when: "Vet any performance speedup or regression number before reporting or acting on it.",
      },
      {
        name: "tdd",
        autoEligible: false,
        when: "Write a focused failing test before fixing a bug when asked or when a cheap test exists.",
      },
      {
        name: "create-verification-skill",
        autoEligible: false,
        when: "Create a project-specific skill that drives your real app like a user and captures proof.",
      },
      {
        name: "maintain-verification-skill",
        autoEligible: false,
        when: "Audit and refresh your project verification skill and feature map so live checks stay true.",
      },
      {
        name: "create-formal-verification-skill",
        autoEligible: false,
        when: "Build a formal verification skill to prove critical retries, concurrency, or state logic.",
      },
      {
        name: "maintain-formal-verification-skill",
        autoEligible: false,
        when: "Sync formal models with recent code edits and separate model drift from real bugs.",
      },
      {
        name: "statechart",
        autoEligible: false,
        when: "Run a formal verification model or proof check and draw bug paths or proof trees plainly.",
      },
    ],
  },
  {
    title: "Clean up code and writing",
    subtitle: "Remove AI clutter, noisy comments, and robotic phrasing before review.",
    skills: [
      {
        name: "deslop",
        autoEligible: true,
        when: "Remove AI code bloat from your branch diff before committing. Runs automatically.",
      },
      {
        name: "no-comments",
        autoEligible: false,
        when: "Run comment-sicko to delete pointless comments directly and flag workaround code or suppressions, then fix accepted ones.",
      },
      {
        name: "typescript-best-practices",
        autoEligible: false,
        when: "Apply strict, clean TypeScript patterns when reading or editing .ts or .tsx files.",
      },
      {
        name: "unslop",
        autoEligible: false,
        when: "Strip robotic AI writing patterns, buzzwords, and filler from any document or message.",
      },
      {
        name: "technical-writing",
        autoEligible: false,
        when: "Tighten docs, READMEs, PR descriptions, and commit messages for fast first-read clarity.",
      },
    ],
  },
  {
    title: "Fix and ship Pull Requests (PRs)",
    subtitle: "Route to GitHub or Cursor Origin, fix red checks or conflicts, and recap work.",
    skills: [
      {
        name: "origin-forge",
        autoEligible: true,
        when: "Routes GitHub projects to gh and Cursor Origin projects to origin. Never cross-routes.",
      },
      {
        name: "fix-ci",
        autoEligible: true,
        when: "Find failing automated checks on your PR, inspect logs, and apply focused fixes.",
      },
      {
        name: "fix-merge-conflicts",
        autoEligible: true,
        when: "Resolve merge conflicts non-interactively, rebuild, run tests, and finish cleanly.",
      },
      {
        name: "get-pr-comments",
        autoEligible: true,
        when: "Fetch review comments from your active PR and summarize them into action items.",
      },
      {
        name: "make-pr-easy-to-review",
        autoEligible: true,
        when: "Clean noisy commits, sharpen PR descriptions, and add reviewer notes without behavior edits.",
      },
      {
        name: "what-did-i-get-done",
        autoEligible: true,
        when: "Summarize what you built and shipped (saved commits) over a chosen time window into a crisp status update.",
      },
    ],
  },
];

export const AUTO_STARTUP_CARDS = [
  {
    title: "At chat start: SessionStart hook",
    detail:
      "hooks/session-start.mjs runs silently when a chat opens. It detects GitHub (gh) vs. Cursor Origin (origin) and checks for saved resume notes (decisions.tsv, .pstack/resume.md, .pstack/plans/*.md, .audit/*.tsv). Opt out with PSTACK_SESSION_HOOK=off.",
  },
  {
    title: "Every task: rules/AGENTS.md & safety pause",
    detail:
      "Turns on /poteto-mode for non-trivial work, delegates coding to helpers, and runs cleanup plus live proof before finishing. Proceeds on reversible steps; always stops to ask before deploys, deleted data, shared force-pushes, or outside messages.",
  },
];

export const AGENTS = [
  {
    name: "pstack-orchestrator",
    role: "Top-level coordinator owning the playbook, pre-finish checks, decision log, and subagent delegation.",
  },
  {
    name: "poteto-agent",
    role: "Focused coding helper for implementation slices. Follows strict worker rules and proves its changes before reporting back.",
  },
  {
    name: "pstack-verifier",
    role: "Independent proof-checker that never wrote the code. Tests the real app or artifact and emits PASS, PASS+NOTES, or FAIL.",
  },
  {
    name: "comment-sicko",
    role: "Comment cleaner run by /no-comments and pre-finish checks. Deletes pointless comments directly and flags confusing workaround code or suppressions without touching how the app works. Normal cleanup, not an error.",
  },
  {
    name: "pstack-designer",
    role: "Workflow architect paired with /automate-goal. Interviews you to build custom helpers, skills, /automation desktop background schedules, or /schedule in-chat timers.",
  },
];

export const PLAYBOOK_FAMILIES = [
  {
    title: "Plan and build (6)",
    summary: "New features, bug fixes, safe restructuring, prototypes, multi-PR plans, or skill edits.",
    slugs: ["feature", "bug-fix", "refactoring", "prototype", "multi-phase-plan", "authoring-a-skill"],
  },
  {
    title: "Investigate and speed up (5)",
    summary: "Read-only answers, live process checks, saved trace analysis, and measured speed gains.",
    slugs: ["investigation", "runtime-forensics", "trace-forensics", "perf-issue", "hillclimb"],
  },
  {
    title: "Prove quality and visual match (2)",
    summary: "Blinded approach comparisons or pixel-exact visual checks against a baseline.",
    slugs: ["eval", "visual-parity"],
  },
  {
    title: "Ship and clean up PRs (4)",
    summary: "Open ready PRs (never drafts), clear checks, land green stacks, and clean worktrees.",
    slugs: ["opening-a-pr", "babysit", "shipping", "worktree-cleanup"],
  },
  {
    title: "Run unattended and resume (5)",
    summary: "Drive to a done condition, run parallel PR owners, pause cleanly, or resume prior trails.",
    slugs: ["autonomous-run", "autopilot-full", "autopilot-stack", "pause-safely", "session-pickup"],
  },
];

export const PRINCIPLE_PILLARS = [
  {
    title: "Core engineering (10)",
    summary: "Keep diffs small, design data shapes first, delete dead weight before adding, put user experience first, compare prototypes, and script repeat work.",
    skills: [
      "principle-laziness-protocol",
      "principle-foundational-thinking",
      "principle-redesign-from-first-principles",
      "principle-attack-the-premise",
      "principle-subtract-before-you-add",
      "principle-minimize-reader-load",
      "principle-outcome-oriented-execution",
      "principle-experience-first",
      "principle-exhaust-the-design-space",
      "principle-build-the-lever",
    ],
  },
  {
    title: "Architecture (6)",
    summary: "Use clear data structures, validate at outer edges, make invalid states impossible, keep retries safe, delete legacy paths, and avoid shared state.",
    skills: [
      "principle-model-the-domain",
      "principle-boundary-discipline",
      "principle-type-system-discipline",
      "principle-make-operations-idempotent",
      "principle-migrate-callers-then-delete-legacy-apis",
      "principle-separate-before-serializing-shared-state",
    ],
  },
  {
    title: "Verification (5)",
    summary: "Prove behavior on the real artifact, fix root causes, verify small units in order, test observable outcomes, and explain what limits metrics.",
    skills: [
      "principle-prove-it-works",
      "principle-fix-root-causes",
      "principle-sequence-verifiable-units",
      "principle-test-behavior-not-implementation",
      "principle-explain-the-number",
    ],
  },
  {
    title: "Delegation (2)",
    summary: "Keep the main chat light by offloading bulk reads to helpers, and act on reversible steps without nagging.",
    skills: ["principle-guard-the-context-window", "principle-never-block-on-the-human"],
  },
  {
    title: "Meta (1)",
    summary: "When you repeat an instruction twice, turn it into an automated lint, check, or script.",
    skills: ["principle-encode-lessons-in-structure"],
  },
];

export const CLOSE_CALLS = [
  {
    title: "1. Shaping an idea before coding",
    options: [
      { cmd: "/sharpen", text: "Idea feels vague. Makes the goal deeper (not bigger) and rewrites your prompt." },
      { cmd: "/reframe", text: "Know what you want plainly and want the real expert terms from other fields." },
      { cmd: "/in-your-own-words", text: "Goal is clear; ask the AI to prove it understood before writing any code." },
    ],
  },
  {
    title: "2. Catching up after stepping away",
    options: [
      { cmd: "/ketchup", text: "Stepped away in this same chat. Lists recent changes plus waiting decisions." },
      { cmd: "/ketchup-video", text: "Same as /ketchup, delivered as a short subtitled slide video plus waiting calls." },
      { cmd: "/recall", text: "Opened a new chat today. Rebuilds context from prior chats and project state. (If saved resume notes exist, session-pickup runs automatically.)" },
    ],
  },
  {
    title: "3. Explaining code or cutting jargon",
    options: [
      { cmd: "/bro", text: "Last reply had too much jargon. Restates that last message in plain English." },
      { cmd: "/how", text: "Traces how a feature runs step by step or shows which folder owns new code." },
      { cmd: "/why", text: "Checks project history to explain why a past decision or workaround exists." },
      { cmd: "/teach", text: "Runs /how and /why together into one clear, paced lesson on the whole part." },
    ],
  },
  {
    title: "4. Running parallel helpers",
    options: [
      { cmd: "/arena", text: "Runs 2 to 3 competing drafts on the SAME task, picks the winner, and blends top pieces." },
      { cmd: "/swarm", text: "Splits DIFFERENT independent tasks (folders, files, checks) across helpers into one report." },
    ],
  },
  {
    title: "5. Teaching the AI to do better next time",
    options: [
      { cmd: "/correct", text: "Repeats a project bug. Adds real code, type checks, lints, or tests to block it permanently." },
      { cmd: "/reflect", text: "Found a lesson in this chat. Reads the transcript and proposes edits to update an existing skill." },
      { cmd: "/no-prose", text: "Instruction docs grew bloated. Turns rules into real checks and trims unneeded text, checking that every cut still works." },
      { cmd: "/automate-me", text: "Captures your personal working style from recent chats into a reusable personal mode skill." },
    ],
  },
  {
    title: "6. Checking work before shipping",
    options: [
      { cmd: "/blast-radius", text: "Small change safety check. Finds hidden breakage outside the diff and proves safety live." },
      { cmd: "/interrogate", text: "Adversarial multi-model stress test. Critics try to break your change; only proven bugs survive." },
      { cmd: "/thermos", text: "Full deep branch audit. Runs security and bug review (/thermo-nuclear-review) and quality review together." },
    ],
  },
  {
    title: "7. Cleaning up code, comments, and prose",
    options: [
      { cmd: "/deslop", text: "Cleans AI code bloat (dead wrappers, extra fallbacks, style drift) from your diff. Runs automatically." },
      { cmd: "/no-comments", text: "Runs comment-sicko to delete pointless comments directly and flag confusing workaround code or suppressions, then fixes accepted ones. Runs automatically." },
      { cmd: "/unslop", text: "Cleans robotic phrasing, buzzwords, and filler out of human-facing docs or replies." },
    ],
  },
];

export const PLUGIN_INVENTORY_STRIP =
  "Inside pstack-antigravity (all pre-installed): 60 core tools + 5 Pull Request and CI helpers + 3 deep review tools + 4 Antigravity-native tools = 72 skills, plus 22 playbooks, 5 specialist helpers, and 1 startup hook.";

export const OPT_OUT_NOTE =
  "Optional settings: set PSTACK_SESSION_HOOK=off (or \"sessionHook\": false in ~/.config/pstack/antigravity-models.json) to skip the startup hook, or install with --no-custom-agents to use built-in helpers only.";

export const GLOSSARY = [
  {
    term: "branch",
    definition: "A separate copy of project history where you make changes safely without affecting the main version.",
  },
  {
    term: "CI (automated checks)",
    definition: "Automated tests, builds, and style checks that run on a PR before it can be merged.",
  },
  {
    term: "comment audit",
    definition: "A pre-finish check where comment-sicko deletes pointless comments directly and flags confusing workaround code or suppressions without changing how the app works.",
  },
  {
    term: "commit",
    definition: "One saved checkpoint of code changes with a short message explaining what changed.",
  },
  {
    term: "decisions.tsv",
    definition: "A plain tab-separated log file recording each decision, reason, proof, and outcome during long runs.",
  },
  {
    term: "diff",
    definition: "The exact line-by-line list of additions and deletions between two versions of code.",
  },
  {
    term: "forge",
    definition: "The code hosting service where PRs live: GitHub (gh) or Cursor Origin (origin).",
  },
  {
    term: "formal verification",
    definition: "Mathematical model checking or proofs that test every possible state of critical code, beyond sample tests.",
  },
  {
    term: "hook",
    definition: "A small automatic script that runs on an event, such as SessionStart when a new chat opens.",
  },
  {
    term: "lint",
    definition: "An automated code checker that flags common bugs, unsafe patterns, or style issues early.",
  },
  {
    term: "merge conflict",
    definition: "When two branches edited the same lines differently and need a clean combined version.",
  },
  {
    term: "playbook",
    definition: "One of 22 built-in step-by-step checklists that guides how the AI handles a type of task.",
  },
  {
    term: "PR (Pull Request)",
    definition: "A packaged set of branch commits proposed for review and automated checks before joining the main code.",
  },
  {
    term: "prompt",
    definition: "The message or instruction you type to tell the AI what you want done.",
  },
  {
    term: "skill",
    definition: "One of 72 reusable instruction modules invoked by a slash command or loaded automatically when relevant.",
  },
  {
    term: "subagent",
    definition: "A separate helper AI launched to handle a focused slice of work while keeping your main chat clean.",
  },
  {
    term: "suppression",
    definition: "A special code tag that silences a lint or type check warning, audited closely before shipping.",
  },
  {
    term: "transcript",
    definition: "The saved record of messages and tool runs from a chat session, read by /recall and /reflect.",
  },
  {
    term: "type check",
    definition: "An automated check verifying that data shapes and function inputs match before the app runs.",
  },
  {
    term: "worktree",
    definition: "An isolated folder checked out to a separate branch so parallel work does not collide with your main folder.",
  },
];
