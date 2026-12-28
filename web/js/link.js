// A figure as the part of an address after the #, to share it and to find it again after a reload.
// It is the problem in the language of the engine, with the places of its points and with the lines
// and circles that are drawn behind an exclamation mark:
//
//   #a@0.2_1.2+b@-1_0+c@1.3_0+=+triangle+a+b+c;+d+=+foot+d+a+b+c!s+a+b,s+b+c,c+on_circum+a+b+d

import { isCurve } from './geometry.js';
import { Figure } from './figure.js';
import { parse } from './language.js';

const kinds = { s: 'segment', l: 'line', r: 'ray', c: 'circle' };

export function write(figure, goal = '') {
  const digits = Math.max(0, Math.min(6, 3 - Math.floor(Math.log10(figure.size || 1))));
  const place = name => `${name}@${figure.at[name].map(v => +v.toFixed(digits)).join('_')}`;
  const clauses = figure.clauses.map(({ made, calls }) => {
    return `${made.map(place).join(' ')} = ${calls.map(call => call.join(' ')).join(', ')}`;
  });
  const curves = figure.curves.map(({ call: [name, ...points], as }) => {
    return [as[0], ...(name === 'on_line' ? [] : [name]), ...points].join(' ');
  });
  const text = clauses.join('; ') + (goal && ` ? ${goal}`) + (curves.length ? `!${curves.join(',')}` : '');
  return text.replaceAll(' ', '+');
}

/** @returns {{ figure: Figure, goal: string }} throws an error in words if it makes no sense */
export function read(hash) {
  const [text, drawn] = decodeURIComponent(hash).replaceAll('+', ' ').split('!');
  if (drawn === undefined) return Figure.read(text);
  const { clauses, at, goal } = parse(text);
  const figure = new Figure([...clauses], at);
  const known = new Set(figure.names);
  for (const curve of drawn.split(',').filter(Boolean)) {
    const [kind, ...call] = curve.trim().split(' ');
    if (!isCurve(call[0])) call.unshift('on_line');
    if (kinds[kind] && call.slice(1).every(name => known.has(name))) figure.draw(kinds[kind], ...call);
  }
  return { figure, goal };
}
