// What the essay says is held against the engine and the data.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { places } from '../creativity/js/places.js';
import { count, open, problems, tell, ways } from '../creativity/js/problems.js';
import { deal, rounds } from '../creativity/js/rounds.js';
import { START, TEXT } from '../creativity/js/triangle.js';
import { engine } from './common.mjs';

const page = readFileSync(new URL('../creativity/index.html', import.meta.url), 'utf8');
const words = page.replace(/<small[\s\S]*?<\/small>/g, '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ');
const says = (...sentences) => sentences.forEach(sentence => assert.ok(words.includes(sentence), sentence));

const GOAL = 'perp a h b c';
const xy = Float64Array.from([...START.a, ...START.b, ...START.c, NaN, NaN]);
const paper = { places: xy, sines: false, squares: false };

test('the altitudes: open for the theorems of the paper, proved with squares', () => {
  assert.equal(engine.solve(`${TEXT} ? ${GOAL}`, paper).status, 'open');
  assert.equal(engine.solve(`${TEXT} ? ${GOAL}`, { ...paper, sines: true }).status, 'open');
  const answer = engine.solve(`${TEXT} ? ${GOAL}`, { ...paper, squares: true });
  assert.equal(answer.status, 'proved');
  assert.deepEqual(answer.auxiliary, []);
});

test('25 places: two curves meet in 15 of them, and 14 of these lead to a proof', () => {
  const works = place => engine.solve(`${TEXT}; ${place.clause} ? ${GOAL}`, { ...paper, drafts: 16 }).status === 'proved';
  const table = [2, 1, 0].map(n => places.filter(({ curves }) => curves.length === n)).map(row => [row.length, row.filter(works).length]);
  assert.deepEqual(table, [[15, 14], [6, 0], [4, 0]]);
  says('They meet in 15 new places. Fourteen of these work, and none of the other ten does.');
});

test('the numbers of the 409 problems', () => {
  assert.equal(problems.length, 409);
  assert.deepEqual(['p', 'qesb', 'n', 'o'].map(count), [103, 123, 159, 24]);
  // With squares, with sines, with both
  assert.deepEqual(['peq', 'pes', 'pqesb'].map(count), [110, 222, 226]);
  says('With it and the squares, 226 problems follow', '103 follow from the theorems of the paper. Another 123 follow', 'Then 159 take a new point', 'That leaves 24');
  for (const problem of problems) assert.match(tell(problem), /^(follows|proved|still open)/);
});

test('the numbers of the race', () => {
  assert.equal(open.length, 306);
  const after = n => ways.map(({ proved }) => proved[n]);
  assert.deepEqual(after(1), [29, 18, 3]);
  assert.deepEqual(after(256), [146, 107, 78]);
  says('Its first idea is right in 18 of the 306 problems, the first throw of the dice in 3. But the picture is right in 29, and it stays ahead.');
});

test('every round of the game has four different answers, one of them the question', () => {
  assert.equal(new Set(rounds).size, rounds.length);
  let program = 0;
  rounds.forEach((_, n) => {
    const { title, four, figure } = deal(engine, n);
    assert.equal(four.length, 4, title);
    assert.equal(new Set(four.map(({ html }) => html)).size, 4, title);
    assert.equal(four.filter(({ asked }) => asked).length, 1, title);
    assert.equal(four.filter(({ first }) => first).length, 1, title);
    for (const { html } of four) assert.doesNotMatch(html, /undefined|NaN|_/, title);
    assert.ok(figure.names.every(name => figure.at[name].every(Number.isFinite)), title);
    program += four.some(({ asked, first }) => asked && first);
  });
  assert.equal(rounds.length, 26);
  assert.equal(program, 12);
});

test('the links of the page lead somewhere', () => {
  const ids = new Set([...page.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id));
  for (const [, to] of page.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(to), to);
  // A figure without a module would stay empty
  const main = readFileSync(new URL('../creativity/js/main.js', import.meta.url), 'utf8');
  for (const [, name] of page.matchAll(/data-figure="([^"]+)"/g)) assert.match(main, new RegExp(`\\b${name}: \\(\\) => import`), name);
});
