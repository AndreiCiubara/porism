"""Makes the two files that the page needs from the rest of the repository (pip install ziglang):
web/porism.wasm, the engine, and web/data/definitions.js, the table of constructions.

    python web/build.py && python -m http.server --directory web
"""

import json
import re
import subprocess
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent
ROOT = WEB.parent

ROW = r'^DEF\("([^"]*)", "([^"]*)", "([^"]*)", "([^"]*)",'


def definitions() -> dict[str, list]:
    """For every construction its parameters, its new points and its facts."""
    table = (ROOT / "src/porism/definitions.inc").read_text(encoding="utf-8")
    return {
        name: [parameters.split(), made.split(), [f.split() for f in facts.split(", ") if f]]
        for name, parameters, made, facts in re.findall(ROW, table, flags=re.M)
    }


def compile_engine(out: Path) -> None:
    flags = "-O3 -flto -s -ffp-contract=off -mcpu=generic+bulk_memory+sign_ext+nontrapping_fptoint"
    wasi = "-target wasm32-wasi -mexec-model=reactor -Wl,--strip-all"
    clock = "-D_WASI_EMULATED_PROCESS_CLOCKS -lwasi-emulated-process-clocks"
    sources = [*sorted((ROOT / "engine").glob("*.c")), WEB / "engine.c"]
    command = [sys.executable, "-m", "ziglang", "cc", *flags.split(), *wasi.split(), *clock.split()]
    command += [f"-I{ROOT / 'engine'}", f"-I{ROOT / 'src/porism'}", *map(str, sources)]
    subprocess.run([*command, "-o", str(out)], check=True)


if __name__ == "__main__":
    compile_engine(WEB / "porism.wasm")
    rows = [f"  {json.dumps(k)}: {json.dumps(v)},\n" for k, v in definitions().items()]
    note = "// name: [parameters, new points, facts]; from definitions.inc by web/build.py\n"
    table = f"{note}export default {{\n{''.join(rows)}}};\n"
    (WEB / "data/definitions.js").write_text(table, encoding="utf-8")
    for name in ("porism.wasm", "data/definitions.js"):
        print(f"web/{name}: {(WEB / name).stat().st_size / 1024:.0f} KB")
