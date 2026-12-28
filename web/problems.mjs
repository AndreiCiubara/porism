// Prints every theorem and problem of the page as a benchmark file, two lines for each. With the word
// `proofs`, prints the proofs that the page writes instead, one on each line, so that the checker,
// which shares no code with the engine, can verify them:
//
//   node web/problems.mjs > problems.txt
//   node web/problems.mjs proofs > proofs.jsonl      (half a minute)
//   porism check proofs.jsonl --statements problems.txt

import { readFileSync } from 'node:fs';
import classics from './data/classics.js';
import daily from './data/daily.js';
import olympiad from './data/olympiad.js';
import { start } from './js/engine.js';
import * as link from './js/link.js';

const all = [
  ...classics.flatMap(([, plates]) => plates).map(([name, , , text, goal]) => [name, text, goal]),
  ...olympiad.map(([name, , text]) => [name, text]),
  ...daily.map(([text], i) => [`day-${i + 1}`, text]),
];
const engine = await start(new WebAssembly.Module(readFileSync(new URL('porism.wasm', import.meta.url))));

for (const [name, text, given] of all) {
  const { figure, goal } = link.read(text);
  const problem = `${figure.text} ? ${goal || given}`;
  if (process.argv[2] !== 'proofs') {
    console.log(`${name}\n${problem}`);
    continue;
  }
  figure.open(engine, goal || given).close();
  const { status, proof } = engine.solve(problem, { places: figure.places(), attempts: 1e6, seconds: 60 });
  if (status !== 'proved') throw new Error(`${name} is ${status}`);
  console.log(JSON.stringify({ ...proof, name }));
}
