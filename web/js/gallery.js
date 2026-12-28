// The gallery: the plates of an old geometry book. A figure under the pointer moves, as it would
// under a hand.

import { sections } from './examples.js';
import { exists } from './geometry.js';
import * as link from './link.js';
import { frame, redraw, thumbnail } from './svg.js';

const [WIDTH, HEIGHT] = [200, 150];
const figures = new Map();

/** The gallery as HTML; the engine puts the points of the figures into their places. */
export function gallery(engine) {
  const plate = ({ name, title, say, date, text, goal }) => {
    const { figure, goal: asked } = link.read(text);
    figure.open(engine, goal ?? asked).close();
    figures.set(name, figure);
    return `<li><a class="plate" href="#${name}">${thumbnail(figure, WIDTH, HEIGHT)}<strong>${title}</strong>${
      say || date ? `<span>${say ?? date}</span>` : ''}</a></li>`;
  };
  return sections.map(({ title, say, plates }) => `<section><h3>${title}</h3>${say ? `<p>${say}</p>` : ''}
    <ul class="plates">${plates.map(plate).join('')}</ul></section>`).join('');
}

/** Lets a plate move until the returned function is called; then it goes back to where it was. */
export function animate(plate, engine) {
  const original = figures.get(plate.hash.slice(1));
  const svg = plate.querySelector('svg');
  const figure = original.copy();
  const board = figure.open(engine);
  const view = frame(original, WIDTH, HEIGHT, 12);
  const { size, names } = figure;
  const free = names.map((_, i) => i).filter(i => board.freedom(i) > 0);
  const home = names.map(name => original.at[name]);
  let [strength, leaving, before] = [0, false, performance.now()];
  let time = 0;
  const step = now => {
    const seconds = Math.min((now - before) / 1000, 0.05);
    before = now;
    time += seconds;
    strength = Math.max(0, Math.min(1, strength + (leaving ? -2.4 : 1.2) * seconds));
    const reach = 0.055 * size * strength * strength * (3 - 2 * strength);
    for (const i of free) {
      const [x, y] = home[i];
      board.put(i, x + reach * Math.sin(1.1 * time + 2.4 * i), y + reach * Math.sin(1.43 * time + 1.7 * i + 1));
    }
    figure.read(board);
    if (leaving && !strength) figure.at = original.at;
    if (names.every(name => exists(figure.at[name]))) redraw(svg, figure, view, WIDTH, HEIGHT);
    if (leaving && !strength) board.close();
    else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return () => (leaving = true);
}
