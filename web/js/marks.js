// What a geometer would mark on a figure to say something: lines in colour, equal angles and lengths,
// right angles, parallels. A set of marks is an object with any of the fields that `paint` draws.
//
//   curves    calls such as ['on_circle', 'o', 'a'], drawn as far as they are visible
//   lines     lists of points on a line, drawn from the first to the last
//   areas     polygons
//   points    points in the colour of the marks
//   equal     pairs of points: lengths that are equal
//   parallel  pairs of points: lines with one direction
//   right     [pair, pair]: two lines at right angles
//   angles    [p, vertex, q]: an angle as the eye sees it
//   turns     [m, p], two pairs: the angle from line m to line p, taken counterclockwise
//   crossing  two or more calls: the point in which they meet

import { arrowhead, disc, ease, fill, segment, stroke, text } from './draw.js';
import { exists } from './geometry.js';
import { circleOf, curveOf } from './language.js';

const between = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const towards = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const along = (p, angle, r) => [p[0] + r * Math.cos(angle), p[1] + r * Math.sin(angle)];

/** The two of several points that are farthest apart. */
export function ends(points) {
  let best = [points[0], points[0]];
  for (const p of points) for (const q of points) if (between(p, q) > between(...best)) best = [p, q];
  return best;
}

/** Where the lines ab and cd meet on the screen; null if that is far away. */
function crossing([a, b], [c, d], reach) {
  const [u, v] = [[b[0] - a[0], b[1] - a[1]], [d[0] - c[0], d[1] - c[1]]];
  const area = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(area) < 1e-6) return null;
  const k = ((c[0] - a[0]) * v[1] - (c[1] - a[1]) * v[0]) / area;
  const p = [a[0] + k * u[0], a[1] + k * u[1]];
  return Math.hypot(...p) < reach ? p : null;
}

/**
 * @param g the canvas
 * @param marks what to draw
 * @param {object} by `at(name)` gives the place of a point on the screen, `curve(call, t)` draws one
 * @param {{ color: string, t?: number, width?: number, reach?: number }} style t runs from 0 to 1
 */
