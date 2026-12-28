// Constructions, facts and proofs in words, as HTML, and the marks that a geometer would put on the
// figure for them.

import { isRound } from './geometry.js';
import { circleOf, curveOf, factsOf, isHidden } from './language.js';

/* ---------- names ---------- */

const capital = name => name[0].toUpperCase() + name.slice(1);
const byName = (a, b) => (capital(a) < capital(b) ? -1 : 1);

/** A point as HTML: a letter in italics, and what follows it as an index. */
export const letter = name =>
  name.length > 1
    ? `<i>${name[0].toUpperCase()}</i><sub>${name.slice(1).replace(/[a-z]+/, '<i>$&</i>')}</sub>`
    : `<i>${name.toUpperCase()}</i>`;
const join = names => names.map(letter).join('').replaceAll('</i><i>', '');
const sorted = names => [...names].sort(byName);
/** The corners of a triangle or of a circle, where their order has no meaning. */
const three = points => join(sorted(points));
export const segment = pair => join(sorted(pair));
export const list = names => names.map(letter).join(', ');
const and = words => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]);
const corner = points => `∠${join(points)}`;

/* ---------- curves ---------- */

const curveNames = {
  on_line: p => segment(p),
  on_pline: ([p, a, b]) => `the parallel to ${segment([a, b])} through ${letter(p)}`,
  on_tline: ([p, a, b]) => `the perpendicular to ${segment([a, b])} through ${letter(p)}`,
  on_bline: p => `the perpendicular bisector of ${segment(p)}`,
  angle_bisector: p => `the bisector of ${corner(p)}`,
  lc_tangent: ([a]) => `the tangent at ${letter(a)}`,
  on_circle: ([o, a]) => `the circle around ${letter(o)} through ${letter(a)}`,
  on_circum: p => `the circle ${three(p)}`,
  on_dia: p => `the circle with diameter ${segment(p)}`,
  eqdistance: ([o, a, b]) => `the circle around ${letter(o)} with radius ${segment([a, b])}`,
};
export const curveName = ([name, ...args]) => curveNames[name](args);

// Two points as the line through them; hidden points stand for a curve of the figure
const lineName = (pair, clauses) => {
  const curve = curveOf(pair, clauses);
  return curve ? curveName(curve) : segment(pair);
};

/* ---------- constructions ---------- */

