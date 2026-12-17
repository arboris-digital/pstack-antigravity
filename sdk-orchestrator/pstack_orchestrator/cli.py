from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Optional

from .config import OrchestratorConfig, default_failed_queue_path
from .orchestrator import (
    AntigravitySDKMissingError,
    PstackOrchestrator,
    format_sdk_error,
    run_async,
    sdk_runtime_exceptions,
)
from .webhook_server import drain_failed_events, load_sender_key, run_webhook_server


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="pstack-agy",
        description=(
            "Antigravity Python SDK (google-antigravity >= 0.1.24) persistent coordinator, "
            "dual-forge GitHub/Cursor Origin bridge, and Tailscale webhook server for pstack."
        ),
        epilog=(
            "Authentication: google-antigravity defaults to GEMINI_API_KEY (Gemini Developer API), "
            "or Vertex AI / Gemini Enterprise (--vertex or GOOGLE_GENAI_USE_VERTEXAI=true / "
            "GOOGLE_GENAI_USE_ENTERPRISE=true with ADC --gcp-project/--gcp-location or Express API key; "
            "local Python configs also include LiteRTAgentConfig and LocalOpenAIAgentConfig). "
            "Consumer Google AI Pro/Ultra OAuth is never used by the Python SDK."
        ),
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
        "--model",
        default=None,
        help="Explicit Gemini SDK model slug for LocalAgentConfig (default resolves from antigravity-models.json or gemini-4-hydrogen).",
    )
    parser.add_argument(
        "--no-sandbox",
        action="store_true",
        help="Disable run_command OS sandboxing (enable_sandbox=False) for restricted containers while preserving workspace confinement.",
    )
    parser.add_argument(
        "--vertex",
        action="store_true",
        help=(
            "Route google-antigravity SDK through Vertex AI / Gemini Enterprise (ADC with "
            "--gcp-project and --gcp-location or Express API key) instead of GEMINI_API_KEY "
            "on the Gemini Developer API. Consumer Google AI Pro/Ultra OAuth is never used."
        ),
    )
    parser.add_argument("--gcp-project", default=None, help="GCP project ID (with --vertex or GOOGLE_CLOUD_PROJECT).")
    parser.add_argument("--gcp-location", default=None, help="GCP location (with --vertex or GOOGLE_CLOUD_LOCATION).")

    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("doctor", help="Inspect SDK 0.1.24 readiness, auth, model, skills_paths, agy CLI, and forge CLIs (JSON).")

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
        default=default_failed_queue_path(),
        help="Path to local JSONL fallback queue for failed dispatches.",
    )
    drain_group = p_hook.add_mutually_exclusive_group()
    drain_group.add_argument(
        "--drain-failed",
        dest="drain_on_start",
        action="store_true",
        default=True,
        help="Drain queued events from --queue-file on startup (default).",
    )
    drain_group.add_argument(
        "--no-drain-on-start",
        dest="drain_on_start",
        action="store_false",
        help="Skip draining queued events from --queue-file on startup.",
    )

    p_drain = sub.add_parser(
        "drain-failed",
        help="Idempotently replay queued webhook events from failed-events.jsonl.",
    )
    p_drain.add_argument(
        "--queue-file",
        type=Path,
        default=default_failed_queue_path(),
        help="Path to local JSONL fallback queue for failed dispatches.",
    )

    return parser


def main(argv: Optional[list[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    cfg_kwargs: dict[str, object] = {
        "workspace": args.workspace.resolve(),
        "vertex": args.vertex,
        "gcp_project": args.gcp_project,
        "gcp_location": args.gcp_location,
        "model": args.model,
        "enable_sandbox": not args.no_sandbox,
    }
    if args.plugin_root is not None:
        cfg_kwargs["plugin_root"] = args.plugin_root.resolve()

    try:
        config = OrchestratorConfig(**cfg_kwargs)
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        return 2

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
            run_async(orch.run_task(args.prompt, playbook=args.playbook))
            return 0

        if args.command == "autopilot":
            res = run_async(
                orch.run_autopilot_loop(
                    goal=args.goal,
                    verify_cmd=args.verify,
                    max_iterations=args.max_iterations,
                )
            )
            print(json.dumps({"runId": res.run_id, "verified": res.verified}, indent=2))
            return 0 if res.verified else 1

        if args.command == "babysit":
            run_async(orch.babysit_pr(pr_number=args.pr, mode=args.mode))
            return 0

        if args.command == "remote-kickoff":
            print(orch.build_remote_kickoff(branch=args.branch, goal=args.goal, verify_cmd=args.verify))
            return 0

        if args.command == "drain-failed":
            summary = drain_failed_events(orch, args.queue_file)
            print(json.dumps(summary, indent=2))
            return 0 if summary["remaining"] == 0 else 1

        if args.command == "webhook":
            key = load_sender_key(args.key_file)
            print(f"pstack Antigravity webhook server listening on http://{args.host}:{args.port}/webhook")
            run_webhook_server(
                host=args.host,
                port=args.port,
                expected_key=key,
                orchestrator_config=config,
                queue_file=args.queue_file,
                drain_on_start=args.drain_on_start,
            )
            return 0

    except AntigravitySDKMissingError as exc:
        print(str(exc), file=sys.stderr)
        return 2
    except sdk_runtime_exceptions() as exc:
        print(format_sdk_error(exc), file=sys.stderr)
        return 1

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
