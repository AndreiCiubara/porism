import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import daily from '../data/daily.js';
import { example, sections, today } from '../js/examples.js';
import { exists } from '../js/geometry.js';
import { given, statement } from '../js/words.js';
import { engine, problems, theorems } from './common.mjs';

const plain = html => html.replace(/<[^>]*>/g, '');

test('every figure has a picture, in which its goal is true, and can be said in words', () => {
  for (const { name, figure, goal } of [...theorems, ...problems]) {
    assert.ok(figure.names.every(p => exists(figure.at[p])), name);
    assert.ok(engine.holds(`${figure.text} ? ${goal}`, figure.places()), name);
    const said = [...given(figure.clauses, figure.curves).map(({ html }) => html), statement(goal.split(' '))];
    for (const sentence of said) assert.doesNotMatch(plain(sentence), /undefined|NaN|_|^$/, name);
  }
});

test('there is a new problem for every day of a year', () => {
  assert.equal(daily.length, 364);
  assert.equal(new Set(problems.map(({ figure, goal }) => `${figure.text} ? ${goal}`)).size, daily.length);
  assert.equal(today(new Date(2026, 11, 28, 0, 5)), 1);
  assert.equal(today(new Date(2026, 11, 28, 23, 55)), 1);
  assert.equal(today(new Date(2027, 11, 27)), 365);
  assert.equal(today(new Date(2026, 0, 1)), 1);
  // Mondays are easy and Sundays are hard, by the length of the first proof
  const size = weekday => daily.filter((_, i) => i % 7 === weekday).reduce((sum, [, steps, added]) => sum + steps + 12 * added, 0);
  for (let weekday = 1; weekday < 7; weekday++) assert.ok(size(weekday) > size(weekday - 1));
});

test('names in the address', () => {
  assert.equal(example('day-1').task.title, 'Problem 1');
  assert.match(example('day-1').task.date, /^Monday/);
  assert.equal(example('day-1').task.before, '');
  assert.equal(example('today').task.day, today());
  assert.equal(example('today').task.after, '');
  assert.throws(() => example('day-99999'), /comes on/);
  assert.equal(example('simson-line').task.title, 'Simson line');
  assert.equal(example('no-such-name'), null);
  const names = sections.flatMap(({ plates }) => plates).map(({ name }) => name);
  assert.equal(new Set(names).size, names.length);
  for (const name of names) assert.equal(example(name).name, name);
});

test('the pages ask for all modules that they need first at once', () => {
  const root = new URL('../', import.meta.url);
  const read = path => readFileSync(new URL(path, root), 'utf8');
  const check = (page, ...first) => {
    const needed = new Set(first);
    for (const path of needed)
      for (const [, from] of read(path).matchAll(/^(?:import|export)\b[^;]*?'(\.[^']+)';$/gm))
        needed.add(new URL(from, new URL(path, root)).href.slice(root.href.length));
    needed.delete(first[0]);
    const asked = [...read(page).matchAll(/rel="modulepreload" href="([^"]+)"/g)].map(([, path]) => new URL(path, new URL(page, root)).href.slice(root.href.length));
    assert.deepEqual(asked.sort(), [...needed].sort(), page);
  };
  check('index.html', 'js/app.js');
  // The essay loads a figure when it comes near; the first one is there from the start
  check('creativity/index.html', 'creativity/js/main.js', 'creativity/js/altitudes.js');
});