const constructions = {
  free: a => letter(a[0]),
  segment: a => `two points, ${and(a.map(letter))}`,
  triangle: a => `a triangle, ${join(a)}`,
  quadrangle: a => `a quadrilateral, ${join(a)}`,
  pentagon: a => `a pentagon, ${join(a)}`,
  iso_triangle: a => `a triangle ${join(a)} with ${segment([a[0], a[1]])} = ${segment([a[0], a[2]])}`,
  r_triangle: a => `a triangle ${join(a)} with a right angle at ${letter(a[0])}`,
  ieq_triangle: a => `an equilateral triangle, ${join(a)}`,
  isquare: a => `a square, ${join(a)}`,
  square: a => `a square, ${join(a)}`,
  rectangle: a => `a rectangle, ${join(a)}`,
  parallelogram: a => `a parallelogram, ${join(a)}`,
  trapezoid: a => `a trapezium, ${join(a)}`,
  midpoint: ([x, a, b]) => `${letter(x)}, the midpoint of ${segment([a, b])}`,
  mirror: ([x, a, b]) => `${letter(x)}, the reflection of ${letter(a)} in ${letter(b)}`,
  reflect: ([x, a, ...l], line) => `${letter(x)}, the reflection of ${letter(a)} in ${line(l)}`,
  foot: ([x, a, ...l], line) => `${letter(x)}, the foot of the perpendicular from ${letter(a)} to ${line(l)}`,
  circle: ([x, a, b, c]) => `${letter(x)}, the centre of the circle ${three([a, b, c])}`,
  circumcenter: ([x, a, b, c]) => `${letter(x)}, the circumcentre of ${three([a, b, c])}`,
  orthocenter: ([x, a, b, c]) => `${letter(x)}, the orthocentre of ${three([a, b, c])}`,
  incenter: ([x, a, b, c]) => `${letter(x)}, the incentre of ${three([a, b, c])}`,
  excenter: ([x, a, b, c]) => `${letter(x)}, the excentre of ${three([a, b, c])} opposite ${letter(a)}`,
  centroid: ([x, y, z, i, a, b, c]) => `${letter(i)}, the centroid of ${three([a, b, c])}, and the midpoints ${and([x, y, z].map(letter))} of its sides`,
  incenter2: ([x, y, z, i, a, b, c]) => `${letter(i)}, the incentre of ${three([a, b, c])}; its circle touches the sides at ${and([x, y, z].map(letter))}`,
  excenter2: ([x, y, z, i, a, b, c]) => `${letter(i)}, an excentre of ${three([a, b, c])}; its circle touches the sides at ${and([x, y, z].map(letter))}`,
  trisect: ([x, y, a, b, c]) => `${letter(x)} and ${letter(y)}, where the trisectors of ${corner([a, b, c])} meet the line ${segment([a, c])}`,
  tangent: ([x, y, a, o, b]) => `${and([x, y].map(letter))}, where the tangents from ${letter(a)} touch the circle around ${letter(o)} through ${letter(b)}`,
  cc_tangent: ([x, y, z, i, o, a, w, b]) => `${segment([x, y])} and ${segment([z, i])}, tangents to the circles around ${letter(o)} through ${letter(a)} and around ${letter(w)} through ${letter(b)}`,
};
// One condition on a point, said without the point
const conditions = {
  on_line: ([, ...l], line) => `on ${l.some(isHidden) ? line(l) : `the line ${segment(l)}`}`,
  on_circle: ([, o, a]) => `on the circle around ${letter(o)} through ${letter(a)}`,
  on_circum: ([, ...p]) => `on the circle ${three(p)}`,
  on_dia: ([, a, b]) => `on the circle with diameter ${segment([a, b])}`,
  on_pline: ([, a, ...l], line) => `on the parallel to ${line(l)} through ${letter(a)}`,
  on_tline: ([, a, ...l], line) => `on the perpendicular to ${line(l)} through ${letter(a)}`,
  on_bline: ([, a, b]) => `on the perpendicular bisector of ${segment([a, b])}`,
  angle_bisector: ([, a, b, c]) => `on the bisector of ${corner([a, b, c])}`,
  lc_tangent: ([, a]) => `on the tangent at ${letter(a)}`,
  on_aline: ([x, a, b, c, d, e]) => `with ${corner([x, a, b])} = ${corner([c, d, e])}`,
  angle_mirror: ([x, a, b, c]) => `with ${corner([a, b, c])} = ${corner([c, b, x])}`,
  eqdistance: ([x, a, b, c]) => `with ${segment([x, a])} = ${segment([b, c])}`,
  eqangle2: ([x, a, b, c]) => `with ${corner([b, a, x])} = ${corner([x, c, b])}`,
  eqangle3: ([x, a, b, d, e, f]) => `with ${corner([a, x, b])} = ${corner([e, d, f])}`,
  s_angle: ([a, b, x, y]) => `with ${corner([a, b, x])} = ${Math.abs(y)}°`,
};

const upper = text => text.replace(/^(<[^>]*>)*[a-z]/, start => start.slice(0, -1) + start.at(-1).toUpperCase());

/** A clause in words, such as “D, the foot of the perpendicular from A to BC”. */
export function describe({ made, calls }, clauses = []) {
  const line = pair => lineName(pair, clauses);
  const [first, second] = calls;
  const [across, along] = ['on_tline', 'on_line'].map(name => calls.find(call => call[0] === name));
  if (calls.length === 2 && across && along && three(across.slice(3)) === three(along.slice(2)))
    return upper(constructions.foot(across.slice(1), line)); // a perpendicular, up to its own line
  if (first[0] === 's_angle' && second?.[0] === 's_angle' && Math.abs(first[4]) === 60 && Math.abs(second[4]) === 60)
    return `${letter(made[0])}, the third corner of an equilateral triangle on ${segment([first[1], second[1]])}`;
  const said = calls.map(([name, ...args]) => {
    if (name in constructions) return constructions[name](args, line);
    if (name in conditions) return conditions[name](args, line);
    return `${list(made)}: ${factsOf([name, ...args]).map(statement).join(', ') || name}`;
  });
  if (calls.some(([name]) => !(name in conditions))) return upper(said.join(', '));
  const [on, with_] = ['on ', 'with '].map(start => said.filter(s => s.startsWith(start)).map(s => s.slice(start.length)));
  if (on.length > 1 && !with_.length) {
    // Where one of them is a circle, they may meet in a point that is already there
    const before = clauses.slice(0, clauses.findIndex(clause => clause.made[0] === made[0]));
    const both = p => calls.every(call => passes(call, p, before));
    const again = calls.some(isRound) && before.some(clause => clause.made.some(both));
    return `${letter(made[0])}, where ${on.join(' meets ')}${again ? ' again' : ''}`;
  }
  return [letter(made[0]), on.length && `on ${and(on)}`, with_.length && `with ${and(with_)}`].filter(Boolean).join(' ');
}

