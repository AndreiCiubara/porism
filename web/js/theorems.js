// The theorems of the figure on the board: discovered after every change, proved one after another.

import { canonical, curveOf, isHidden } from './language.js';
import { marksOf, marksOfFact } from './marks.js';
import { fits, prepare } from './proof.js';
import { finding, statement } from './words.js';

const SEARCH = 8; // seconds for a theorem that needs a new point
const OPEN = 6; // so many of them are tried without being asked

// Constructions that put a whole shape down: what is true about it alone is no news
const shapes = new Set(['square', 'isquare', 'psquare', 'nsquare', 'rectangle', 'parallelogram']);

export class Theorem {
  /**
   * @param {{ html: string, marks: object, points: string[], goals: string[], more?: string[],
   *   known?: boolean }} what `more` are points that only the statement needs; `known` says that the
   *   theorem follows without a new point
   */
  constructor({ html, marks, points, goals, more = [], known = false }, brief) {
    Object.assign(this, { html, marks, points, more, known, brief });
    const told = [brief.text, ...more].join('; ');
    this.problems = goals.map(goal => `${told} ? ${goal}`);
    /** 'waiting', 'searching', 'proved', 'open', or 'false': not so in this picture */
    this.state = 'waiting';
    this.answers = null;
  }

  /** What the engine has discovered. */
  static found(fact, brief) {
    const { clauses } = brief;
    return new Theorem({
      html: finding(fact, clauses),
      marks: marksOf(fact, clauses),
      points: fact.points.flatMap(set => curveOf(set, clauses)?.slice(1) ?? set),
      goals: fact.goals,
      more: fact.with,
      known: fact.level >= 0,
    }, brief);
  }

  /** What a problem asks for, in the language of the engine: 'cong e p e q'. */
  static asked(goal, brief) {
    const fact = goal.split(/\s+/);
    return new Theorem({ html: statement(fact), marks: marksOfFact(fact), points: fact.slice(1), goals: [goal] }, brief);
  }

  /** The proof as numbered lines, with names for its new points that the figure does not use. */
  get proof() {
    if (!this.answers) return null;
    const shown = this.brief.clauses.flatMap(clause => clause.made).filter(name => !isHidden(name));
    return (this.lines ??= prepare(this, this.answers, shown));
  }

  /**
   * A proof stays valid while all that it was told is still part of the figure, and all that it says
   * is so in the picture.
   */
  adopt(old, engine) {
    const now = new Set(this.brief.text.split('; '));
    const told = ({ proof, auxiliary }) => {
      const clauses = proof.problem.split(' ? ')[0].split('; ');
      return clauses.filter(clause => !auxiliary.includes(clause) && !this.more.includes(clause));
    };
    const at = this.brief.at;
    const valid = answer => told(answer).every(clause => now.has(clause)) && fits(engine, answer.proof, at);
    // One that did not fit for a while may fit again
    const answers = old.answers ?? old.former;
    if (answers?.every(valid)) [this.answers, this.state] = [answers, 'proved'];
    else if (old.state === 'open' && old.brief.text === this.brief.text) this.state = 'open';
    else this.former = answers;
  }
}

export class Theorems {
  /**
   * @param engine the engine of the page
   * @param {import('./prover.js').Prover} prover
   * @param {(theorem?: Theorem) => void} tell the list has changed, or only this theorem
   */
  constructor(engine, prover, tell) {
    Object.assign(this, { engine, prover, tell });
    // The best theorems, others that are less interesting, and the one that a problem asks for
    this.all = [];
    this.more = [];
    this.asked = null;
    this.round = 0;
    this.time = 0;
    /** Whether the goal is proved without being asked. */
    this.eager = false;
  }

  /** Nothing is new any more. */
  settle() {
    this.news = false;
    this.tell();
  }

