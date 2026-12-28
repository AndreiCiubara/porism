// The squares of the lengths: three sums as bars. Two of them are level when two lines are at right
// angles, and when two pairs are level, so is the third.

import { clamp, colour, lerp, segment, stroke } from '../../js/draw.js';
import { add, dist, dot, mul, sub, turn } from '../../js/geometry.js';
import { corner, reach, through } from './altitudes.js';
import { isCalm } from './motion.js';
import { Stage } from './stage.js';
import { foot, orthocentre, START, TEXT } from './triangle.js';

// The sums: opposite edges of the figure ABCH. The lower part of a bar is a side of the triangle
const sums = [['ab', 'ch'], ['bc', 'ah'], ['ac', 'bh']];
// Which bars are level when which lines are at right angles
const pairs = [
  { bars: [0, 1], lines: ['bh', 'ac'] },
  { bars: [1, 2], lines: ['ch', 'ab'] },
  { bars: [0, 2], lines: ['ah', 'bc'] },
];

const GLIDE = 650; // milliseconds that H takes to a new place

export default function squares(figure) {
  const [picture, chart] = figure.querySelectorAll('canvas');
  const [first, second] = figure.querySelectorAll('.switch');
  const answer = figure.querySelector('.answer');
  const given = [false, false];
  let over = null; // a bar under the pointer
  let glide = null; // while H is on its way to a new place: { from, began }

  const stage = new Stage(picture, {
    text: TEXT,
    at: { ...START, h: [0.52, 0.34] },
    free: ['a', 'b', 'c', 'h'],
    sides: true,
    frame: [-1.72, 1.78, -1.22, 1.5],
    wander: { a: [0.34, 0.12], b: [0.1, 0.1, 1.3], c: [-0.1, 0.1, 0.83], h: [0.1, 0.1, 0.7] },
    follow(at) {
      const goal = wanted(at);
      const t = glide ? (performance.now() - glide.began) / GLIDE : 1;
      if (t >= 1) glide = null;
      const part = 1 - (1 - Math.min(t, 1)) ** 3;
      at.h = glide ? [lerp(glide.from[0], goal[0], part), lerp(glide.from[1], goal[1], part)] : goal;
    },
    moved: () => bars.redraw(),
  });

  /** Where H has to be: where the hand has put it, on an altitude, or where two of them cross. */
  function wanted({ a, b, c, h }) {
    if (given[0] && given[1]) return orthocentre(a, b, c);
    if (!given[0] && !given[1]) return h;
    const [p, way] = given[0] ? [b, turn(sub(c, a))] : [c, turn(sub(b, a))];
    return add(p, mul(way, dot(sub(h, p), way) / dot(way, way)));
  }

  stage.under = () => {
    const { a, b, c, h } = stage.figure.at;
    const level = pairs.map(pair => isLevel(pair));
    for (const [i, [p, q, r]] of [[b, a, c], [c, a, b], [a, b, c]].entries()) {
      const color = level[i] ? (i === 2 ? colour.claim : colour.ink) : colour['ink-3'];
      if (!level[i]) {
        // The line through H as it is, up to the side
        stage.draw(p, h, color, 1.3, { alpha: 0.7 });
        continue;
      }
      const f = foot(p, q, r);
      reach(stage, f, q, r);
      through(stage, p, h, f, color, i === 2 ? 2.4 : 1.4);
      corner(stage, f, p, q, r, color, { size: i === 2 ? 12 : 10, width: i === 2 ? 1.9 : 1.3 });
    }
    if (over === null) return;
    for (const [i, [p, q]] of sums[over].entries())
      stage.draw(stage.figure.at[p], stage.figure.at[q], colour.ink, i ? 3.2 : 4.4);
  };
  const isLevel = ({ bars: [i, j] }) => {
    const all = values();
    return Math.abs(all[i] - all[j]) < 1e-3;
  };
  const values = () => sums.map(sum => sum.reduce((t, [p, q]) => t + dist(stage.figure.at[p], stage.figure.at[q]) ** 2, 0));

  /* ---------- the bars ---------- */

  const g = chart.getContext('2d');
  const bars = {
    asked: false,
    top: 0, // the sum that would fill the chart, following slowly
    redraw() {
      if (bars.asked) return;
      bars.asked = true;
      requestAnimationFrame(() => {
        bars.asked = false;
        bars.paint();
      });
    },
    place() {
      const { clientWidth: w, clientHeight: h } = chart;
      const wide = clamp(w * 0.17, 44, 84);
      const step = (w - 3 * wide) / 3.2;
      const left = (w - 3 * wide - 2 * step) / 2;
      return { w, h, wide, xs: [0, 1, 2].map(i => left + i * (wide + step)), ground: h - 42, high: h - 42 - 62 };
    },
    paint() {
      const { w, h, wide, xs, ground, high } = bars.place();
      if (!w) return;
      const ratio = window.devicePixelRatio || 1;
      if (chart.width !== Math.round(w * ratio) || chart.height !== Math.round(h * ratio)) [chart.width, chart.height] = [Math.round(w * ratio), Math.round(h * ratio)];
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.clearRect(0, 0, w, h);
      g.lineCap = 'round';
      const { at } = stage.figure;
      const all = values();
      const most = Math.max(...all);
      bars.top = bars.top ? lerp(bars.top, most, 0.08) : most;
      const k = high / Math.max(bars.top, most * 0.97);
      if (Math.abs(bars.top - most) > 0.002 * most) bars.redraw();
      const tops = all.map(value => ground - k * value);
      const level = pairs.map(isLevel);

      sums.forEach((sum, i) => {
        const [low, up] = sum.map(([p, q]) => k * dist(at[p], at[q]) ** 2);
        const x = xs[i];
        const strong = over === i;
        g.fillStyle = colour.ink;
        g.globalAlpha = strong ? 0.5 : 0.34;
        g.fillRect(x, ground - low, wide, low);
        g.globalAlpha = strong ? 0.28 : 0.15;
        g.fillRect(x, ground - low - up, wide, Math.max(up - 1.5, 0));
        g.globalAlpha = 1;
        if (low > 24) name(sum[0], x + wide / 2, ground - low / 2, 16);
        if (up > 24) name(sum[1], x + wide / 2, ground - low - up / 2, 16);
        plus(sum, x + wide / 2, ground + 25);
      });
      segment(g, [xs[0] - 14, ground], [xs[2] + wide + 14, ground]);
      stroke(g, colour.border, 1);

      // Between two bars: level, or how far from it
      pairs.forEach(({ bars: [i, j], lines }, n) => {
        if (n === 2) return;
        const [a, b] = [[xs[i] + wide, tops[i]], [xs[j], tops[j]]];
        segment(g, a, b);
        stroke(g, level[n] ? colour.ink : colour['ink-3'], level[n] ? 1.8 : 1.2, level[n] ? [] : [2, 5]);
        right(lines, (a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 14, level[n], colour.ink);
      });
      if (level[2]) {
        const y = Math.min(...tops) - 34;
        for (const i of [0, 2]) {
          segment(g, [xs[i] + wide / 2, y], [xs[i] + wide / 2, tops[i] - 5]);
          stroke(g, colour.claim, 1.8);
        }
        segment(g, [xs[0] + wide / 2, y], [xs[2] + wide / 2, y]);
        stroke(g, colour.claim, 1.8);
        right(['ah', 'bc'], xs[1] + wide / 2, y - 14, true, colour.claim);
      }
    },
  };
  const face = '"CM Sans", "LM Math", Arial, sans-serif';
  /** A length squared, such as AB². */
  function name(pair, x, y, size, align = 'center') {
    const text = pair.toUpperCase();
    g.font = `italic ${size}px ${face}`;
    const long = g.measureText(text).width;
    g.font = `${size * 0.68}px ${face}`;
    const more = g.measureText('2').width;
    const left = align === 'center' ? x - (long + more + 1) / 2 : x;
    g.fillStyle = colour.ink;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillText('2', left + long + 1, y - size * 0.06);
    g.font = `italic ${size}px ${face}`;
    g.fillText(text, left, y + size * 0.35);
    return long + more + 1;
  }
  /** The sum under a bar. */
  function plus([p, q], x, y) {
    const size = 17;
    g.font = `italic ${size}px ${face}`;
    const half = [p, q].map(pair => g.measureText(pair.toUpperCase()).width + size * 0.4 + 1);
    const gap = 22;
    const left = x - (half[0] + gap + half[1]) / 2;
    name(p, left, y - 5, size, 'left');
    g.font = `${size}px ${face}`;
    g.textAlign = 'center';
    g.fillText('+', left + half[0] + gap / 2 - 1, y + 1);
    name(q, left + half[0] + gap, y - 5, size, 'left');
  }
  /** What level bars say: that two lines are at right angles. */
  function right(lines, x, y, holds, color) {
    const text = lines.map(line => line.toUpperCase());
    const size = 17;
    g.font = `italic ${size}px ${face}`;
    const long = text.map(t => g.measureText(t).width);
    const gap = 25;
    const left = x - (long[0] + gap + long[1]) / 2;
    g.fillStyle = holds ? color : colour['ink-3'];
    g.textAlign = 'left';
    g.fillText(text[0], left, y);
    g.fillText(text[1], left + long[0] + gap, y);
    g.font = `${size}px ${face}`;
    g.textAlign = 'center';
    g.fillText('⟂', left + long[0] + gap / 2, y);
    if (holds) return;
    segment(g, [left + long[0] + gap / 2 - 5, y + 2], [left + long[0] + gap / 2 + 5, y - 13]);
    stroke(g, colour['ink-3'], 1.2);
  }
  new ResizeObserver(() => bars.redraw()).observe(chart);

  chart.addEventListener('pointermove', e => {
    const { xs, wide } = bars.place();
    const i = xs.findIndex(x => e.offsetX > x - 10 && e.offsetX < x + wide + 10);
    choose(i < 0 ? null : i);
  });
  chart.addEventListener('pointerleave', () => choose(null));
  function choose(i) {
    if (over === i) return;
    over = i;
    stage.redraw();
    bars.redraw();
  }

  /* ---------- the two switches ---------- */

  function set(i, on) {
    if (given[i] === on) return;
    given[i] = on;
    [first, second][i].setAttribute('aria-pressed', String(on));
    const both = given[0] && given[1];
    answer.innerHTML = both
      ? 'All three are level, so <i>AH</i> ⟂ <i>BC</i>. Nobody had to add a point.'
      : given[0] || given[1]
        ? 'Two bars are level now, wherever you drag the points. The third one is free.'
        : 'Nothing is level. Drag <i>H</i>, or say what is given.';
    glide = isCalm() ? null : { from: [...stage.figure.at.h], began: performance.now() };
    const frame = () => {
      stage.arrange();
      if (glide) requestAnimationFrame(frame);
    };
    frame();
  }
  first.addEventListener('click', () => set(0, !given[0]));
  second.addEventListener('click', () => set(1, !given[1]));

  stage.arrange();
  bars.redraw();
  return () => {
    stage.redraw();
    bars.redraw();
  };
}
