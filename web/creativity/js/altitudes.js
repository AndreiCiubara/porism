// The opening figure: two altitudes, and the third line that is at a right angle whatever happens.

import { clamp, colour, stroke } from '../../js/draw.js';
import { Stage } from './stage.js';
import { foot, orthocentre, TEXT } from './triangle.js';

const TRAIL = 7; // seconds that the way of H is seen

export default function altitudes(figure) {
  const trail = [];
  const stage = new Stage(figure.querySelector('canvas'), {
    text: TEXT,
    at: { a: [0.1, 1.28], b: [-1.22, -0.98], c: [1.28, -0.98] },
    free: ['a', 'b', 'c'],
    sides: true,
    frame: [-1.5, 1.56, -1.3, 1.62],
    wander: { a: [0.62, 0.14], b: [0.12, 0.13, 1.3], c: [-0.13, 0.12, 0.83] },
    returns: 3,
    follow: at => (at.h = orthocentre(at.a, at.b, at.c)),
    moved: at => {
      trail.push([performance.now(), ...at.h]);
    },
  });

  stage.under = g => {
    const { a, b, c, h } = stage.figure.at;
    const now = performance.now();
    while (trail.length && now - trail[0][0] > 1000 * TRAIL) trail.shift();
    // The way that H has come
    for (let i = 3; i < trail.length; i += 3) {
      const [when, ...p] = trail[i];
      g.globalAlpha = 0.55 * clamp(1 - (now - when) / (1000 * TRAIL)) ** 1.4;
      g.beginPath();
      g.moveTo(...stage.toScreen(trail[i - 3].slice(1)));
      g.lineTo(...stage.toScreen(p));
      stroke(g, colour['ink-3'], 1.2);
    }
    g.globalAlpha = 1;
    for (const [p, q, r] of [[b, a, c], [c, a, b]]) {
      const f = foot(p, q, r);
      reach(stage, f, q, r);
      through(stage, p, h, f, colour.ink, 1.3, 0.62);
      corner(stage, f, p, q, r, colour['ink-3']);
    }
    const f = foot(a, b, c);
    reach(stage, f, b, c);
    through(stage, a, h, f, colour.claim, 2.6);
    corner(stage, f, a, b, c, colour.claim, { size: 13, width: 2 });
  };
}

/** A line from p through h to the foot f, wherever h lies. */
export function through(stage, p, h, f, color, width, alpha = 1) {
  const along = q => (q[0] - p[0]) * (f[0] - p[0]) + (q[1] - p[1]) * (f[1] - p[1]);
  const places = [p, h, f].sort((q, r) => along(q) - along(r));
  stage.draw(places[0], places[2], color, width, { alpha });
}

/** The side qr as far as the foot f, where that lies outside of the triangle. */
export function reach(stage, f, q, r) {
  const t = ((f[0] - q[0]) * (r[0] - q[0]) + (f[1] - q[1]) * (r[1] - q[1])) / ((r[0] - q[0]) ** 2 + (r[1] - q[1]) ** 2);
  if (t < 0 || t > 1) stage.draw(t < 0 ? q : r, f, colour['ink-3'], 1, { dash: [2, 5] });
}

/** The right angle at a foot, on the side where there is room for it. */
export function corner(stage, f, p, q, r, color, look) {
  const far = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]);
  if (far(f, p) * stage.view.k < 12) return;
  stage.right(f, p, far(f, q) > far(f, r) ? q : r, color, look);
}
