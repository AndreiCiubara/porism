// The column beside the board: the theorems, the construction in words and as text, and a proof line
// by line. Whatever the pointer rests on there lights up on the board.

import definitions from '../data/definitions.js';
import { isCurve } from './geometry.js';
import { factsOf, isHidden } from './language.js';
import { marksOfFact, together } from './marks.js';
import { Extras } from './proof.js';
import { curveName, describe, given, letter } from './words.js';

const icon = name => `<svg aria-hidden="true"><use href="icons.svg#${name}"/></svg>`;
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const upper = html => html.replace(/^[a-z]/, first => first.toUpperCase());
const PACE = 1900; // milliseconds for a line when the proof plays
const ELSEWHERE = 'This is not true for the points as they lie now. Drag them to another place.';

/** How long the proof is, or how far the engine has come with it. */
function size(theorem) {
  if (theorem.state === 'searching')
    return `<span class="searching">${theorem.known ? 'proving' : 'searching'}</span>`;
  if (theorem.state !== 'proved') return { open: 'no proof yet', false: 'not true here' }[theorem.state] ?? '';
  const { steps, points } = theorem.proof;
  return points ? `+${count(points, 'point')}, ${count(steps, 'step')}` : count(steps, 'step');
}

/** The marks of an item of the construction. */
function marksOfItem(item) {
  if (item.call) return { curves: [item.call] };
  const marks = item.calls.map(([name, ...args]) => {
    if (isCurve(name)) return { curves: [[name, ...args.slice(1)]] };
    return together(...factsOf([name, ...args]).filter(fact => !fact.some(isHidden)).map(marksOfFact));
  });
  return together(...marks, { points: item.made });
}

export class Panel {
  /**
   * @param {HTMLElement} root
   * @param {{ board, engine, theorems }} page
   * @param {{ light: Function, prove: Function, edit: Function, remove: Function, opened: Function }} act
   *   light(marks, color): show this on the board, or nothing; prove(theorem, seconds); edit(text): the
   *   construction was changed as text, returns what is wrong with it; remove(item); opened(theorem)
   */
  constructor(root, { board, engine, theorems }, act) {
    Object.assign(this, { root, board, engine, theorems, act });
    this.tab = 'theorems';
    this.theorem = null; // whose proof is open
    this.line = 0; // the line of the proof that is shown
    this.task = null; // what examples.js says about the figure on the board
    this.hint = false; // whether the new points of the asked proof are shown
    this.lights = [];
    this.scrolled = 0;
    root.addEventListener('click', e => this.click(e));
    root.addEventListener('pointerover', e => e.pointerType === 'mouse' && this.over(e.target));
    root.addEventListener('pointerleave', () => this.over(null));
    root.addEventListener('focusin', e => e.target.matches(':focus-visible') && this.over(e.target));
    root.addEventListener('focusout', () => this.over(null));
    root.addEventListener('keydown', e => this.key(e));
    root.addEventListener('input', e => e.target.matches('textarea') && this.edit(e.target.value));
  }

  get figure() {
    return this.board.figure;
  }

  /* ---------- lights ---------- */

  /** Remembers marks for an element that is being written. */
  lit(marks, color = 'claim') {
    return `data-light="${this.lights.push({ marks, color }) - 1}"`;
  }

  over(target) {
    const light = target?.closest?.('[data-light]')?.dataset.light;
    if (light === this.under) return;
    this.under = light;
    if (light === undefined) this.act.light(null);
    else this.act.light(this.lights[light].marks, this.lights[light].color);
  }

  /* ---------- writing ---------- */

