"""Train the language model on invented theorems.

    python scripts/make_examples.py --seeds 1 40000
    python scripts/train.py --hours 1.5

Runs on a CPU. The learning rate is tied to the time budget, not to a number of epochs. One theorem
in 128 is held out, chosen by a hash of its text; ``scripts/ablation.py`` tests the model on those.
Benchmark problems that happen to be among the invented theorems are left out.
"""

from __future__ import annotations

import argparse
import gzip
import json
import math
import os
import random
import time
import zlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

from porism.language import parse, read_problems
from porism.model import (
    ANSWERS,
    CODE,
    MAX_POINTS,
    OLD,
    PAD,
    STOP,
    WORDS,
    Model,
    Shape,
    TooLong,
    answer,
    question,
)

LONGEST = 288
BEGINS, ASKS, RATIO = CODE[":"], CODE["?"], CODE["eqratio"]


def is_held_out(problem: str) -> bool:
    """Whether a theorem is kept away from the model."""
    return zlib.crc32(problem.encode()) % 128 == 0


def encode(lines: list[str]) -> list[tuple[bytes, bytes, bool]]:
    """Examples as token strings; those the model cannot write are left out."""
    out = []
    for line in lines:
        problem, auxiliary = json.loads(line)
        calls = [c.split()[0] for a in auxiliary for c in a.split("= ")[1].split(", ")]
        if len(auxiliary) > 4 or not set(calls) <= set(ANSWERS):
            continue
        try:
            pair = bytes(question(parse(problem))), bytes(answer(problem, auxiliary))
        except TooLong:
            continue
        if len(pair[0]) + len(pair[1]) <= LONGEST:
            out.append((*pair, is_held_out(problem)))
    return out


def load(path: Path) -> tuple[dict[bytes, list[bytes]], dict[bytes, list[bytes]]]:
    """The answers known for every statement: to learn from, and held out."""
    with gzip.open(path, "rt") as handle:
        lines = handle.readlines()
    learn: dict[bytes, list[bytes]] = {}
    held: dict[bytes, list[bytes]] = {}
    with ProcessPoolExecutor() as pool:
        for found in pool.map(encode, [lines[i : i + 2000] for i in range(0, len(lines), 2000)]):
            for q, a, apart in found:
                (held if apart else learn).setdefault(q, []).append(a)
    return {q: a for q, a in learn.items() if q not in held}, held


def one_epoch(learn: dict[bytes, list[bytes]], rng: random.Random) -> list[tuple[bytes, bytes]]:
    """Every statement once with one of its answers, preferably a short one.

    Statements about eight points or more come twice, and equal ratios, which are easy to invent,
    every other time.
    """
    out = []
    for q, answers in learn.items():
        times = 2 if q.count(BEGINS) + sum(OLD <= t for t in q[: q.index(BEGINS)]) - 1 >= 8 else 1
        if q[q.index(ASKS) + 1] == RATIO:
            times -= rng.random() < 0.5
        if times:
            weights = [0.5 ** a.count(STOP) for a in answers]
            out += [(q, a) for a in rng.choices(answers, weights, k=times)]
    rng.shuffle(out)
    return out


def benchmark_statements(paths: list[Path]) -> set[bytes]:
    """The statements of benchmark files, as the model would read them."""
    out = set()
    for path in paths:
        for _, text in read_problems(str(path)):
            try:
                out.add(bytes(question(parse(text))))
            except TooLong:
                continue
    return out


def batch(pairs: list, rng: np.random.Generator) -> tuple[torch.Tensor, ...]:
    """Tokens, targets (-100 where nothing is asked) and statement lengths, with fresh names."""
    n, width = len(pairs), max(len(q) + len(a) for q, a in pairs)
    tokens = np.full((n, width), PAD, dtype=np.int64)
    target = np.full((n, width), -100, dtype=np.int64)
    asked = np.zeros(n, dtype=np.int64)
    for i, (q, a) in enumerate(pairs):
        tokens[i, : len(q) + len(a)] = np.frombuffer(q + a, dtype=np.uint8)
        target[i, len(q) - 1 : len(q) + len(a) - 1] = np.frombuffer(a, dtype=np.uint8)
        asked[i] = len(q)
    names = np.tile(np.arange(len(WORDS)), (n, 1))
    names[:, OLD : OLD + MAX_POINTS] = OLD + np.argsort(rng.random((n, MAX_POINTS)), 1)
    rows = np.arange(n)[:, None]
    renamed = np.where(target >= 0, names[rows, np.maximum(target, 0)], target)
    return torch.from_numpy(names[rows, tokens]), torch.from_numpy(renamed), torch.from_numpy(asked)


