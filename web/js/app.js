// The page: joins the board, the hand, the prover and the column of theorems, and keeps the history
// and the address.

import { Board } from './board.js';
import { colour, readColours } from './draw.js';
import { compile, start } from './engine.js';
import { example } from './examples.js';
import { Figure } from './figure.js';
import { Hand } from './hand.js';
import * as link from './link.js';
import { Pages } from './pages.js';
import { Panel } from './panel.js';
import { Prover } from './prover.js';
import { Theorems } from './theorems.js';
import { toolNamed, tools } from './tools.js';

const $ = selector => document.querySelector(selector);
const phone = matchMedia('(max-width: 820px)');
const icon = name => `<svg aria-hidden="true"><use href="icons.svg#${name}"/></svg>`;

readColours();
const [module] = await Promise.all([compile(), document.fonts.load('18px "CM Sans"', 'A'), document.fonts.load('italic 18px "CM Sans"', 'A')]);
const engine = await start(module);

const board = new Board($('#board'));
const theorems = new Theorems(engine, new Prover(module), theorem => {
  panel.changed(theorem);
  if (theorem && theorem === caption.theorem) $('.caption small').textContent = note(theorem);
});

/** What is on the board: the figure, the goal of a problem in the engine's language, and its name. */
let now = { figure: new Figure(), goal: '', task: null, name: '' };
const past = [];
const future = [];

/* ---------- the figure ---------- */

/** Puts a figure on the board. Throws the engine's message if it cannot be drawn. */
function put(next, { fit = false } = {}) {
  board.room = phone.matches ? 62 : 74; // for the caption
  const freedom = hand.hold(next.figure, next.goal);
  const there = next.goal.split(/\s+/).slice(1).every(p => !/^[a-z]/.test(p) || next.figure.names.includes(p));
  now = there ? next : { ...next, goal: '', task: null };
  // A classical theorem is there to be read; a problem waits until somebody asks for its proof
  theorems.eager = Boolean(now.task?.say);
  board.chosen = [];
  board.set(now.figure, freedom);
  panel.task = now.task;
  // A figure that has grown beyond the edge is shown whole again
  if (fit || now.figure.shown.some(name => !board.sees(name))) board.show(fit === 'now');
  buttons();
}

/** Finds the theorems of the figure on the board and shows the best new one. */
async function look({ quiet = false } = {}) {
  save();
  if (!(await theorems.look(now.figure, now.goal)) || quiet) return;
  const best = theorems.all.find(theorem => theorem.isNew);
  if (theorems.asked?.isNew) announce(theorems.asked);
  else if (best && !panel.theorem) announce(best);
  else if (caption.theorem && !theorems.all.some(t => t.html === caption.theorem.html)) announce(null);
}

/** A change that can be undone. */
function change(figure, goal = now.goal) {
  past.push(now);
  future.length = 0;
  put({ ...now, figure, goal, name: '' });
  look();
}

function travel(from, to) {
  if (!from.length) return;
  to.push(now);
  put(from.pop());
  look({ quiet: true });
  announce(null);
}

/* ---------- lights and the caption ---------- */

const caption = { theorem: null, fading: 0 };

/** What is lit when the pointer rests on nothing: the open theorem, or the one in the caption. */
function rest() {
  const theorem = panel.theorem ?? (caption.fading ? null : caption.theorem);
  if (theorem) board.light('show', theorem.marks, colour[panel.theorem || theorem === theorems.asked ? 'goal' : 'claim']);
  else board.unlight('show');
}

function light(marks, color) {
  if (marks) board.light('show', marks, colour[color]);
  else if (panel.shownLine) light(panel.shownLine.marks, { added: 'added', goal: 'goal' }[panel.shownLine.kind] ?? 'claim');
  else rest();
}

/** Writes a theorem under the figure and draws it. */
function announce(theorem) {
  clearTimeout(caption.fading);
  Object.assign(caption, { theorem, fading: 0 });
  const place = $('.caption');
  place.hidden = !theorem;
  if (theorem) {
    const open = theorem === theorems.asked && !now.task?.say;
    place.innerHTML = `${open ? 'To prove: ' : ''}${theorem.html}<small>${note(theorem)}</small>`;
    // While somebody draws, the figure stays in the foreground
    if (hand.tool) caption.fading = setTimeout(() => board.unlight('show'), 3200);
  }
  if (theorem) board.light('show', theorem.marks, colour[theorem === theorems.asked ? 'goal' : 'claim'], { delay: 0.35 });
  else rest();
}