// Which of its points a curve passes through, by their place in the call after the new point
const through = {
  on_line: [0, 1], on_pline: [0], on_tline: [0], angle_bisector: [1], lc_tangent: [0],
  on_circle: [1], on_circum: [0, 1, 2], on_dia: [0, 1],
};
/** Whether a point lies on the curve of a call by the way in which the two were made. */
function passes([name, , ...args], p, clauses) {
  if (through[name]?.some(i => args[i] === p)) return true;
  const same = call => call[0] === name && call[1] === p && call.slice(2).every((q, i) => q === args[i]);
  return clauses.some(({ made, calls }) => made.includes(p) && calls.some(same));
}

const NAMES = '((?:<i>.</i>(?:<sub>.*?</sub>)?(?:, | and )?)+)';
/** “M, the midpoint of BC” as a problem says it: “the midpoint M of BC”. */
const asProblem = html =>
  html
    .replace(/^[A-Z](?=[a-z]* )/, first => first.toLowerCase())
    .replace(/^((?:an?|two) [a-z ]+), /, '$1 ')
    .replace(new RegExp(`^${NAMES}, (the|an?) ([a-z ]+?) of `), '$2 $3 $1 of ')
    .replace(new RegExp(`^${NAMES}, where `), (_, names) => `the point${names.includes('</i>, ') || names.includes(' and ') ? 's' : ''} ${names} where `)
    .replace(new RegExp(`^${NAMES}(?= on | with |$)`), 'a point $1');

/** What a problem tells: a phrase for each clause that a person sees. */
export function given(clauses, curves = []) {
  const seen = clauses.filter(({ made }) => !made.every(isHidden));
  const phrases = seen.map(clause => ({ clause, html: asProblem(describe(clause, clauses)) }));
  // Points that were put anywhere are named together
  const free = phrases.filter(({ clause }) => clause.calls[0][0] === 'free');
  const names = free.flatMap(({ clause }) => clause.made);
  if (names.length > 1) {
    const sides = curves.filter(({ call, as }) => as === 'segment' && call.slice(1).every(p => names.includes(p)));
    const triangle = names.length === 3 && sides.length === 3;
    const html = triangle ? `a triangle ${join(names)}` : `the points ${and(names.map(letter))}`;
    const all = { made: names, calls: free.flatMap(({ clause }) => clause.calls) };
    phrases.splice(phrases.indexOf(free[0]), 1, { clause: all, html });
  }
  // A parallelogram needs no triangle before it
  const whole = ({ made, calls: [[name, ...p]] }) =>
    name === 'triangle' && seen.some(({ calls: [[other, ...q]] }) => other === 'parallelogram' && three(made) === three(q.slice(0, 3)));
  return phrases.filter(phrase => !free.includes(phrase) || names.length < 2).filter(({ clause }) => !whole(clause));
}

/* ---------- statements ---------- */

const pairs = p => p.flatMap((q, i) => (i % 2 ? [] : [[q, p[i + 1]]]));
const statements = {
  coll: p => `${list(sorted(p))} lie on a line`,
  cyclic: p => `${list(sorted(p))} lie on a circle`,
  para: p => pairs(p).map(segment).join(' ∥ '),
  perp: p => pairs(p).map(segment).join(' ⟂ '),
  cong: p => pairs(p).map(segment).join(' = '),
  midp: ([m, a, b]) => `${letter(m)} is the midpoint of ${segment([a, b])}`,
  eqangle: p => {
    const [a, b, c, d] = pairs(p);
    return `${angle(a, b)} = ${angle(c, d)}`;
  },
  eqratio: p => {
    const [a, b, c, d] = pairs(p).map(segment);
    return `${a} : ${b} = ${c} : ${d}`;
  },
  simtri: p => `${join(p.slice(0, 3))} ∼ ${join(p.slice(3))}`,
  contri: p => `${join(p.slice(0, 3))} ≅ ${join(p.slice(3))}`,
  aconst: ([a, b, c, y]) => `${corner([a, b, c])} = ${Math.abs(y)}°`,
  rconst: ([a, b, c, d, m, n]) => `${segment([a, b])} : ${segment([c, d])} = ${m} : ${n}`,
};
/** A fact or a goal of the engine's language in words. */
export const statement = ([predicate, ...args]) => (statements[predicate] ?? (p => `${predicate} ${list(p)}`))(args);

