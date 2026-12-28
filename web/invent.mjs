// Invents the problems of the day. It draws figures at random, the way one would play with ruler and
// compasses, asks the engine what is always true about them, and keeps a fact as a problem if
//
//   it is short: the figure is cut down to the points that are needed to state it,
//   it needs every condition: with any one of them dropped it is false,
//   it is not obvious: a new point has to be found, or the proof is long,
//   the program proves it.
//
//   node web/invent.mjs draw 300 1 > found.jsonl    five minutes on every processor; other numbers
//                                                   than 1 give other problems
//   node web/invent.mjs choose found.jsonl          chooses, arranges the pictures, writes data/daily.js
//
// problems.mjs tells how to check the proofs with the checker, which shares no code with the engine.

import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { start } from './js/engine.js';
import { Figure } from './js/figure.js';
import { add, cross, dist, exists, gap, isCurve, meet, shape, sub, unit } from './js/geometry.js';
import { parse, write } from './js/language.js';
import * as link from './js/link.js';
import { arrange } from './plates.mjs';

const here = new URL('.', import.meta.url);

/** Random numbers that are the same every time. */
export function dice(seed) {
  let s = seed >>> 0;
  const random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    random,
    below: n => Math.floor(random() * n),
    /** Later items are more likely: a figure grows from what was made last. */
    late: list => list[Math.min(list.length - 1, Math.floor(list.length * random() ** 0.72))],
    /** One key of an object of weights. */
    weigh(weights) {
      let rest = random() * Object.values(weights).reduce((a, b) => a + b);
      return Object.keys(weights).find(key => (rest -= weights[key]) < 0);
    },
  };
}

/* ---------- drawing at random ---------- */

const beginnings = {
  triangle: 12,
  iso_triangle: 1,
  r_triangle: 1.2,
  quadrilateral: 2, // in a circle
  semicircle: 1.2,
  parallelogram: 0.8,
  isquare: 0.6,
};
const moves = {
  midpoint: 6, foot: 6, meet: 7, chord: 7, reflect: 2, mirror: 2, orthocenter: 3, incenter: 3, circumcenter: 3,
  parallel: 3, perpendicular: 3, tangent: 2.5, onLine: 3, onCircle: 3, rings: 3, bisector: 3, middle: 1.5, circle: 2,
};

export class Play {
  constructor(engine, seed) {
    this.engine = engine;
    this.dice = dice(seed);
  }

  /** A figure with some moves; null if one of them went wrong. */
  figure() {
    const { dice } = this;
    this.f = new Figure();
    this.lines = [];
    this.circles = [];
    this.begin(dice.weigh(beginnings));
    for (let left = 3 + dice.below(6); left > 0; left--) {
      const before = this.f.names.length;
      const move = dice.weigh(moves);
      if (!this[move]()) {
        if (dice.random() < 0.02) return null;
        left++;
        continue;
      }
      if (this.f.names.length > before && !this.settle()) return null;
      if (this.f.names.length === before) left++;
    }
    return this.f.names.length > 4 ? this.f : null;
  }

  /** Puts the new points into their places; false if one is far away or another point again. */
  settle() {
    const { f } = this;
    try {
      f.open(this.engine).close();
    } catch {
      return false;
    }
    const all = f.names.map(name => f.at[name]);
    if (!all.every(p => exists(p) && Math.hypot(...p) < 6)) return false;
    return all.every((p, i) => all.slice(0, i).every(q => dist(p, q) > 0.05));
  }

