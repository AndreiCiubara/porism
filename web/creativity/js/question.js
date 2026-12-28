// "What did the olympiad ask?", a game against the program.

import { Board } from '../../js/board.js';
import { colour } from '../../js/draw.js';
import { wake } from './engine.js';
import { deal, rounds } from './rounds.js';
import { Stage } from './stage.js';

/** A stage for any figure: the engine keeps its constructions while a point is dragged. */
class Table extends Stage {
  lay(figure, engine) {
    this.live?.close();
    this.live = figure.open(engine);
    this.free = figure.shown;
    this.labels.clear();
    this.lights.clear();
    this.born.clear();
    this.set(figure, new Map(figure.names.map((name, i) => [name, this.live.freedom(i)])));
    this.show(true);
  }

  /** The whole figure is seen. */
  fit() {
    return Board.prototype.fit.call(this);
  }

  arrange() {
    this.redraw();
  }

  carry(name, place) {
    const i = this.figure.names.indexOf(name);
    if (this.live.freedom(i)) this.live.put(i, ...place);
    else this.live.pull(i, ...place);
    this.figure.read(this.live);
    this.redraw();
  }
}

export default async function question(figure) {
  const options = figure.querySelector('.four');
  const result = figure.querySelector('.answer');
  const score = figure.querySelector('.score');
  const next = figure.querySelector('.next');
  const engine = await wake();
  const table = new Table(figure.querySelector('canvas'), { text: 'a = free a', at: { a: [0, 0] }, free: [], follow() {} });
  const sum = { rounds: 0, reader: 0, program: 0 };
  let n = 0;
  let round = null;
  let chosen = null;

  function start() {
    round = deal(engine, n % rounds.length);
    chosen = null;
    table.lay(round.figure, engine);
    options.replaceChildren(...round.four.map((option, i) => {
      const item = document.createElement('li');
      item.innerHTML = `<button type="button"><span>${option.html}</span></button>`;
      const button = item.firstChild;
      const on = () => light(option);
      const off = () => light(null);
      button.addEventListener('pointerenter', on);
      button.addEventListener('focus', on);
      button.addEventListener('pointerleave', off);
      button.addEventListener('blur', off);
      button.addEventListener('click', () => choose(i));
      return item;
    }));
    result.innerHTML = 'All four are true. Point at one to see it in the figure, then choose.';
    next.hidden = true;
  }

  /** Lights up what the pointer is on; after the answer the question stays lit. */
  function light(option) {
    const shown = option ?? (chosen === null ? null : round.four.find(({ asked }) => asked));
    if (!shown) table.unlight('fact');
    else table.light('fact', shown.marks, shown.asked && chosen !== null ? colour.goal : colour.claim);
  }

  function choose(i) {
    if (chosen !== null) return;
    chosen = i;
    const mine = round.four[i];
    const question = round.four.find(({ asked }) => asked);
    sum.rounds++;
    sum.reader += mine.asked;
    sum.program += question.first;
    [...options.children].forEach((item, k) => {
      const { asked, first } = round.four[k];
      const who = [asked && 'the olympiad', k === i && 'you', first && 'the program'].filter(Boolean);
      item.classList.toggle('asked', asked);
      item.classList.toggle('other', !asked);
      if (who.length) item.firstChild.insertAdjacentHTML('beforeend', `<span class="who">${who.join(', ')}</span>`);
    });
    const open = `<a href="../#${round.name}">Open it in the playground</a>`;
    const verdict = mine.asked
      ? question.first ? 'You found it, and so did the program.' : 'You found it. The program had something else in mind.'
      : question.first ? 'The program found it.' : 'Nobody found it, neither you nor the program.';
    result.innerHTML = `This is ${round.title}. ${verdict} ${open}`;
    score.textContent = `You ${sum.reader} of ${sum.rounds}, the program ${sum.program} of ${sum.rounds}`;
    next.hidden = false;
    light(null);
  }
  next.addEventListener('click', () => {
    n++;
    start();
    options.querySelector('button').focus({ preventScroll: true });
    light(null);
  });
  start();
  return () => {
    table.redraw();
    if (chosen !== null) light(null);
  };
}
