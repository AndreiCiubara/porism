// The tools. Each asks for points, lines or circles, and builds something with them; what a click
// would make is shown beforehand by building it on a copy of the figure.

import { dist, exists, gap, isRound, shape } from './geometry.js';

export const POINT = 'point';
export const LINE = 'line';
export const CIRCLE = 'circle';
const SEGMENT = 'segment'; // a drawn segment instead of its two ends

const sides = (f, ...p) => p.forEach((a, i) => f.draw('segment', 'on_line', a, p[(i + 1) % p.length]));
const on = (f, curve, p) => gap(shape(curve.call, f.at), f.at[p]) < 1e-7 * f.size;

/**
 * asks      what is to be chosen, in this order unless `any` is set
 * say       what to choose, for the line below the board
 * build     makes it: (figure, …names of points and curves)
 * @type {{ id: string, name: string, key: string, asks: string[], say: string[], any?: boolean, build: Function }[]}
 */
export const tools = [
  {
    id: 'point', name: 'Point', key: 'P', asks: [POINT],
    say: ['anywhere, on a line, or where two lines meet'],
    build() {},
  },
  {
    id: 'segment', name: 'Segment', key: 'S', asks: [POINT, POINT],
    say: ['choose one end', 'choose the other end'],
    build: (f, a, b) => f.draw('segment', 'on_line', a, b),
  },
  {
    id: 'line', name: 'Line', key: 'L', asks: [POINT, POINT],
    say: ['choose a point', 'choose a second point'],
    build: (f, a, b) => f.draw('line', 'on_line', a, b),
  },
  {
    id: 'triangle', name: 'Triangle', key: 'T', asks: [POINT, POINT, POINT],
    say: ['choose the first corner', 'choose the second corner', 'choose the third corner'],
    build: (f, a, b, c) => sides(f, a, b, c),
  },
  {
    id: 'circle', name: 'Circle', key: 'C', asks: [POINT, POINT],
    say: ['choose the centre', 'choose a point on the circle'],
    build: (f, o, a) => f.draw('circle', 'on_circle', o, a),
  },
  {
    id: 'circle3', name: 'Circle, 3 points', key: 'O', asks: [POINT, POINT, POINT],
    say: ['choose the first point', 'choose the second point', 'choose the third point'],
    build: (f, a, b, c) => f.draw('circle', 'on_circum', a, b, c),
  },

  {
    id: 'midpoint', name: 'Midpoint', key: 'M', group: 'Constructions', asks: [POINT, POINT], short: SEGMENT,
    say: ['choose a segment, or two points', 'choose the second point'],
    build: (f, a, b) => f.point('middle', x => [['midpoint', x, a, b]]),
  },
  {
    id: 'foot', name: 'Foot', key: 'F', any: true, asks: [POINT, LINE],
    say: ['choose a point and a line', 'choose the line', 'choose the point'],
    build(f, a, line) {
      if (on(f, line, a)) throw new Error('the point lies on the line');
      const foot = f.point('foot', x => [['foot', x, a, ...f.pair(line)]]);
      f.draw('segment', 'on_line', a, foot);
    },
  },
  {
    id: 'perpendicular', name: 'Perpendicular', key: 'X', any: true, asks: [POINT, LINE],
    say: ['choose a line and a point', 'choose the line', 'choose the point'],
    build(f, a, line) {
      const [p, q, right] = f.direction(line);
      f.draw('line', right ? 'on_pline' : 'on_tline', a, p, q);
    },
  },
  {
    id: 'parallel', name: 'Parallel', key: 'A', any: true, asks: [POINT, LINE],
    say: ['choose a line and a point', 'choose the line', 'choose the point'],
    build(f, a, line) {
      if (on(f, line, a)) throw new Error('the point lies on the line');
      const [p, q, right] = f.direction(line);
      f.draw('line', right ? 'on_tline' : 'on_pline', a, p, q);
    },
  },
  {
    id: 'bisector', name: 'Angle bisector', key: 'B', asks: [POINT, POINT, POINT],
    say: ['choose a point on one side', 'choose the vertex of the angle', 'choose a point on the other side'],
    build: (f, a, b, c) => f.draw('ray', 'angle_bisector', a, b, c),
  },
  {
    id: 'middle', name: 'Perpendicular bisector', key: 'N', asks: [POINT, POINT], short: SEGMENT,
    say: ['choose a segment, or two points', 'choose the second point'],
    build: (f, a, b) => f.draw('line', 'on_bline', a, b),
  },
  {
    id: 'reflect', name: 'Reflection', key: 'R', any: true, asks: [POINT, LINE],
    say: ['choose a point and a line', 'choose the line to reflect in', 'choose the point to reflect'],
    build(f, a, line) {
      if (on(f, line, a)) throw new Error('the point lies on the line');
      const image = f.point('mirror', x => [['reflect', x, a, ...f.pair(line)]]);
      f.draw('segment', 'on_line', a, image);
    },
  },
  {
    id: 'tangent', name: 'Tangents', key: 'G', any: true, asks: [POINT, CIRCLE],
    say: ['choose a point and a circle', 'choose the circle', 'choose the point'],
    build(f, a, circle) {
      const [o, b] = f.centre(circle);
      if (on(f, circle, a)) return f.draw('line', 'lc_tangent', a, o);
      if (dist(f.at[a], f.at[o]) < dist(f.at[b], f.at[o])) throw new Error('the point lies inside the circle');
      const names = [f.letter('tangent')];
      names.push(f.letter('tangent', names));
      const [x, y] = f.make(names, ['tangent', ...names, a, o, b]);
      f.draw('segment', 'on_line', a, x);
      return f.draw('segment', 'on_line', a, y);
    },
  },

  {
    id: 'circumcircle', name: 'Circumcircle', key: 'U', group: 'Triangle centres', asks: [POINT, POINT, POINT],
    say: ['choose the three corners of a triangle', 'choose the second corner', 'choose the third corner'],
    build(f, a, b, c) {
      f.point('circumcenter', x => [['circle', x, a, b, c]]);
      f.draw('circle', 'on_circum', a, b, c);
    },
  },
  {
    id: 'incircle', name: 'Incircle', key: 'I', asks: [POINT, POINT, POINT],
    say: ['choose the three corners of a triangle', 'choose the second corner', 'choose the third corner'],
    build(f, a, b, c) {
      const names = [];
      for (let i = 0; i < 3; i++) names.push(f.letter('foot', names));
      names.push(f.letter('incenter', names));
      const [x, , , i] = f.make(names, ['incenter2', ...names, a, b, c]);
      f.draw('circle', 'on_circle', i, x);
    },
  },
  {
    id: 'orthocentre', name: 'Orthocentre', key: 'H', asks: [POINT, POINT, POINT],
    say: ['choose the three corners of a triangle', 'choose the second corner', 'choose the third corner'],
    build: (f, a, b, c) => f.point('orthocenter', x => [['orthocenter', x, a, b, c]]),
  },
  {
    id: 'centroid', name: 'Centroid', key: 'J', asks: [POINT, POINT, POINT],
    say: ['choose the three corners of a triangle', 'choose the second corner', 'choose the third corner'],
    build(f, a, b, c) {
      const names = [];
      for (let i = 0; i < 3; i++) names.push(f.letter('middle', names));
      names.push(f.letter('centroid', names));
      const [x, y, z] = f.make(names, ['centroid', ...names, a, b, c]);
      [[a, x], [b, y], [c, z]].forEach(ends => f.draw('segment', 'on_line', ...ends));
    },
  },

  {
    id: 'equilateral', name: 'Equilateral triangle', key: 'E', group: 'On a segment', asks: [POINT, POINT],
    say: ['choose one end of a side', 'choose the other end: the triangle lies to the left'],
    build(f, a, b) {
      // Two angles of 60 degrees, because equal sides would not say on which side the triangle lies
      const c = f.point('free', x => [['s_angle', b, a, x, '60'], ['s_angle', a, b, x, '-60']]);
      sides(f, a, b, c);
    },
  },
  {
    id: 'square', name: 'Square', key: 'Q', asks: [POINT, POINT],
    say: ['choose one end of a side', 'choose the other end: the square lies to the left'],
    build(f, a, b) {
      const names = [f.letter('free')];
      names.push(f.letter('free', names));
      const [x, y] = f.make(names, ['square', a, b, ...names]);
      sides(f, a, b, x, y);
    },
  },
];

export const toolNamed = id => tools.find(tool => tool.id === id);

/** What the tool still needs after these picks: kinds that a click may give now. */
export function wants(tool, picks) {
  if (!tool.any) return [tool.asks[picks.length]];
  const kinds = picks.map(pick => (pick.curve ? (isRound(pick.curve.call) ? CIRCLE : LINE) : POINT));
  return tool.asks.filter(kind => !kinds.includes(kind));
}

/**
 * Builds on a copy of the figure what the tool makes of the picks; if some are missing, only their
 * points. Throws an error in words if that is impossible.
 */
export function build(tool, figure, picks, engine) {
  const f = figure.copy();
  let parts = picks.flatMap(pick => pick.ends ?? [pick.curve ?? f.touch(pick)]);
  if (new Set(parts).size < parts.length) throw new Error('choose another point');
  const done = parts.length === tool.asks.length;
  if (done) {
    if (tool.any && typeof parts[0] !== 'string') parts = parts.toReversed();
    tool.build(f, ...parts);
  }
  f.open(engine).close();
  if (!f.names.every(name => exists(f.at[name]))) throw new Error('there is no such point here');
  return { figure: f, done, parts };
}
