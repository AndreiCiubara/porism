// The engine's proof, ready to be read: numbered lines, first what is given, then the points that
// were added, then the steps, each with its reason and the lines that it rests on.

import { exists, sub } from './geometry.js';
import { factsOf, parse } from './language.js';
import { marksOfFact, together } from './marks.js';
import { claim, defect, describe, statement, theorems } from './words.js';

// What points are called that the figure does not show
const LETTERS = 'xyzwuvtsrqpnmlkjihgfedcba';

/** Names for the hidden and the added points of proofs, the same one for the same construction. */
class Names {
  constructor(used) {
    this.used = new Set(used);
    this.known = new Map();
  }

  fresh() {
    for (let i = 0; ; i++)
      for (const letter of LETTERS) {
        const name = i ? `${letter}${i}` : letter;
        if (this.used.has(name)) continue;
        this.used.add(name);
        return name;
      }
  }

  /** The clauses of a proof in the names of the figure, and a table from the engine's names. */
  translate(clauses, own) {
    const table = new Map();
    const translated = clauses.map(({ made, calls }) => {
      const say = calls.map(call => call.map((w, i) => (i && !made.includes(w) ? (table.get(w) ?? w) : w)));
      const added = made.some(name => !own.has(name));
      if (added) {
        const nameless = say.map(call => call.map(w => (made.includes(w) ? `*${made.indexOf(w)}` : w)).join(' '));
        const key = nameless.join(', ');
        if (!this.known.has(key)) this.known.set(key, made.map(() => this.fresh()));
        made.forEach((name, i) => table.set(name, this.known.get(key)[i]));
      }
      const now = w => table.get(w) ?? w;
      return { made: made.map(now), calls: say.map(([name, ...args]) => [name, ...args.map(now)]), added };
    });
    return { clauses: translated, table };
  }
}

/** The same for equal claims: an equation says no more when its signs or its terms are exchanged. */
function signature({ sys, terms }) {
  const pair = ([c, ...p], sign) => `${c * sign} ${[...p].sort().join(' ')}`;
  return [1, -1].map(sign => `${sys} ${terms.map(t => pair(t, sign)).sort().join(', ')}`).sort()[0];
}

/** What to show for a step besides its claim: the triangles or the circle that its theorem is about. */
function scene(rule, p, premises) {
  switch (rule) {
    case 'AA':
    case 'SAS':
    case 'SSS':
      return { areas: [p.slice(0, 3), p.slice(3, 6)] };
    case 'isosceles':
    case 'base-angles':
    case 'median':
      return { areas: [p.slice(0, 3)] };
    case 'circle':
      return { curves: [['on_circum', ...p.slice(0, 3)]] };
    case 'centre':
    case 'on-circle':
      return { curves: [['on_circle', p[0], p[1]]], lines: [[p[1], p[3]], [p[2], p[3]]] };
    case 'line':
      return { lines: [p] };
    case 'same-point': {
      // The point lies on circles around the points that are as far from it as from another
      const pairs = premises.map(({ sys, terms }) => (sys === 'log' ? terms.filter(t => t.length === 3) : []));
      const centres = pairs.filter(t => t.length === 2).flatMap(([a, b]) => a.slice(1).filter(q => b.includes(q)));
      return { curves: centres.map(o => ['on_circle', o, p[0]]), points: [p[0]] };
    }
    default:
      return {};
  }
}

/**
 * @param theorem { html, marks }: what is proved
 * @param {object[]} answers the engine's proofs, one for each goal
 * @param {string[]} shown the points of the figure
 * @returns {{ lines: object[], extras: { proof: object, table: Map }[], steps: number, points: number }}
 */
