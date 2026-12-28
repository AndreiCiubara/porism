// The 25 places to which one step with ruler and compass leads from A, B, C and H: every midpoint,
// foot, reflection and centre, except the points that the figure has already.

import { add, around, mid, mul, sub } from '../../js/geometry.js';
import { segment as pair, letter } from '../../js/words.js';
import { foot } from './triangle.js';

const circle = points => `<i>${[...points].sort().join('').toUpperCase()}</i>`;

const kinds = {
  midpoint: {
    at: ([p, q]) => mid(p, q),
    say: ([p, q]) => `the midpoint of ${pair([p, q])}`,
  },
  foot: {
    at: ([p, q, r]) => foot(p, q, r),
    say: ([p, q, r]) => `the foot of the perpendicular from ${letter(p)} to ${pair([q, r])}`,
  },
  reflect: {
    at: ([p, q, r]) => sub(mul(foot(p, q, r), 2), p),
    say: ([p, q, r]) => `the reflection of ${letter(p)} in ${pair([q, r])}`,
  },
  circle: {
    at: points => around(...points).o,
    say: points => `the centre of the circle ${circle(points)}`,
  },
};

// Rows of the list: what the points of a row are, and for each of them its label and its points
const rows = [
  ['Midpoint of', 'midpoint', ['ab', 'ac', 'bc', 'ah', 'bh', 'ch'], p => p],
  ['Foot of the altitude from', 'foot', ['abc', 'bac', 'cab'], p => p[0]],
  ['Reflection of <i>A</i> in', 'reflect', ['abc', 'abh', 'ach'], p => p.slice(1)],
  ['Reflection of <i>B</i> in', 'reflect', ['bac', 'bah', 'bch'], p => p.slice(1)],
  ['Reflection of <i>C</i> in', 'reflect', ['cab', 'cah', 'cbh'], p => p.slice(1)],
  ['Reflection of <i>H</i> in', 'reflect', ['hab', 'hac', 'hbc'], p => p.slice(1)],
  ['Centre of the circle', 'circle', ['abc', 'abh', 'ach', 'bch'], p => p],
];

/** The curves of the figure that meet in such a point: lines through two points, circles through three. */
function through(kind, [p, q, r]) {
  if (kind === 'midpoint') return [['on_line', p, q]];
  if (kind === 'circle') return [];
  // The four points are symmetrical: each is the orthocentre of the others. So the perpendicular from
  // one to the line of two others goes through the last one
  const last = [...'abch'].find(name => ![p, q, r].includes(name));
  return [['on_line', p, last], kind === 'foot' ? ['on_line', q, r] : ['on_circum', q, r, last]];
}

export const groups = rows.map(([title, kind, list, label]) => ({
  title,
  places: list.map(points => ({
    kind,
    points: [...points],
    label: `<i>${label(points).toUpperCase()}</i>`,
    say: kinds[kind].say([...points]),
    clause: `x = ${kind} x ${[...points].join(' ')}`,
    curves: through(kind, points),
  })),
}));
export const places = groups.flatMap(group => group.places);

/** Where such a point is, in the figure `at`. */
export const locate = ({ kind, points }, at) => kinds[kind].at(points.map(name => at[name]));

/** What a hand would draw to find the point: pairs of places to join, and the circle around it. */
export function sketch({ kind, points }, at) {
  const [p, q, r] = points.map(name => at[name]);
  const x = kinds[kind].at([p, q, r]);
  if (kind === 'midpoint') return { lines: [[p, q]], equal: [[p, x], [x, q]] };
  if (kind === 'circle') return { lines: [p, q, r].map(end => [x, end]), circle: around(p, q, r) };
  const f = foot(p, q, r);
  const side = add(f, sub(r, q));
  return { lines: [[p, x]], right: [f, p, side], equal: kind === 'reflect' ? [[p, f], [f, x]] : [], axis: [q, r, f] };
}