/* ---------- what was discovered ---------- */

/** The sentence for a finding; the clauses say which curves hidden points stand for. */
export function finding(fact, clauses = []) {
  const sets = fact.points;
  const line = pair => lineName(pair, clauses);
  const curves = () =>
    sets.map((points, i) => {
      if (fact.curves[i] === 'line') return line(points);
      return fact.curves[i] === 'circle'
        ? `the circle ${join(points.slice(0, 3))}`
        : curveName(circleOf(points, clauses));
    });
  const long = sets.flat().some(isHidden);
  const where = fact.touch ? ` at ${letter(fact.touch)}` : '';
  switch (fact.kind) {
    case 'same':
      return `${letter(sets[0][0])} and ${letter(sets[0][1])} are the same point`;
    case 'line':
      return `${list(sets[0])} lie on a line`;
    case 'circle':
      return `${list(sets[0])} lie on a circle${fact.centre ? ` around ${letter(fact.centre)}` : ''}`;
    case 'meet':
      return upper(`${and(curves())} meet in one point`);
    case 'tangent': {
      const [touching, circle] = curves();
      return upper(`${touching} touches ${circle}${where}`);
    }
    case 'touch':
      return upper(`${and(curves())} touch${where}`);
    case 'square':
    case 'rectangle':
    case 'rhombus':
    case 'parallelogram':
      return `${join(sets[0])} is a ${fact.kind}`;
    case 'equilateral':
      return `${join(sets[0])} is equilateral`;
    case 'midpoint':
      return `${letter(sets[0][0])} is the midpoint of ${segment(sets[0].slice(1))}`;
    case 'bisector': {
      const [vertex, on, a, b] = sets[0];
      return `${isHidden(on) ? upper(line([vertex, on])) : join([vertex, on])} bisects ${corner([a, vertex, b])}`;
    }
    case 'isogonal': {
      const [vertex, a, b, x, y] = sets[0];
      return `${corner([a, vertex, x])} = ${corner([y, vertex, b])}`;
    }
    case 'perpendicular':
      return upper(sets.map(line).join(long ? ' is perpendicular to ' : ' ⟂ '));
    case 'parallel':
      return upper(sets.map(line).join(long ? ' is parallel to ' : ' ∥ '));
    case 'equal':
      return sets.map(segment).join(' = ');
    case 'angle':
      return `${corner(sets[0])} = ${fact.degrees}°`;
    case 'ratio': {
      const [p, q] = fact.ratio;
      const times = (n, pair) => (n === 1 ? segment(pair) : `${n} ${segment(pair)}`);
      return `${times(q, sets[0])} = ${times(p, sets[1])}`;
    }
    case 'similar':
      return `Triangles ${join(sets[0])} and ${join(sets[1])} are similar`;
    case 'corners':
      return sets.map(corner).join(' = ');
    default:
      return fact.kind;
  }
}

/* ---------- the steps of a proof ---------- */

