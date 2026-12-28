// Starts the figures of the page, each one when it comes near.

import { readColours } from '../../js/draw.js';

document.documentElement.classList.add('js');
readColours();
const redraw = new Set();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  readColours();
  redraw.forEach(draw => draw());
});

const load = {
  altitudes: () => import('./altitudes.js'),
  idea: () => import('./idea.js'),
  dice: () => import('./dice.js'),
  squares: () => import('./squares.js'),
  theorems: () => import('./theorems.js'),
  places: () => import('./pattern.js'),
  race: () => import('./race.js'),
  question: () => import('./question.js'),
  rest: () => import('./rest.js'),
};

const face = Promise.all([document.fonts.load('18px "CM Sans"', 'A'), document.fonts.load('italic 18px "CM Sans"', 'A')]);
const near = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    near.unobserve(target);
    open(target);
  }
}, { rootMargin: '900px' });

async function open(figure) {
  const [{ default: draw }] = await Promise.all([load[figure.dataset.figure](), face]);
  const again = await draw(figure);
  if (again) redraw.add(again);
}
for (const figure of document.querySelectorAll('[data-figure]')) near.observe(figure);
