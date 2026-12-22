"""A small language model that suggests auxiliary points.

The recipe is AlphaGeometry's, in miniature. The engine draws random figures and invents theorems
(:func:`porism.invent`); those it proves only with extra points become examples; a transformer
reads the statement and learns to write the points. When a proof gets stuck, the model is asked
for ideas and the engine tries them.

A statement is written as facts, not as constructions, so that two ways of drawing the same point
look alike::

    p0 p1 p2 : ; p3 : perp p3 p1 p0 p2 , perp p3 p2 p0 p1 ; ? perp p0 p3 p1 p2 =>

The answer is a list of constructions; the points it adds are called x0, x1, ... in order::

    foot p1 p0 p2 ; on_line p0 x0 on_line p1 p2 ; end

The names of the points of the statement are shuffled in every example. They carry no meaning, and
the network learns to look them up instead of learning them by heart.
"""

from __future__ import annotations

import math
from collections.abc import Iterable, Sequence
from dataclasses import asdict, dataclass
from pathlib import Path

import torch
import torch.nn.functional as F
from torch import nn

from porism.language import Fact, Problem, definitions, parse

MAX_POINTS = 40
MAX_NEW = 8
MARKS = ("pad", ":", ",", ";", "?", "=>", "end", "#")
PREDICATES = ("coll para perp cong eqangle eqratio cyclic midp simtri contri rconst aconst").split()
# what the engine's own search can write, with the number of old points each one takes
ANSWERS = {
    name: len(definitions()[name].params) - 1
    for name in (
        "on_line on_circum on_circle on_bline on_pline on_tline foot midpoint circle reflect mirror "
        "parallelogram incenter excenter orthocenter angle_bisector on_dia"
    ).split()
}
WORDS = [
    *(MARKS + tuple(PREDICATES) + tuple(ANSWERS)),
    *(f"p{i}" for i in range(MAX_POINTS)),
    *(f"x{i}" for i in range(MAX_NEW)),
]
CODE = {word: i for i, word in enumerate(WORDS)}
PAD, END, ASK, STOP = CODE["pad"], CODE["end"], CODE["=>"], CODE[";"]
OLD, NEW = CODE["p0"], CODE["x0"]


class TooLong(ValueError):
    """The problem has more points than the model knows."""


# ---------- problems as tokens ----------


def _goal(fact: Fact) -> Fact:
    """One of the many ways to write the same statement, always the same one."""
    p = fact.args
    if fact.predicate in ("coll", "cyclic"):
        return Fact(fact.predicate, tuple(sorted(p, key=_index)), fact.numbers)
    if fact.predicate in ("cong", "para", "perp"):
        pairs = sorted((_pair(p[0], p[1]), _pair(p[2], p[3])), key=lambda q: [*map(_index, q)])
        return Fact(fact.predicate, (*pairs[0], *pairs[1]), fact.numbers)
    if fact.predicate in ("eqangle", "eqratio"):
        a, b, c, d = (_pair(p[i], p[i + 1]) for i in (0, 2, 4, 6))
        ways = [(a, b, c, d), (c, d, a, b), (b, a, d, c), (d, c, b, a)]
        ways += [(x, z, y, w) for x, y, z, w in ways]  # a:b = c:d and a:c = b:d
        best = min(ways, key=lambda w: [_index(x) for q in w for x in q])
        return Fact(fact.predicate, tuple(x for q in best for x in q), fact.numbers)
    return fact


def _index(name: str) -> int:
    return int(name[1:])


def _pair(a: str, b: str) -> tuple[str, str]:
    return (a, b) if _index(a) < _index(b) else (b, a)


def _write(fact: Fact) -> list[int]:
    return [CODE[fact.predicate], *(CODE[p] for p in fact.args), *(CODE["#"] for _ in fact.numbers)]


def question(problem: Problem) -> list[int]:
    """The statement, up to the arrow."""
    if problem.goal is None:
        raise ValueError("the problem has no goal")
    if len(problem.points) > MAX_POINTS:
        raise TooLong(f"{len(problem.points)} points")
    names = {name: f"p{i}" for i, name in enumerate(problem.points)}

    def rename(fact: Fact) -> Fact:
        return Fact(fact.predicate, tuple(names[p] for p in fact.args), fact.numbers)

    out: list[int] = []
    for clause in problem.clauses:
        out += [CODE[names[p]] for p in clause.points]
        out.append(CODE[":"])
        for i, fact in enumerate(clause.facts()):
            out += [CODE[","]] if i else []
            out += _write(rename(fact))
        out.append(STOP)
    return [*out, CODE["?"], *_write(_goal(rename(problem.goal))), ASK]


