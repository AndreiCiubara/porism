// What the tests share: the engine, and every figure that comes with the page.

import { readFileSync } from 'node:fs';
import classics from '../data/classics.js';
import daily from '../data/daily.js';
import olympiad from '../data/olympiad.js';
import { start } from '../js/engine.js';
import * as link from '../js/link.js';

export const engine = await start(new WebAssembly.Module(readFileSync(new URL('../porism.wasm', import.meta.url))));

const read = (name, text, goal) => {
  const { figure, goal: own } = link.read(text);
  figure.open(engine, own || goal).close();
  return { name, text, figure, goal: own || goal };
};
export const theorems = [
  ...classics.flatMap(([, plates]) => plates).map(([name, , , text, goal]) => read(name, text, goal)),
  ...olympiad.map(([name, , text]) => read(name, text)),
];
export const problems = daily.map(([text], i) => read(`day-${i + 1}`, text));

/** Random numbers that are the same every time. */
export function dice(seed = 1) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}