export function paint(g, marks, { at, curve }, { color, t = 1, width = 2.2, reach = 4000 }) {
  const grown = ease(t);
  const pair = p => p.map(at);
  const known = p => p.flat().every(name => exists(at(name)));
  const line = p => {
    const places = p.map(at).filter(exists);
    if (places.length < 2) return;
    segment(g, ...ends(places), grown);
    stroke(g, color, width);
  };

  for (const area of marks.areas ?? []) {
    if (!known(area)) continue;
    g.beginPath();
    area.map(at).forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
    g.closePath();
    const alpha = g.globalAlpha;
    g.globalAlpha = alpha * 0.12 * grown;
    fill(g, color);
    g.globalAlpha = alpha * grown;
    stroke(g, color, width);
    g.globalAlpha = alpha;
  }
  for (const call of marks.curves ?? []) {
    curve(call, grown);
    stroke(g, color, width);
  }
  (marks.lines ?? []).forEach(line);

  for (const p of marks.equal ?? []) {
    line(p);
    if (!known(p) || t < 0.6) continue;
    const [a, b] = pair(p);
    const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const way = towards(a, b);
    for (const d of [-2.5, 2.5]) {
      const tick = along(middle, way, d);
      segment(g, along(tick, way + Math.PI / 2, 6.5), along(tick, way - Math.PI / 2, 6.5));
      stroke(g, color, 1.6);
    }
  }

  let first;
  for (const p of marks.parallel ?? []) {
    line(p);
    if (!known(p) || t < 0.6) continue;
    const [a, b] = pair(p);
    let way = towards(a, b);
    first ??= way;
    if (Math.cos(way - first) < 0) way += Math.PI;
    arrowhead(g, along([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], way, 6), way, 12, color);
  }

  for (const two of marks.right ?? []) {
    if (!known(two.flat())) continue;
    two.forEach(line);
    const v = crossing(...two.map(pair), reach);
    if (!v || t < 0.6) continue;
    const arm = p => {
      const [near, far] = pair(p).sort((a, b) => between(a, v) - between(b, v));
      if (between(far, v) > between(near, far) + 1) {
        // The lines meet beyond their points
        const alpha = g.globalAlpha;
        g.globalAlpha = alpha * 0.45;
        segment(g, near, v);
        stroke(g, color, 1);
        g.globalAlpha = alpha;
      }
      return towards(v, far);
    };
    const [m, n] = two.map(arm);
    g.beginPath();
    g.moveTo(...along(v, m, 11));
    g.lineTo(...along(along(v, m, 11), n, 11));
    g.lineTo(...along(v, n, 11));
    stroke(g, color, 1.6);
  }

  // Angles: an arc with a pale sector, and the degrees beside it
  const arc = (v, from, sweep, room) => {
    const r = Math.min(Math.max(room * 0.42, 15), 36);
    const alpha = g.globalAlpha;
    g.beginPath();
    g.moveTo(...v);
    g.arc(...v, r, from, from - sweep * grown, sweep > 0);
    g.closePath();
    g.globalAlpha = alpha * 0.22;
    fill(g, color);
    g.globalAlpha = alpha;
    g.beginPath();
    g.arc(...v, r, from, from - sweep * grown, sweep > 0);
    stroke(g, color, 1.8);
    if (t < 0.8) return;
    const degrees = `${((Math.abs(sweep) * 180) / Math.PI).toFixed(1).replace(/\.0$/, '')}°`;
    text(g, degrees, along(v, from - sweep / 2, r + 19), { size: 13.5 });
  };
  // From one arm to the other, on the side where the eye sees the angle
  const opening = ([p, v, q]) => {
    const turn = towards(at(v), at(p)) - towards(at(v), at(q));
    return Math.atan2(Math.sin(turn), Math.cos(turn));
  };
  const angle = ([p, v, q]) => {
    const [a, o, b] = [p, v, q].map(at);
    for (const end of [a, b]) {
      segment(g, o, end, grown);
      stroke(g, color, 1.4);
    }
    arc(o, towards(o, a), opening([p, v, q]), Math.min(between(o, a), between(o, b)));
  };
  (marks.angles ?? []).filter(known).forEach(angle);

  // Two lines make two angles. If the corners between their points agree, they are what is meant
  const turns = (marks.turns ?? []).filter(known);
  const corners = turns.map(([m, p]) => {
    const v = m.find(q => p.includes(q));
    return v && [m.find(q => q !== v), v, p.find(q => q !== v)];
  });
  const sizes = corners.map(corner => (corner ? Math.abs(opening(corner)) : NaN));
  const plain = sizes.every(size => Math.abs(size - sizes[0]) < 0.004);
  if (plain) corners.forEach(angle);
  for (const [m, p] of plain ? [] : turns) {
    const alpha = g.globalAlpha;
    g.globalAlpha = alpha * 0.6;
    for (const q of [m, p]) {
      segment(g, ...pair(q), grown);
      stroke(g, color, 1.4);
    }
    g.globalAlpha = alpha;
    const v = crossing(pair(m), pair(p), reach);
    if (!v) continue;
    const far = q => {
      const [a, b] = pair(q);
      return between(a, v) > between(b, v) ? a : b;
    };
    const [a, b] = [far(m), far(p)];
    const turn = towards(v, a) - towards(v, b);
    const sweep = ((turn % Math.PI) + Math.PI) % Math.PI;
    arc(v, towards(v, a), sweep, Math.min(between(v, a), between(v, b)));
  }

  for (const name of marks.points ?? []) {
    if (!exists(at(name))) continue;
    disc(g, at(name), 9);
    const alpha = g.globalAlpha;
    g.globalAlpha = alpha * 0.2 * grown;
    fill(g, color);
    g.globalAlpha = alpha;
  }
}

