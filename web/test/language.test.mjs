import assert from 'node:assert/strict';
import { test } from 'node:test';
import definitions from '../data/definitions.js';
import { canonical, factsOf, parse, write } from '../js/language.js';
import * as link from '../js/link.js';
import { theorems } from './common.mjs';

test('a problem is read and written', () => {
  const text = 'a b c = triangle a b c; d = on_line d a b, on_circle d c a';
  const { clauses, goal } = parse(`${text} ? cong c a c d`);
  assert.equal(write(clauses), text);
  assert.equal(goal, 'cong c a c d');
  assert.equal(write(parse('a b c = triangle; d = foot a b c').clauses), 'a b c = triangle a b c; d = foot d a b c');
  assert.deepEqual(parse('a@0.5_-1 = free a').at, { a: [0.5, -1] });
});

test('mistakes are explained', () => {
  const fails = (text, reason) => assert.throws(() => parse(text), reason, text);
  fails('a b c', /is not of the form/);
  fails('a = nothing a', /no construction called “nothing”/);
  fails('a = constructor a', /no construction called/);
  fails('a = free a; a = free a', /two points called “a”/);
  fails('a = free a; b = midpoint b a c', /no point called “c”/);
  fails('a = free a; b = midpoint b a', /midpoint needs/);
  fails('a = free a ? coll a b c', /no point called “b”/);
});

test('nothing but names gets into the page', () => {
  // Names end up in the HTML, and an address can come from anybody
  for (const name of ['<b>', 'a<b', 'a"', "a'", '&lt;', 'a&b', 'é', '__proto__', 'constructor', '_', '_x', '1a', 'abcdefghijkl'])
    for (const text of [`${name} = free ${name}`, `a = free a; b = on_line b a ${name}`, `a = free a ? coll a a ${name}`, `a = free a; b = s_angle a a b ${name}`])
      assert.throws(() => link.read(text.replaceAll(' ', '+')), Error, text);
  const { figure } = link.read('a@1_1+=+free+a;+b@0_0+=+free+b!s+a+b,s+a+<img>,x+a+b,l+toString+a');
  assert.deepEqual(figure.curves, [{ call: ['on_line', 'a', 'b'], as: 'segment' }]);
});

test('an address holds a whole figure', () => {
  for (const { name, figure, goal } of theorems) {
    const again = link.read(link.write(figure, goal));
    assert.equal(again.figure.text, figure.text, name);
    assert.equal(again.goal, goal, name);
    assert.deepEqual(again.figure.curves, figure.curves, name);
  }
});

test('equal facts are equal strings', () => {
  const same = (...facts) => assert.equal(new Set(facts.map(f => canonical(f.split(' ')))).size, 1, facts[0]);
  const different = (a, b) => assert.notEqual(canonical(a.split(' ')), canonical(b.split(' ')));
  same('coll a b c', 'coll c a b');
  same('perp a b c d', 'perp d c a b');
  same('eqangle a b c d e f g h', 'eqangle e f g h a b c d', 'eqangle b a e f c d g h', 'eqangle c d a b g h e f');
  different('midp a b c', 'midp b a c');
  different('eqratio a b c d e f g h', 'eqratio a b c d g h e f');
});

test('every construction states its facts about its own points', () => {
  for (const [name, [parameters]] of Object.entries(definitions)) {
    const points = parameters.map((p, i) => (p === p.toUpperCase() ? '30' : `p${i}`));
    for (const fact of factsOf([name, ...points])) {
      assert.match(fact[0], /^[a-z]+$/, name);
      assert.ok(fact.slice(1).every(p => /^(p\d+|-?\d+)$/.test(p)), `${name}: ${fact.join(' ')}`);
    }
  }
});
