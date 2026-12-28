"""Write data/problems.js, a row for each of the 409 problems that the charts of the essay show.

It needs the statements of HAGeo-409, which scripts/fetch_benchmarks.py downloads. They stay out of
the file: a row has only the name of a problem and what became of it.
"""

import csv
import json
import re
from pathlib import Path

import porism

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]

COMPETITIONS = {
    "USAMO": "USAMO",
    "USATST": "USA TST",
    "USATSTST": "USA TSTST",
    "USEMO": "USEMO",
    "CTST": "China TST",
    "CMO": "China MO",
    "CGMO": "China Girls’ MO",
    "CHNGaoLian": "China, national league",
    "CHNSouthEastMO": "China South-East MO",
    "CHNWesternMO": "China Western MO",
    "CHNNorthernMO": "China Northern MO",
    "ARMO": "All-Russian MO",
    "AsiaPacificMO": "Asian Pacific MO",
    "BalkanMO": "Balkan MO",
    "BulgariaMO": "Bulgarian MO",
    "CanadaMO": "Canadian MO",
    "PolandMO": "Polish MO",
    "SerbiaMO": "Serbian MO",
    "CzechAPSlovak": "Czech-Polish-Slovak Match",
    "EGMO": "European Girls’ MO",
    "EuropeanMCupS": "European Mathematical Cup",
    "IMO": "IMO",
    "IOMetro": "Olympiad of Metropolises",
    "IZhautykovO": "Zhautykov Olympiad",
    "IranGOA": "Iranian Geometry Olympiad, advanced",
    "IranGOM": "Iranian Geometry Olympiad, intermediate",
    "IranTST": "Iran TST",
    "KoeraFinalRound": "Korea, final round",
    "RMM": "Romanian Master of Mathematics",
    "SilkRoad": "Silk Road MO",
    "TurkeyMO2ndR": "Turkish MO",
    "TurkeyTST": "Turkey TST",
    "VietnamTST": "Vietnam TST",
    "ELMO": "ELMO",
    "ELMOSL": "ELMO Shortlist",
}


def title(name: str) -> str:
    """'2008ARMOg10p6' in words: 'All-Russian MO 2008, grade 10, problem 6'."""
    if m := re.fullmatch(r"(\d{4})(RMMSL)?G(\d+)", name):
        return f"{'RMM' if m[2] else 'IMO'} Shortlist {m[1]}, G{m[3]}"
    if m := re.fullmatch(r"(\d{4})KoMaLA(\d+)", name):
        return f"KöMaL {m[1]}, A.{m[2]}"
    if m := re.fullmatch(r"(\d{4})([A-Za-z0-9]*?[A-Za-z])(?:g(\d+))?p(\d+)([ab]?)-?", name):
        year, code, grade, number, part = m.groups()
        known = COMPETITIONS.get(code, code)
        return f"{known} {year}{f', grade {grade}' if grade else ''}, problem {number}{part}"
    if m := re.fullmatch(r"(\d{4})(CHNGaoLian)[A-Z]?\d?", name):
        return f"{COMPETITIONS[m[2]]} {m[1]}"
    return name.replace("_", " ").replace("20**", "20..")


def main() -> None:
    problems = list(porism.read_problems(ROOT / "data/held_out/hageo_409.txt"))

    def closed(use: dict[str, bool]) -> set[str]:
        """The problems that follow without a new point, with some theorems switched off."""
        return {n for n, text in problems if porism.solve(text, attempts=0, drafts=0, **use).proved}

    engines = {
        "paper": {"sines": False, "squares": False},
        "squares": {"sines": False},
        "sines": {"squares": False},
        "both": {},
    }
    follows = {engine: closed(use) for engine, use in engines.items()}
    with open(ROOT / "results/latest/hageo_409.csv") as file:
        latest = {row["problem"]: row for row in csv.DictReader(file)}
    tries: dict[str, dict[str, int]] = {}
    with open(ROOT / "results/proposals.csv") as file:
        for row in csv.DictReader(file):
            if row["set"] == "HAGeo-409" and row["attempts"]:
                tries.setdefault(row["problem"], {})[row["proposals"]] = int(row["attempts"])

    def how(name: str) -> str:
        """What a proof takes: one letter, see the head of the file."""
        squares, sines = name in follows["squares"], name in follows["sines"]
        if name in follows["paper"]:
            return "p"
        if squares or sines:
            return "e" if squares and sines else "q" if squares else "s"
        if name in follows["both"]:
            return "b"
        row = latest[name]
        proved = row["status"] == "proved" and row["verified"] == row["stands"] == "yes"
        return "n" if proved else "o"

    rows = []
    for name, _ in problems:
        kind = how(name)
        found = tries.get(name, {}) if kind != "p" else {}
        row = [title(name), kind, int(latest[name]["points"] or 0) if kind == "n" else 0]
        row += [found.get(way, 0) for way in ("at random", "contest", "language model")]
        rows.append(row)
    rows.sort(key=lambda row: ("peqsbno".index(row[1]), row[2]))

    lines = ",\n".join("  " + json.dumps(row, ensure_ascii=False) for row in rows)
    (HERE / "data/problems.js").write_text(
        "// Written by ../data.py from results/ and the engine: the 409 problems of HAGeo-409.\n"
        "//\n"
        "// [name, what a proof takes, new points, and after how many attempts the engine with\n"
        "//  the theorems of the paper finds a proof with points by luck, from the picture, from\n"
        "//  the language model]\n"
        "//\n"
        "// A proof takes: p the theorems of the paper; e also squares of lengths or sines, one\n"
        "// of the two will do; q squares; s sines; b both; n new points as well; o more than\n"
        "// porism has, the problem is open.\n"
        "// 0 attempts: none within 256, or none needed.\n\n"
        f"export default [\n{lines},\n];\n",
        encoding="utf-8",
    )
    kinds = "".join(row[1] for row in rows)
    print({kind: kinds.count(kind) for kind in "peqsbno"})


if __name__ == "__main__":
    main()
