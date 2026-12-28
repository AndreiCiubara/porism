// The 409 problems in four groups: what their proofs take.

import { cells } from './cells.js';
import { tell } from './problems.js';

export default function rest(figure) {
  const read = figure.querySelector('.read');
  const quiet = read.innerHTML;
  const parts = figure.querySelector('.parts');
  const rects = cells(figure.querySelector('svg'), {
    groups: ['p', 'eqsb', 'n', 'o'],
    gap: 26,
    head: 62,
    say(problem) {
      read.innerHTML = problem ? `<b>${problem[0]}</b> ${tell(problem)}` : quiet;
    },
    shaped({ starts, stacked, right }) {
      parts.classList.toggle('stacked', stacked);
      [...parts.children].forEach((label, i) => {
        const next = starts[i + 1]?.[0] ?? right + 60;
        Object.assign(label.style, {
          left: `${starts[i][0]}px`,
          top: stacked ? `${starts[i][1] - 40}px` : '',
          width: stacked ? '' : `${next - starts[i][0] - 34}px`,
        });
      });
    },
  });
  rects.forEach(rect => rect.classList.add('on'));
}
