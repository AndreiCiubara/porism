"""Run a benchmark file: one JSON line per problem, proofs included."""

from __future__ import annotations

import json
import os
import time
from collections.abc import Iterator
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

from porism.check import ProofError, check
from porism.language import read_problems
from porism.prover import solve


def run_one(name: str, text: str, options: dict, verify: bool) -> dict:
    """Solve one problem on one core and, if asked, verify the proof with the checker."""
    try:
        result = solve(text, name=name, threads=1, **options)
    except ValueError as error:
        return {"name": name, "status": "error", "message": str(error)}
    row = {
        "name": name,
        "status": result.status,
        "attempts": result.attempts,
        "seconds": round(result.seconds, 3),
        "auxiliary": result.auxiliary,
    }
    if result.proof and verify:
        start = time.perf_counter()
        try:
            check(result.proof, text)
            row["verified"] = True
        except ProofError as error:
            row["verified"], row["message"] = False, str(error)
        row["check_seconds"] = round(time.perf_counter() - start, 3)
    if result.proof:
        row["proof"] = result.proof
    return row


def run(
    path: str | Path,
    options: dict,
    *,
    only: str = "",
    verify: bool = True,
    jobs: int | None = None,
    out: str | Path | None = None,
) -> Iterator[dict]:
    """Yield one row per problem as they finish. Rows already in ``out`` are not computed again."""
    problems = [(n, t) for n, t in read_problems(path) if only in n]
    done = {}
    if out and Path(out).exists():
        with open(out, encoding="utf-8") as handle:
            done = {row["name"]: row for row in map(json.loads, handle)}
    yield from (done[n] for n, _ in problems if n in done)
    todo = [(n, t) for n, t in problems if n not in done]
    if not todo:
        return
    if out:
        Path(out).parent.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(min(jobs or os.cpu_count() or 1, len(todo))) as pool:
        futures = [pool.submit(run_one, n, t, options, verify) for n, t in todo]
        handle = open(out, "a", encoding="utf-8") if out else None
        try:
            for future in as_completed(futures):
                row = future.result()
                if handle:
                    handle.write(json.dumps(row, separators=(",", ":")) + "\n")
                    handle.flush()
                yield row
        finally:
            if handle:
                handle.close()


def summary(rows: list[dict]) -> str:
    """One line: solved, verified, how many without auxiliary points."""
    solved = [r for r in rows if r["status"] == "proved"]
    verified = sum(bool(r.get("verified")) for r in solved)
    plain = sum(not r["auxiliary"] for r in solved)
    checked = f", {verified} proofs verified" if any("verified" in r for r in solved) else ""
    seconds = sum(r.get("seconds", 0) for r in rows)
    return (
        f"{len(solved)}/{len(rows)} proved{checked}; "
        f"{plain} need no auxiliary point; {seconds:.0f} core-seconds"
    )
