"""Command line: ``porism prove``, ``discover``, ``check``, ``generalize`` and ``bench``."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from porism import bench
from porism.check import ProofError, check
from porism.draw import THEMES, svg, upright
from porism.generalize import generalize
from porism.language import parse, read_problems
from porism.prose import finding, hypothesis, point, render
from porism.prover import Discovery, Finding, discover, solve

EXAMPLE = "a b c = triangle a b c; h = on_tline h b a c, on_tline h c a b ? perp a h b c"
FIGURE = (
    "a b c = triangle a b c; d = midpoint d b c; e = midpoint e c a; f = midpoint f a b; "
    "g = on_line g a d, on_line g b e; h = orthocenter h a b c; o = circumcenter o a b c"
)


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


def _problem(argument: str) -> tuple[str, str]:
    """Name and text of a problem, given as itself or as FILE:NAME."""
    path, _, wanted = argument.rpartition(":")
    if not path or not Path(path).is_file():
        return "", argument
    matches = [(n, t) for n, t in read_problems(path) if wanted in n]
    if not matches:
        sys.exit(f"no problem in {path} is called {wanted}")
    return next(((n, t) for n, t in matches if n == wanted), matches[0])


def _suggestions(text: str) -> list[str]:
    """What the language model would add to the figure, the likeliest first."""
    try:
        from porism.model import Model, ideas
    except ModuleNotFoundError as error:
        sys.exit(f"the language model needs {error.name}: pip install torch numpy")
    return ideas(Model.load(), text, 64)


def _prove(args: argparse.Namespace) -> int:
    name, text = _problem(args.problem)
    ideas = _suggestions(text) if args.model else []
    result = solve(text, name=name, ideas=ideas, **_options(args))
    if not result.proof:
        print(f"{result.status} after {result.attempts} attempts, {result.seconds:.1f} s")
        return 1
    print(render(result.proof))
    points = ", ".join(result.auxiliary)
    found = f"with {points}; attempt {result.attempts}" if points else "no auxiliary point"
    print(f"\nproved: {found}, {result.seconds:.3f} s")
    if args.json:
        Path(args.json).write_text(json.dumps(result.proof), encoding="utf-8")
    if args.svg:
        added = [clause.partition(" =")[0] for clause in result.auxiliary]
        proof = result.proof | {"points": upright(result.proof["points"], parse(text))}
        drawing = svg(proof, args.theme, title=name, auxiliary=added)
        Path(args.svg).write_text(drawing, encoding="utf-8")
    if not args.no_check:
        report = check(result.proof, text)
        print(
            f"verified: {report.hypotheses} hypotheses, {report.deductions} deductions, "
            f"{report.diagrams} fresh diagrams"
        )
    return 0


def _discover(args: argparse.Namespace) -> int:
    name, text = _problem(args.figure)
    try:
        found = discover(text, limit=args.limit)
    except ValueError as error:
        print(error, file=sys.stderr)
        return 1
    if name:
        print(f"{name}\n")
    listed = found.facts + (found.more if args.more else [])
    column = min(max((len(finding(fact)) for fact in listed), default=0), 60)
    for number, fact in enumerate(listed, 1):
        if number == len(found.facts) + 1:
            print("\nand from these at once:")
        print(f"{number:>4}  {finding(fact):<{column}}  {_depth(found, fact, args)}".rstrip())
    if not listed:
        print("nothing that its construction does not say")
    if found.figure.goal:
        place = "not in the list" if found.asked is None else f"number {found.asked}"
        print(f"\nthe question, {hypothesis(found.figure.goal)}: {place}")
    return 0


def _depth(found: Discovery, fact: Finding, args: argparse.Namespace) -> str:
    """How deep a theorem lies: rounds of theorems, or the length of its proof."""
    if not args.prove:
        if fact.level is None:
            return "needs a new point"
        return "one round of theorems" if fact.level == 1 else f"{fact.level} rounds"
    steps, points = 0, 0
    for text in found.problems(fact):
        result = solve(text, attempts=args.attempts, seed=args.seed)
        if not result.proof:
            return f"{result.status} after {result.attempts} attempts"
        steps += check(result.proof, text).deductions
        points += len(result.auxiliary)
    new = f", {points} new point{'s' * (points > 1)}" if points else ""
    return f"proved and verified: {steps} step{'s' * (steps != 1)}{new}"


def _check(args: argparse.Namespace) -> int:
    failed = 0
    asked = dict(read_problems(args.statements)) if args.statements else None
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
            if asked is not None and proof.get("name") not in asked:
                raise ProofError(f"{args.statements} has no such problem")
            report = check(proof, asked and asked[proof["name"]], seed=args.seed)
            print(f"ok    {report.name}: {report.deductions} deductions")
        except ProofError as error:
            failed += 1
            print(f"WRONG {proof.get('name', '')}: {error}")
    return min(failed, 1)


def _generalize(args: argparse.Namespace) -> int:
    found = generalize(
        _problem(args.problem)[1], attempts=args.attempts, seed=args.seed, backwards=args.backwards
    )
    if not found.result or not found.result.proof:
        print(f"the theorem itself is {found.result.status if found.result else 'open'}")
        return 1
    print(render(found.result.proof))
    print()
    if found.unused:
        print(f"nothing depends on {', '.join(map(point, found.unused))}")
    for fact in found.dropped:
        print(f"not needed: {hypothesis(fact)}")
    if not found.dropped:
        print("every hypothesis is needed" + (", or the search was too short" * bool(found.open)))
    return 0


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
    prove.add_argument("--json", metavar="FILE", help="also write the proof here")
    prove.add_argument("--svg", metavar="FILE", help="also draw the proof here, animated")
    prove.add_argument("--theme", choices=sorted(THEMES), default="light", help="of the drawing")
    prove.add_argument("--no-check", action="store_true", help="skip the independent checker")
    prove.add_argument(
        "--model", action="store_true", help="try the language model's ideas first (needs PyTorch)"
    )
    _search_options(prove)
    prove.set_defaults(run=_prove)

    find = commands.add_parser("discover", help="list what is always true about a figure")
    find.add_argument("figure", nargs="?", default=FIGURE, help="a figure, or FILE:NAME")
    find.add_argument("--limit", type=int, default=12, help="at most so many theorems (12)")
    find.add_argument("--more", action="store_true", help="also what follows from these at once")
    find.add_argument("--prove", action="store_true", help="prove each of them and check the proof")
    find.add_argument("--attempts", type=int, default=2000, help="budget for each proof (2000)")
    find.add_argument("--seed", type=int, default=1)
    find.set_defaults(run=_discover)

    verify = commands.add_parser("check", help="verify proofs with the independent checker")
    verify.add_argument("file", help="a proof (JSON) or a benchmark run (JSON lines)")
    verify.add_argument(
        "--statements", metavar="FILE", help="the problems that the proofs claim to solve"
    )
    verify.add_argument("--seed", type=int, default=0)
    verify.set_defaults(run=_check)

    drop = commands.add_parser("generalize", help="find the hypotheses a theorem does not need")
    drop.add_argument("problem", help="a problem, or FILE:NAME")
    drop.add_argument("--attempts", type=int, default=1000, help="budget per statement (1000)")
    drop.add_argument("--backwards", action="store_true", help="start with the last point")
    drop.add_argument("--seed", type=int, default=1)
    drop.set_defaults(run=_generalize)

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
