import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exists, gap, shape } from '../js/geometry.js';
import { Figure } from '../js/figure.js';
import { isHidden } from '../js/language.js';
import { build, tools, toolNamed } from '../js/tools.js';
import { describe, finding, given } from '../js/words.js';
import { dice, engine, theorems } from './common.mjs';

const plain = html => html.replace(/<[^>]*>/g, '');
const TRIANGLE = 'a@0.2_1.4 b@-1.15_-0.4 c@1.3_-0.4 = triangle a b c';

/** A triangle, its circumcircle and a point outside: every tool finds something to do there. */
function rich() {
  const { figure } = Figure.read(`${TRIANGLE}; o = circle o a b c; e@1.9_1.3 = free e`);
  figure.open(engine).close();
  figure.draw('circle', 'on_circum', 'a', 'b', 'c');
  return figure;
}

test('every tool makes something that the engine can draw and the page can say', () => {
  for (const tool of tools) {
    const figure = rich();
    const line = figure.curves.find(({ call }) => call.join(' ') === 'on_line b c');
    const circle = figure.curves.find(({ call }) => call[0] === 'on_circum');
    const points = ['a', 'b', 'c'];
    const picks = tool.asks.map(kind => {
      if (kind === 'line') return { curve: line };
      if (kind === 'circle') return { curve: circle };
      const point = tool.id === 'tangent' ? 'e' : points.shift();
      return { point, at: figure.at[point] };
    });
    const { figure: made, done } = build(tool, figure, picks, engine);
    assert.ok(done, tool.id);
    assert.ok(made.names.every(name => exists(made.at[name])), tool.id);
    for (const clause of made.clauses) assert.doesNotMatch(plain(describe(clause, made.clauses)), /undefined|NaN|_/);
    for (const { call } of made.curves) assert.ok(shape(call, made.at), tool.id);
  }
});

test('a point lies where the click was: anywhere, on a line, or where two meet', () => {
  const figure = rich();
  const [ab, bc] = ['on_line a b', 'on_line b c'].map(text => figure.curves.find(({ call }) => call.join(' ') === text));
  const tool = toolNamed('point');
  const free = build(tool, figure, [{ at: [0.4, 0.3] }], engine).figure;
  assert.deepEqual(free.clauses.at(-1).calls, [['free', free.names.at(-1)]]);
  const on = build(tool, figure, [{ on: [bc], at: [0.3, -0.4] }], engine).figure;
  assert.equal(on.clauses.at(-1).calls[0][0], 'on_line');
  assert.ok(gap(shape(bc.call, on.at), on.at[on.names.at(-1)]) < 1e-9);
  const { figure: both } = build(tool, figure, [{ on: [ab, bc], at: figure.at.b }], engine);
  assert.equal(both.clauses.at(-1).calls.length, 2);
});

test('what was built on a point goes with it, and hidden points when nothing needs them', () => {
  const { figure } = Figure.read(`${TRIANGLE}; d = midpoint d b c; e = midpoint e a d; f = foot f a b c`);
  figure.open(engine).close();
  assert.deepEqual(figure.without('d').names, ['a', 'b', 'c', 'f']);
  assert.deepEqual(figure.without('a').names, []);
  figure.draw('line', 'on_bline', 'b', 'c');
  const curve = figure.curves.at(-1);
  figure.pair(curve);
  assert.ok(figure.names.some(isHidden));
  assert.ok(!figure.without(curve).names.some(isHidden));
});

test('equal constructions are made once', () => {
  const { figure } = Figure.read(TRIANGLE);
  figure.open(engine).close();
  const middle = () => figure.point('middle', x => [['midpoint', x, 'b', 'c']]);
  const first = middle();
  figure.at[first] = [0.075, -0.4];
  assert.equal(middle(), first);
  assert.equal(figure.point('middle', x => [['midpoint', x, 'c', 'b']]), first);
});

test('a figure does not depend on the way on which it was dragged', () => {
  const random = dice(5);
  for (const { name, figure: original } of theorems.slice(0, 36)) {
    const figure = original.copy();
    const board = figure.open(engine);
    const free = figure.names.map((_, i) => i).filter(i => board.freedom(i) > 0);
    const home = figure.places();
    for (let k = 0; k < 60; k++) {
      const i = free[Math.floor(random() * free.length)];
      board.put(i, ...[0, 1].map(j => home[2 * i + j] + 0.8 * figure.size * (random() - 0.5)));
    }
    for (const i of free) board.put(i, home[2 * i], home[2 * i + 1]);
    const back = board.draw();
    home.forEach((v, i) => assert.ok(Math.abs(v - back[i]) < 1e-6 * figure.size, `${name}: ${figure.names[i >> 1]}`));
    board.close();
  }
});

/** The theorems of a triangle on which these curves are drawn, in words. */
function theoremsOf(...curves) {
  const { figure } = Figure.read(TRIANGLE);
  figure.open(engine).close();
  for (const curve of curves) figure.draw(...curve);
  const { text, places, drawn, clauses } = figure.brief();
  const { facts, more } = engine.discover(text, places, drawn, 24);
  const said = [...facts, ...more].map(fact => plain(finding(fact, clauses)));
  for (const sentence of said) assert.doesNotMatch(sentence, /_|undefined|NaN/);
  return said;
}

test('lines and circles without points are theorems, too, and hidden points are never spoken of', () => {
  const one = (...curves) => theoremsOf(...curves)[0];
  const around = (as, name) => [['a', 'b', 'c'], ['b', 'c', 'a'], ['c', 'a', 'b']].map(p => [as, name, ...p]);
  assert.match(one(...around('line', 'on_tline')), /^The .* meet in one point$/);
  assert.match(one(...around('ray', 'angle_bisector')), /^The .* meet in one point$/);
  assert.match(one(...around('line', 'on_bline').map(curve => curve.slice(0, 4))), /^The perpendicular bisector.* meet in one point$/);
  // The circles over two sides as diameters meet on the third
  assert.match(one(['circle', 'on_dia', 'a', 'b'], ['circle', 'on_dia', 'a', 'c']), /circles? .* meet on BC|BC/);
});

test('what is given is said in the simplest words', () => {
  const say = (text, ...sides) => {
    const { figure } = Figure.read(text);
    for (const pair of sides) figure.draw('segment', 'on_line', ...pair);
    return given(figure.clauses, figure.curves).map(({ html }) => plain(html)).join('; ');
  };
  assert.equal(say(`${TRIANGLE}; h = orthocenter h c b a; m = midpoint m c b`), 'a triangle ABC; the orthocentre H of ABC; the midpoint M of BC');
  assert.equal(say('a b c = triangle a b c; d = parallelogram a b c d; e = on_tline e a b c, on_line e c b'), 'a parallelogram ABCD; the foot E of the perpendicular from A to BC');
  assert.equal(say('a = free a; b = free b; c = free c; d = midpoint d a b'), 'the points A, B and C; the midpoint D of AB');
  assert.equal(say('a = free a; b = free b; c = free c', 'ab', 'bc', 'ca'), 'a triangle ABC');
  assert.equal(say('a b c = triangle a b c; o = circle o a b c; p = on_circle p o a, on_line p a b'), 'a triangle ABC; the centre O of the circle ABC; the point P where the circle around O through A meets the line AB again');
});
