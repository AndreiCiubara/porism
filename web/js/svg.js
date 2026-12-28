// A figure as a drawing in SVG: for the pages of the gallery, and to take away.

import { add, dist, dot, exists, isRound, mul, shape, sub } from './geometry.js';

const round = v => +v.toFixed(2);

/** The part of a line inside a box around the origin of the drawing; null if it misses the box. */
function clip({ p, u }, w, h) {
  let [from, to] = [-Infinity, Infinity];
  for (const [i, size] of [w, h].entries()) {
    if (Math.abs(u[i]) < 1e-12) {
      if (p[i] < 0 || p[i] > size) return null;
      continue;
    }
    const cuts = [-p[i] / u[i], (size - p[i]) / u[i]].sort((a, b) => a - b);
    [from, to] = [Math.max(from, cuts[0]), Math.min(to, cuts[1])];
  }
  return from < to ? [from, to] : null;
}

/** Scale and shift that put the figure into a box, y upwards. */
export function frame(figure, w, h, pad) {
  const points = figure.shown.map(name => figure.at[name]).filter(exists);
  const fit = list => {
    const [xs, ys] = [0, 1].map(i => list.map(p => p[i]));
    const [l, r, b, t] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const k = Math.min((w - 2 * pad) / (r - l || 1), (h - 2 * pad) / (t - b || 1));
    return { k, to: ([x, y]) => [w / 2 + k * (x - (l + r) / 2), h / 2 - k * (y - (b + t) / 2)] };
  };
  let view = fit(points);
  for (const { call } of figure.curves.filter(c => isRound(c.call))) {
    const { o, r } = shape(call, figure.at);
    if (!Number.isFinite(r)) continue;
    const wider = [...points, add(o, [r, r]), sub(o, [r, r])];
    if (fit(wider).k < 0.6 * view.k) continue;
    points.push(...wider.slice(-2));
    view = fit(points);
  }
  return view;
}

/** A curve in the drawing: a circle { o, r }, a line { ends }, or null where nothing of it is seen. */
export function outline({ call, as }, figure, { k, to }, w, h) {
  const s = shape(call, figure.at);
  if (s.r !== undefined) {
    const [o, r] = [to(s.o), k * s.r];
    return exists(o) && r < 1e4 ? { o, r } : null;
  }
  let ends = call.slice(1).map(name => to(figure.at[name] ?? [NaN, NaN]));
  if (as !== 'segment') {
    const [p, u] = [to(s.p), [s.u[0], -s.u[1]]];
    const cut = exists(p) && clip({ p, u }, w, h);
    if (!cut) return null;
    ends = [add(p, mul(u, as === 'ray' ? Math.max(cut[0], 0) : cut[0])), add(p, mul(u, cut[1]))];
  }
  return ends.every(exists) ? { ends } : null;
}

function path(...curve) {
  const { ends, o, r } = outline(...curve) ?? {};
  if (ends) return `M${ends[0].map(round)}L${ends[1].map(round)}`;
  if (!o) return '';
  const arc = `a${round(r)},${round(r)} 0 1 1`;
  return `M${round(o[0] - r)},${round(o[1])}${arc} ${round(2 * r)},0${arc} ${round(-2 * r)},0`;
}

/** Every curve of the figure as { as, d } with its path, and the places of its points. */
export function paths(figure, w, h, pad, view = frame(figure, w, h, pad)) {
  const curves = figure.curves.map(curve => ({ as: curve.as, d: path(curve, figure, view, w, h) }));
  return { curves, points: figure.shown.map(name => [name, view.to(figure.at[name])]) };
}

/** A small drawing without letters. */
export function thumbnail(figure, w = 200, h = 150) {
  const { curves, points } = paths(figure, w, h, 12);
  const line = ({ as, d }) => `<path class="${as}" d="${d}"/>`;
  const dot_ = ([, [x, y]]) => `<circle cx="${round(x)}" cy="${round(y)}" r="2"/>`;
  return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${curves.map(line).join('')}${points.map(dot_).join('')}</svg>`;
}

/** Draws a figure that has moved into the thumbnail that was made of it. */
export function redraw(svg, figure, view, w = 200, h = 150) {
  const { curves, points } = paths(figure, w, h, 12, view);
  const [lines, dots] = [svg.querySelectorAll('path'), svg.querySelectorAll('circle')];
  curves.forEach(({ d }, i) => lines[i].setAttribute('d', d));
  points.forEach(([, p], i) => {
    if (!exists(p)) return;
    dots[i].setAttribute('cx', round(p[0]));
    dots[i].setAttribute('cy', round(p[1]));
  });
}

/** Where a letter fits best beside its point: away from the lines that meet there. */
export function letterPlaces(figure, points, reach) {
  const middle = [0, 1].map(i => points.reduce((sum, [, p]) => sum + p[i], 0) / (points.length || 1));
  return points.map(([name, p]) => {
    const ways = figure.curves.flatMap(({ call, as }) => {
      if (as !== 'segment' || !call.slice(1).includes(name)) return [];
      const other = points.find(([q]) => q !== name && call.includes(q));
      return other && dist(other[1], p) ? [mul(sub(other[1], p), 1 / dist(other[1], p))] : [];
    });
    let [best, most] = [[0, -1], -Infinity];
    for (let i = 0; i < 16; i++) {
      const way = [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)];
      const out = dot(way, sub(p, middle)) / (dist(p, middle) || 1);
      const free = -Math.max(-1, ...ways.map(w => dot(w, way))) + 0.25 * out;
      if (free > most) [most, best] = [free, way];
    }
    return add(p, mul(best, reach));
  });
}