export function prepare(theorem, answers, shown) {
  const own = new Set(shown);
  const names = new Names(shown);
  const [given, added, steps] = [new Map(), new Map(), new Map()];
  const extras = [];
  const ends = [];

  for (const { proof } of answers) {
    const problem = parse(proof.problem);
    const { clauses, table } = names.translate(problem.clauses, own);
    extras.push({ proof, table });
    const say = terms => terms.map(([c, ...rest]) => [c, ...rest.map(w => table.get(w) ?? w)]);
    const makers = new Map(problem.clauses.flatMap((c, i) => c.made.map(name => [name, i])));

    /** The line of a construction; one that adds points needs the lines of the points before it. */
    const clauseLine = i => {
      const clause = clauses[i];
      const group = clause.added ? added : given;
      const key = clause.made.join();
      if (!group.has(key)) {
        for (const w of clause.added ? problem.clauses[i].calls.flat() : [])
          if (makers.has(w) && makers.get(w) !== i && clauses[makers.get(w)].added) clauseLine(makers.get(w));
        const facts = clause.calls.flatMap(factsOf);
        const marks = facts.length ? together(...facts.map(marksOfFact)) : { points: clause.made };
        group.set(key, { kind: clause.added ? 'added' : 'given', html: describe(clause, clauses), marks, from: [], made: clause.made.length });
      }
      return group.get(key);
    };

    const place = [];
    const sources = premises => [...new Set(premises.flatMap(p => p.from.map(([i]) => place[i])))];
    for (const step of proof.steps) {
      if (step.rule === 'given') {
        place.push(clauseLine(Math.max(...step.points.map(p => makers.get(p) ?? 0))));
        continue;
      }
      const said = { sys: step.claim.sys, terms: say(step.claim.terms) };
      const key = signature(said);
      if (!steps.has(key)) {
        const [html, marks] = claim(said);
        const [name, law] = theorems[step.rule] ?? [step.rule, ''];
        const premises = step.premises.map(p => ({ sys: p.claim.sys, terms: say(p.claim.terms), from: p.from }));
        const points = step.points.map(p => table.get(p) ?? p);
        steps.set(key, {
          kind: 'step', html, name, law, from: sources(premises),
          premises: premises.map(p => ({ html: claim(p)[0], from: sources([p]) })),
          marks: together(scene(step.rule, points, premises), marks),
        });
      }
      place.push(steps.get(key));
    }
    const [predicate, ...points] = problem.goal.split(/\s+/);
    const goal = [predicate, ...points.map(p => table.get(p) ?? p)];
    const name = predicate === 'cyclic' ? theorems.circle[0] : 'together';
    ends.push({ kind: 'goal', html: statement(goal), marks: marksOfFact(goal), from: sources(proof.goal), name });
  }

  const last = { kind: 'goal', html: theorem.html, marks: theorem.marks };
  const lines = [...given.values(), ...added.values(), ...steps.values()];
  const reached = ends.map(end => {
    // A goal that is the claim of a step needs no line of its own
    const [step] = end.from;
    return end.from.length === 1 && step.kind === 'step' && step.html === end.html ? step : { ...end, kind: 'part' };
  });
  lines.push(...reached.filter(line => line.kind === 'part'));
  if (reached.length > 1) lines.push({ ...last, name: 'together', from: reached });
  else Object.assign(reached[0], last);
  lines.forEach((line, i) => (line.n = i + 1));
  for (const line of lines) line.from = line.from.toSorted((a, b) => a.n - b.n);
  const points = [...added.values()].reduce((sum, line) => sum + line.made, 0);
  const told = given.size + added.size;
  return { lines, extras, points, steps: lines.length - told };
}

/** The turn, the size and the shift that take the points `from` nearest to the points `to`. */
function similarity(from, to) {
  const middle = points => [0, 1].map(i => points.reduce((sum, p) => sum + p[i], 0) / points.length);
  const [o, m] = [middle(from), middle(to)];
  let [re, im, all] = [0, 0, 0];
  from.forEach((p, i) => {
    const [[x, y], [u, v]] = [sub(p, o), sub(to[i], m)];
    re += x * u + y * v;
    im += x * v - y * u;
    all += x * x + y * y;
  });
  return p => {
    const [x, y] = sub(p, o);
    return [m[0] + (re * x - im * y) / all, m[1] + (im * x + re * y) / all];
  };
}

/** The figure of a proof, with the points that it adds, where the points of another picture are. */
class Overlay {
  constructor(engine, { problem, points }, at) {
    this.names = parse(problem).clauses.flatMap(clause => clause.made);
    // The engine proves in a picture of its own, much like this one: it shows which of two places an
    // added point has
    const known = this.names.filter(name => at[name] && exists(at[name]));
    const move = similarity(known.map(name => points[name]), known.map(name => at[name]));
    const xy = this.names.flatMap(name => move(points[name]));
    this.board = engine.open(problem.split('?')[0], Float64Array.from(xy));
    this.follow(at);
  }

  follow(at) {
    this.board.place(Float64Array.from(this.names.flatMap(name => at[name] ?? [NaN, NaN])));
    const xy = this.board.draw();
    this.at = Object.fromEntries(this.names.map((name, i) => [name, [xy[2 * i], xy[2 * i + 1]]]));
  }

  close() {
    this.board.close();
  }
}

/** Whether all that a proof says is so in a picture: a step may hold only while the points keep their order. */
export function fits(engine, proof, at) {
  const overlay = new Overlay(engine, proof, at);
  overlay.close();
  return [...proof.steps, ...proof.goal].every(({ claim: said }) => defect(said, overlay.at) < 1e-4);
}

/** The points that proofs add, on the board; they follow when the figure is moved. */
export class Extras {
  constructor(engine, extras, figure) {
    this.parts = extras.map(({ proof, table }) => ({ overlay: new Overlay(engine, proof, figure.at), table }));
    this.names = [...new Set(extras.flatMap(({ table }) => [...table.values()]))];
    this.at = {};
    this.follow(figure);
  }

  follow(figure) {
    for (const { overlay, table } of this.parts) {
      overlay.follow(figure.at);
      table.forEach((name, own) => (this.at[name] = overlay.at[own]));
    }
  }

  close() {
    this.parts.forEach(({ overlay }) => overlay.close());
  }
}