/** What each rule of the engine is called, and what it says. */
export const theorems = {
  line: ['parallels', 'Two lines through one point in the same direction are one line.'],
  circle: ['inscribed angles', 'Four points lie on a circle if and only if two of them see the other two under equal angles.'],
  isosceles: ['base angles', 'Equal sides lie opposite equal angles.'],
  'base-angles': ['base angles, converse', 'Equal angles lie opposite equal sides.'],
  centre: ['angle at the centre', 'The angle at the centre is twice the angle at the rim over the same arc.'],
  'on-circle': ['centre, converse', 'If the angle at O is twice the angle at C, and OA = OB, then C lies on the circle around O.'],
  'perpendicular-bisector': ['perpendicular bisector', 'The points equally far from A and B are the perpendicular bisector of AB.'],
  median: ['median to the hypotenuse', 'The midpoint of the hypotenuse is equally far from all three vertices.'],
  AA: ['similar, two angles', 'Triangles with two equal angles are similar.'],
  SAS: ['similar, two sides and the angle', 'Triangles with one equal angle between proportional sides are similar.'],
  SSS: ['similar, three sides', 'Triangles with proportional sides are similar.'],
  bisector: ['bisector theorem', 'The bisector of an angle divides the opposite side in the ratio of the other two sides.'],
  'bisector-converse': ['bisector, converse', 'A line that divides the opposite side in the ratio of the other two sides is the bisector.'],
  split: ['ratios on a line', 'Two points that divide a segment in the same ratio are one point.'],
  thales: ['Thales', 'Parallels cut proportional segments from two lines.'],
  'thales-converse': ['Thales, converse', 'Lines that cut proportional segments from two lines are parallel.'],
  between: ['lengths on a line', 'If B lies between A and C, then AB + BC = AC.'],
  straight: ['triangle inequality', 'If AB + BC = AC, then B lies on the segment AC.'],
  scale: ['rational ratio', 'An equation between lengths, read as an equation between their ratios, or the other way round.'],
  pythagoras: ['Pythagoras', 'In a right-angled triangle the squares of the short sides add up to the square of the long one.'],
  'pythagoras-converse': ['Pythagoras, converse', 'If AB² − AC² = DB² − DC², then AD is perpendicular to BC.'],
  stewart: ['Stewart', 'The length of a line from a vertex to a point of the opposite side follows from the sides.'],
  'stewart-converse': ['Stewart, converse', 'Stewart’s equation holds only for points of the opposite side.'],
  power: ['power of a point', 'For all lines through P that meet a circle in A and B, PA · PB is the same.'],
  'power-converse': ['power of a point, converse', 'If PA · PB = PC · PD, then A, B, C and D lie on a circle.'],
  sines: ['law of sines', 'The sides of a triangle are proportional to the sines of the opposite angles.'],
  arcsine: ['equal sines', 'Two angles with equal sines are equal or add up to 180°; the figure shows which.'],
  'same-point': ['curves cross once', 'Two points that lie on the same two curves, on the same side, are one point.'],
  ceva: ['Ceva', 'Three lines through the vertices of a triangle meet in one point if and only if the product of Ceva’s ratios is one.'],
};

const common = (a, b) => a.filter(p => b.includes(p));
const modulo = (x, m) => ((x % m) + m) % m;

// The directed angle from line m to line p
function angle(m, p) {
  const shared = common(m, p);
  if (shared.length !== 1) return `∠(${segment(m)}, ${segment(p)})`;
  const [v] = shared;
  return corner([m[0] === v ? m[1] : m[0], v, p[0] === v ? p[1] : p[0]]);
}

function directions(plus, minus, degrees) {
  if (plus.length === 1 && minus.length === 1) {
    const [[p], [m]] = [plus, minus];
    const by = modulo(degrees, 180);
    const all = [...new Set([...p, ...m])];
    if (by === 0 && all.length < 4) return [`${list(sorted(all))} lie on a line`, { lines: [all] }];
    if (by === 0) return [`${segment(p)} ∥ ${segment(m)}`, { parallel: [p, m] }];
    if (by === 90) return [`${segment(p)} ⟂ ${segment(m)}`, { right: [[p, m]] }];
    return [`${angle(m, p)} = ${modulo(-degrees, 180)}°`, { turns: [[m, p]] }];
  }
  const more = modulo(-degrees, 180);
  const extra = more ? ` + ${more}°` : '';
  if (plus.length === 2 && minus.length === 2) {
    // An angle between two lines that share a point has three letters: prefer that pairing
    let best;
    let most = -1;
    for (const [i, k] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const two = [[minus[i], plus[k]], [plus[1 - k], minus[1 - i]]];
      const score = two.filter(([a, b]) => common(a, b).length).length;
      if (score > most) [most, best] = [score, two];
    }
    return [`${angle(...best[0])} = ${angle(...best[1])}${extra}`, { turns: more ? [best[0]] : best }];
  }
  const sum = side => side.map(p => `dir ${segment(p)}`).join(' + ') || '0';
  return [`${sum(plus)} = ${sum(minus)}${extra}`, { lines: [...plus, ...minus] }];
}

