"""The language model writes constructions that the engine can read. Needs PyTorch."""

import pytest

import porism
from porism.language import parse

torch = pytest.importorskip("torch")
model = pytest.importorskip("porism.model")

ALTITUDES = "a b c = triangle a b c; h = on_tline h b a c, on_tline h c a b ? perp a h b c"
BASE = {"sines": False, "squares": False, "byproducts": False, "drafts": 0, "threads": 1}


def test_an_answer_can_be_read_back():
    points = ["d = foot d b a c", "e = on_line e d h, on_circum e a b c"]
    tokens = model.answer(ALTITUDES, points)
    text = model.read_answer(tokens, parse(ALTITUDES).points)
    assert text == "x1 = foot x1 b a c; x2 = on_circum x2 a b c, on_line x2 h x1"


def test_two_ways_to_write_a_construction_are_one_idea():
    points = parse(ALTITUDES).points
    one = model.answer(ALTITUDES, ["d = foot d b a c", "e = on_line e d h, on_circum e a b c"])
    two = model.answer(ALTITUDES, ["d = foot d b c a", "e = on_circum e c a b, on_line e h d"])
    assert one != two
    assert model.read_answer(one, points) == model.read_answer(two, points)


@pytest.mark.parametrize("name", sorted(model.ALIKE))
def test_the_points_that_may_change_places(name):
    """Both ways to write a construction put the new point on the same curves."""
    same = model.ALIKE[name]
    given = "a b c".split()[: model.ANSWERS[name]]
    turned = given.copy()
    for i, j in zip(same, same[1:] + same[:1], strict=True):
        turned[i] = given[j]
    call = {"parallelogram": "{0} {1} {2} {new}"}.get(name, "{new} " + "{} " * len(given)).format
    figure = f"a b c = triangle a b c; x = {name} {call(*given, new='x')}"
    again = parse(f"{figure}; w = {name} {call(*turned, new='w')}").clauses[-1]
    for fact in again.facts():
        goal = str(fact).replace("w", "x")
        assert porism.solve(f"{figure} ? {goal}", attempts=0, drafts=0).proved, goal


def test_the_names_of_the_points_do_not_matter():
    renamed = "p q r = triangle p q r; s = on_tline s q p r, on_tline s r p q ? perp q r s p"
    assert model.question(parse(ALTITUDES)) == model.question(parse(renamed))


def test_even_an_untrained_model_writes_constructions_that_exist():
    torch.manual_seed(0)
    small = model.Model(model.Shape(width=32, heads=2, layers=1))
    found = model.ideas(small, ALTITUDES, 40)
    assert len(found) == len(set(found)) == 40
    body = ALTITUDES.partition(" ? ")[0]
    for idea in found:
        assert 5 <= len(parse(f"{body}; {idea}").points) <= 8


def test_the_trained_model_thinks_of_the_feet_of_the_altitudes():
    trained = model.Model.load()
    for seed in range(5):
        found = model.ideas(trained, ALTITUDES, 64, seed=seed)
        assert "= foot " in found[0]
        assert porism.solve(ALTITUDES, attempts=4, ideas=found, **BASE).proved


def test_one_token_at_a_time_gives_the_same_as_all_at_once():
    torch.manual_seed(0)
    small = model.Model(model.Shape(width=32, heads=2, layers=2)).eval()
    ask = model.question(parse(ALTITUDES))
    say = model.answer(ALTITUDES, ["d = foot d b a c", "e = foot e c a b"])
    with torch.inference_mode():
        whole, _ = small(torch.tensor([ask + say]), torch.tensor([len(ask)]))
        _, statement = small(torch.tensor([ask]), torch.tensor([len(ask)]))
        own = None
        for i, token in enumerate(say):
            now, own = small.step(torch.tensor([token] * 3), len(ask) + i, statement, own)
            assert torch.allclose(now, whole[:, len(ask) + i].expand(3, -1), atol=1e-5)


def test_ideas_are_packed_into_attempts_of_four_points():
    ideas = [
        "x2 = foot x2 b a c",
        "x2 = midpoint x2 a b; x3 = foot x3 x2 b c",
        "x2 = mirror x2 a b; x3 = mirror x3 b a",
        "x2 = foot x2 x1 a b",
    ]
    assert model.pack(ideas, ["a", "b", "c", "x1"]) == [
        "x2 = foot x2 b a c; x3 = midpoint x3 a b; x4 = foot x4 x3 b c",
        "x2 = mirror x2 a b; x3 = mirror x3 b a; x4 = foot x4 x1 a b",
    ]


def test_what_cannot_be_drawn_does_not_spoil_the_attempt():
    ideas = ["x1 = no_such_thing x1 a; x2 = foot x2 x1 a b; x3 = reflect x3 b h a"]
    assert not porism.solve(ALTITUDES, attempts=0, **BASE).proved
    result = porism.solve(ALTITUDES, attempts=1, ideas=ideas, **BASE)
    assert result.proved and result.attempts == 1
