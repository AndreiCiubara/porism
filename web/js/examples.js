// The figures that come with the page, each under a name that can stand in the address: the classical
// theorems, the olympiad problems, and the problem of the day.

import classics from '../data/classics.js';
import daily from '../data/daily.js';
import olympiad from '../data/olympiad.js';
import * as link from './link.js';

const CREDIT =
  'From <a href="https://github.com/google-deepmind/alphageometry">AlphaGeometry</a>’s benchmark IMO-AG-30, © 2023 DeepMind Technologies Limited, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>';

const DAY = 864e5;
const FIRST = Date.UTC(2026, 11, 28); // the day of the first problem, a Monday
const RECENT = 8;

/** The number of today's problem. The next one comes at midnight, where the reader is. */
export const today = (now = new Date()) =>
  Math.max(1, Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - FIRST) / DAY) + 1);

const date = (n, options) => new Date(FIRST + (n - 1) * DAY).toLocaleDateString('en-GB', { timeZone: 'UTC', ...options });

/** The problem of a day; a new round begins when all of them have had their day. */
function problem(n) {
  const [text, steps, added] = daily[(n - 1) % daily.length];
  const size = `${steps} steps${added ? ` and added ${added > 1 ? `${added} points` : 'one point'}` : ''}`;
  return {
    name: `day-${n}`,
    title: `Problem ${n}`,
    text,
    day: n,
    date: date(n, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    credit: `The program found this theorem by itself, playing with figures. Its first proof had ${size}.`,
    before: n > 1 ? `day-${n - 1}` : '',
    after: n < today() ? `day-${n + 1}` : '',
  };
}

/**
 * The gallery: sections of { name, title, say, text, goal, credit }. `say` is the theorem in words;
 * where it is missing, the figure is a problem, and what is given is told by its construction.
 */
export const sections = [
  ...classics.map(([title, list]) => ({
    title,
    plates: list.map(([name, title, say, text, goal]) => ({ name, title, say, text, goal })),
  })),
  {
    title: 'Problems of the last days',
    say: 'The program invents them: it plays with figures and keeps what is always true, needs every condition and is hard to prove. One for every day, easy on Monday, hard on Sunday.',
    plates: Array.from({ length: Math.min(today(), RECENT) }, (_, i) => problem(today() - i)).map(p => ({ ...p, credit: p.date })),
  },
  {
    title: 'Olympiad problems',
    say: 'The thirty problems on which AlphaGeometry was measured. The program solves all of them, most in less than a second.',
    plates: olympiad.map(([name, title, text]) => ({ name, title, text, credit: CREDIT })),
  },
];

const named = new Map(sections.flatMap(({ plates }) => plates).map(plate => [plate.name, plate]));

/** A plate as a figure, its goal and what the page says about it; null if there is no such name. */
export function example(name) {
  const [, day] = name.match(/^day-(\d{1,5})$/) ?? [];
  const n = name === 'today' ? today() : Number(day);
  if (n > today()) throw new Error(`problem ${n} comes on ${date(n, { day: 'numeric', month: 'long', year: 'numeric' })}`);
  const plate = n > 0 ? problem(n) : named.get(name);
  if (!plate) return null;
  const { figure, goal } = link.read(plate.text);
  return { name: plate.name, figure, goal: goal || plate.goal, task: plate };
}
