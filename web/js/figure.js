// A figure as a person draws it. Its items stand in the order of their making and are of two kinds:
// clauses, which make points in the language of the engine, and curves, which are drawn. A curve is
// { call: ['on_tline', 'p', 'a', 'b'], as: 'line' }: a call without its new point.
//
// Points whose name starts with an underscore are hidden. They mark the direction of a line that was
// drawn through one point, for the engine, which knows lines only by two of their points.

import { add, dist, dot, exists, gap, isCurve, isRound, mid, mul, shape, sub } from './geometry.js';
import { canonical, factsOf, isFree, isHidden, parse, pointsOf, write } from './language.js';

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
// What a point is called by custom; then the letters that are free
const customs = {
  free: 'abcdefg', on: 'pqrstuvw', meet: 'pqrstuvw', foot: 'defklpqr', middle: 'mnlkjdef', mirror: 'pqrst',
  circumcenter: 'opq', orthocenter: 'hkj', incenter: 'ijk', centroid: 'gst', tangent: 'tsuv',
};

export class Figure {
  constructor(items = [], at = {}) {
    this.items = items;
    /** @type {Record<string, number[]>} */
    this.at = at;
  }

  copy() {
    return new Figure([...this.items], { ...this.at });
  }

  get clauses() {
    return this.items.filter(item => item.made);
  }

  get curves() {
    return this.items.filter(item => item.call);
  }

  get names() {
    return this.clauses.flatMap(clause => clause.made);
  }

  /** The points that a person sees. */
  get shown() {
    return this.names.filter(name => !isHidden(name));
  }

  get text() {
    return write(this.clauses);
  }

  /** x and y of all points in their order, as the engine takes them; NaN for unknown places. */
  places() {
    return Float64Array.from(this.names.flatMap(name => this.at[name] ?? [NaN, NaN]));
  }

