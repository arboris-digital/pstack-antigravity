from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

HEADER = ("ts", "phase", "decision", "why", "evidence", "result")
FORMULA_PREFIXES = ("=", "+", "-", "@")


def sanitize_cell(value: str) -> str:
    """Keep cells single-line, tab-free, and protected from spreadsheet formula injection."""
    cleaned = " ".join(value.replace("\t", " ").splitlines()).strip()
    if cleaned.startswith(FORMULA_PREFIXES):
        return f"'{cleaned}"
    return cleaned


@dataclass(frozen=True)
class DecisionRow:
    ts: str
    phase: str
    decision: str
    why: str
    evidence: str
    result: str

    def to_tsv(self) -> str:
        fields = (
            self.ts,
            self.phase,
            self.decision,
            self.why,
            self.evidence,
            self.result,
        )
        return "\t".join(sanitize_cell(f) for f in fields)


class DecisionLog:
    """Append-only manager for `decisions.tsv` shared across Cursor, Grok Bot, and Antigravity."""

    def __init__(self, path: Path) -> None:
        self.path = path

    def ensure_header(self) -> None:
        if self.path.exists() and self.path.stat().st_size > 0:
            return
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text("\t".join(HEADER) + "\n", encoding="utf-8")

    def append(
        self,
        phase: str,
        decision: str,
        why: str,
        evidence: str,
        result: str,
        ts: Optional[str] = None,
    ) -> DecisionRow:
        self.ensure_header()
        stamp = ts or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        row = DecisionRow(
            ts=stamp,
            phase=phase,
            decision=decision,
            why=why,
            evidence=evidence,
            result=result,
        )
        with self.path.open("a", encoding="utf-8") as fh:
            fh.write(row.to_tsv() + "\n")
        return row

    def start_run(self, run_id: str, note: str = "new orchestrator run") -> DecisionRow:
        existing = self.read_rows()
        if existing:
            prior_range = f"{existing[0].ts}..{existing[-1].ts}"
            why = f"prior rows {prior_range} written by earlier run(s)"
        else:
            why = "fresh decision trail"
        return self.append(
            phase="start",
            decision=note,
            why=why,
            evidence=run_id,
            result="open",
        )

    def read_rows(self) -> list[DecisionRow]:
        if not self.path.exists():
            return []
        lines = self.path.read_text(encoding="utf-8").splitlines()
        rows: list[DecisionRow] = []
        for idx, line in enumerate(lines):
            if idx == 0 and line.startswith("ts\t"):
                continue
            if not line.strip():
                continue
            parts = line.split("\t")
            while len(parts) < 6:
                parts.append("")
            rows.append(DecisionRow(*parts[:6]))
        return rows

    def tail(self, n: int = 10) -> list[DecisionRow]:
        return self.read_rows()[-n:]
