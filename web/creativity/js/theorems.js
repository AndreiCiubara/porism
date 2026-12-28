// Which problems need no new point, as the engine learns more theorems.

import { cells } from './cells.js';
import { tell } from './problems.js';

const ALPHA = 177; // problems that AlphaGeometry proves with the points of its language model

export default function theorems(figure) {
  const svg = figure.querySelector('svg');
  const [squares, sines] = figure.querySelectorAll('.switch');
  const number = figure.querySelector('.sum');
  const read = figure.querySelector('.read');
  const mark = figure.querySelector('.mark');
  const quiet = read.innerHTML;
  const knows = { squares: false, sines: false };

  const follows = kind =>
    kind === 'p' || (knows.squares && 'eq'.includes(kind)) || (knows.sines && 'es'.includes(kind)) ||
    (knows.squares && knows.sines && kind === 'b');

  const rects = cells(svg, {
    say(problem) {
      if (!problem) return void (read.innerHTML = quiet);
      const [name, kind] = problem;
      read.innerHTML = `<b>${name}</b> ${follows(kind) ? tell(problem) : 'needs a new point, as far as the engine knows'}`;
    },
    shaped({ rows, size, height }) {
      // Where 177 cells end: a line down the grid, with a step
      const [column, row] = [Math.floor(ALPHA / rows), ALPHA % rows];
      const x = column * size;
      mark.style.left = `${x + (row ? size : 0)}px`;
      const way = row ? `M${x + size} -9V${row * size}H${x}V${height}` : `M${x} -9V${height}`;
      for (const line of figure.querySelectorAll('.over-all path')) line.setAttribute('d', way);
    },
  });

  const shown = { value: 103, from: 103, to: 103, began: 0 };
  function show() {
    let n = 0;
    for (const rect of rects) {
      const kind = rect.classList[1];
      const on = follows(kind);
      rect.classList.toggle('on', on);
      n += on;
    }
    Object.assign(shown, { from: shown.value, to: n, began: performance.now() });
    requestAnimationFrame(tick);
  }
  function tick(now) {
    const t = Math.min((now - shown.began) / 700, 1);
    shown.value = Math.round(shown.from + (shown.to - shown.from) * (1 - (1 - Math.max(t, 0)) ** 3));
    number.textContent = String(shown.value);
    if (t < 1) requestAnimationFrame(tick);
  }
  for (const [name, button] of [['squares', squares], ['sines', sines]])
    button.addEventListener('click', () => {
      knows[name] = !knows[name];
      button.setAttribute('aria-pressed', String(knows[name]));
      show();
    });
  show();
}
