// All 25 places at once, with every line through two points of the figure and every circle through
// three: the places that work are where these meet.

import { colour, disc, fill, stroke } from '../../js/draw.js';
import { wake } from './engine.js';
import { locate, places } from './places.js';
import { Stage } from './stage.js';
import { orthocentre, START, TEXT } from './triangle.js';

const lines = ['ab', 'ac', 'bc', 'ah', 'bh', 'ch'].map(([p, q]) => ['on_line', p, q]);
const circles = ['abc', 'abh', 'ach', 'bch'].map(([p, q, r]) => ['on_circum', p, q, r]);
const GOAL = 'perp a h b c';

export default async function pattern(figure) {
  const canvas = figure.querySelector('canvas');
  const rows = [...figure.querySelectorAll('tbody tr')];
  const answer = figure.querySelector('.answer');
  const quiet = answer.innerHTML;
  let over = null; // a place, or a number of curves that meet

  const stage = new Stage(canvas, {
    text: TEXT,
    at: START,
    free: ['a', 'b', 'c'],
    sides: true,
    frame: [-2.34, 2.72, -2.74, 2.02],
    wander: { a: [0.12, 0.06], b: [0.05, 0.04, 1.3], c: [-0.05, 0.04, 0.83] },
    follow: at => (at.h = orthocentre(at.a, at.b, at.c)),
  });

  // Which of them help is not written down here: the engine tries them all
  const engine = await wake();
  const { at } = stage.figure;
  const xy = Float64Array.from([...START.a, ...START.b, ...START.c, NaN, NaN]);
  const works = new Map(places.map(place => {
    const found = engine.solve(`${TEXT}; ${place.clause} ? ${GOAL}`, { places: xy, sines: false, squares: false });
    return [place, found.status === 'proved'];
  }));
  for (const [i, row] of rows.entries()) {
    const met = places.filter(place => place.curves.length === 2 - i);
    row.cells[1].textContent = String(met.length);
    row.cells[2].textContent = String(met.filter(place => works.get(place)).length);
    row.addEventListener('pointerenter', () => choose(2 - i));
    row.addEventListener('pointerleave', () => choose(null));
  }

  const lit = place => over === place || over === place.curves.length;
  stage.under = g => {
    const all = [...lines, ...circles];
    const strong = over?.curves?.map(call => call.slice(1).sort().join());
    for (const call of all) {
      const chosen = strong?.includes(call.slice(1).sort().join());
      stage.trace(call, call[0] === 'on_line' ? 'line' : 'circle');
      g.globalAlpha = chosen ? 1 : over ? 0.22 : 0.42;
      stroke(g, chosen ? colour.added : colour.ink, chosen ? 1.8 : 1);
    }
    g.globalAlpha = 1;
    for (const place of places) {
      const p = stage.toScreen(locate(place, at));
      const good = works.get(place);
      const strongly = lit(place);
      g.globalAlpha = over === null || strongly ? 1 : 0.3;
      disc(g, p, strongly ? 7 : good ? 5.4 : 4.4);
      fill(g, good ? colour.added : colour.bg);
      stroke(g, good ? colour.added : colour['ink-3'], 1.5);
    }
    g.globalAlpha = 1;
  };
  stage.around = () => [...places.map(place => stage.toScreen(locate(place, at)))];

  function choose(what) {
    if (over === what) return;
    over = what;
    rows.forEach((row, i) => row.classList.toggle('now', what === 2 - i || what?.curves?.length === 2 - i));
    answer.innerHTML = what?.say ? `${what.say.replace(/^t/, 'T')} ${works.get(what) ? 'works' : 'does not help'}` : quiet;
    stage.redraw();
  }
  const nearest = place => {
    const far = q => Math.hypot(...stage.toScreen(locate(q, at)).map((v, i) => v - place[i]));
    const best = places.reduce((p, q) => (far(q) < far(p) ? q : p));
    return far(best) < 24 ? best : null;
  };
  const point = e => {
    if (stage.held) return;
    const place = [e.offsetX, e.offsetY];
    choose(stage.near(place, 10) ? null : nearest(place));
    stage.waiting = over !== null; // what one looks at does not run away
  };
  canvas.addEventListener('pointermove', e => e.pointerType === 'mouse' && point(e));
  canvas.addEventListener('pointerdown', point);
  canvas.addEventListener('pointerleave', () => {
    stage.waiting = false;
    choose(null);
  });
  stage.redraw();
  return () => stage.redraw();
}
