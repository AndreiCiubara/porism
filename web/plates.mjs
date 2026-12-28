// Writes data/olympiad.js: the thirty olympiad problems with a clear picture of each. The search moves
// the free points of a figure and keeps what sets its points and lines well apart.
//
//   node web/plates.mjs [how many processes]      (about a minute, always with the same result)

import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { start } from './js/engine.js';
import { Figure } from './js/figure.js';
import { add, cross, dist, dot, exists, gap, isRound, mid, mul, shape, sub } from './js/geometry.js';
import * as link from './js/link.js';

const ASPECT = 4 / 3;
const TRIES = 60000;
const here = new URL('.', import.meta.url);

/** Whether a goal is true in this picture. */
export function shows(goal, at) {
  const [name, ...p] = goal.split(' ');
  const q = p.map(point => at[point]);
  const way = i => sub(q[i + 1], q[i]);
  const turn = (u, v) => Math.atan2(cross(u, v), dot(u, v));
  const same = (a, b) => Math.abs(a - b) < 1e-6 * (Math.abs(a) + Math.abs(b));
  const flat = angle => Math.abs(Math.sin(angle)) < 1e-6;
  switch (name) {
    case 'coll': return flat(turn(sub(q[1], q[0]), sub(q[2], q[0])));
    case 'para': return flat(turn(way(0), way(2)));
    case 'perp': return Math.abs(Math.cos(turn(way(0), way(2)))) < 1e-6;
    case 'cong': return same(dist(q[0], q[1]), dist(q[2], q[3]));
    case 'midp': return dist(q[0], mid(q[1], q[2])) < 1e-6 * dist(q[1], q[2]);
    case 'eqangle': return flat(turn(way(0), way(2)) - turn(way(4), way(6)));
    case 'eqratio': return same(dist(q[0], q[1]) * dist(q[6], q[7]), dist(q[2], q[3]) * dist(q[4], q[5]));
    case 'cyclic': return flat(turn(sub(q[0], q[2]), sub(q[1], q[2])) - turn(sub(q[0], q[3]), sub(q[1], q[3])));
    default: throw new Error(`no test for ${name}`);
  }
}

/** Turns the picture so that its first side lies flat. */
function upright(figure, mirrored = false) {
  const { made, calls } = figure.clauses[0];
  const [b, c] = made.length > 2 && calls[0][0].includes('triangle') ? made.slice(1) : made;
  const from = figure.at[b];
  const u = sub(figure.at[c], from);
  const l = 1 / Math.hypot(...u);
  const flip = mirrored ? -1 : 1;
  for (const name of figure.names) {
    const v = sub(figure.at[name], from);
    figure.at[name] = [dot(v, u) * l, flip * cross(u, v) * l];
  }
  return figure;
}

/** How clear a picture is: the smallest gap between two points, or a point and a line, in a frame. */
function clearness(figure) {
  const points = figure.shown.map(name => figure.at[name]);
  if (!points.every(exists)) return -1;
  const box = [...points];
  const shapes = figure.curves.map(curve => ({ ...curve, s: shape(curve.call, figure.at) }));
  for (const { call, s } of shapes) {
    if (!isRound(call)) continue;
    if (!Number.isFinite(s.r)) return -1;
    box.push(sub(s.o, [s.r, s.r]), add(s.o, [s.r, s.r]));
  }
  const [xs, ys] = [0, 1].map(i => box.map(p => p[i]));
  const [w, h] = [xs, ys].map(v => Math.max(...v) - Math.min(...v));
  const size = Math.max(w / ASPECT, h);
  let clear = Infinity;
  points.forEach((p, i) => points.slice(0, i).forEach(q => (clear = Math.min(clear, dist(p, q) / size))));
  for (const { call, as, s } of shapes)
    for (const p of points) {
      let far = gap(s, p) / size;
      if (far < 1e-7) continue;
      if (as === 'segment') {
        const [a, b] = call.slice(1).map(name => figure.at[name]);
        const along = dot(sub(p, a), sub(b, a)) / dot(sub(b, a), sub(b, a));
        if (along < 0 || along > 1) far = Math.min(dist(p, a), dist(p, b)) / size;
      }
      clear = Math.min(clear, 1.5 * far);
    }
  return clear + 0.05 * (Math.min(w / ASPECT, h) / size);
}