  begin(kind) {
    const { f, dice } = this;
    const place = () => [2 * dice.random() - 1, 2 * dice.random() - 1];
    const corner = (p, q, r) => {
      const [u, v] = [unit(sub(q, p)), unit(sub(r, p))];
      return (Math.acos(u[0] * v[0] + u[1] * v[1]) * 180) / Math.PI;
    };
    do {
      for (const name of 'abc') f.at[name] = place();
    } while ([[...'abc'], [...'bca'], [...'cab']].some(p => {
      const angle = corner(...p.map(name => f.at[name]));
      return angle < 36 || angle > 84;
    }) || dist(f.at.a, f.at.b) < 0.7);
    const sides = names => names.forEach((p, i) => this.lines.push([p, names[(i + 1) % names.length]]));
    const all = [...'abc'];
    switch (kind) {
      case 'quadrilateral':
        f.make(all, ['triangle', ...all]);
        f.at.d = add(f.at.a, sub(f.at.c, f.at.b));
        f.make(['d'], ['on_circum', 'd', ...all]);
        this.circles.push(['on_circum', ...all]);
        sides([...'abcd']);
        break;
      case 'semicircle':
        f.make(['a', 'b'], ['segment', 'a', 'b']);
        delete f.at.c;
        f.make(['o'], ['midpoint', 'o', 'a', 'b']);
        f.make(['c'], ['on_circle', 'c', 'o', 'a']);
        this.circles.push(['on_circle', 'o', 'a']);
        sides(all);
        break;
      case 'parallelogram':
        f.make(all, ['triangle', ...all]);
        f.make(['d'], ['parallelogram', ...all, 'd']);
        sides([...'abcd']);
        break;
      case 'isquare':
        f.at.b = [-0.6, -0.5];
        f.at.c = [0.7, -0.4];
        f.at.a = [-0.7, 0.8];
        f.at.d = [0.6, 0.9];
        f.make([...'abcd'], ['isquare', ...'abcd']);
        sides([...'abcd']);
        break;
      default:
        if (kind !== 'triangle') delete f.at.a;
        f.make(all, [kind, ...all]);
        sides(all);
        if (dice.random() < 0.6) this.circles.push(['on_circum', ...all]);
    }
    if (kind !== 'triangle') f.open(this.engine).close();
  }

  /* ---------- choosing ---------- */

  point(accept = () => true) {
    const fine = this.f.names.filter(accept);
    return fine.length ? this.dice.late(fine) : null;
  }

  /** A line through two points: a side, or any two. */
  line(accept = () => true) {
    for (let i = 0; i < 12; i++) {
      const pair = this.dice.random() < 0.6 ? this.dice.late(this.lines) : [this.point(), this.point()];
      if (pair[0] !== pair[1] && accept(pair)) return pair;
    }
    return null;
  }

  ring(accept = () => true) {
    const fine = this.circles.filter(accept);
    return fine.length ? this.dice.late(fine) : null;
  }

  triangle() {
    if (this.dice.random() < 0.7) return [...'abc'];
    for (let i = 0; i < 9; i++) {
      const p = [this.point(), this.point(), this.point()];
      if (new Set(p).size === 3 && !this.on(['on_line', p[0], p[1]], p[2])) return p;
    }
    return [...'abc'];
  }

  on(call, p) {
    return gap(shape(call, this.f.at), this.f.at[p]) < 1e-7;
  }

  add(custom, calls) {
    this.f.point(custom, calls);
    return true;
  }

  /* ---------- moves ---------- */

  midpoint() {
    const ends = this.line();
    return ends && this.add('middle', x => [['midpoint', x, ...ends]]);
  }

  foot() {
    const p = this.point();
    const l = this.line(l => !this.on(['on_line', ...l], p));
    if (!l) return false;
    const x = this.f.point('foot', x => [['foot', x, p, ...l]]);
    this.lines.push([p, x]);
    return true;
  }

  meet() {
    const l = this.line();
    const m = l && this.line(m => !m.some(p => l.includes(p) || this.on(['on_line', ...l], p)) && !l.some(p => this.on(['on_line', ...m], p)));
    return m && this.add('meet', x => [['on_line', x, ...l], ['on_line', x, ...m]]);
  }

  chord() {
    const c = this.ring();
    if (!c) return false;
    const p = this.point(p => this.on(c, p));
    const q = this.point(q => q !== p && !this.on(c, q));
    if (!p || !q) return false;
    // The second point, not the one that is there
    const { o } = shape(c, this.f.at);
    const u = unit(sub(this.f.at[q], this.f.at[p]));
    const k = 2 * ((o[0] - this.f.at[p][0]) * u[0] + (o[1] - this.f.at[p][1]) * u[1]);
    const x = this.f.letter('meet');
    this.f.at[x] = [this.f.at[p][0] + k * u[0], this.f.at[p][1] + k * u[1]];
    this.f.make([x], ['on_line', x, p, q], [c[0], x, ...c.slice(1)]);
    this.lines.push([p, x]);
    return true;
  }

  reflect() {
    const p = this.point();
    const l = this.line(l => !this.on(['on_line', ...l], p));
    return l && this.add('mirror', x => [['reflect', x, p, ...l]]);
  }

  mirror() {
    const [p, q] = [this.point(), this.point()];
    return p !== q && this.add('mirror', x => [['mirror', x, p, q]]);
  }

  orthocenter() {
    return this.add('orthocenter', x => [['orthocenter', x, ...this.triangle()]]);
  }

