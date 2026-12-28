# The page

[**andreiciubara.me/porism**](https://andreiciubara.me/porism/): draw a figure with points, lines and
circles, and the prover tells what is always true about it, with proofs. No server, no account, nothing
is stored; the engine of this repository runs in the browser.

```bash
pip install ziglang                    # a C compiler that knows WebAssembly
python web/build.py                    # writes web/porism.wasm and web/data/definitions.js
python -m http.server -d web           # http://localhost:8000
```

[**Where is the creativity?**](https://andreiciubara.me/porism/creativity/) is an essay with live
figures about what the prover taught me. It is in [`creativity/`](creativity) and uses the same engine
and the same drawing.

There is no framework, no bundler and no dependency: the modules in [`js/`](js) are what the browser
loads.

| | |
|---|---|
| `engine.c`, `js/engine.js`, `js/worker.js` | the C engine as WebAssembly, and a worker around it |
| `js/figure.js`, `js/language.js`, `js/link.js` | a figure as a person draws it, as the engine reads it, and as an address |
| `js/board.js`, `js/labels.js`, `js/draw.js`, `js/marks.js` | the drawing, and what a geometer would mark on it |
| `js/hand.js`, `js/tools.js` | mouse, finger and keyboard, and the tools |
| `js/theorems.js`, `js/prover.js`, `js/proof.js` | what is true, who proves it, and whether the proof fits the picture |
| `js/panel.js`, `js/words.js` | theorems, constructions and proofs in words |
| `js/pages.js`, `js/gallery.js`, `js/examples.js` | the examples |
| `js/export.js`, `js/svg.js`, `js/latex.js` | SVG, PNG, TikZ, and a proof as a LaTeX document |
| `data/` | 36 classical theorems, the 30 problems of IMO-AG-30, 364 problems of the day |
| `creativity/` | the essay: a module for every figure, `stage.js` for what they share, and `data.py`, which writes the numbers of its charts from `results/` |

## Tests

```bash
node --test web/test/*.test.mjs        # the language, the figures, and that proofs fit the picture
node web/test/page.mjs                 # the page in a browser: mouse, keyboard, finger (needs Playwright)
```

`essay.test.mjs` holds the numbers in the text of the essay against the engine and the data, so that a
better engine cannot leave a wrong sentence behind.

Every proof that the page can show for its own examples is checked by the Python checker, which shares
no code with the engine:

```bash
node web/problems.mjs > problems.txt && node web/problems.mjs proofs > proofs.jsonl
porism check proofs.jsonl --statements problems.txt
```

## Where the examples come from

* **Classical theorems**: written by hand.
* **Olympiad problems**: [AlphaGeometry](https://github.com/google-deepmind/alphageometry)'s benchmark
  IMO-AG-30, © 2023 DeepMind Technologies Limited, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  `plates.mjs` looks for a clear picture of each.
* **Problems of the day**: invented by the engine. `invent.mjs` draws figures at random, asks what is
  always true about them, and keeps what is short, not obvious, needs all its conditions, and can be
  proved.

The fonts are Computer Modern and Latin Modern, under the licences in [`fonts/`](fonts).
