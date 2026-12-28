// The figure that the page returns to: a triangle and two of its altitudes, which cross in H.

import { add, around, cross, dot, mul, sub } from '../../js/geometry.js';

export const TEXT = 'a b c = triangle a b c; h = on_tline h b a c, on_tline h c a b';
export const START = { a: [0.12, 1.02], b: [-1.24, -0.74], c: [1.3, -0.74] };

/** The foot of the perpendicular from p to the line ab. */
export function foot(p, a, b) {
  const way = sub(b, a);
  return add(a, mul(way, dot(sub(p, a), way) / dot(way, way)));
}

/** Where the altitudes meet. */
export function orthocentre(a, b, c) {
  const { o } = around(a, b, c);
  return [a[0] + b[0] + c[0] - 2 * o[0], a[1] + b[1] + c[1] - 2 * o[1]];
}

/** Twice the area, with a sign; near 0 the triangle is a line. */
export const area = (a, b, c) => cross(sub(b, a), sub(c, a));
