// The language of the engine, which is AlphaGeometry's: `d = on_line d a b, on_circle d o a; …`.
// A clause is { made: ['d'], calls: [['on_line', 'd', 'a', 'b'], ['on_circle', 'd', 'o', 'a']] }.

import definitions from '../data/definitions.js';

export const isKnown = name => Object.hasOwn(definitions, name);
const isNumber = parameter => parameter === parameter.toUpperCase() && /[A-Z]/.test(parameter);

/** The facts that a call states, such as ['perp', 'd', 'a', 'b', 'c']; numbers are strings. */
export function factsOf([name, ...args]) {
  const [parameters, , facts] = definitions[name];
  const value = Object.fromEntries(parameters.map((p, i) => [p, args[i]]));
  return facts.map(([predicate, ...names]) => [predicate, ...names.map(p => value[p] ?? p)]);
}

/** The points of a call, without its number. */
export const pointsOf = ([name, ...args]) => args.filter((_, i) => !isNumber(definitions[name][0][i]));

/** Whether all points of the call are new, as in `triangle a b c`. */
export const isFree = ([name]) => definitions[name][0].length === definitions[name][1].length;

/** Points whose name starts with an underscore are not shown: see figure.js. */
export const isHidden = name => name[0] === '_';

/**
 * The curve that two points stand for when one of them is hidden, as a call without its new point:
 * ['c', '_1'] is ['on_tline', 'c', 'a', 'b'] if `_1 = on_tline _1 c a b`. Null if both are visible.
 */
export function curveOf(pair, clauses) {
  if (!pair.some(isHidden)) return null;
  const made = name => clauses.find(clause => clause.made.includes(name))?.calls[0];
  const last = pair.filter(isHidden).sort((a, b) => a.slice(1) - b.slice(1)).at(-1);
  const [name, , ...args] = made(last) ?? [];
  // A perpendicular bisector is given by its midpoint and a direction
  if (name === 'on_tline' && isHidden(args[0])) return ['on_bline', ...made(args[0]).slice(2)];
  return name ? [name, ...args] : null;
}

/** The same for a circle, given by its centre and a point on it. */
export function circleOf([centre, point], clauses) {
  const made = name => clauses.find(clause => clause.made.includes(name))?.calls[0];
  if (isHidden(point)) return ['eqdistance', ...made(point).slice(2)];
  if (!isHidden(centre)) return ['on_circle', centre, point];
  const [name, , ...args] = made(centre);
  return [name === 'midpoint' ? 'on_dia' : 'on_circum', ...args];
}

export const write = clauses =>
  clauses.map(c => `${c.made.join(' ')} = ${c.calls.map(q => q.join(' ')).join(', ')}`).join('; ');

// What may stand for a point. Names end up in the HTML of the page, so nothing else gets past here.
const isName = word => /^(?!constructor$)([a-z][a-z0-9_]{0,10}|_[0-9]{1,4})$/.test(word);
const isWord = word => isName(word) || /^-?[0-9./]{1,20}$/.test(word);
const check = (words, known) => {
  const bad = words.find(word => !isWord(word));
  if (bad !== undefined) throw new Error(`“${bad}” cannot be the name of a point`);
  const missing = known && words.find(word => isName(word) && !known.has(word));
  if (missing) throw new Error(`there is no point called “${missing}”`);
};

/**
 * Reads a problem. The new points may be left out of a call, and `a@0.5_1` gives a position.
 * @returns {{ clauses: { made: string[], calls: string[][] }[], at: object, goal: string }}
 */
export function parse(text) {
  const [body, goal = ''] = text.toLowerCase().split('?').map(s => s.trim());
  const at = {};
  const known = new Set();
  const clauses = body.split(/[;\n]/).map(s => s.trim()).filter(Boolean).map(chunk => {
    const [left, right] = chunk.split('=').map(s => s.trim());
    if (!right) throw new Error(`“${chunk}” is not of the form “points = construction”`);
    const made = left.split(/\s+/).map(word => {
      const [name, place] = word.split('@');
      if (place) at[name] = place.split('_').map(Number);
      if (!isName(name)) check([name]);
      if (known.has(name)) throw new Error(`there are two points called “${name}”`);
      known.add(name);
      return name;
    });
    const calls = right.split(',').map(call => {
      const [name, ...args] = call.trim().split(/\s+/);
      if (!isKnown(name)) throw new Error(`there is no construction called “${name}”`);
      check(args, known);
      const [parameters, fresh] = definitions[name];
      if (args.length === parameters.length) return [name, ...args];
      if (args.length !== parameters.length - fresh.length || args.some(p => made.includes(p)))
        throw new Error(`${name} needs ${parameters.join(' ')}`);
      const own = [...made];
      return [name, ...parameters.map(p => (fresh.includes(p) ? own.shift() : args.shift()))];
    });
    return { made, calls };
  });
  if (goal) check(goal.split(/\s+/).slice(1), known);
  return { clauses, at, goal };
}

/** A fact with its points in a fixed order, so that equal facts are equal strings. */
export function canonical([predicate, ...p]) {
  const two = (a, b) => (a < b ? `${a}${b}` : `${b}${a}`);
  const sorted = list => [...list].sort();
  const quad = (a, b, c, d) => {
    // ab : cd = ef : gh and its like stay true when the sides or the inner terms are exchanged
    const forms = [[a, b, c, d], [b, a, d, c], [c, d, a, b], [d, c, b, a], [a, c, b, d], [b, d, a, c], [c, a, d, b], [d, b, c, a]];
    return forms.map(f => f.join(' ')).sort()[0];
  };
  const pairs = [];
  for (let i = 0; i + 1 < p.length; i += 2) pairs.push(two(p[i], p[i + 1]));
  switch (predicate) {
    case 'coll':
    case 'cyclic':
      return `${predicate} ${sorted(p).join(' ')}`;
    case 'para':
    case 'perp':
    case 'cong':
      return `${predicate} ${sorted(pairs).join(' ')}`;
    case 'eqangle':
    case 'eqratio':
      return `${predicate} ${quad(...pairs)}`;
    case 'midp':
      return `midp ${p[0]} ${sorted(p.slice(1)).join(' ')}`;
    default:
      return [predicate, ...p].join(' ');
  }
}