/** Looks for a clear picture of a problem. */
export function arrange(engine, text, tries = TRIES, seed = 7) {
  const { figure, goal } = Figure.read(text);
  const board = figure.open(engine, goal);
  const free = figure.names.map((_, i) => i).filter(i => board.freedom(i) > 0);
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const { size } = figure;
  const home = board.draw();
  const put = xy => figure.names.forEach((_, i) => board.put(i, xy[2 * i], xy[2 * i + 1]));
  let [at, now, best, picture] = [home, -1, -1, null];
  let [heat, idle] = [0.5, 0];
  for (let i = 0; i < tries; i++) {
    put(at);
    const p = free[Math.floor(random() * free.length)];
    board.put(p, ...[0, 1].map(k => at[2 * p + k] + heat * size * (2 * random() - 1)));
    figure.read(board);
    const xy = board.draw();
    let value = -1;
    if (figure.names.every(name => exists(figure.at[name])) && shows(goal, figure.at)) {
      const copy = upright(figure.copy()).finish();
      value = clearness(copy);
      if (value > best) [best, picture] = [value, copy];
    }
    if (value > now || random() < 0.3 * Math.exp((value - now) / 0.002)) [now, at, idle] = [value, xy, 0];
    else idle++;
    heat = Math.max(0.015, heat * 0.995);
    if (idle > 700) {
      // Begin again somewhere else
      at = home.map(v => v + size * (random() - 0.5));
      [now, heat, idle] = [-1, 0.5, 0];
    }
  }
  board.close();
  if (!picture) return { clear: -1 };
  // The third point belongs above the first side, if the constructions allow the mirror image
  const copy = picture;
  const third = copy.names.find(name => Math.abs(copy.at[name][1]) > 1e-6 * copy.size);
  if (copy.at[third][1] < 0) {
    const other = upright(copy.copy(), true);
    const wanted = structuredClone(other.at);
    const near = name => dist(other.at[name], wanted[name]) < 1e-4 * other.size;
    try {
      other.open(engine).close();
      if (other.names.every(near)) copy.at = other.at;
    } catch {
      // Then it stays as it is
    }
  }
  const middle = [0, 1].map(k => {
    const all = copy.shown.map(name => copy.at[name][k]);
    return (Math.max(...all) + Math.min(...all)) / 2;
  });
  const { size: whole } = copy;
  for (const name of copy.names) copy.at[name] = mul(sub(copy.at[name], middle), 3 / whole);
  const { figure: fresh } = Figure.read(text);
  fresh.at = copy.at;
  return { figure: fresh.finish(), goal, clear: best };
}

const problems = readFileSync(new URL('../data/imo_ag_30.txt', here), 'utf8').trim().split('\n');
const NAME = /translated_imo_(\d+)_p(\d)([ab]?)/;

async function work(which) {
  const engine = await start(new WebAssembly.Module(readFileSync(new URL('porism.wasm', here))));
  for (const i of which) {
    const [, year, number, part] = NAME.exec(problems[2 * i]);
    const { figure, goal, clear } = arrange(engine, problems[2 * i + 1]);
    const title = `IMO ${year}, problem ${number}${part}`;
    const text = link.write(figure, goal).replaceAll('+', ' ');
    process.send({ i, line: [`imo-${year}-${number}${part}`, title, text], clear });
  }
  process.disconnect();
}

if (import.meta.url !== `file://${process.argv[1]}`) {
  // Only its functions are wanted
} else if (process.argv[2]?.startsWith('part:')) {
  await work(JSON.parse(process.argv[2].slice(5)));
} else {
  const count = Number(process.argv[2] ?? 4);
  const lines = [];
  const all = problems.map((_, i) => i).slice(0, problems.length / 2);
  await Promise.all(Array.from({ length: count }, (_, k) => new Promise((done, fail) => {
    const child = fork(new URL(import.meta.url), [`part:${JSON.stringify(all.filter(i => i % count === k))}`]);
    child.on('message', ({ i, line, clear }) => {
      lines[i] = line;
      console.log(line[1].padEnd(26), clear.toFixed(3));
    });
    child.on('exit', code => (code ? fail(new Error(`a part ended with ${code}`)) : done()));
  })));
  const quote = text => `'${text.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
  writeFileSync(new URL('data/olympiad.js', here), `// Written by plates.mjs from IMO-AG-30, which is © 2023 DeepMind Technologies Limited, CC BY 4.0
// (https://github.com/google-deepmind/alphageometry). The places of the points were added.
// [name in the address, title, figure and goal as in link.js]

export default [
${lines.map(line => `  [${line.map(quote).join(', ')}],`).join('\n')}
];
`);
}
