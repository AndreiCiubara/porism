// The rounds of the game "What did the olympiad ask?": a figure without its question, and four things
// that are true about it, the one that was asked and the best of what the program finds.

import { Figure } from '../../js/figure.js';
import { marksOf, marksOfFact } from '../../js/marks.js';
import { finding, statement } from '../../js/words.js';
import olympiad from '../../data/olympiad.js';

// All of the thirty problems but four: twice two parts have one figure, and in two figures there is
// nothing else to find. The program's first line is right in every other one, more or less
export const rounds = [
  'imo-2010-4', 'imo-2004-5', 'imo-2005-5', 'imo-2000-1', 'imo-2013-4', 'imo-2016-1', 'imo-2015-4',
  'imo-2003-4', 'imo-2014-4', 'imo-2012-1', 'imo-2022-4', 'imo-2009-2', 'imo-2010-2', 'imo-2004-1',
  'imo-2012-5', 'imo-2017-4', 'imo-2008-1a', 'imo-2020-1', 'imo-2015-3', 'imo-2002-2a', 'imo-2021-3',
  'imo-2007-4', 'imo-2008-6', 'imo-2011-6', 'imo-2019-6', 'imo-2000-6',
];
// Where the program's line says better what the olympiad asked than the goal of the benchmark
const better = new Set(['imo-2008-1a', 'imo-2010-2', 'imo-2011-6']);

/** A round: the figure, four statements { html, marks, asked, first } and what is known about it. */
export function deal(engine, n) {
  const [name, title, text] = olympiad.find(([key]) => key === rounds[n]);
  const [told, goal] = text.split('!')[0].split(' ? ');
  const { figure } = Figure.read(told);
  figure.finish();
  const { facts, more, asked } = engine.discover(`${figure.text} ? ${goal}`, figure.places(), null, 20);
  const { clauses } = figure;
  const say = (fact, i) => ({ html: finding(fact, clauses), marks: marksOf(fact, clauses), asked: false, first: i === 0 });
  const question = [...facts, ...more][asked - 1];
  const others = [...facts, ...more].map(say).filter((_, i) => i !== asked - 1).slice(0, 3);
  const words = goal.split(' ');
  const it = better.has(name)
    ? say(question, asked - 1)
    : { html: statement(words), marks: marksOfFact(words), first: asked === 1 };
  others.splice((7 * n + 2) % 4, 0, { ...it, asked: true });
  return { name, title: title.replace(/(\d)[ab]$/, '$1'), figure, four: others };
}