def answer(problem: str, auxiliary: Iterable[str]) -> list[int]:
    """The auxiliary points as the model should write them."""
    body = problem.partition(" ? ")[0]
    old = parse(body)
    whole = parse("; ".join([body, *auxiliary]))
    names = {name: f"p{i}" for i, name in enumerate(old.points)}
    names |= {name: f"x{i}" for i, name in enumerate(whole.points[len(old.points) :])}
    out: list[int] = []
    for clause in whole.clauses[len(old.clauses) :]:
        for call in clause.calls:
            out.append(CODE[call.name])
            out += [CODE[names[p]] for p in call.args if p != clause.points[0]]
        out.append(STOP)
    return [*out, END]


def read_answer(tokens: Sequence[int], points: Sequence[str]) -> str:
    """The model's answer as clauses about the points of the original problem."""
    fresh = (f"x{i}" for i in range(1, 1000) if f"x{i}" not in points)
    added: list[str] = []
    clauses, calls, words = [], [], []
    new = next(fresh)

    def close_call() -> None:
        if words:
            definition = definitions()[words[0]]
            args = iter(words[1:])
            full = [new if p in definition.made else next(args) for p in definition.params]
            calls.append(" ".join([words[0], *full]))
            words.clear()

    for token in tokens:
        if token >= NEW:
            words.append(added[token - NEW])
        elif token >= OLD:
            words.append(points[token - OLD])
        elif token == STOP:
            close_call()
            clauses.append(f"{new} = {', '.join(calls)}")
            calls.clear()
            added.append(new)
            new = next(fresh)
        elif WORDS[token] in ANSWERS:
            close_call()
            words.append(WORDS[token])
        else:
            break
    return "; ".join(clauses)


# ---------- the network ----------


@dataclass
class Shape:
    """Size of the network."""

    width: int = 256
    heads: int = 8
    layers: int = 5
    words: int = len(WORDS)


def _rotate(x: torch.Tensor, place: torch.Tensor) -> torch.Tensor:
    """Rotary position embedding."""
    half = x.shape[-1] // 2
    speed = torch.exp(-math.log(10_000) * torch.arange(half, device=x.device) / half)
    angle = place[..., None] * speed
    cos, sin = angle.cos().to(x.dtype), angle.sin().to(x.dtype)
    a, b = x[..., :half], x[..., half:]
    return torch.cat([a * cos - b * sin, a * sin + b * cos], -1)


class Block(nn.Module):
    """Attention and a feed-forward layer."""

    def __init__(self, shape: Shape):
        super().__init__()
        self.heads = shape.heads
        self.norm1 = nn.LayerNorm(shape.width)
        self.qkv = nn.Linear(shape.width, 3 * shape.width, bias=False)
        self.out = nn.Linear(shape.width, shape.width, bias=False)
        self.norm2 = nn.LayerNorm(shape.width)
        self.up = nn.Linear(shape.width, 4 * shape.width)
        self.down = nn.Linear(4 * shape.width, shape.width)

    def forward(self, x, place, mask, past=None):
        b, t, w = x.shape
        q, k, v = self.qkv(self.norm1(x)).view(b, t, 3, self.heads, -1).permute(2, 0, 3, 1, 4)
        q, k = _rotate(q, place[:, None]), _rotate(k, place[:, None])
        if past is not None:
            k, v = torch.cat([past[0], k], 2), torch.cat([past[1], v], 2)
        y = F.scaled_dot_product_attention(q, k, v, attn_mask=mask)
        x = x + self.out(y.transpose(1, 2).reshape(b, t, w))
        return x + self.down(F.gelu(self.up(self.norm2(x)))), (k, v)


