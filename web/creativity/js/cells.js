// The 409 problems as cells, column after column. A cell says what its proof takes.

import { count, problems } from './problems.js';

const NS = 'http://www.w3.org/2000/svg';

/**
 * Draws the cells into an SVG element, and again when its width changes.
 * @param {SVGSVGElement} svg
 * @param {{ groups?: string[], gap?: number, head?: number, say: (problem?: any[]) => void,
 *   shaped?: (layout: object) => void }} what
 *   groups: letters of the kinds that stand together, with a gap between the groups. Where there is
 *   little room, groups stand below each other with `head` pixels above each of them for its title;
 *   say: tells about the cell under the pointer; shaped: gets the measures after every change
 */
export function cells(svg, { groups = ['peqsbno'], gap = 0, head = 0, say, shaped }) {
  const rects = problems.map((problem, i) => {
    const rect = document.createElementNS(NS, 'rect');
    rect.dataset.i = String(i);
    rect.classList.add('cell', problem[1]);
    return rect;
  });
  svg.replaceChildren(...rects);
  const sizes = groups.map(count);
  let layout = null;

  function shape() {
    const width = svg.parentElement.clientWidth;
    if (!width || layout?.width === width) return;
    const stacked = groups.length > 1 && width < 620;
    // As many rows as make the cells large enough for a finger, or 10 where there is room
    const room = width - (stacked ? 0 : gap * (groups.length - 1));
    let rows = 10;
    const columns = () => sizes.reduce((sum, n) => sum + Math.ceil(n / rows), 0);
    while (room / columns() < 14.5 && rows < 40) rows++;
    const across = stacked ? Math.floor(width / 15) : columns();
    const size = Math.min(Math.floor((room / across) * 4) / 4, 31);
    const starts = [];
    let [x, y, i] = [0, 0, 0];
    for (const n of sizes) {
      if (stacked) y += head;
      starts.push([x, y]);
      for (let k = 0; k < n; k++, i++) {
        const [column, row] = stacked ? [k % across, Math.floor(k / across)] : [Math.floor(k / rows), k % rows];
        const box = { x: x + column * size + 1, y: y + row * size + 1, width: size - 2, height: size - 2 };
        for (const [name, value] of Object.entries(box)) rects[i].setAttribute(name, String(value));
        rects[i].style.setProperty('--c', String(column));
      }
      if (stacked) y += Math.ceil(n / across) * size;
      else x += Math.ceil(n / rows) * size + gap;
    }
    const [right, height] = stacked ? [across * size, y] : [x - gap, rows * size];
    layout = { width, stacked, step: stacked ? across : rows, rows, size, starts, right, height };
    svg.setAttribute('viewBox', `0 0 ${right} ${height}`);
    svg.style.width = `${right}px`;
    svg.style.height = `${height}px`;
    shaped?.(layout);
  }
  new ResizeObserver(shape).observe(svg.parentElement);
  shape();

  let last = null;
  const over = rect => {
    if (rect === last) return;
    last?.classList.remove('over');
    rect?.classList.add('over');
    last = rect;
    say(rect ? problems[Number(rect.dataset.i)] : undefined);
  };
  svg.addEventListener('pointermove', e => over(e.target.closest('.cell')));
  svg.addEventListener('pointerdown', e => over(e.target.closest('.cell')));
  svg.addEventListener('pointerleave', () => over(null));
  // The keyboard goes from cell to cell
  svg.addEventListener('keydown', e => {
    const [along, across] = layout.stacked ? [1, layout.step] : [layout.step, 1];
    const step = { ArrowLeft: -along, ArrowRight: along, ArrowUp: -across, ArrowDown: across }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = last ? Number(last.dataset.i) + step : 0;
    if (rects[i]) over(rects[i]);
  });
  svg.addEventListener('blur', () => over(null));
  return rects;
}