function note(theorem) {
  if (theorem.state === 'false') return 'Not true for this position of the points';
  if (theorem.state !== 'proved') return theorem === theorems.asked ? 'Find a proof' : 'True in every picture';
  const { steps, points } = theorem.proof;
  const added = points ? `${points} new point${points > 1 ? 's' : ''} and ` : '';
  return `Proved with ${added}${steps} step${steps === 1 ? '' : 's'}. Read the proof`;
}

/* ---------- the hand and the column ---------- */

const hint = $('.hint');
function say(text, trouble = false) {
  hint.textContent = text;
  hint.classList.toggle('trouble', trouble);
}
const hand = new Hand(board, engine, {
  change,
  moving() {
    panel.follow();
  },
  moved(before, name) {
    const last = past.at(-1);
    // Steps of the arrow keys count as one move
    if (!name || last?.moving !== name || performance.now() - last.when > 1200) past.push({ ...now, figure: before, moving: name });
    if (name) past.at(-1).when = performance.now();
    future.length = 0;
    now = { ...now, name: '' };
    buttons();
    look({ quiet: true });
  },
  choose() {
    if (!panel.theorem) panel.draw();
  },
  say,
});

const panel = new Panel($('#panel'), { board, engine, theorems }, {
  light,
  prove: (theorem, seconds) => theorems.prove(theorem, seconds),
  edit(text) {
    try {
      const { figure, goal } = Figure.read(text);
      if (figure.text === now.figure.text && goal === now.goal) return null;
      const { at, curves } = now.figure;
      const wanted = figure.at;
      figure.at = Object.fromEntries(figure.names.filter(name => at[name]).map(name => [name, at[name]]));
      Object.assign(figure.at, wanted);
      try {
        figure.open(engine, goal).close();
      } catch {
        // Where the points are now, this cannot be drawn: all of them get new places
        figure.at = wanted;
        figure.open(engine, goal).close();
      }
      figure.finish();
      for (const { call, as } of curves)
        if (call.slice(1).every(p => figure.names.includes(p))) figure.draw(as, ...call);
      change(figure, goal);
      return null;
    } catch (error) {
      return error.message;
    }
  },
  remove: item => change(now.figure.without(item.made ? item.made[0] : item)),
  unchoose: () => hand.drop(),
  opened(theorem) {
    if (theorem) announce(null);
    else rest();
  },
});

/* ---------- tools ---------- */

const bar = $('.tools');
const button = (id, name, key) =>
  `<button type="button" data-tool="${id}" title="${name}" aria-pressed="false">${icon(id)}<span>${name}</span><kbd>${key}</kbd></button>`;
bar.innerHTML = [
  button('move', 'Move', 'V'),
  ...tools.map(tool => (tool.group || tool.id === 'point' ? '<hr>' : '') + button(tool.id, tool.name, tool.key)),
  '<hr>',
  button('delete', 'Delete', 'D'),
].join('');

function take(id) {
  hand.take(id === 'move' ? null : (toolNamed(id) ?? id));
  for (const b of bar.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.tool === id));
  rest();
}
bar.addEventListener('click', e => {
  const id = e.target.closest('[data-tool]')?.dataset.tool;
  if (id) take(id);
});

/* ---------- buttons and keys ---------- */

const pages = new Pages($('#dialog'), engine);

/** Shows for a moment on a button that it has done its work. */
function answer(button, text) {
  button.dataset.was ??= button.textContent;
  button.textContent = text;
  setTimeout(() => (button.textContent = button.dataset.was), 1600);
}

const does = {
  gallery: () => pages.examples(),
  today: () => (location.hash = 'today'),
  export() {
    const proved = [panel.theorem, theorems.asked, caption.theorem, ...theorems.all];
    const theorem = proved.find(t => t?.state === 'proved');
    pages.export({ ...now, theorem, title: theorem === theorems.asked ? now.task?.title : undefined });
  },
  async share(button) {
    write();
    try {
      await navigator.clipboard.writeText(location.href);
      answer(button, 'Copied');
    } catch {
      answer(button, 'It is in the address bar');
    }
  },
  undo: () => travel(past, future),
  redo: () => travel(future, past),
  in: () => board.zoom(1.25),
  out: () => board.zoom(0.8),
  fit: () => board.show(),
  new() {
    change(new Figure(), '');
    announce(null);
    take('triangle');
  },
};
function buttons() {
  $('[data-do="undo"]').disabled = !past.length;
  $('[data-do="redo"]').disabled = !future.length;
}
const menu = $('.menu');
document.addEventListener('click', e => {
  const button = e.target.closest('[data-do]');
  const what = button?.dataset.do;
  // On a phone the menu is open until something is chosen; the answer of Copy link is still seen
  menu.setAttribute('aria-expanded', String(what === 'share' || (what === 'menu' && menu.ariaExpanded !== 'true')));
  does[what]?.(button);
});
$('.caption').addEventListener('click', () => caption.theorem && panel.open(caption.theorem));

