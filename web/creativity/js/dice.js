// What the engine sees: the six directions of the figure, and next to them a random solution of the
// two equations that are given. What follows from them holds in both.

import { colour, disc, fill, lerp, stroke, TAU } from '../../js/draw.js';
import { mid, sub } from '../../js/geometry.js';
import { corner, reach, through } from './altitudes.js';
import { isCalm } from './motion.js';
import { Stage } from './stage.js';
import { foot, orthocentre, START, TEXT } from './triangle.js';

// Sides and the altitudes at right angles to them; the last pair is the one in question
const pairs = [['ac', 'bh'], ['ab', 'ch'], ['bc', 'ah']];
const lines = pairs.flat();
const SPIN = 1100; // milliseconds that the dice roll

const turn = degrees => ((degrees % 180) + 180) % 180;
/** The angle between two directions, from 0 to 90. */
const between = (p, q) => 90 - Math.abs(90 - turn(p - q));
const say = degrees => `${degrees.toFixed(1).replace(/\.0$/, '')}°`;

export default function dice(figure) {
  const [picture, seen, thrown] = figure.querySelectorAll('canvas');
  const cells = [...figure.querySelectorAll('[data-of]')];
  const count = figure.querySelector('.count');

  const stage = new Stage(picture, {
    text: TEXT,
    at: START,
    free: ['a', 'b', 'c'],
    sides: true,
    frame: [-1.62, 1.68, -1.3, 1.5],
    wander: { a: [0.5, 0.16], b: [0.14, 0.12, 1.3], c: [-0.12, 0.14, 0.83] },
    follow: at => (at.h = orthocentre(at.a, at.b, at.c)),
    moved: () => look(),
  });
  stage.under = () => {
    const { a, b, c, h } = stage.figure.at;
    for (const [p, q, r] of [[b, a, c], [c, a, b], [a, b, c]]) {
      const f = foot(p, q, r);
      reach(stage, f, q, r);
      through(stage, p, h, f, p === a ? colour.claim : colour.ink, p === a ? 2.2 : 1.3, p === a ? 1 : 0.62);
      corner(stage, f, p, q, r, p === a ? colour.claim : colour['ink-3']);
    }
  };

  const real = new Star(seen);
  const random = new Star(thrown);

  function look() {
    const { at } = stage.figure;
    const directions = Object.fromEntries(lines.map(([p, q]) => {
      const [x, y] = sub(at[q], at[p]);
      return [p + q, (Math.atan2(y, x) * 180) / Math.PI];
    }));
    real.show(directions);
    write('seen', directions);
  }

  function write(where, directions) {
    for (const cell of cells) {
      const [column, of] = cell.dataset.of.split(' ');
      if (column !== where) continue;
      const angle = between(...pairs[of].map(line => directions[line]));
      const text = say(angle);
      if (cell.textContent !== text) cell.textContent = text;
      cell.classList.toggle('wrong', Math.abs(angle - 90) > 0.05);
    }
  }

  /* ---------- the dice ---------- */

  let now = null;
  let throws = 0;
  function roll() {
    // Four directions are free. The two altitudes that are given follow their sides
    const free = { ac: 0, ab: 0, bc: 0, ah: 0 };
    let next;
    do {
      for (const line in free) free[line] = Math.random() * 180;
      next = { ...free, bh: free.ac + 90, ch: free.ab + 90 };
    } while (between(next.bc, next.ah) > 84 || crowded(next));
    throws++;
    count.textContent = throws === 1 ? 'Thrown once' : throws === 2 ? 'Thrown twice' : `Thrown ${throws} times`;
    const from = now;
    if (!from || isCalm()) return settle(next);
    // Every direction goes on turning the way it likes, and comes to rest
    const way = Object.fromEntries(Object.keys(free).map(line => [line, turn(next[line] - from[line]) + 180 * (1 + Math.floor(Math.random() * 2))]));
    [way.bh, way.ch] = [way.ac, way.ab];
    const began = performance.now();
    const frame = time => {
      const t = Math.min((time - began) / SPIN, 1);
      const part = 1 - (1 - t) ** 3;
      settle(Object.fromEntries(lines.map(line => [line, from[line] + way[line] * part])));
      if (t < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  /** Whether two directions could not be told apart. */
  function crowded(directions) {
    const all = lines.map(line => turn(directions[line])).sort((p, q) => p - q);
    return all.some((p, i) => (i ? p - all[i - 1] : p + 180 - all.at(-1)) < 7);
  }
  function settle(directions) {
    now = directions;
    random.show(directions);
    write('thrown', directions);
  }
  figure.querySelector('.act').addEventListener('click', roll);
  roll();
  look();
  return () => {
    stage.redraw();
    real.paint();
    random.paint();
  };
}

/** Directions as lines through one point, each with its name at one of its ends. */
class Star {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.ends = {}; // on which side a line has its name
    this.places = {}; // and where that is now, as an angle
    new ResizeObserver(() => this.paint()).observe(canvas);
  }

  show(directions) {
    this.directions = directions;
    if (!this.asked) {
      this.asked = true;
      requestAnimationFrame(() => {
        this.asked = false;
        this.paint();
      });
    }
  }

  paint() {
    const { canvas, g, directions } = this;
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!directions || !w) return;
    const ratio = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * ratio)) [canvas.width, canvas.height] = [Math.round(w * ratio), Math.round(h * ratio)];
    g.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    g.clearRect(0, 0, w, h);
    g.lineCap = 'round';
    const o = [w / 2, h / 2];
    const small = Math.min(w, h) < 260;
    const name = small ? 15 : 18;
    const r = Math.min(w, h) / 2 - 2.1 * name;
    const to = (degrees, d) => [o[0] + d * Math.cos((degrees * Math.PI) / 180), o[1] - d * Math.sin((degrees * Math.PI) / 180)];

    pairs.forEach((pair, i) => {
      const asked = i === 2;
      const [side, altitude] = pair.map(line => directions[line]);
      const angle = between(side, altitude);
      const holds = Math.abs(angle - 90) < 0.05;
      const color = asked ? (holds ? colour.claim : colour['ink-3']) : colour.ink;
      for (const [line, width] of [[pair[0], 1.7], [pair[1], 1.2]]) {
        const d = directions[line];
        g.beginPath();
        g.moveTo(...to(d, r));
        g.lineTo(...to(d + 180, r));
        g.globalAlpha = asked ? 1 : 0.85;
        stroke(g, color, asked ? width + 0.6 : width, asked && !holds ? [5, 5] : []);
      }
      g.globalAlpha = 1;
      // Between a side and its altitude: a right angle, or what there is instead
      const size = (small ? 9 : 12) + 7 * i;
      if (holds) {
        g.beginPath();
        g.moveTo(...to(side, size));
        g.lineTo(...mid(to(side, 2 * size), to(altitude, 2 * size)));
        g.lineTo(...to(altitude, size));
        stroke(g, color, asked ? 1.9 : 1.2);
      } else {
        const sweep = turn(altitude - side);
        const from = sweep > 90 ? altitude : side;
        const d = (small ? 24 : 34) + 4;
        g.beginPath();
        g.arc(...o, d, (-from * Math.PI) / 180, (-(from + angle) * Math.PI) / 180, true);
        stroke(g, colour.added, 2.2);
      }
    });
    disc(g, o, 3.2);
    fill(g, colour.ink);

    // Names: at the end of the line where the others are farther away. They stay while that is fair
    const taken = [];
    for (const line of lines) {
      const free = end => Math.min(180, ...taken.map(p => Math.abs(((directions[line] + end - p + 540) % 360) - 180)));
      const old = this.ends[line] ?? 0;
      if (free(old) < 13 && free(old + 180) > free(old) + 5) this.ends[line] = (old + 180) % 360;
      this.ends[line] ??= old;
      const goal = directions[line] + this.ends[line];
      taken.push(goal);
      const [x, y] = to(goal, r + 1.05 * name);
      g.font = `italic ${name}px "CM Sans", Arial, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      g.fillStyle = line === 'ah' || line === 'bc' ? colour.ink : colour['ink-3'];
      g.fillText(line.toUpperCase(), x, y + name * 0.35);
    }
    g.globalAlpha = 0.5;
    g.beginPath();
    g.arc(...o, r, 0, TAU);
    stroke(g, colour.border, 1);
    g.globalAlpha = 1;
  }
}