  incenter() {
    return this.add('incenter', x => [['incenter', x, ...this.triangle()]]);
  }

  circumcenter() {
    const p = this.triangle();
    this.circles.push(['on_circum', ...p]);
    return this.add('circumcenter', x => [['circle', x, ...p]]);
  }

  parallel() {
    const p = this.point();
    const l = this.line(l => !this.on(['on_line', ...l], p));
    const m = l && this.line(m => !this.on(['on_line', ...m], p) && Math.abs(cross(shape(['on_line', ...l], this.f.at).u, shape(['on_line', ...m], this.f.at).u)) > 0.15);
    return m && this.add('meet', x => [['on_pline', x, p, ...l], ['on_line', x, ...m]]);
  }

  perpendicular() {
    const p = this.point();
    const l = this.line();
    const m = this.line(m => m !== l && !this.on(['on_line', ...m], p));
    return l && m && this.add('meet', x => [['on_tline', x, p, ...l], ['on_line', x, ...m]]);
  }

  tangent() {
    const c = this.ring();
    const p = c && this.point(p => this.on(c, p));
    const m = p && this.line(m => !this.on(['on_line', ...m], p));
    if (!m) return false;
    let o = c[1];
    if (c[0] === 'on_circum') {
      const { o: centre } = shape(c, this.f.at);
      o = this.f.names.find(name => dist(this.f.at[name], centre) < 1e-7);
      if (!o) {
        o = this.f.point('circumcenter', x => [['circle', x, ...c.slice(1)]]);
        this.f.at[o] = centre;
      }
    }
    return this.add('meet', x => [['lc_tangent', x, p, o], ['on_line', x, ...m]]);
  }

  onLine() {
    const l = this.dice.late(this.lines);
    const t = 0.25 + 0.5 * this.dice.random();
    const x = this.f.letter('on');
    this.f.at[x] = [0, 1].map(i => (1 - t) * this.f.at[l[0]][i] + t * this.f.at[l[1]][i]);
    this.f.make([x], ['on_line', x, ...l]);
    return true;
  }

  onCircle() {
    const c = this.ring();
    if (!c) return false;
    const { o, r } = shape(c, this.f.at);
    const t = 2 * Math.PI * this.dice.random();
    const x = this.f.letter('on');
    this.f.at[x] = [o[0] + r * Math.cos(t), o[1] + r * Math.sin(t)];
    this.f.make([x], [c[0], x, ...c.slice(1)]);
    return true;
  }

  /** Where two circles through a common point meet again. */
  rings() {
    const c = this.ring();
    const p = c && this.point(p => this.on(c, p));
    const d = p && this.ring(d => d !== c && this.on(d, p));
    if (!d) return false;
    const other = meet(shape(c, this.f.at), shape(d, this.f.at)).find(q => dist(q, this.f.at[p]) > 0.05);
    if (!other) return false;
    const x = this.f.letter('meet');
    this.f.at[x] = other;
    this.f.make([x], [c[0], x, ...c.slice(1)], [d[0], x, ...d.slice(1)]);
    return true;
  }

  bisector() {
    const [a, b, c] = this.triangle();
    const ring = this.ring(r => r[0] === 'on_circum' && [a, b, c].every(p => r.includes(p)));
    if (ring && this.dice.random() < 0.5) {
      const x = this.f.letter('middle');
      const { o, r } = shape(ring, this.f.at);
      const s = shape(['angle_bisector', b, a, c], this.f.at);
      const k = 2 * ((o[0] - s.p[0]) * s.u[0] + (o[1] - s.p[1]) * s.u[1]);
      this.f.at[x] = [s.p[0] + k * s.u[0], s.p[1] + k * s.u[1]];
      if (!(r > 0)) return false;
      this.f.make([x], ['angle_bisector', x, b, a, c], ['on_circum', x, a, b, c]);
      this.lines.push([a, x]);
      return true;
    }
    const x = this.f.point('foot', x => [['angle_bisector', x, b, a, c], ['on_line', x, b, c]]);
    this.lines.push([a, x]);
    return true;
  }

  middle() {
    const s = this.line();
    const m = s && this.line(m => !m.every(p => s.includes(p)) && Math.abs(cross(shape(['on_bline', ...s], this.f.at).u, shape(['on_line', ...m], this.f.at).u)) > 0.15);
    return m && this.add('meet', x => [['on_bline', x, ...s], ['on_line', x, ...m]]);
  }