  /** The size of the picture. */
  get size() {
    const all = this.names.map(name => this.at[name]).filter(exists);
    const [xs, ys] = [0, 1].map(i => all.map(p => p[i]));
    return all.length > 1 ? Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) : 1;
  }

  /**
   * Opens the figure for the hand and puts every point exactly where its construction wants it.
   * Where no point has a place, the engine draws a picture, and one that shows the goal.
   */
  open(engine, goal = '') {
    const board = engine.open(this.text + (goal && ` ? ${goal}`), this.places());
    this.read(board);
    return board;
  }

  read(board) {
    const xy = board.draw();
    this.names.forEach((name, i) => (this.at[name] = [xy[2 * i], xy[2 * i + 1]]));
  }

  /* ---------- making ---------- */

  /** Makes one point; `calls` gets its name and gives its constructions. */
  point(custom, calls) {
    const name = this.letter(custom);
    return this.make([name], ...calls(name))[0];
  }

  /** A name for a new point; `more` are names that will be used too. */
  letter(custom = 'free', more = []) {
    const used = new Set([...this.names, ...more]);
    for (const letter of (customs[custom] ?? '') + LETTERS) if (!used.has(letter)) return letter;
    for (let i = 1; ; i++) for (const letter of LETTERS) if (!used.has(letter + i)) return letter + i;
  }

  hidden() {
    let i = 1;
    while (this.names.includes(`_${i}`)) i++;
    return `_${i}`;
  }

  /** Makes points: make(['d'], ['foot', 'd', 'a', 'b', 'c']). Points that are there are used again. */
  make(names, ...calls) {
    const clause = { made: names, calls };
    const there = known => names.every((p, i) => !this.at[p] || dist(this.at[p], this.at[known.made[i]]) < 1e-6 * this.size);
    const known = !isLoose(clause) && this.clauses.find(c => meaning(c) === meaning(clause) && there(c));
    if (known) return known.made;
    this.items.push(clause);
    return names;
  }

  /** The point at a spot of the board: one that is there, or a new one. */
  touch(spot, custom) {
    if (spot.point) return spot.point;
    const on = spot.on ?? [];
    const name = this.letter(custom ?? ['free', 'on', 'meet'][on.length]);
    this.at[name] = spot.at;
    const calls = on.map(({ call: [construction, ...args] }) => [construction, name, ...args]);
    return this.make([name], ...(calls.length ? calls : [['free', name]]))[0];
  }

  /** Draws a curve, unless it is there already. */
  draw(as, ...call) {
    const alike = c => c.as === as && c.call[0] === call[0] && sameArguments(c.call, call);
    const known = this.curves.find(alike);
    if (known) return known;
    const curve = { call, as };
    this.items.push(curve);
    return curve;
  }

  /** The direction of a line: two points, and whether the line is at right angles to them. */
  direction(curve) {
    const [name, ...p] = curve.call;
    if (name === 'on_line') return [p[0], p[1], false];
    if (name === 'on_pline') return [p[1], p[2], false];
    if (name === 'on_tline') return [p[1], p[2], true];
    if (name === 'on_bline' || name === 'lc_tangent') return [p[0], p[1], true];
    return [...this.pair(curve), false];
  }

  /** Two points of a line. Where the figure has fewer, hidden ones are added. */
  pair(curve) {
    const [name, ...p] = curve.call;
    if (name === 'on_line') return p;
    const far = 0.37 * this.size;
    const { p: base, u } = shape(curve.call, this.at);
    if (name === 'on_bline') {
      // Always the midpoint and a hidden point, so that the right angle needs no proof
      const there = this.hidden();
      this.at[there] = mid(this.at[p[0]], this.at[p[1]]);
      const [middle] = this.make([there], ['midpoint', there, ...p]);
      if (middle !== there) delete this.at[there];
      const other = this.hidden();
      this.at[other] = add(base, mul(u, far));
      this.make([other], ['on_tline', other, middle, ...p]);
      return [middle, other];
    }
    const on = this.on(curve);
    if (on.length > 1) return on.slice(0, 2);
    const other = this.hidden();
    this.at[other] = add(base, mul(u, far));
    this.make([other], [name, other, ...p]);
    return [name === 'angle_bisector' ? p[1] : p[0], other];
  }

  /** The points on a curve, those that a person sees first. */
  on(curve) {
    const s = shape(curve.call, this.at);
    const near = 1e-8 * this.size;
    const on = this.names.filter(name => exists(this.at[name]) && gap(s, this.at[name]) < near);
    return on.sort((a, b) => isHidden(a) - isHidden(b));
  }

  /** The centre of a circle and a point on it; hidden points where the figure has none. */
  centre(circle) {
    const [name, ...p] = circle.call;
    if (name === 'on_circle') return [p[0], p[1]];
    const { o } = shape(circle.call, this.at);
    const there = this.names.find(q => dist(this.at[q], o) < 1e-8 * this.size);
    if (there) return [there, name === 'eqdistance' ? this.rim(circle) : p[0]];
    const centre = this.hidden();
    this.at[centre] = o;
    this.make([centre], name === 'on_dia' ? ['midpoint', centre, ...p] : ['circle', centre, ...p]);
    return [centre, p[0]];
  }

  /** A point on a circle that was drawn with a radius from elsewhere. */
  rim(circle) {
    const [there] = this.on(circle);
    if (there) return there;
    const { o, r } = shape(circle.call, this.at);
    const point = this.hidden();
    this.at[point] = add(o, [0.6 * r, 0.8 * r]);
    this.make([point], ['eqdistance', point, ...circle.call.slice(1)]);
    return point;
  }

  /* ---------- taking away ---------- */

  /** Without a point or a curve, and without all that was built on it. */
  without(target) {
    const gone = new Set(typeof target === 'string' ? [target] : []);
    const items = this.items.filter(item => {
      if (item === target) return false;
      if (item.call) return !item.call.slice(1).some(p => gone.has(p));
      if (!item.made.some(p => gone.has(p)) && !item.calls.flatMap(pointsOf).some(p => gone.has(p))) return true;
      item.made.forEach(p => gone.add(p));
      return false;
    });
    const at = Object.fromEntries(Object.entries(this.at).filter(([name]) => !gone.has(name)));
    return new Figure(items, at).tidy();
  }

  /** Without hidden points that nothing needs. */
  tidy() {
    const needed = new Set();
    const items = this.items.toReversed().filter(item => {
      const idle = item.made?.every(p => isHidden(p) && !needed.has(p));
      if (!idle) (item.call ? item.call.slice(1) : item.calls.flatMap(pointsOf)).forEach(p => needed.add(p));
      return !idle;
    });
    return new Figure(items.reverse(), this.at);
  }

  /* ---------- for the engine ---------- */

  /** What the engine is told: the constructions, the places, and what is drawn. */
  brief() {
    const f = this.copy();
    const drawn = this.curves.map(curve => {
      if (!isRound(curve.call)) return f.pair(curve).join(' ');
      if (curve.call[0] === 'on_circum') return curve.call.slice(1).join(' ');
      const [o, a] = curve.call[0] === 'eqdistance' ? [curve.call[1], f.rim(curve)] : f.centre(curve);
      return `${o} (${a})`;
    });
    return { text: f.text, places: f.places(), at: f.at, drawn: drawn.join(', '), clauses: f.clauses };
  }

  /* ---------- from a text ---------- */

  /** Reads a problem in the language of the engine, and draws what it speaks of. */
  static read(text) {
    const { clauses, at, goal } = parse(text);
    const f = new Figure([], at);
    const sides = fact => {
      for (let i = 1; i + 1 < fact.length; i += 2)
        if (!fact.slice(i, i + 2).some(isHidden)) f.draw('segment', 'on_line', ...fact.slice(i, i + 2));
    };
    for (const clause of clauses) {
      f.items.push(clause);
      for (const call of clause.calls) for (const [as, ...curve] of curvesOf(call)) f.draw(as, ...curve);
      // Every point hangs on something: on a curve, or on the sides of its angles and lengths
      for (const p of clause.made) {
        const on = ([name, x, ...rest]) => x === p && f.curves.some(({ call }) => sameArguments(call, [name, ...rest]));
        if (isHidden(p) || clause.calls.some(on) || f.curves.some(({ call }) => call.includes(p))) continue;
        clause.calls.flatMap(factsOf).filter(fact => fact.includes(p)).forEach(sides);
      }
    }
    if (/^(para|perp|cong|eqangle|eqratio) /.test(goal)) sides(goal.split(' '));
    return { figure: f, goal };
  }

  /**
   * What only the picture tells about a drawing that was read from a text: segments go on to points
   * beyond their ends, and a circle that has several names is drawn once.
   */
  finish() {
    for (const [name, x, a, b] of this.clauses.flatMap(clause => clause.calls).flatMap(factsOf)) {
      if (name !== 'coll' || [x, a, b].some(p => isHidden(p) || !exists(this.at[p]))) continue;
      const [p, from, way] = [this.at[x], this.at[a], sub(this.at[b], this.at[a])];
      const along = dot(sub(p, from), way) / dot(way, way);
      if (along < -1e-9 || along > 1 + 1e-9) this.draw('segment', 'on_line', along < 0 ? a : b, x);
    }
    const circles = [];
    this.items = this.items.filter(item => {
      if (!item.call || !isRound(item.call)) return true;
      const { o, r } = shape(item.call, this.at);
      const near = 1e-7 * this.size;
      if (circles.some(c => dist(c.o, o) < near && Math.abs(c.r - r) < near)) return false;
      circles.push({ o, r });
      return true;
    });
    return this;
  }
}