function products(terms, constants) {
  let left = terms.filter(t => t[0] > 0).map(([c, ...p]) => [c, p]);
  let right = terms.filter(t => t[0] < 0).map(([c, ...p]) => [-c, p]);
  let [up, down, root] = [1, 1, 1];
  for (const [c, prime] of constants) c > 0 ? (up *= prime ** c) : (down *= prime ** -c);
  if ([...left, ...right].every(([c]) => c === 2)) {
    [left, right] = [left, right].map(side => side.map(([, p]) => [1, p]));
    root = 2;
  }
  const power = ([c, p]) => segment(p) + (c > 1 ? `<sup>${c}</sup>` : '');
  const side = (items, factor) => {
    const text = items.map(power).join(' · ');
    if (factor === 1) return text || '1';
    const exact = Math.round(Math.sqrt(factor));
    const number = root === 1 ? factor : exact ** 2 === factor ? exact : `√${factor}`;
    return [number, text].filter(Boolean).join(' · ');
  };
  const equal = up * down === 1 && left.length === 1 && right.length === 1 && left[0][0] === right[0][0];
  const [a, b] = [left, right].map(items => items.map(t => t[1]));
  return [`${side(left, up)} = ${side(right, down)}`, equal ? { equal: [a[0], b[0]] } : { lines: [...a, ...b] }];
}

function sums(terms, square) {
  const mark = square ? '<sup>2</sup>' : '';
  const plus = terms.filter(t => t[0] > 0).map(([c, ...p]) => [c, p]);
  const minus = terms.filter(t => t[0] < 0).map(([c, ...p]) => [-c, p]);
  const marks = { lines: [...plus, ...minus].map(t => t[1]) };
  if (square && plus.length === 2 && minus.length === 2 && [...plus, ...minus].every(([c]) => c === 1)) {
    const [[a, d], [b, c]] = [plus, minus].map(side => side.map(t => t[1]));
    const [x, y] = common(a, b).length >= common(a, c).length ? [b, c] : [c, b];
    return [`${segment(a)}${mark} − ${segment(x)}${mark} = ${segment(y)}${mark} − ${segment(d)}${mark}`, marks];
  }
  const side = items => items.map(([c, p]) => `${c === 1 ? '' : `${c} `}${segment(p)}${mark}`).join(' + ') || '0';
  const text = [plus, minus].map(side);
  if (plus.length > 1 && (minus.length === 1 || minus[0]?.[0] > plus[0][0])) text.reverse();
  return [text.join(' = '), marks];
}

/**
 * The sentence of a claim, a linear equation in directions, logarithms of lengths, lengths or
 * squared lengths, and the marks for it: see marks.js.
 */
export function claim({ sys, terms }) {
  const constants = terms.filter(t => t.length === 2);
  const unknowns = terms.filter(t => t.length === 3);
  if (sys === 'log') return products(unknowns, constants);
  if (sys !== 'dir') return sums(unknowns, sys === 'sqr');
  const spread = sign =>
    unknowns.filter(([c]) => c * sign > 0).flatMap(([c, ...p]) => Array(Math.abs(c)).fill(p));
  return directions(spread(1), spread(-1), constants.reduce((sum, [c]) => sum + c, 0));
}

/** How far a claim is from true: in degrees for directions, relative to its terms for lengths. */
export function defect({ sys, terms }, at) {
  let [sum, size] = [0, 0];
  for (const [c, p, q] of terms) {
    if (q === undefined) {
      sum += sys === 'dir' ? c : c * Math.log(p);
      continue;
    }
    const [u, v] = [at[q][0] - at[p][0], at[q][1] - at[p][1]];
    const l = Math.hypot(u, v);
    if (l < 1e-9) return 0; // two points at one place have no direction
    const value = { dir: (Math.atan2(v, u) * 180) / Math.PI, log: Math.log(l), len: l, sqr: l * l }[sys];
    sum += c * value;
    size += Math.abs(c * value);
  }
  if (sys === 'dir') return Math.abs(sum - 180 * Math.round(sum / 180));
  return sys === 'log' ? Math.abs(sum) : Math.abs(sum) / (size || 1);
}
