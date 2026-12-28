// The engine in the page: porism's C code, compiled to WebAssembly by web/build.py.
// Text and numbers go in, JSON and positions come out.

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Compiles the engine once; the result can be sent to a worker. */
export async function compile(url = new URL('../porism.wasm', import.meta.url)) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`porism.wasm: ${response.status}`);
  return WebAssembly.compile(await response.arrayBuffer());
}

/** @param {WebAssembly.Module} module */
export async function start(module) {
  /** @type {any} */
  let c = null;
  const clock_time_get = (id, precision, at) => {
    const now = BigInt(Math.round(performance.now() * 1e6));
    new DataView(c.memory.buffer).setBigUint64(at, now, true);
    return 0;
  };
  c = (await WebAssembly.instantiate(module, { wasi_snapshot_preview1: { clock_time_get } })).exports;
  c._initialize();

  const write = text => {
    const bytes = encoder.encode(`${text}\0`);
    const at = c.alloc(bytes.length);
    new Uint8Array(c.memory.buffer, at, bytes.length).set(bytes);
    return at;
  };
  /** x and y of up to 64 points; NaN for places that are not known. */
  const writePlaces = values => {
    const at = c.alloc(8 * 128);
    new Float64Array(c.memory.buffer, at, 128).fill(NaN).set(values);
    return at;
  };
  const read = at => {
    const memory = new Uint8Array(c.memory.buffer);
    return decoder.decode(memory.subarray(at, memory.indexOf(0, at)));
  };
  const answer = (at, ...inputs) => {
    const text = read(at);
    c.release(at);
    inputs.forEach(input => input && c.release(input));
    return JSON.parse(text);
  };

  return {
    /** What is always true about a figure; `places` are x and y of its points in order, or null. */
    discover(text, places, drawn, limit = 20) {
      const inputs = [write(text), places ? writePlaces(places) : 0, drawn ? write(drawn) : 0];
      return answer(c.discover(...inputs, limit), ...inputs);
    },

    /**
     * Proves the goal at the end of the text; with attempts, the search may add points. The proof fits
     * the picture `places`: x and y of the points in order, as far as they are known. Without `sines`
     * and `squares` the engine knows about as much as the one of the AlphaGeometry paper.
     */
    solve(text, { places = null, attempts = 0, seconds = 0, drafts = 4, seed = 1, sines = true, squares = true } = {}) {
      const inputs = [write(text), places ? writePlaces(places) : 0];
      return answer(c.solve(...inputs, attempts, seconds, drafts, seed, +sines + 2 * squares), ...inputs);
    },

    /** Whether the goal at the end of the text is so in a picture. */
    holds(text, places) {
      const inputs = [write(text), writePlaces(places)];
      const answer = c.holds(...inputs) === 1;
      inputs.forEach(c.release);
      return answer;
    },

    /** The figure under the hand. Throws an error with the engine's message if it cannot be drawn. */
    open(text, places = null) {
      // The engine wants a point at least; an empty board is a figure, too
      if (!text) return { draw: () => new Float64Array(), freedom: () => 0, place() {}, put() {}, pull: () => false, close() {} };
      const inputs = [write(text), places ? writePlaces(places) : 0];
      const board = c.open(...inputs);
      inputs.forEach(input => input && c.release(input));
      if (!board) throw new Error(read(c.message()));
      const out = c.alloc(8 * 128);
      return {
        /** x and y of every point; NaN where the construction has no solution now */
        draw() {
          c.draw(board, out);
          return new Float64Array(c.memory.buffer, out, 128).slice();
        },
        freedom: point => c.freedom(board, point),
        /** Takes over the places of another picture; points that are NaN there follow. */
        place(xy) {
          const at = writePlaces(xy);
          c.place(board, at);
          c.release(at);
        },
        put: (point, x, y) => c.put(board, point, x, y),
        pull: (point, x, y) => c.pull(board, point, x, y) === 1,
        close() {
          c.close(board);
          c.release(out);
        },
      };
    },
  };
}