  circle() {
    const p = [this.point(), this.point(), this.point()];
    if (new Set(p).size < 3 || this.on(['on_line', p[0], p[1]], p[2])) return false;
    if (!(shape(['on_circum', ...p], this.f.at).r < 3)) return false;
    this.circles.push(['on_circum', ...p]);
    return true;
  }
}

/* ---------- judging ---------- */

const weaker = {
  midpoint: ([x, a, b]) => [[['on_line', x, a, b]], [['on_bline', x, a, b]]],
  foot: ([x, a, b, c]) => [[['on_line', x, b, c]], [['on_tline', x, a, b, c]]],
  circle: ([x, a, b, c]) => [[a, b], [b, c], [c, a]].map(s => [['on_bline', x, ...s]]),
  orthocenter: ([x, a, b, c]) => [[a, b, c], [b, c, a], [c, a, b]].map(s => [['on_tline', x, ...s]]),
  incenter: ([x, a, b, c]) => [[b, a, c], [a, b, c], [a, c, b]].map(s => [['angle_bisector', x, ...s]]),
  mirror: ([x, a, b]) => [[['on_line', x, a, b]], [['on_circle', x, b, a]]],
  reflect: ([x, a, b, c]) => [[['on_circle', x, b, a]], [['on_circle', x, c, a]], [['on_tline', x, a, b, c]]],
  iso_triangle: p => [[['triangle', ...p]]],
  r_triangle: p => [[['triangle', ...p]]],
  isquare: ([a, b, c, d]) => [[['rectangle', a, b, c, d]]],
  parallelogram: ([a, b, c, x]) => [[['on_pline', x, c, a, b]], [['on_pline', x, a, b, c]]],
};

/** The problem with one condition less, in every possible way. */
export function weakenings(clauses) {
  const out = [];
  clauses.forEach(({ made, calls }, i) => {
    const put = calls => out.push(clauses.map((c, j) => (i === j ? { made, calls } : c)));
    if (calls.length > 1) calls.forEach((_, k) => put(calls.filter((_, j) => j !== k)));
    else if (weaker[calls[0][0]]) weaker[calls[0][0]](calls[0].slice(1)).forEach(put);
    else if (isCurve(calls[0][0])) put([['free', made[0]]]);
  });
  return out;
}

/** The part of a figure that is needed to state a goal. */
function needed(clauses, goal) {
  const names = new Set(goal);
  return clauses.toReversed().filter(({ made, calls }) => {
    if (!made.some(p => names.has(p))) return false;
    calls.forEach(call => call.slice(1).forEach(p => names.add(p)));
    return true;
  }).reverse();
}

/** A perpendicular that is cut with its own line gives a foot, and is said so. */
function simpler(clauses) {
  return clauses.map(({ made, calls }) => {
    const [across, along] = ['on_tline', 'on_line'].map(name => calls.find(call => call[0] === name));
    const foot = calls.length === 2 && across && along && across.slice(3).sort().join() === along.slice(2).sort().join();
    return foot ? { made, calls: [['foot', ...across.slice(1)]] } : { made, calls };
  });
}

/** A short name for a text, always the same. */
function digest(text) {
  let [h, k] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 2654435761);
    k = Math.imul(k ^ text.charCodeAt(i), 1597334677);
  }
  return (h >>> 0).toString(36) + (k >>> 0).toString(36);
}

// Which points of a construction can change places, after the new one; others have roles of their own
const alike = {
  triangle: [[0, 1, 2]], iso_triangle: [[0], [1, 2]], r_triangle: [[0], [1, 2]], isquare: [[0, 1, 2, 3]], parallelogram: [[0, 1, 2, 3]],
  midpoint: [[0], [1, 2]], on_line: [[0], [1, 2]], on_bline: [[0], [1, 2]], angle_bisector: [[0], [1, 3], [2]],
  foot: [[0], [1], [2, 3]], reflect: [[0], [1], [2, 3]], on_pline: [[0], [1], [2, 3]], on_tline: [[0], [1], [2, 3]],
  circle: [[0], [1, 2, 3]], on_circum: [[0], [1, 2, 3]], orthocenter: [[0], [1, 2, 3]], incenter: [[0], [1, 2, 3]],
};

/**
 * What a problem says, whatever its points are called and in whichever order they are made. Every point
 * is told apart by the constructions that it is part of, then by the points that it meets there, and so on.
 */
