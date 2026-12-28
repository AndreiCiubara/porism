// Every theorem that comes with the page is proved in the page, and each line of the proof can be read
// and is true in the picture. The checker in src/porism/check.py is the stricter judge: problems.mjs.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { latex, tex } from '../js/latex.js';
import { fits, prepare } from '../js/proof.js';
import { statement } from '../js/words.js';
import { marksOfFact } from '../js/marks.js';
import { engine, theorems } from './common.mjs';

for (const { name, figure, goal } of theorems)
  test(name, () => {
    const answer = engine.solve(`${figure.text} ? ${goal}`, { places: figure.places(), attempts: 1e6, seconds: 60 });
    assert.equal(answer.status, 'proved');
    assert.ok(fits(engine, answer.proof, figure.at), 'the proof does not fit the picture');

    const fact = goal.split(' ');
    const theorem = { html: statement(fact), marks: marksOfFact(fact) };
    const { lines, steps } = prepare(theorem, [answer], figure.shown);
    theorem.proof = { lines, steps };
    lines.forEach((line, i) => {
      assert.equal(line.n, i + 1);
      assert.ok(line.from.every(({ n }) => n < line.n), `line ${line.n} rests on a later one`);
      assert.ok(line.kind === 'given' || line.kind === 'added' || line.from.length > 0, `line ${line.n} has no reason`);
      assert.doesNotMatch([line.html, line.name, line.law].filter(Boolean).join(' '), /undefined|NaN|_/);
    });
    assert.equal(lines.at(-1).html, theorem.html);

    const page = latex(figure, theorem);
    const count = sign => page.split(sign).length - 1;
    assert.equal(count('{'), count('}'));
    assert.equal(count('$') % 2, 0);
    assert.doesNotMatch(page, /[∠⟂∥≅∼·−°√]|<\/?[a-z]|undefined/);
  });

test('sentences become formulas', () => {
  assert.equal(tex('<i>AB</i> ⟂ <i>CD</i>'), '$AB \\perp CD$');
  assert.equal(tex('∠<i>ABC</i> = 30°'), '$\\angle ABC = 30^\\circ$');
  assert.equal(tex('<i>A</i><sub>1</sub>, <i>B</i> lie on a line'), '$A_{1}$, $B$ lie on a line');
});