class Model(nn.Module):
    """A transformer that sees the whole statement and writes the answer from left to right."""

    def __init__(self, shape: Shape | None = None):
        super().__init__()
        self.shape = shape or Shape()
        self.embed = nn.Embedding(self.shape.words, self.shape.width)
        self.blocks = nn.ModuleList(Block(self.shape) for _ in range(self.shape.layers))
        self.norm = nn.LayerNorm(self.shape.width)
        for p in self.parameters():
            if p.dim() > 1:
                nn.init.normal_(p, std=0.02)
        for block in self.blocks:
            nn.init.normal_(block.out.weight, std=0.02 / math.sqrt(2 * self.shape.layers))
            nn.init.normal_(block.down.weight, std=0.02 / math.sqrt(2 * self.shape.layers))

    def forward(self, tokens, asked, past=None, start=0):
        """Logits after every token. ``asked`` is the length of each statement."""
        b, t = tokens.shape
        place = torch.arange(start, start + t, device=tokens.device).expand(b, t)
        if past is None:
            column = torch.arange(t, device=tokens.device)
            causal = column[None, :] <= column[:, None]
            mask = (causal[None] | (column[None, None, :] < asked[:, None, None]))[:, None]
        else:
            mask = None  # one new token that may look at everything before it
        x = self.embed(tokens)
        kept = []
        for i, block in enumerate(self.blocks):
            x, memory = block(x, place, mask, None if past is None else past[i])
            kept.append(memory)
        return F.linear(self.norm(x), self.embed.weight), kept

    def save(self, path: str | Path) -> None:
        state = {k: v.half() for k, v in self.state_dict().items()}
        torch.save({"shape": asdict(self.shape), "words": WORDS, "state": state}, path)

    @staticmethod
    def load(path: str | Path) -> Model:
        data = torch.load(path, map_location="cpu", weights_only=True)
        if data["words"] != WORDS:
            raise ValueError(f"{path} was trained with another vocabulary")
        model = Model(Shape(**data["shape"]))
        model.load_state_dict({k: v.float() for k, v in data["state"].items()})
        return model.eval()


# ---------- ideas ----------


class _Grammar:
    """Which tokens may come next in one answer: only constructions that can be read."""

    names = [CODE[name] for name in ANSWERS]

    def __init__(self, points: list[int], most: int):
        self.points, self.left = list(points), most
        self.missing = self.calls = self.written = 0
        self.used: list[int] = []

    def allowed(self) -> list[int]:
        if self.missing:
            return [t for t in self.points if t not in self.used]
        if self.calls == 0:
            return ([END] if self.written else []) + (self.names if self.left else [])
        return [STOP] + (self.names if self.calls == 1 else [])

    def take(self, token: int) -> None:
        if token >= OLD:
            self.used.append(token)
            self.missing -= 1
        elif token == STOP:
            self.calls = 0
            self.points.append(NEW + self.written)
            self.written += 1
            self.left -= 1
        elif token != END:
            self.used = []
            self.missing = ANSWERS[WORDS[token]]
            self.calls += 1


@torch.inference_mode()
def ideas(
    model: Model,
    problem: Problem | str,
    count: int,
    *,
    temperature: float = 1.0,
    most: int = 4,
    seed: int = 1,
) -> list[str]:
    """Sample ``count`` different answers, the most frequent first."""
    problem = parse(problem) if isinstance(problem, str) else problem
    statement = question(problem)
    rng = torch.Generator().manual_seed(seed)
    seen: dict[str, int] = {}
    for _ in range(6):
        to = torch.randperm(MAX_POINTS, generator=rng)[: len(problem.points)].tolist()
        back = {OLD + t: OLD + i for i, t in enumerate(to)}
        tokens = [OLD + to[t - OLD] if t >= OLD else t for t in statement]
        for line in _sample(model, tokens, list(back), count, temperature, most, rng):
            idea = read_answer([back.get(t, t) for t in line], problem.points)
            seen[idea] = seen.get(idea, 0) + 1
        if len(seen) >= count:
            break
    return sorted(seen, key=lambda s: -seen[s])[:count]


def _sample(
    model: Model,
    tokens: list[int],
    points: list[int],
    n: int,
    temperature: float,
    most: int,
    rng: torch.Generator,
) -> list[list[int]]:
    """Write ``n`` answers to one statement side by side."""
    logits, past = model(torch.tensor([tokens]), torch.tensor([len(tokens)]))
    scores = logits[:, -1].expand(n, -1)
    memory = [(k.expand(n, -1, -1, -1), v.expand(n, -1, -1, -1)) for k, v in past]
    rows = [_Grammar(points, most) for _ in range(n)]
    text: list[list[int]] = [[] for _ in range(n)]
    alive, place = list(range(n)), len(tokens)
    while alive:
        mask = torch.full((len(alive), len(WORDS)), -math.inf)
        for i, row in enumerate(alive):
            mask[i, rows[row].allowed()] = 0
        odds = torch.softmax(scores / temperature + mask, -1)
        drawn = torch.multinomial(odds, 1, generator=rng)[:, 0].tolist()
        for row, token in zip(alive, drawn, strict=True):
            rows[row].take(token)
            text[row].append(token)
        keep = [i for i, token in enumerate(drawn) if token != END]
        if not keep:
            break
        if len(keep) < len(alive):
            memory = [(k[keep], v[keep]) for k, v in memory]
        alive = [alive[i] for i in keep]
        step = torch.tensor([[drawn[i]] for i in keep])
        logits, memory = model(step, None, memory, place)
        scores = logits[:, -1]
        place += 1
    return text