export function keyOf(clauses, goal) {
  const said = clauses.flatMap(({ calls }) => calls).map(([name, ...p]) => {
    return [name, (alike[name] ?? p.map((_, i) => [i])).map(group => group.map(i => p[i]))];
  });
  const [question, ...p] = goal;
  if (question === 'midp') said.push(['?midp', [[p[0]], p.slice(1)]]);
  else if (['coll', 'cyclic'].includes(question)) said.push([`?${question}`, [p]]);
  else said.push([`?${question}`, [p.slice(0, 2), p.slice(2)]]);
  let sign = new Map(clauses.flatMap(({ made }) => made).map(name => [name, '']));
  for (let round = 0; round < 6; round++) {
    const role = ([name, groups], q) => {
      const sets = groups.map(group => group.map(r => (r === q ? '*' : sign.get(r))).sort().join());
      return `${name} ${(name[0] === '?' && name !== '?midp' ? sets.sort() : sets).join(' ')}`;
    };
    sign = new Map([...sign].map(([q, old]) => {
      const roles = said.filter(([, groups]) => groups.some(group => group.includes(q))).map(item => role(item, q));
      return [q, digest(`${old} ${roles.sort().join('; ')}`)];
    }));
  }
  return digest([...sign.values()].sort().join());
}

// The questions that are easy to say, and which part of the problems each may have at most
const QUESTIONS = { coll: 0.3, cyclic: 0.24, perp: 0.18, cong: 0.18, para: 0.1, midp: 0.1 };

/** Facts that could be problems, each with its construction and its goal in the engine's language. */
function* facts(engine, figure) {
  const answer = engine.discover(figure.text, figure.places(), null, 20);
  for (const { goals, level, score, with: also = [] } of answer.facts ?? []) {
    let goal = goals[0].split(' ');
    if (goals.length > 1 || also.length > 1 || !(goal[0] in QUESTIONS)) continue;
    if (level >= 0 && level < 3) continue;
    let { clauses } = figure;
    if (also.length) {
      // Three lines through one point: that point becomes a part of the figure
      const [extra] = parse(`${figure.text}; ${also[0]}`).clauses.slice(-1);
      const name = figure.letter('meet');
      const say = word => (word === extra.made[0] ? name : word);
      clauses = [...clauses, { made: [name], calls: extra.calls.map(call => call.map(say)) }];
      goal = goal.map(say);
    }
    clauses = simpler(needed(clauses, goal.slice(1)));
    if (clauses.length > 2 && clauses.length < 8) yield { clauses, goal, score };
  }
}

/** Whether the goal is false as soon as any condition is dropped. */
const sharp = (engine, clauses, goal) =>
  weakenings(clauses).every(c => engine.solve(`${write(c)} ? ${goal.join(' ')}`).status === 'false');

/** How hard a proof is; every new point is an idea. */
const effort = ({ steps, added }) => steps + 12 * added;
const DAYS = [10, 13, 16, 20, 26, 35, 50, Infinity]; // Monday's proofs take 10 to 12 steps, and so on
const WEEKS = 52;

/* ---------- finding, on every processor ---------- */

async function draw(seed, seconds) {
  const engine = await start(new WebAssembly.Module(readFileSync(new URL('porism.wasm', here))));
  const play = new Play(engine, seed);
  const seen = new Set();
  const count = Object.fromEntries(Object.keys(QUESTIONS).map(name => [name, 0]));
  let all = 0;
  for (const end = Date.now() + 1000 * seconds; Date.now() < end; ) {
    const figure = play.figure();
    if (!figure) continue;
    for (const { clauses, goal, score } of facts(engine, figure)) {
      const [question] = goal;
      const key = keyOf(clauses, goal);
      // No question much more often than it will be asked
      if (seen.has(key) || count[question] > 2.5 * QUESTIONS[question] * all + 9) continue;
      seen.add(key);
      if (!sharp(engine, clauses, goal)) continue;
      const text = `${write(clauses)} ? ${goal.join(' ')}`;
      const { status, proof, auxiliary } = engine.solve(text, { attempts: 1e6, seconds: 4 });
      if (status !== 'proved' || effort({ steps: proof.steps.length, added: auxiliary.length }) < DAYS[0]) continue;
      process.send({ text, key, score, steps: proof.steps.length, added: auxiliary.length });
      count[question]++;
      all++;
    }
  }
  process.disconnect();
}

/** Runs this file in several processes and collects what they send. */
const everywhere = (tasks, take) => Promise.all(tasks.map(task => new Promise((done, fail) => {
  const child = fork(new URL(import.meta.url), ['part', JSON.stringify(task)]);
  child.on('message', take);
  child.on('exit', code => (code ? fail(new Error(`a part ended with ${code}`)) : done()));
})));

