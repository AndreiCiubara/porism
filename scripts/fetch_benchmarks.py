"""Download the held-out benchmarks, pinned by commit and checked by hash.

HAGeo-409 comes from "Gold-Medal-Level Olympiad Geometry Solving with Efficient Heuristic Auxiliary
Constructions" (arXiv 2512.00097), IMO-95 from "GenesisGeo" (arXiv 2509.21896). Both are read from
the GenesisGeo repository, which has them in the AlphaGeometry language, and are not redistributed
here.
"""

from __future__ import annotations

import hashlib
import sys
import urllib.request
from pathlib import Path

COMMIT = "935d5f6aab0f710d980bd01bacfd18c8c5ecfaac"
URL = f"https://raw.githubusercontent.com/ZJUVAI/GenesisGeo/{COMMIT}/benchmarks/"
FILES = {
    "hageo_409.txt": "fc87913a4f4a5a4275e249e53bb8c89c242f24964d31b3c782a12cf749a5ebc0",
    "imo_95.txt": "3aeb61e20a81788f94f96685cee5c8f492f239be47d834dc41564434e89e4f17",
}


def main() -> int:
    folder = Path(__file__).resolve().parent.parent / "data" / "held_out"
    folder.mkdir(parents=True, exist_ok=True)
    for name, wanted in FILES.items():
        path = folder / name
        if not path.exists():
            with urllib.request.urlopen(URL + name, timeout=60) as response:
                path.write_bytes(response.read())
        found = hashlib.sha256(path.read_bytes()).hexdigest()
        if found != wanted:
            print(f"{name}: unexpected contents ({found})", file=sys.stderr)
            return 1
        print(f"{path}: ok")
    return 0


if __name__ == "__main__":
    sys.exit(main())
