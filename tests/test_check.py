"""The checker must accept the engine's proofs and nothing else."""

from __future__ import annotations

import copy
import random

import pytest
from problems import ALTITUDES, CEVA, EULER, IMO_2000_P1, IMO_2012_P5, PLACE, SIMSON

from porism import ProofError, check, solve

PROOFS = {
    name: solve(text, name=name, attempts=2000).proof
    for name, text in {
        "altitudes": ALTITUDES,
        "euler": EULER,
        "simson": SIMSON,
        "ceva": CEVA,
        "2000 P1": IMO_2000_P1,
        "2012 P5": IMO_2012_P5,
        "place": PLACE,
    }.items()
}


@pytest.fixture(params=PROOFS)
def proof(request) -> dict:
    return copy.deepcopy(PROOFS[request.param])


def deductions(proof: dict) -> list[int]:
    return [i for i, step in enumerate(proof["steps"]) if step["rule"] != "given"]


def rejected(proof: dict) -> bool:
    try:
        check(proof)
    except ProofError:
        return True
    return False


def test_accepts(proof):
    report = check(proof)
    assert report.deductions == len(deductions(proof))
    assert report.diagrams == 2


def test_rejects_a_wrong_coefficient(proof):
    rng = random.Random(1)
    for k in rng.sample(deductions(proof), min(6, len(deductions(proof)))):
        broken = copy.deepcopy(proof)
        rng.choice(broken["steps"][k]["claim"]["terms"])[0] += 1
        assert rejected(broken), f"step {k}"


def test_rejects_a_missing_premise():
    """Without one of its premises a step is usually no longer a theorem.

    Not always: a premise can follow from the others, and then the shorter step is still right.
    """
    rng = random.Random(2)
    survivors = tried = 0
    for proof in PROOFS.values():
        places = [
            (k, i) for k in deductions(proof) for i in range(len(proof["steps"][k]["premises"]))
        ]
        for k, i in rng.sample(places, min(8, len(places))):
            broken = copy.deepcopy(proof)
            del broken["steps"][k]["premises"][i]
            tried += 1
            survivors += not rejected(broken)
    assert tried > 40
    assert survivors < tried / 5


def test_rejects_a_conclusion_that_is_true_but_does_not_follow(proof):
    rng = random.Random(3)
    steps = deductions(proof)
    tried = 0
    for _ in range(30):
        k, other = rng.choice(steps), rng.choice(steps)
        here, there = proof["steps"][k], proof["steps"][other]
        used = {p for q in here["premises"] for t in q["claim"]["terms"] for p in t[1:]}
        points = {p for t in there["claim"]["terms"] for p in t[1:] if isinstance(p, str)}
        if here["claim"] == there["claim"] or points <= used:
            continue  # it might follow after all
        broken = copy.deepcopy(proof)
        broken["steps"][k]["claim"] = there["claim"]
        assert rejected(broken), f"{other} in place of {k}"
        tried += 1
    assert tried or len(steps) < 6


def test_rejects_a_wrong_combination(proof):
    k = next(k for k in deductions(proof) if proof["steps"][k]["premises"][0]["from"])
    proof["steps"][k]["premises"][0]["from"][0][1] += 1
    assert rejected(proof)


def test_rejects_an_assumption(proof):
    """A deduction relabelled as a hypothesis is not a hypothesis of the problem."""
    step = proof["steps"][deductions(proof)[-1]]
    step["rule"], step["premises"] = "given", []
    assert rejected(proof)


def test_rejects_a_circular_argument(proof):
    k = deductions(proof)[0]
    claim = proof["steps"][k]["claim"]
    proof["steps"][k]["premises"] = [{"claim": claim, "from": [[k, 1, 1]]}]
    assert rejected(proof)


def test_rejects_another_goal(proof):
    before, _, _ = proof["problem"].rpartition(" ? ")
    proof["problem"] = f"{before} ? cong a b a c"
    assert rejected(proof)


def test_rejects_a_proof_of_a_weaker_problem():
    """The same steps do not prove the statement once a hypothesis is gone."""
    proof = copy.deepcopy(PROOFS["altitudes"])
    proof["problem"] = proof["problem"].replace("h = on_tline h b a c, on_tline", "h = on_tline")
    assert rejected(proof)


def test_rejects_a_diagram_that_is_not_one():
    proof = copy.deepcopy(PROOFS["simson"])
    proof["points"]["x"][0] += 0.1
    assert rejected(proof)