  /** Finds what is true about the figure, and then the proofs. Resolves when the list is there. */
  async look(figure, goal = '') {
    const round = ++this.round;
    this.prover.forget();
    const brief = figure.brief();
    const start = performance.now();
    const answer = await this.prover.discover(brief);
    if (round !== this.round) return false;
    this.time = performance.now() - start;
    const old = new Map([...this.more, ...this.all, this.asked].filter(Boolean).map(t => [t.html, t]));
    const known = theorem => {
      if (old.has(theorem.html)) theorem.adopt(old.get(theorem.html), this.engine);
      theorem.isNew = !old.has(theorem.html);
      return theorem;
    };
    const first = !this.all.length && !this.more.length;
    const taken = new Set();
    const make = (facts = []) => {
      const theorems = facts.filter(fact => !this.trivial(fact, brief)).map(fact => Theorem.found(fact, brief));
      return theorems.filter(({ html }) => !taken.has(html) && taken.add(html)).map(known);
    };
    this.asked = goal ? known(Theorem.asked(goal, brief)) : null;
    if (goal && !this.engine.holds(this.asked.problems[0], brief.places)) this.asked.state = 'false';
    const same = goal && canonical(goal.split(' '));
    const others = (facts = []) => facts.filter(({ goals }) => goals.length > 1 || canonical(goals[0].split(' ')) !== same);
    /** Whether there is a list to compare with, so that a new theorem is news */
    this.news = !first;
    this.all = make(others(answer.facts));
    this.more = make(others(answer.more));
    this.tell();
    this.proveAll(round);
    return true;
  }

  /** Whether a fact only repeats how the figure was made. */
  trivial(fact, { clauses }) {
    const points = fact.points.flat();
    const inside = names => points.every(p => names.includes(p));
    for (const { made, calls } of clauses) {
      const turned = calls.length === 2 && calls.every(c => c[0] === 's_angle' && Math.abs(c[4]) === 60);
      if (turned && inside([...made, ...calls.map(c => c[1])])) return true;
      if (shapes.has(calls[0][0]) && inside(calls[0].slice(1))) return true;
    }
    // That a perpendicular bisector is perpendicular
    if (fact.kind !== 'perpendicular') return false;
    const [a, b] = fact.points;
    return [[a, b], [b, a]].some(([line, side]) => {
      if (side.some(isHidden)) return false;
      const calls = line.map(p => clauses.find(clause => clause.made.includes(p))?.calls ?? []);
      const on = (call, p) =>
        (call[0] === 'on_bline' || call[0] === 'midpoint') && call[1] === p && side.every(q => call.includes(q));
      return line.every((p, i) => calls[i].some(call => on(call, p)));
    });
  }

  async proveAll(round) {
    const waiting = known => this.all.filter(t => t.known === known && t.state === 'waiting');
    const goal = this.eager && this.asked?.state === 'waiting' ? [this.asked] : [];
    for (const theorem of [...goal, ...waiting(true), ...waiting(false).slice(0, OPEN)]) {
      if (round !== this.round) return;
      await this.prove(theorem);
    }
  }

  /** Proves one theorem, with a search for new points if it needs some. */
  prove(theorem, seconds = SEARCH) {
    if (theorem.state === 'proved' || theorem.state === 'false') return Promise.resolve();
    if (theorem.state === 'searching') return theorem.work;
    const { round } = this;
    theorem.state = 'searching';
    theorem.since = performance.now();
    this.tell(theorem);
    theorem.work = (async () => {
      const answers = [];
      const { places } = theorem.brief;
      for (const problem of theorem.problems) {
        let answer = await this.prover.prove(problem, places);
        if (!answer && round === this.round) answer = await this.prover.find(problem, places, seconds);
        if (!answer) break;
        answers.push(answer);
      }
      if (round !== this.round) return;
      const done = answers.length === theorem.problems.length;
      theorem.answers = done ? answers : null;
      theorem.state = done ? 'proved' : 'open';
      theorem.took = performance.now() - theorem.since;
      this.tell(theorem);
    })();
    return theorem.work;
  }
}
