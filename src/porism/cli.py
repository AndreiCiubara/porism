"""Command line: ``porism prove``, ``porism check``, ``porism bench``."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from porism import bench
from porism.check import ProofError, check
from porism.language import read_problems
from porism.prose import render
from porism.prover import solve

EXAMPLE = "a b c = triangle a b c; h = on_tline h b a c, on_tline h c a b ? perp a h b c"


def _search_options(parser: argparse.ArgumentParser) -> None:
    group = parser.add_argument_group("search")
    group.add_argument("--attempts", type=int, default=20_000, help="budget (default 20000)")
    group.add_argument("--points", type=int, default=4, help="auxiliary points per attempt (4)")
    group.add_argument(
        "--contest", type=int, default=64, help="candidates per point; 1 = uniform (64)"
    )
    group.add_argument("--forget", action="store_true", help="do not keep by-products")
    group.add_argument("--no-sines", action="store_true", help="switch off the law of sines")
    group.add_argument("--no-squares", action="store_true", help="switch off squared lengths")
    group.add_argument("--seed", type=int, default=1)


def _options(args: argparse.Namespace) -> dict:
    return {
        "attempts": args.attempts,
        "points": args.points,
        "contest": args.contest,
        "byproducts": not args.forget,
        "sines": not args.no_sines,
        "squares": not args.no_squares,
        "seed": args.seed,
    }


def _prove(args: argparse.Namespace) -> int:
    text, name = args.problem, ""
    path, _, wanted = text.rpartition(":")
    if path and Path(path).is_file():
        matches = [(n, t) for n, t in read_problems(path) if wanted in n]
        if not matches:
            print(f"no problem in {path} is called {wanted}", file=sys.stderr)
            return 2
        name, text = next(((n, t) for n, t in matches if n == wanted), matches[0])
    result = solve(text, name=name, **_options(args))
    if not result.proof:
        print(f"{result.status} after {result.attempts} attempts, {result.seconds:.1f} s")
        return 1
    print(render(result.proof))
    points = ", ".join(result.auxiliary)
    found = f"with {points}; attempt {result.attempts}" if points else "no auxiliary point"
    print(f"\nproved: {found}, {result.seconds:.3f} s")
    if args.json:
        Path(args.json).write_text(json.dumps(result.proof), encoding="utf-8")
    if not args.no_check:
        report = check(result.proof, text)
        print(
            f"verified: {report.hypotheses} hypotheses, {report.deductions} deductions, "
            f"{report.diagrams} fresh diagrams"
        )
    return 0


def _check(args: argparse.Namespace) -> int:
    failed = 0
    text = Path(args.file).read_text(encoding="utf-8")
    try:
        data = [json.loads(text)]
    except json.JSONDecodeError:
        data = [json.loads(line) for line in text.splitlines()]
    for item in data:
        proof = item.get("proof", item)
        if "steps" not in proof:
            continue
        try:
            report = check(proof, seed=args.seed)
            print(f"ok    {report.name}: {report.deductions} deductions")
        except ProofError as error:
            failed += 1
            print(f"WRONG {proof.get('name', '')}: {error}")
    return min(failed, 1)


def _bench(args: argparse.Namespace) -> int:
    rows = []
    options = _options(args) | {"drafts": args.drafts}
    for row in bench.run(
        args.file, options, only=args.only, verify=not args.no_check, jobs=args.jobs, out=args.out
    ):
        rows.append(row)
        mark = {True: "verified", False: "WRONG PROOF"}.get(row.get("verified"), "")
        print(
            f"{row['status']:10} {row['name']:44.44} {row.get('attempts', 0):7d} attempts "
            f"{row.get('seconds', 0):8.2f} s  {len(row.get('auxiliary', []))} points  {mark}",
            flush=True,
        )
    print(bench.summary(rows))
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="porism", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)

    prove = commands.add_parser("prove", help="prove a statement and print the proof")
    prove.add_argument("problem", nargs="?", default=EXAMPLE, help="a problem, or FILE:NAME")
    prove.add_argument("--json", help="also write the proof here")
    prove.add_argument("--no-check", action="store_true", help="skip the independent checker")
    _search_options(prove)
    prove.set_defaults(run=_prove)

    verify = commands.add_parser("check", help="verify proofs with the independent checker")
    verify.add_argument("file", help="a proof (JSON) or a benchmark run (JSON lines)")
    verify.add_argument("--seed", type=int, default=0)
    verify.set_defaults(run=_check)

    run = commands.add_parser("bench", help="run a benchmark file")
    run.add_argument("file")
    run.add_argument("--only", default="", help="problems whose name contains this")
    run.add_argument("--out", help="write JSON lines here; continues an interrupted run")
    run.add_argument("--jobs", type=int, help="problems at a time (default: all cores)")
    run.add_argument("--drafts", type=int, default=4, help="proofs to choose from; 0 = no proofs")
    run.add_argument("--no-check", action="store_true")
    _search_options(run)
    run.set_defaults(run=_bench)

    args = parser.parse_args(argv)
    return args.run(args)


if __name__ == "__main__":
    sys.exit(main())
