// "Be the language model": the engine is stuck, the reader proposes a point, the engine goes on.

import { clamp, colour, disc, ease, fill, stroke } from '../../js/draw.js';
import { mid, sub } from '../../js/geometry.js';
import { marksOfFact } from '../../js/marks.js';
import { Extras, fits, prepare } from '../../js/proof.js';
import { statement } from '../../js/words.js';
import { corner, reach, through } from './altitudes.js';
import { wake } from './engine.js';
import { isCalm } from './motion.js';
import { groups, locate, places, sketch } from './places.js';
import { Stage } from './stage.js';
import { foot, orthocentre, START, TEXT } from './triangle.js';

const GOAL = ['perp', 'a', 'h', 'b', 'c'];
// The engine with the theorems of the paper
const PAPER = { sines: false, squares: false, drafts: 16 };
const PACE = 1700; // milliseconds that a line of a proof is lit
const WIDE = [-2.08, 2.46, -2.68, 1.9]; // the frame with all places, and the one of the triangle
const CLOSE = [-1.78, 1.84, -1.2, 1.42];

const upper = html => html.replace(/^[a-z]/, first => first.toUpperCase());

export default function idea(figure) {
  const canvas = figure.querySelector('canvas');
  const side = figure.querySelector('.side');
  const state = { over: null, tried: new Map(), proof: null, line: null, open: 1, timer: 0 };
  let engine = null;

  const stage = new Stage(canvas, {
    text: TEXT,
    at: START,
    free: ['a', 'b', 'c'],
    sides: true,
    frame: WIDE,
    follow: at => (at.h = orthocentre(at.a, at.b, at.c)),
    moved() {
      state.proof?.extras.follow(stage.figure);
    },
  });

  /* ---------- the picture ---------- */

  stage.under = g => {
    const { a, b, c, h } = stage.figure.at;
    for (const [p, q, r] of [[b, a, c], [c, a, b]]) {
      const f = foot(p, q, r);
      reach(stage, f, q, r);
      through(stage, p, h, f, colour.ink, 1.3, 0.62);
      corner(stage, f, p, q, r, colour['ink-3']);
    }
    const f = foot(a, b, c);
    if (!state.proof) {
      reach(stage, f, b, c);
      stage.draw(a, f, colour.claim, 1.8, { dash: [3, 6] });
      corner(stage, f, a, b, c, colour.claim, { alpha: 0.8 });
    } else if (state.line?.kind === 'goal') reach(stage, f, b, c);
    // What leads to the point under the pointer
    if (state.over && !state.proof) guide(stage, state.over);
    // The places fade when a proof begins
    state.open = clamp(state.open + (state.proof ? -0.08 : 0.08));
    if (state.open > 0 && state.open < 1) stage.redraw();
    for (const place of places) {
      const p = stage.toScreen(locate(place, stage.figure.at));
      const over = place === state.over;
      const tried = state.tried.get(place);
      g.globalAlpha = ease(state.open);
      if (tried === false && !over) {
        for (const [dx, dy] of [[3.4, 3.4], [3.4, -3.4]]) {
          g.beginPath();
          g.moveTo(p[0] - dx, p[1] - dy);
          g.lineTo(p[0] + dx, p[1] + dy);
          stroke(g, colour['ink-3'], 1.2);
        }
        continue;
      }
      disc(g, p, over ? 6 : 4.2);
      fill(g, over || tried ? colour.added : colour.bg);
      stroke(g, over || tried ? colour.added : colour['ink-3'], 1.4);
    }
    g.globalAlpha = 1;
  };

  // Letters keep clear of the places, too
  stage.around = () => (state.proof ? [] : places.map(place => stage.toScreen(locate(place, stage.figure.at))));

  /* ---------- choosing ---------- */

  const nearest = place => {
    if (state.proof) return null;
    const far = q => Math.hypot(...sub(stage.toScreen(locate(q, stage.figure.at)), place));
    const best = places.reduce((p, q) => (far(q) < far(p) ? q : p));
    return far(best) < 24 ? best : null;
  };
  function point(place) {
    if (state.over === place) return;
    state.over = place;
    for (const [button, p] of buttons) button.classList.toggle('over', p === place);
    say();
    stage.redraw();
  }
  canvas.addEventListener('pointermove', e => {
    if (stage.held || e.pointerType !== 'mouse') return;
    const place = stage.hover ? null : nearest([e.offsetX, e.offsetY]);
    canvas.style.cursor = place ? 'pointer' : stage.hover ? 'grab' : '';
    point(place);
  });
  canvas.addEventListener('pointerleave', () => point(null));
  canvas.addEventListener('click', e => {
    const place = [e.offsetX, e.offsetY];
    if (!stage.near(place, 10) && nearest(place)) propose(nearest(place));
  });

  const buttons = new Map();
  const list = side.querySelector('.tokens');
  for (const { title, places: row } of groups) {
    const line = list.insertRow();
    line.insertCell().innerHTML = title;
    const cell = line.insertCell();
    for (const place of row) {
      const button = document.createElement('button');
      button.type = 'button';
      button.innerHTML = place.label;
      button.setAttribute('aria-label', upper(place.say.replace(/<[^>]*>/g, '')));
      button.addEventListener('click', () => propose(place));
      button.addEventListener('pointerenter', () => point(place));
      button.addEventListener('pointerleave', () => point(null));
      button.addEventListener('focus', () => point(place));
      button.addEventListener('blur', () => point(null));
      cell.append(button);
      buttons.set(button, place);
    }
  }

  const answer = side.querySelector('.answer');
  let said = answer.innerHTML;
  function say(html) {
    said = html ?? said;
    answer.innerHTML = state.over ? `${upper(state.over.say)}` : said;
  }

  async function propose(place) {
    engine ??= await wake();
    const { at } = stage.figure;
    const xy = Float64Array.from([...at.a, ...at.b, ...at.c, ...at.h]);
    const found = engine.solve(`${TEXT}; ${place.clause} ? ${GOAL.join(' ')}`, { places: xy, ...PAPER });
    const proved = found.status === 'proved';
    state.tried.set(place, proved);
    for (const [button, p] of buttons)
      if (p === place) button.classList.add(proved ? 'works' : 'tried');
    state.over = null;
    if (proved) return show(place, found);
    const n = [...state.tried.values()].filter(ok => !ok).length;
    const again = ['The engine is still stuck.', 'Still stuck.', 'Stuck.'][Math.min(n - 1, 2)];
    say(`With ${place.say}, what is wanted does not follow. ${again} Try another one.`);
    stage.redraw();
  }

  /* ---------- the proof ---------- */

  const proof = side.querySelector('.steps');
  const ask = side.querySelector('.ask');

  function show(place, found) {
    const theorem = { html: statement(GOAL), marks: marksOfFact(GOAL) };
    const { lines, extras } = prepare(theorem, [found], ['a', 'b', 'c', 'h']);
    state.proof = { place, found, lines, extras: new Extras(engine, extras, stage.figure) };
    stage.extra = state.proof.extras;
    aim(CLOSE);
    ask.hidden = true;
    proof.hidden = false;
    proof.querySelector('h3').innerHTML = `Proved, with ${place.say}`;
    const steps = proof.querySelector('ol');
    steps.innerHTML = lines.map(line => `<li><button type="button"><span class="n">${line.n}</span><span class="what">${line.html}</span><span class="why">${why(line)}</span></button></li>`).join('');
    [...steps.children].forEach((item, i) => {
      item.firstChild.addEventListener('pointerenter', () => (halt(), light(i)));
      item.firstChild.addEventListener('focus', () => (halt(), light(i)));
    });
    // The steps one after another; a reader who wants less motion sees the result at once
    const first = lines.findIndex(line => line.kind === 'added');
    if (isCalm()) light(lines.length - 1);
    else play(first);
  }
  function aim(frame) {
    stage.frame = frame;
    stage.show();
  }
  const why = ({ kind, name, from }) => {
    if (kind === 'given') return 'given';
    if (kind === 'added') return 'your point';
    const lines = from.map(line => line.n).join(', ');
    return kind === 'goal' ? `by ${lines}` : `${name}, by ${lines}`;
  };
  function play(i) {
    light(i);
    if (i + 1 < state.proof.lines.length) state.timer = setTimeout(() => play(i + 1), PACE);
  }
  function halt() {
    clearTimeout(state.timer);
  }
  function light(i) {
    const line = state.proof.lines[i];
    state.line = line;
    [...proof.querySelectorAll('li')].forEach((item, k) => item.classList.toggle('now', k === i));
    stage.light('step', line.marks, colour[{ goal: 'goal', added: 'added' }[line.kind] ?? 'claim'], { width: 2.6 });
  }
  proof.querySelector('.again').addEventListener('click', () => {
    halt();
    stage.unlight('step');
    state.proof.extras.close();
    Object.assign(state, { proof: null, line: null });
    stage.extra = null;
    aim(WIDE);
    ask.hidden = false;
    proof.hidden = true;
    const works = [...state.tried.values()].filter(Boolean).length;
    say(works > 1 ? `You have found ${works} points that work. There are more.` : 'That was one of them. There are more.');
    stage.redraw();
  });
  // A proof is about the picture that it was made in. After a move it is made again if it has to be
  canvas.addEventListener('pointerup', () => {
    const { proof: now } = state;
    if (!now || fits(engine, now.found.proof, stage.figure.at)) return;
    const { place } = now;
    halt();
    now.extras.close();
    Object.assign(state, { proof: null, line: null });
    stage.extra = null;
    propose(place);
  });

  wake().then(ready => (engine = ready));
  return () => stage.redraw();
}

/** Draws how a place is found: the perpendicular, the two equal halves, the circle. */
export function guide(stage, place, color = colour.added) {
  const { g } = stage;
  const { lines, equal = [], right, circle, axis } = sketch(place, stage.figure.at);
  if (axis) reach(stage, axis[2], axis[0], axis[1]);
  for (const [p, q] of lines) stage.draw(p, q, color, 1.6);
  if (right) stage.right(...right, color);
  if (circle) {
    g.globalAlpha = 0.7;
    disc(g, stage.toScreen(circle.o), circle.r * stage.view.k);
    stroke(g, color, 1.3);
    g.globalAlpha = 1;
  }
  for (const [p, q] of equal) {
    const [s, t] = [p, q].map(stage.toScreen);
    const m = mid(s, t);
    const d = Math.hypot(...sub(t, s)) || 1;
    const across = [(-(t[1] - s[1]) / d) * 5.5, ((t[0] - s[0]) / d) * 5.5];
    g.beginPath();
    g.moveTo(m[0] - across[0], m[1] - across[1]);
    g.lineTo(m[0] + across[0], m[1] + across[1]);
    stroke(g, color, 1.5);
  }
}