/* ---------- marks for what was discovered ---------- */

const about = points => points.map((p, i) => [p, points[(i + 1) % points.length]]);

/** The marks of a finding; the clauses say which curves hidden points stand for. */
export function marksOf(fact, clauses) {
  const sets = fact.points;
  // Lines through hidden points are curves of the figure, the others go from point to point
  const lines = pairs => ({
    curves: pairs.map(p => curveOf(p, clauses)).filter(Boolean),
    lines: pairs.filter(p => !curveOf(p, clauses)),
  });
  const curve = (points, kind) => {
    if (kind === 'line') return curveOf(points, clauses) ?? ['on_line', ...points.slice(0, 2)];
    return kind === 'circle' ? ['on_circum', ...points.slice(0, 3)] : circleOf(points, clauses);
  };
  const plain = sets.every(set => !curveOf(set, clauses));
  switch (fact.kind) {
    case 'same':
      return { points: sets[0] };
    case 'line':
      return { lines: sets, points: sets[0] };
    case 'circle':
      return { curves: [['on_circum', ...sets[0].slice(0, 3)]], points: sets[0] };
    case 'meet':
    case 'touch':
    case 'tangent': {
      const curves = sets.map((s, i) => curve(s, fact.curves[i]));
      return { curves, crossing: curves, points: fact.touch ? [fact.touch] : [] };
    }
    case 'square':
    case 'rectangle':
    case 'rhombus':
    case 'parallelogram':
    case 'equilateral':
    case 'similar':
      return { areas: sets };
    case 'midpoint':
      return { equal: [[sets[0][0], sets[0][1]], [sets[0][0], sets[0][2]]], points: [sets[0][0]] };
    case 'bisector': {
      const [v, on, a, b] = sets[0];
      if (on[0] === '_') return { ...lines([[v, on]]), angles: [[a, v, b]] };
      return { angles: [[a, v, on], [on, v, b]] };
    }
    case 'isogonal': {
      const [v, a, b, x, y] = sets[0];
      return { angles: [[a, v, x], [y, v, b]] };
    }
    case 'perpendicular':
      return plain ? { right: [sets] } : lines(sets);
    case 'parallel':
      return plain ? { parallel: sets } : lines(sets);
    case 'equal':
      return { equal: sets };
    case 'angle':
    case 'corners':
      return { angles: sets };
    case 'ratio':
      return { lines: sets, points: sets.flat() };
    default:
      return { lines: sets.flatMap(about) };
  }
}

/** The marks of a fact in the engine's language, such as ['perp', 'a', 'd', 'b', 'c']. */
export function marksOfFact([predicate, ...args]) {
  const p = args.filter(name => /^[a-z_]/.test(name));
  const pairs = p.flatMap((q, i) => (i % 2 ? [] : [[q, p[i + 1]]]));
  switch (predicate) {
    case 'coll':
      return { lines: [p] };
    case 'cyclic':
      return { curves: [['on_circum', ...p.slice(0, 3)]], points: p };
    case 'midp':
      return { equal: [[p[0], p[1]], [p[0], p[2]]], points: [p[0]] };
    case 'para':
      return { parallel: pairs };
    case 'perp':
      return { right: [pairs] };
    case 'cong':
      return { equal: pairs };
    case 'eqangle':
      return { turns: [pairs.slice(0, 2), pairs.slice(2)] };
    case 'simtri':
    case 'contri':
      return { areas: [p.slice(0, 3), p.slice(3)] };
    case 'aconst':
      return { angles: [p] };
    default:
      return { lines: pairs };
  }
}

/** Several marks as one. */
export function together(...all) {
  const sum = {};
  for (const marks of all) for (const [kind, list] of Object.entries(marks)) (sum[kind] ??= []).push(...list);
  return sum;
}
