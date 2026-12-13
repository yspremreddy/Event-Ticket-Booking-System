#!/usr/bin/env python3
"""Copy this project's raw Claude Code session logs into prompts/, redacting only personal details.

The brief allows redacting credentials, personal information and local file paths, and
nothing else, so this is a plain text substitution on the original JSONL; every other byte
is kept. The terms come from this machine (home folder, $USER, hostname, git email) plus
PROMPTS_REDACT="Name One,Name Two", so the repository never contains them.

    PROMPTS_REDACT="First Last,First" python3 scripts/export-prompts.py
"""

import json
import os
import re
import shutil
import socket
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "prompts"
HOME = str(Path.home())
LOGS = Path(HOME) / ".claude" / "projects" / re.sub(r"[^A-Za-z0-9]", "-", str(ROOT))


def redactions() -> list[tuple[re.Pattern[str], str]]:
    user = os.environ.get("USER", "")
    email = subprocess.run(["git", "config", "user.email"], capture_output=True, text=True, cwd=ROOT).stdout.strip()
    host = socket.gethostname().removesuffix(".local")
    pairs: list[tuple[str, str]] = [(HOME, "~"), (f"-Users-{user}-", "-Users-[user]-")]
    pairs += [(email, "[email]"), (host, "[host]"), (user, "[user]")]
    pairs += [(term.strip(), "[name]") for term in os.environ.get("PROMPTS_REDACT", "").split(",")]
    pairs = sorted({(t, r) for t, r in pairs if len(t) >= 3}, key=lambda p: -len(p[0]))  # longest first
    return [(re.compile(re.escape(term), re.IGNORECASE), replacement) for term, replacement in pairs]


def base64_blobs(value: object) -> list[str]:
    """Image/document payloads, which must survive redaction untouched."""
    if isinstance(value, dict):
        if value.get("type") == "base64" and isinstance(value.get("data"), str):
            return [value["data"]]
        return [blob for child in value.values() for blob in base64_blobs(child)]
    if isinstance(value, list):
        return [blob for child in value for blob in base64_blobs(child)]
    return []


def redact_file(source: Path, target: Path, rules: list[tuple[re.Pattern[str], str]]) -> int:
    count = 0
    target.parent.mkdir(parents=True, exist_ok=True)
    with source.open(encoding="utf-8") as src, target.open("w", encoding="utf-8") as dst:
        for number, line in enumerate(src, 1):
            original = line
            for pattern, replacement in rules:
                line, n = pattern.subn(replacement, line)
                count += n
            if line != original and line.strip():
                if base64_blobs(json.loads(line)) != base64_blobs(json.loads(original)):
                    sys.exit(f"{source.name}:{number}: a redaction would alter base64 data; aborting")
            dst.write(line)
    return count


def main() -> None:
    if not LOGS.is_dir():
        sys.exit(f"No Claude Code logs found at {LOGS}")
    rules = redactions()
    sources = sorted(p for p in LOGS.rglob("*") if p.is_file() and p.suffix in {".jsonl", ".json"})
    for stale in OUT.glob("*"):
        if stale.name != "README.md":
            shutil.rmtree(stale) if stale.is_dir() else stale.unlink()
    for source in sources:
        target = OUT / source.relative_to(LOGS)
        print(f"{source.relative_to(LOGS)}: {redact_file(source, target, rules)} redactions")


if __name__ == "__main__":
    main()