def loss_of(model: Model, data: tuple[torch.Tensor, ...]) -> torch.Tensor:
    tokens, target, asked = data
    logits, _ = model(tokens, asked)
    return F.cross_entropy(logits.flatten(0, 1).float(), target.flatten(), ignore_index=-100)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path("data/synthetic/examples.jsonl.gz"))
    parser.add_argument("--out", type=Path, default=Path("src/porism/model.pt"))
    parser.add_argument("--hours", type=float, default=1.5)
    parser.add_argument("--batch", type=int, default=96)
    parser.add_argument("--rate", type=float, default=1.5e-3)
    parser.add_argument("--width", type=int, default=256)
    parser.add_argument("--layers", type=int, default=5)
    args = parser.parse_args()
    torch.manual_seed(0)
    torch.set_num_threads(os.cpu_count() or 1)
    shuffler, rng = random.Random(0), np.random.default_rng(0)

    learn, held = load(args.data)
    known = benchmark_statements(sorted(Path("data").glob("**/*.txt")))
    print(f"{len(known & learn.keys())} invented theorems are benchmark problems and left out")
    learn = {q: a for q, a in learn.items() if q not in known}
    checks = [(q, min(a, key=len)) for q, a in held.items()]
    model = Model(Shape(width=args.width, layers=args.layers))
    count = sum(p.numel() for p in model.parameters())
    print(
        f"{len(learn)} statements with {sum(map(len, learn.values()))} answers, "
        f"{len(held)} statements held out, {count / 1e6:.2f} M parameters",
        flush=True,
    )

    decay = [p for p in model.parameters() if p.dim() > 1]
    rest = [p for p in model.parameters() if p.dim() <= 1]
    groups = [{"params": decay, "weight_decay": 0.05}, {"params": rest, "weight_decay": 0.0}]
    optimizer = torch.optim.AdamW(groups, lr=args.rate, betas=(0.9, 0.98))
    checks.sort(key=lambda p: len(p[0]))
    checks = [batch(checks[i : i + 200], rng) for i in range(0, len(checks), 200)]
    start, step, epoch, log = time.time(), 0, 0, []
    budget = args.hours * 3600
    while time.time() - start < budget:
        epoch += 1
        pairs = one_epoch(learn, shuffler)
        # batches of similar length, drawn in random order
        pools = [pairs[i : i + 50 * args.batch] for i in range(0, len(pairs), 50 * args.batch)]
        batches = []
        for pool in pools:
            pool.sort(key=lambda p: len(p[0]))
            batches += [pool[i : i + args.batch] for i in range(0, len(pool), args.batch)]
        shuffler.shuffle(batches)
        for pairs_ in batches:
            spent = (time.time() - start) / budget
            if spent >= 1:
                break
            warm = min(1.0, (step + 1) / 400)
            for group in optimizer.param_groups:
                group["lr"] = args.rate * warm * (0.02 + 0.98 * (1 + math.cos(math.pi * spent)) / 2)
            model.train()
            with torch.autocast("cpu", dtype=torch.bfloat16):
                loss = loss_of(model, batch(pairs_, rng))
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            log.append(loss.item())
            step += 1
            if step % 250 == 0:
                model.eval()
                with torch.inference_mode(), torch.autocast("cpu", dtype=torch.bfloat16):
                    valid = sum(loss_of(model, c).item() for c in checks) / len(checks)
                minutes = (time.time() - start) / 60
                print(
                    f"{minutes:6.1f} min  step {step}  epoch {epoch}  "
                    f"train {sum(log) / len(log):.3f}  held out {valid:.3f}",
                    flush=True,
                )
                log.clear()
                model.save(args.out)
    model.save(args.out)
    print(f"saved {args.out}: {args.out.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