  /** Writes the column anew. Focus and scrolling stay where they were. */
  draw() {
    const { root } = this;
    if (root.contains(document.activeElement) && document.activeElement.matches('textarea')) {
      // Nobody likes a text that changes while they write it
      this.drawSteps();
      return;
    }
    const focus = root.contains(document.activeElement) && document.activeElement.dataset.key;
    const scroll = root.querySelector('.scroll')?.scrollTop ?? 0;
    this.lights = [];
    this.under = undefined;
    root.innerHTML = this.theorem ? this.proof() : this.tabs() + (this.tab === 'theorems' ? this.list() : this.construction());
    root.querySelector('.scroll').scrollTop = this.jump ?? scroll;
    this.jump = undefined;
    if (focus) root.querySelector(`[data-key="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  }

  tabs() {
    const tab = (id, name) =>
      `<button role="tab" data-do="tab" data-key="${id}" data-tab="${id}" aria-selected="${this.tab === id}">${name}</button>`;
    return `<div class="tabs" role="tablist">${tab('theorems', 'Theorems')}${tab('construction', 'Construction')}</div>`;
  }

  row(theorem) {
    const { html, marks, isNew } = theorem;
    return `<li class="${isNew && this.theorems.news ? 'new' : ''}"><button data-do="open" data-key="${this.rows.push(theorem) - 1}"
      ${this.lit(marks)}><span class="what">${html}</span><span class="size">${size(theorem)}</span></button></li>`;
  }

  /** The list, with the question of a problem above it. */
  list() {
    const { all, more, asked } = this.theorems;
    this.rows = [];
    const chosen = this.board.chosen.filter(target => typeof target === 'string');
    const about = list => list.filter(({ points }) => chosen.every(name => points.includes(name)));
    const [best, others] = [about(all), about(more)];
    const rows = list => `<ol class="facts">${list.map(t => this.row(t)).join('')}</ol>`;
    let sum = '';
    if (chosen.length) {
      const names = chosen.map(letter).join(', ');
      sum = best.length + others.length ? `About ${names}:` : `Nothing here is about ${chosen.length > 1 ? 'all of ' : ''}${names}.`;
      sum += ' <button class="link" data-do="unchoose">Show all</button>';
    } else if (all.length) {
      sum = `${count(all.length + more.length, 'fact')}, true wherever you drag the points.`;
    } else if (this.figure.shown.length > 2) {
      sum = 'Nothing special is always true about this figure yet. Add a point, a line or a circle.';
    } else {
      sum = 'Draw a few points, lines and circles. What is always true about them appears here, with a proof.';
    }
    return `<div class="scroll" role="tabpanel">${this.question(asked)}<p class="sum">${sum}</p>${rows(best)}${
      others.length ? `<details ${this.unfolded ? 'open' : ''}><summary>Less surprising</summary>${rows(others)}</details>` : ''
    }</div>`;
  }

  /** A classical theorem in words, or a problem with what is given and what is to be proved. */
  question(asked) {
    if (!asked && !this.task) return '';
    const { title = 'Your question', say, date, credit, day, before, after } = this.task ?? {};
    const steps = say ? [] : given(this.figure.clauses, this.figure.curves).map(({ clause, html }) => {
      return `<span ${this.lit(marksOfItem(clause))}>${html}</span>`;
    });
    const hint = day && !this.hint ? '<button class="link" data-do="hint">Hint</button>' : '';
    const goal = asked && `<p ${this.lit(asked.marks, 'goal')}>${say ? 'Here' : 'To prove'}: ${asked.html}.</p>
      ${asked.state === 'false' ? `<p class="sum">${ELSEWHERE}</p>` : `${this.hint ? `<p class="hinted">${this.hinted(asked)}</p>` : ''}
      <p class="do"><button class="act" data-do="open" data-key="${this.rows.push(asked) - 1}">${
        asked.state === 'proved' ? `Read the proof: ${size(asked)}` : 'Find a proof'
      }</button>${hint}</p>`}`;
    const days = [before && `<a class="link" href="#${before}">The day before</a>`, after && `<a class="link" href="#${after}">The day after</a>`];
    return `<section class="asked"><h2>${title}</h2>${date ? `<p class="sum date">${date}</p>` : ''}${say ? `<p>${say}</p>` : ''}${
      steps.length ? `<p class="told">Given: ${steps.join('; ')}.</p>` : ''}${goal || ''}${
      credit ? `<p class="sum">${credit}</p>` : ''}${before || after ? `<p class="days">${days.filter(Boolean).join('')}</p>` : ''}</section>`;
  }

  /** The points that the proof adds, without the proof. */
  hinted({ state, proof }) {
    if (state === 'open') return 'No hint was found.';
    if (state !== 'proved') return '<span class="searching">Looking for a hint</span>';
    const added = proof.lines.filter(({ kind }) => kind === 'added');
    if (!added.length) return 'No new point is needed: look for equal angles and similar triangles.';
    return `Add ${added.map(({ html, marks }) => `<span ${this.lit(marks, 'added')}>${html.replace(/^A /, 'a ')}</span>`).join('; ')}.`;
  }

  async askHint() {
    this.hint = true;
    const { asked } = this.theorems;
    this.draw();
    await this.act.prove(asked);
    if (this.hint && asked === this.theorems.asked && !this.theorem) this.extend(asked);
    this.draw();
  }

  construction() {
    const names = Object.entries(definitions).map(([name, [parameters, made]]) => {
      const given = parameters.filter(p => !made.includes(p));
      return `<li>${name} ${given.length ? given.join(' ') : ''}</li>`;
    });
    const { asked } = this.theorems;
    const goal = asked ? `\n? ${asked.problems[0].split(' ? ')[1]}` : '';
    return `<div class="scroll" role="tabpanel"><ol class="steps">${this.steps()}</ol>
      <div class="source"><label for="source">The same as text, which you can change:</label>
      <textarea id="source" data-key="source" spellcheck="false" autocapitalize="none">${this.figure.text.replaceAll('; ', '\n')}${goal}</textarea>
      <p class="trouble" role="alert" hidden></p>
      <details><summary>All constructions</summary><ul class="names">${names.join('')}</ul></details></div></div>`;
  }

  steps() {
    const { figure } = this;
    this.items = figure.items.filter(item => (item.call ? item.as !== 'segment' : !item.made.every(isHidden)));
    return this.items.map((item, i) => {
      const text = item.call ? curveName(item.call) : describe(item, figure.clauses);
      return `<li ${this.lit(marksOfItem(item))}><span class="n">${i + 1}</span><span>${upper(text)}</span>
        <button data-do="remove" data-key="item${i}" title="Delete">${icon('close')}<span class="hidden">Delete</span></button></li>`;
    }).join('');
  }

  drawSteps() {
    const list = this.root.querySelector('.steps');
    if (!list) return;
    this.lights = [];
    list.innerHTML = this.steps();
  }

  edit(text) {
    const trouble = this.root.querySelector('.trouble');
    const wrong = this.act.edit(text);
    trouble.textContent = wrong ?? '';
    trouble.hidden = !wrong;
  }

  /* ---------- a proof ---------- */

  proof() {
    const { theorem } = this;
    const back = `<button class="back" data-do="back" data-key="back">${icon('back')} All theorems</button>`;
    const head = `<h2 ${this.lit(theorem.marks, 'goal')}>${theorem.html}</h2>`;
    if (theorem.state !== 'proved') return `${back}<div class="scroll proof">${head}${this.unproved(theorem)}</div>`;
    const { lines } = theorem.proof;
    const part = (title, kinds) => {
      const those = lines.filter(line => kinds.includes(line.kind));
      return those.length ? `<h3>${title}</h3><ol class="lines">${those.map(line => this.lineHTML(line)).join('')}</ol>` : '';
    };
    const play = `<button class="link" data-do="play" data-key="play">${icon(this.playing ? 'pause' : 'play')}${this.playing ? 'Pause' : 'Play'}</button>`;
    return `${back}<div class="scroll proof">${head}<p class="sum">${upper(size(theorem))}. ${play}</p>
      ${part('Given', ['given'])}${part('Added', ['added'])}${part('Proof', ['step', 'part', 'goal'])}</div>`;
  }

  lineHTML(line) {
    const now = this.line === line.n;
    const cited = this.shownLine?.from.includes(line);
    const color = { added: 'added', goal: 'goal' }[line.kind] ?? 'claim';
    const from = line.from.length ? line.from.map(l => l.n).join(', ') : '';
    const why = [line.name, from].filter(Boolean).join(' · ');
    let law = '';
    if (now && line.law) {
      const premises = line.premises.map(p => `${p.html} <span class="cite">(${p.from.map(l => l.n).join(', ')})</span>`);
      law = `<div class="law"><p>${line.law}</p><p>${premises.length > 1 ? 'Here: ' : 'From '}${premises.join('; ')}.</p></div>`;
    }
    return `<li class="${line.kind}${now ? ' now' : ''}${cited ? ' cited' : ''}">
      <button data-do="line" data-key="line${line.n}" data-line="${line.n}" ${now ? 'aria-current="step"' : ''} ${this.lit(line.marks, color)}>
      <span class="n">${line.n}</span><span class="what">${line.html}${line.kind === 'goal' ? ' ∎' : ''}</span>${why ? `<span class="why">${why}</span>` : ''}</button>${law}</li>`;
  }

  get shownLine() {
    return this.theorem?.proof?.lines[this.line - 1];
  }

  unproved({ state, since, known }) {
    if (state === 'false') return `<p class="sum">${ELSEWHERE}</p>`;
    if (state === 'open')
      return `<p class="sum">True in every picture that was tried, but no proof was found so far.</p>
        <p>A new point often helps. Add one on the board, or let the search go on.</p>
        <p><button class="act" data-do="search">Search for a minute</button></p>`;
    const seconds = ((performance.now() - (since ?? performance.now())) / 1000).toFixed(1);
    return `<p class="sum searching">${known ? 'Writing the proof' : `Trying new points: <span class="clock">${seconds}</span> s`}</p>`;
  }

  /** Opens the proof of a theorem, and asks for one if there is none. */
  open(theorem) {
    if (!this.theorem) this.scrolled = this.root.querySelector('.scroll')?.scrollTop ?? 0;
    this.close();
    this.theorem = theorem;
    this.jump = 0;
    if (theorem.state === 'waiting') this.act.prove(theorem);
    this.show();
    this.act.opened(theorem);
  }

  /** Puts the points that a proof adds on the board; without a proof, takes them away. */
  extend(theorem) {
    this.extras?.close();
    this.extras = null;
    if (theorem?.proof?.extras.some(({ table }) => table.size)) this.extras = new Extras(this.engine, theorem.proof.extras, this.figure);
    this.board.extra = this.extras;
    this.board.redraw();
  }

  /** Writes the open proof. */
  show() {
    const { theorem } = this;
    this.extend(theorem);
    clearInterval(this.clock);
    if (theorem.state === 'searching')
      this.clock = setInterval(() => {
        const place = this.root.querySelector('.clock');
        if (place) place.textContent = ((performance.now() - theorem.since) / 1000).toFixed(1);
      }, 100);
    this.draw();
  }

  close() {
    this.stop();
    clearInterval(this.clock);
    this.theorem = null;
    this.line = 0;
    this.extend(this.hint ? this.theorems.asked : null);
  }

  /** The figure is being moved. */
  follow() {
    this.extras?.follow(this.figure);
  }

  /** The list of theorems has changed, or the state of one. */
  changed(theorem) {
    if (this.theorem) {
      const { all, more, asked } = this.theorems;
      const now = [asked, ...all, ...more].find(t => t?.html === this.theorem.html);
      if (!now || (now.state !== 'proved' && this.theorem.state === 'proved')) {
        const goOn = now && now.state === 'waiting';
        this.close();
        if (goOn) return this.open(now);
        return this.leave();
      }
      if (theorem && theorem !== now) return undefined;
      const fresh = this.theorem !== now || !this.extras;
      this.theorem = now;
      if (now.state === 'waiting') this.act.prove(now);
      if (fresh || theorem) this.show();
      return undefined;
    }
    if (!theorem) {
      // The figure is another one
      if (this.hint && this.theorems.asked?.state !== 'proved') this.hint = false;
      if (this.extras) this.extend(this.hint ? this.theorems.asked : null);
      return this.draw();
    }
    const row = this.rows?.indexOf(theorem);
    if (row === undefined || row < 0 || this.tab !== 'theorems') return undefined;
    const place = this.root.querySelector(`[data-key="${row}"]`);
    if (place?.classList.contains('act')) this.draw();
    else if (place) place.querySelector('.size').innerHTML = size(theorem);
    return undefined;
  }

  leave() {
    this.jump = this.scrolled;
    this.draw();
    this.act.opened(null);
  }

  /** Goes to a line of the proof; 0 is none. */
  go(n) {
    const { lines } = this.theorem.proof;
    this.line = Math.max(0, Math.min(n, lines.length));
    this.draw();
    const line = this.shownLine;
    if (!line) return this.act.light(null);
    const place = this.root.querySelector(`[data-line="${n}"]`);
    place?.scrollIntoView({ block: 'nearest', behavior: this.board.still.matches ? 'auto' : 'smooth' });
    this.act.light(line.marks, { added: 'added', goal: 'goal' }[line.kind] ?? 'claim');
    return undefined;
  }

  play() {
    if (this.playing) return this.stop(true);
    const { lines } = this.theorem.proof;
    const from = this.line >= lines.length ? 0 : this.line;
    this.playing = setInterval(() => {
      if (this.line >= lines.length) this.stop(true);
      else this.go(this.line + 1);
    }, PACE);
    this.go(from + 1);
    return undefined;
  }

  stop(draw = false) {
    clearInterval(this.playing);
    this.playing = null;
    if (draw) this.draw();
  }

  /* ---------- hands ---------- */

  click({ target }) {
    const button = target.closest('[data-do]');
    if (!button) return undefined;
    const { key } = button.dataset;
    switch (button.dataset.do) {
      case 'tab':
        this.tab = button.dataset.tab;
        this.jump = 0;
        return this.draw();
      case 'open':
        return this.open(this.rows[key]);
      case 'back':
        this.close();
        return this.leave();
      case 'line': {
        this.stop();
        const n = Number(button.dataset.line);
        return this.go(this.line === n ? 0 : n);
      }
      case 'play':
        return this.play();
      case 'search':
        return this.act.prove(this.theorem, 60);
      case 'remove':
        return this.act.remove(this.items[Number(key.slice(4))]);
      case 'unchoose':
        return this.act.unchoose();
      case 'hint':
        return this.askHint();
      default:
        return undefined;
    }
  }

  key(e) {
    if (!this.theorem?.proof) return;
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    this.stop();
    this.go(this.line + by);
    this.root.querySelector(`[data-line="${this.line}"]`)?.focus({ preventScroll: true });
  }
}