document.addEventListener('keydown', e => {
  if (e.target.matches('textarea, input') || $('#dialog').open) return;
  if (e.ctrlKey || e.metaKey) {
    if (e.key.toLowerCase() === 'z') e.preventDefault(), does[e.shiftKey ? 'redo' : 'undo']();
    if (e.key.toLowerCase() === 'y') e.preventDefault(), does.redo();
    return;
  }
  if (e.altKey) return;
  const key = e.key.toUpperCase();
  if (e.key === 'Escape') {
    if (hand.picks.length) hand.drop();
    else if (hand.tool || hand.deleting) take('move');
    else if (panel.theorem) panel.close(), panel.leave();
    else announce(null), hand.drop();
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    if (board.chosen.length && !hand.tool) hand.deleteChosen();
  } else if (key === 'V') take('move');
  else if (key === 'D') take('delete');
  else {
    const tool = tools.find(t => t.key === key);
    if (tool) take(tool.id);
  }
});

/* ---------- the address ---------- */

const { title } = document;
let saving = 0;
function write() {
  clearTimeout(saving);
  const hash = now.name || (now.figure.items.length ? link.write(now.figure, now.goal) : '');
  history.replaceState(null, '', hash ? `#${hash}` : location.pathname + location.search);
  document.title = now.task ? `${now.task.title}, porism` : title;
}
function save() {
  clearTimeout(saving);
  saving = setTimeout(write, 300);
}

async function open(hash) {
  if (!hash) return intro();
  try {
    let next = example(hash);
    if (!next) {
      const { figure, goal } = link.read(hash);
      next = { figure, goal, task: null, name: '' };
      if (!hash.includes('!')) figure.open(engine, goal).close(), figure.finish();
    }
    panel.hint = false;
    panel.close();
    panel.tab = 'theorems';
    announce(null);
    put(next, { fit: 'now' });
    take('move');
    return look();
  } catch (error) {
    if (!now.figure.items.length) {
      put({ figure: new Figure(), goal: '', task: null, name: '' });
      take('triangle');
      await look();
    }
    return say(`There is no figure under this address: ${error.message}.`, true);
  }
}
addEventListener('hashchange', () => {
  // What was on the board can be fetched back
  if (now.figure.items.length) past.push(now), (future.length = 0);
  clearTimeout(saving);
  open(location.hash.slice(1));
});

/* ---------- the first look ---------- */

// A triangle, its midpoints and the feet of its altitudes, in the order in which one would draw them
const opening = [
  'a@0.2_1.4 b@-1.15_-0.4 c@1.3_-0.4 = triangle a b c',
  'd = midpoint d b c; e = midpoint e c a; f = midpoint f a b',
  'p = foot p a b c; q = foot q b c a; r = foot r c a b',
];

async function intro() {
  const pause = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 750;
  const figures = opening.map((_, i) => Figure.read(opening.slice(0, i + 1).join('; ')).figure);
  let stopped = false;
  const stop = () => (stopped = true);
  addEventListener('pointerdown', stop, { once: true });
  addEventListener('keydown', stop, { once: true });
  put({ figure: figures.at(-1), goal: '', task: null, name: '' }, { fit: 'now' });
  take('move');
  for (const figure of pause ? figures : figures.slice(-1)) {
    if (stopped) break;
    put({ figure, goal: '', task: null, name: '' });
    await look({ quiet: true });
    if (figure !== figures.at(-1)) await new Promise(done => setTimeout(done, pause));
  }
  if (stopped) return;
  past.length = 0;
  buttons();
  theorems.settle();
  announce(theorems.all.find(theorem => /lie on a circle$/.test(theorem.html)) ?? theorems.all[0]);
  say('Drag a point: the theorem stays true. Then draw something of your own.');
}

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  readColours();
  board.redraw();
});

await open(location.hash.slice(1));
window.porism = { board, theorems, panel, hand, engine }; // for the tests and the curious
