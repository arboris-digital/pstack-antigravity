from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path
from typing import Optional

from .config import OrchestratorConfig
from .orchestrator import AntigravitySDKMissingError, PstackOrchestrator
from .webhook_server import create_webhook_server, load_sender_key


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="pstack-agy",
        description="Antigravity Python SDK persistent coordinator, dual-forge GitHub/Cursor Origin bridge, and Tailscale webhook server for pstack.",
    )
    parser.add_argument(
        "--workspace",
        type=Path,
        default=Path.cwd(),
        help="Target repository workspace path (default: current directory).",
    )
    parser.add_argument(
        "--plugin-root",
        type=Path,
        default=None,
        help="Path to pstack-antigravity plugin directory (auto-detected if omitted).",
    )
    parser.add_argument(
        "--vertex",
        action="store_true",
        help="Route google-antigravity SDK through Vertex AI instead of Google AI Ultra personal auth.",
    )
    parser.add_argument("--gcp-project", default=None, help="GCP project ID (with --vertex).")
    parser.add_argument("--gcp-location", default=None, help="GCP location (with --vertex).")

    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("doctor", help="Inspect SDK, agy CLI, GitHub/Cursor Origin forge CLIs, and plugin readiness (JSON).")

    p_origin = sub.add_parser("origin-status", help="Inspect GitHub vs Cursor Origin forge status and open PRs.")
    p_origin.add_argument("--list-prs", action="store_true", help="Also list your PRs from the active forge.")

    p_run = sub.add_parser("run", help="Run a single /poteto-mode orchestrated task via google-antigravity SDK.")
    p_run.add_argument("prompt", help="Goal / prompt for the orchestrator.")
    p_run.add_argument("--playbook", default=None, help="Optional playbook name (e.g., bug-fix, feature, shipping).")

    p_auto = sub.add_parser("autopilot", help="Run a closed-loop verification autopilot until --verify exits 0.")
    p_auto.add_argument("--goal", required=True, help="Goal description.")
    p_auto.add_argument("--verify", required=True, help="Shell verification command (finish predicate).")
    p_auto.add_argument("--max-iterations", type=int, default=8, help="Max iterations before stopping (default: 8).")

    p_baby = sub.add_parser("babysit", help="Babysit a PR on GitHub or Cursor Origin.")
    p_baby.add_argument("--pr", type=int, required=True, help="PR number.")
    p_baby.add_argument("--mode", choices=["check", "threads-only", "drive"], default="check")

    p_remote = sub.add_parser(
        "remote-kickoff",
        help="Generate a standardized Antigravity Remote Project kickoff prompt for GitHub or Cursor Origin.",
    )
    p_remote.add_argument("--branch", default="main", help="Base branch to check out.")
    p_remote.add_argument("--goal", required=True, help="Goal for the Remote Agent.")
    p_remote.add_argument("--verify", default=None, help="Optional verification command.")

    p_hook = sub.add_parser(
        "webhook",
        help="Start the Tailscale-ready webhook server (Antigravity replacement for Grok Bot routines).",
    )
    p_hook.add_argument("--host", default="0.0.0.0", help="Bind host (default: 0.0.0.0 for Tailscale).")
    p_hook.add_argument("--port", type=int, default=8787, help="Bind port (default: 8787).")
    p_hook.add_argument("--key-file", type=Path, required=True, help="Path to 0600 webhook sender key file.")
    p_hook.add_argument(
        "--queue-file",
        type=Path,
        default=Path.home() / ".config" / "pstack" / "bot-ui" / "failed-events.jsonl",
        help="Path to local JSONL fallback queue for failed dispatches.",
    )

    return parser


def main(argv: Optional[list[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    cfg_kwargs = {
        "workspace": args.workspace.resolve(),
        "vertex": args.vertex,
        "gcp_project": args.gcp_project,
        "gcp_location": args.gcp_location,
    }
    if args.plugin_root is not None:
        cfg_kwargs["plugin_root"] = args.plugin_root.resolve()

    config = OrchestratorConfig(**cfg_kwargs)
    orch = PstackOrchestrator(config)

    try:
        if args.command == "doctor":
            print(json.dumps(orch.doctor(), indent=2))
            return 0

        if args.command == "origin-status":
            status = orch.origin.detect()
            out: dict[str, object] = {
                "forge": status.forge,
                "originBinary": status.origin_binary,
                "ghBinary": status.gh_binary,
                "remoteUrl": status.remote_url,
                "isOriginRemote": status.is_origin_remote,
                "isGitHubRemote": status.is_github_remote,
                "originAuthenticated": status.authenticated,
            }
            if args.list_prs:
                out["prs"] = orch.origin.list_my_prs()
            print(json.dumps(out, indent=2))
            return 0

        if args.command == "run":
            asyncio.run(orch.run_task(args.prompt, playbook=args.playbook))
            return 0

        if args.command == "autopilot":
            res = asyncio.run(
                orch.run_autopilot_loop(
                    goal=args.goal,
                    verify_cmd=args.verify,
                    max_iterations=args.max_iterations,
                )
            )
            print(json.dumps({"runId": res.run_id, "verified": res.verified}, indent=2))
            return 0 if res.verified else 1

        if args.command == "babysit":
            asyncio.run(orch.babysit_pr(pr_number=args.pr, mode=args.mode))
            return 0

        if args.command == "remote-kickoff":
            print(orch.build_remote_kickoff(branch=args.branch, goal=args.goal, verify_cmd=args.verify))
            return 0

        if args.command == "webhook":
            key = load_sender_key(args.key_file)
            server = create_webhook_server(
                host=args.host,
                port=args.port,
                expected_key=key,
                orchestrator_config=config,
                queue_file=args.queue_file,
            )
            print(f"pstack Antigravity webhook server listening on http://{args.host}:{args.port}/webhook")
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                server.shutdown()
            return 0

    except AntigravitySDKMissingError as exc:
        print(str(exc), file=sys.stderr)
        return 2

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