/* ---------- choosing ---------- */

/** What two problems should not have in common: the constructions, and the kind of question. */
const family = text => {
  const [body, goal] = text.split(' ? ');
  return `${[...body.matchAll(/[=,] (\w+)/g)].map(m => m[1]).sort().join(' ')} ? ${goal.split(' ')[0]}`;
};

/** How much a problem is worth: short statements, and what the engine finds interesting. */
const worth = ({ text, score }) => score - 0.55 * (text.match(/[=,] /g).length - 1);

/** The best problems for each day of the week, more than are needed: some will have no clear picture. */
export function choose(all) {
  const seen = new Set();
  const found = all.map(problem => {
    const { clauses, goal } = parse(problem.text);
    const simple = simpler(clauses);
    return { ...problem, text: `${write(simple)} ? ${goal}`, key: keyOf(simple, goal.split(' ')) };
  });
  const best = found.toSorted((p, q) => worth(q) - worth(p));
  return DAYS.slice(0, -1).flatMap((from, day) => {
    const count = Object.fromEntries(Object.keys(QUESTIONS).map(name => [name, 0]));
    const chosen = [];
    for (const p of best) {
      const [question] = p.text.split(' ? ')[1].split(' ');
      if (effort(p) < from || effort(p) >= DAYS[day + 1] || p.steps > 60) continue;
      if (seen.has(p.key) || seen.has(family(p.text)) || count[question] >= QUESTIONS[question] * 1.4 * WEEKS) continue;
      seen.add(p.key).add(family(p.text));
      count[question]++;
      chosen.push({ ...p, day });
      if (chosen.length >= 1.3 * WEEKS) break;
    }
    return chosen;
  });
}

async function picture(problems) {
  const engine = await start(new WebAssembly.Module(readFileSync(new URL('porism.wasm', here))));
  for (const { i, text } of problems) {
    const { figure, goal, clear } = arrange(engine, text, 12000);
    process.send({ i, clear, text: figure ? link.write(figure, goal).replaceAll('+', ' ') : '' });
  }
  process.disconnect();
}

/* ---------- the two commands ---------- */

const [, main, command, argument, first = 1] = process.argv;
const processors = availableParallelism();

if (import.meta.url !== `file://${main}`) {
  // Only its functions are wanted
} else if (command === 'part') {
  const task = JSON.parse(argument);
  await (Array.isArray(task) ? picture(task) : draw(task.seed, task.seconds));
} else if (command === 'draw') {
  const tasks = Array.from({ length: processors }, (_, i) => ({ seed: 1000 * Number(first) + i, seconds: Number(argument) }));
  const seen = new Set();
  await everywhere(tasks, problem => seen.has(problem.key) || (seen.add(problem.key), console.log(JSON.stringify(problem))));
} else if (command === 'choose') {
  const found = readFileSync(argument, 'utf8').trim().split('\n').map(line => JSON.parse(line));
  const chosen = choose(found);
  const parts = Array.from({ length: 8 * processors }, (_, k) => chosen.map(({ text }, i) => ({ i, text })).filter(({ i }) => i % (8 * processors) === k));
  const queue = parts.filter(part => part.length);
  await Promise.all(Array.from({ length: processors }, async () => {
    while (queue.length) await everywhere([queue.pop()], ({ i, clear, text }) => Object.assign(chosen[i], { clear, text }));
  }));
  // The clearest pictures stay, in a random order
  const { random } = dice(3);
  const days = DAYS.slice(0, -1).map((_, day) => {
    const clearest = chosen.filter(p => p.day === day && p.text).sort((p, q) => q.clear - p.clear).slice(0, WEEKS);
    return clearest.map(problem => [random(), problem]).sort(([p], [q]) => p - q).map(([, problem]) => problem);
  });
  const weeks = Math.min(...days.map(list => list.length));
  const lines = Array.from({ length: weeks * days.length }, (_, i) => days[i % days.length][Math.floor(i / days.length)]);
  writeFileSync(new URL('data/daily.js', here), `// Written by invent.mjs: problems that the program found by playing with figures, and proved. One for
// every day, easy on Monday, hard on Sunday. Figure and goal as in link.js, with the size of the proof.

export default [
${lines.map(({ text, steps, added }) => `  ['${text}', ${steps}, ${added}],`).join('\n')}
];
`);
  console.log(`${found.length} found, ${chosen.length} chosen, ${lines.length} written`);
}