const sameArguments = (a, b) => {
  // on_line a b is on_line b a; for the others the order counts
  if (a[0] === 'on_line' || a[0] === 'on_circum' || a[0] === 'on_bline')
    return [...a].sort().join() === [...b].sort().join();
  return a.join() === b.join();
};

// Whether the points of a clause can move by themselves
const isLoose = ({ calls }) => calls.length === 1 && (isFree(calls[0]) || isCurve(calls[0][0]));
// What a clause says about its points, whatever they are called
const meaning = ({ made, calls }) => {
  const nameless = calls.map(call => call.map(word => (made.includes(word) ? `*${made.indexOf(word)}` : word)));
  return nameless.flatMap(factsOf).map(canonical).sort().join('; ');
};

/* ---------- what a construction draws ---------- */

const aroundCentre = new Set(['circle', 'circumcenter', 'on_circle', 'intersection_lc', 'intersection_cc', 'tangent', 'cc_tangent0', 'cc_tangent', 'incenter2', 'excenter2', 'ninepoints', '2l1c']);

function curvesOf(call) {
  const [name, ...args] = call;
  if (isFree(call)) {
    if (args.length < 2) return [];
    const ends = args.length === 2 ? [args] : args.map((p, i) => [p, args[(i + 1) % args.length]]);
    return ends.map(e => ['segment', 'on_line', ...e]);
  }
  if (name === 'reflect' || name === 'mirror') return [['segment', 'on_line', args[1], args[0]]];
  const out = [];
  const middles = new Set(factsOf(call).filter(f => f[0] === 'coll').map(f => f[1]));
  for (const [predicate, ...p] of factsOf(call)) {
    if (predicate === 'coll') out.push(['segment', 'on_line', p[1], p[2]]);
    else if (predicate === 'para' || predicate === 'perp')
      out.push(['segment', 'on_line', p[0], p[1]], ['segment', 'on_line', p[2], p[3]]);
    else if (predicate === 'cyclic') out.push(['circle', 'on_circum', ...p.slice(0, 3)]);
    else if (predicate === 'cong' && aroundCentre.has(name) && p[0] === p[2] && !middles.has(p[0]))
      out.push(['circle', 'on_circle', p[0], name === 'on_circle' ? p[3] : p[1]]);
  }
  return out;
}
