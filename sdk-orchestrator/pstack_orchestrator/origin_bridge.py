from __future__ import annotations

import json
import os
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal, Optional

ForgeKind = Literal["origin", "gh", "none"]


@dataclass(frozen=True)
class ForgeStatus:
    forge: ForgeKind
    origin_binary: Optional[str]
    gh_binary: Optional[str]
    remote_url: str
    is_origin_remote: bool
    is_github_remote: bool
    authenticated: Optional[bool]


def resolve_forge(
    *,
    is_origin_remote: bool,
    is_github_remote: bool,
    origin_binary: Optional[str],
    origin_authenticated: Optional[bool],
    gh_binary: Optional[str],
) -> ForgeKind:
    if is_origin_remote:
        return "origin"
    if is_github_remote:
        return "gh"
    if origin_binary and origin_authenticated is True:
        return "origin"
    if gh_binary:
        return "gh"
    return "none"


class OriginAuthRequiredError(RuntimeError):
    pass


class OriginBridge:
    def __init__(self, workspace: Path) -> None:
        self.workspace = workspace.resolve()

    @staticmethod
    def _enriched_env() -> dict[str, str]:
        env = dict(os.environ)
        extra = [
            str(Path.home() / ".local" / "bin"),
            "/usr/local/bin",
            "/opt/homebrew/bin",
        ]
        current = env.get("PATH", "")
        env["PATH"] = ":".join([*extra, current]) if current else ":".join(extra)
        return env

    @classmethod
    def find_origin_binary(cls) -> Optional[str]:
        candidates = [
            Path.home() / ".local" / "bin" / "origin",
            Path("/usr/local/bin/origin"),
            Path("/opt/homebrew/bin/origin"),
        ]
        for cand in candidates:
            try:
                if cand.exists() and os.access(cand, os.X_OK):
                    return str(cand)
            except OSError:
                continue
        try:
            return shutil.which("origin", path=cls._enriched_env()["PATH"])
        except OSError:
            return None

    @classmethod
    def find_gh_binary(cls) -> Optional[str]:
        return shutil.which("gh", path=cls._enriched_env()["PATH"])

    def _run(
        self,
        cmd: list[str],
        check: bool = False,
        timeout: int = 30,
    ) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            cmd,
            cwd=str(self.workspace),
            env=self._enriched_env(),
            capture_output=True,
            text=True,
            timeout=timeout,
            check=check,
        )

    def git_remote_url(self, remote: str = "origin") -> str:
        proc = self._run(["git", "remote", "get-url", remote])
        return proc.stdout.strip() if proc.returncode == 0 else ""

    def detect(self) -> ForgeStatus:
        origin_bin = self.find_origin_binary()
        gh_bin = self.find_gh_binary()
        remote_url = self.git_remote_url("origin")
        remote_lower = remote_url.lower()
        is_origin_remote = "origin.cursor.com" in remote_lower
        is_github_remote = "github.com" in remote_lower

        authenticated: Optional[bool] = None
        if origin_bin:
            try:
                proc = self._run([origin_bin, "auth", "status"], timeout=10)
                authenticated = proc.returncode == 0
            except (PermissionError, OSError, subprocess.TimeoutExpired):
                authenticated = None

        forge = resolve_forge(
            is_origin_remote=is_origin_remote,
            is_github_remote=is_github_remote,
            origin_binary=origin_bin,
            origin_authenticated=authenticated,
            gh_binary=gh_bin,
        )

        return ForgeStatus(
            forge=forge,
            origin_binary=origin_bin,
            gh_binary=gh_bin,
            remote_url=remote_url,
            is_origin_remote=is_origin_remote,
            is_github_remote=is_github_remote,
            authenticated=authenticated,
        )

    def list_my_prs(self) -> list[dict[str, Any]]:
        status = self.detect()
        if status.forge == "origin":
            if not status.origin_binary:
                raise OriginAuthRequiredError(
                    "Cursor Origin remote detected, but 'origin' CLI is not installed. "
                    "Install with: curl -fsSL https://downloads.cursor.com/origin/install.sh | sh"
                )
            proc = self._run(
                [
                    status.origin_binary,
                    "pr",
                    "list",
                    "--author",
                    "@me",
                    "--state",
                    "all",
                    "--limit",
                    "100",
                    "--json",
                    "number,status,headRef",
                ]
            )
            if proc.returncode != 0:
                raise OriginAuthRequiredError(
                    f"origin pr list failed ({proc.stderr.strip()}). Run `origin auth login` and retry."
                )
            raw = json.loads(proc.stdout or "[]")
            return [
                {"number": item["number"], "state": item.get("status", ""), "head": item.get("headRef", "")}
                for item in raw
            ]

        if status.forge == "gh" and status.gh_binary:
            proc = self._run(
                [
                    status.gh_binary,
                    "pr",
                    "list",
                    "--author",
                    "@me",
                    "--state",
                    "all",
                    "--limit",
                    "100",
                    "--json",
                    "number,state,headRefName",
                ]
            )
            if proc.returncode != 0:
                return []
            raw = json.loads(proc.stdout or "[]")
            return [
                {
                    "number": item["number"],
                    "state": str(item.get("state", "")).lower(),
                    "head": item.get("headRefName", ""),
                }
                for item in raw
            ]
        return []

    def view_pr(self, pr_number: int) -> str:
        status = self.detect()
        if status.forge == "origin" and status.origin_binary:
            proc = self._run([status.origin_binary, "pr", "view", str(pr_number), "--checks"])
            return proc.stdout if proc.returncode == 0 else proc.stderr
        if status.forge == "gh" and status.gh_binary:
            proc = self._run(
                [
                    status.gh_binary,
                    "pr",
                    "view",
                    str(pr_number),
                    "--json",
                    "number,title,state,baseRefName,headRefName,statusCheckRollup",
                ]
            )
            return proc.stdout if proc.returncode == 0 else proc.stderr
        return "No supported forge CLI (origin or gh) available."
