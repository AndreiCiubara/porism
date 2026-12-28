// Three ways of proposing points race each other: how many problems the engine proves with them after
// so many attempts. A line through the chart, moved by the pointer or the arrow keys, says when.

import { clamp } from '../../js/draw.js';
import { isCalm } from './motion.js';
import { LAST, ways } from './problems.js';

const NS = 'http://www.w3.org/2000/svg';
const TOP = 160;
const TIME = 4200; // milliseconds from the first attempt to the last

export default function race(figure) {
  const svg = figure.querySelector('svg');
  const again = figure.querySelector('.act');
  const rows = [...figure.querySelectorAll('.numbers tbody tr')];
  let size = null; // of the chart, with the places of its scales
  let now = isCalm() ? LAST : 1; // attempts so far; between two of them the lines go straight on
  let running = 0;

  const draw = (name, attributes = {}, text = '') => {
    const element = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
    element.textContent = text;
    svg.append(element);
    return element;
  };
  const x = n => size.left + ((size.right - size.left) * Math.log2(n)) / Math.log2(LAST);
  const y = k => size.ground - ((size.ground - size.top) * k) / TOP;
  const value = ({ proved }, n) => {
    const i = Math.min(Math.floor(n), LAST - 1);
    const part = Math.log2(n / i) / Math.log2((i + 1) / i);
    return proved[i] + (proved[i + 1] - proved[i]) * part;
  };

  /** Everything that stays, and the elements that move. */
  function lay() {
    const { width, height } = svg.getBoundingClientRect();
    if (!width || (size?.width === width && size.height === height)) return;
    const small = width < 560;
    size = { width, height, small, left: 36, right: width - (small ? 104 : 216), top: 14, ground: height - 34 };
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.replaceChildren();
    for (const k of [0, 50, 100, 150]) {
      draw('path', { class: k ? 'grid' : 'ground', d: `M${size.left} ${y(k)}H${size.right}` });
      if (k) draw('text', { class: 'tick', x: size.left - 7, y: y(k) + 5, 'text-anchor': 'end' }, String(k));
    }
    // Where there is room, the ends of the scale say what it counts
    const wide = width > 1000;
    for (let n = 1; n <= LAST; n *= small ? 4 : 2) {
      const text = { 1: 'first attempt', [LAST]: `${LAST} attempts` };
      draw('text', { class: 'tick', x: x(n), y: height - 8, 'text-anchor': n === 1 && wide ? 'start' : 'middle' }, (wide && text[n]) || String(n));
    }
    for (const way of ways) {
      let path = '';
      for (let n = 1; n <= LAST; n++) path += `${path ? 'L' : 'M'}${x(n).toFixed(1)} ${y(way.proved[n]).toFixed(1)}`;
      draw('path', { class: `way ahead ${way.key}`, d: path });
    }
    size.cursor = draw('path', { class: 'cursor' });
    size.ways = ways.map(way => ({
      way,
      line: draw('path', { class: `way ${way.key}` }),
      dot: draw('circle', { class: `dot ${way.key}`, r: 5.5 }),
      sum: draw('text', { class: 'value' }),
      name: draw('text', { class: 'name' }, small ? way.name.replace(/^the (language )?/, '') : way.name),
    }));
    show();
  }

  function show() {
    if (!size) return;
    const here = x(now);
    size.cursor.setAttribute('d', `M${here} ${size.top}V${size.ground}`);
    let above = -Infinity;
    for (const { way, line, dot, sum, name } of size.ways) {
      let path = '';
      for (let n = 1; n <= now; n++) path += `${path ? 'L' : 'M'}${x(n).toFixed(1)} ${y(way.proved[n]).toFixed(1)}`;
      const at = y(value(way, now));
      line.setAttribute('d', `${path}L${here} ${at}`);
      dot.setAttribute('cx', here);
      dot.setAttribute('cy', at);
      // The words keep apart from each other
      const base = Math.max(at + 8, above + (size.small ? 22 : 25));
      above = base;
      const text = String(way.proved[Math.floor(now)]);
      sum.textContent = text;
      const start = here + (size.small ? 10 : 14);
      sum.setAttribute('x', start);
      name.setAttribute('x', start + (size.small ? 7 + 9.6 * text.length : 12 + 11.5 * text.length));
      for (const words of [sum, name]) words.setAttribute('y', base);
    }
    const n = Math.floor(now);
    const said = ways.map(way => `${way.name} ${way.proved[n]}`).join(', ');
    svg.setAttribute('aria-valuenow', String(n));
    svg.setAttribute('aria-valuetext', `After ${n} attempt${n > 1 ? 's' : ''}: ${said}`);
  }

  function run() {
    cancelAnimationFrame(running);
    const began = performance.now();
    const step = time => {
      const t = Math.min((time - began) / TIME, 1);
      now = LAST ** Math.max(t, 0);
      show();
      if (t < 1) running = requestAnimationFrame(step);
    };
    running = requestAnimationFrame(step);
  }
  /** Goes to a number of attempts. */
  function go(n) {
    cancelAnimationFrame(running);
    now = clamp(n, 1, LAST);
    show();
  }

  const point = e => {
    const { left } = svg.getBoundingClientRect();
    const part = clamp((e.clientX - left - size.left) / (size.right - size.left));
    go(Math.round(LAST ** part));
  };
  svg.addEventListener('pointerdown', e => {
    svg.setPointerCapture(e.pointerId);
    point(e);
  });
  svg.addEventListener('pointermove', e => (e.pointerType === 'mouse' || e.buttons) && point(e));
  svg.addEventListener('pointerleave', e => {
    if (e.pointerType !== 'mouse') return;
    const from = Math.log2(now);
    const began = performance.now();
    const step = time => {
      const t = Math.min((time - began) / 500, 1);
      now = 2 ** (from + (Math.log2(LAST) - from) * (1 - (1 - Math.max(t, 0)) ** 3));
      if (t === 1) now = LAST;
      show();
      if (t < 1) running = requestAnimationFrame(step);
    };
    cancelAnimationFrame(running);
    running = requestAnimationFrame(step);
  });
  svg.addEventListener('keydown', e => {
    const n = Math.floor(now);
    const to = {
      ArrowRight: Math.max(n + 1, Math.round(n * 1.19)), ArrowUp: Math.max(n + 1, Math.round(n * 1.19)),
      ArrowLeft: Math.min(n - 1, Math.round(n / 1.19)), ArrowDown: Math.min(n - 1, Math.round(n / 1.19)),
      Home: 1, End: LAST,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    go(to);
  });
  again.addEventListener('click', run);

  // The numbers for those who like tables
  rows.forEach((row, i) => {
    [...row.cells].slice(1).forEach((cell, k) => (cell.textContent = String(ways[i].proved[4 ** k])));
  });

  new ResizeObserver(lay).observe(svg);
  lay();
  if (now < LAST) {
    // It starts when it is seen
    const watch = new IntersectionObserver(([{ isIntersecting }]) => {
      if (!isIntersecting) return;
      watch.disconnect();
      run();
    }, { threshold: 0.6 });
    watch.observe(svg);
  }
}
