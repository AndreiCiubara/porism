// The figure to take away: as a drawing in SVG or PNG, as TikZ for LaTeX, or as a problem for the
// engine.

import { disc, fill, letter } from './draw.js';
import { dist, exists } from './geometry.js';
import { frame, letterPlaces, outline, paths } from './svg.js';

const LOOK = { segment: 1.6, line: 0.9, ray: 0.9, circle: 1.1 };
const round = (v, digits = 2) => +v.toFixed(digits);

function drawing(figure, width, height) {
  const all = paths(figure, width, height, 40);
  return { curves: all.curves.filter(({ d }) => d), points: all.points.filter(([, p]) => exists(p)) };
}

/** A drawing of its own, in black on nothing. */
export function svg(figure, width = 640, height = 480) {
  const { curves, points } = drawing(figure, width, height);
  const strokes = curves.map(({ as, d }) => `  <path d="${d}" stroke-width="${LOOK[as]}"/>`);
  const dots = points.map(([, [x, y]]) => `  <circle cx="${round(x)}" cy="${round(y)}" r="3" fill="#000" stroke="none"/>`);
  const places = letterPlaces(figure, points, 17);
  const letters = points.map(([name], i) => {
    const [x, y] = places[i];
    const index = name.length > 1 ? `<tspan dy="5" font-size="13" font-style="normal">${name.slice(1)}</tspan>` : '';
    return `  <text x="${round(x)}" y="${round(y + 6)}">${name[0].toUpperCase()}${index}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round">
${[...strokes, ...dots].join('\n')}
  <g fill="#000" stroke="none" font-family="'Latin Modern Sans', 'CMU Sans Serif', Helvetica, Arial, sans-serif" font-size="19" font-style="italic" text-anchor="middle">
${letters.join('\n')}
  </g>
</svg>
`;
}

/** The same as an image, on white. */
export function png(figure, width = 640, height = 480, scale = 4) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width * scale, height * scale];
  const g = canvas.getContext('2d');
  g.scale(scale, scale);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, width, height);
  g.strokeStyle = '#000';
  g.lineCap = g.lineJoin = 'round';
  const { curves, points } = drawing(figure, width, height);
  for (const { as, d } of curves) {
    g.lineWidth = LOOK[as];
    g.stroke(new Path2D(d));
  }
  const places = letterPlaces(figure, points, 17);
  points.forEach(([name, p], i) => {
    disc(g, p, 3);
    fill(g, '#000');
    letter(g, name, places[i], { size: 19, color: '#000', halo: '#fff' });
  });
  return new Promise(done => canvas.toBlob(done, 'image/png'));
}

/** The same for a LaTeX document: \usepackage{tikz}. */
export function tikz(figure) {
  const [w, h, unit] = [400, 300, 40]; // 40 units are a centimetre
  const view = frame(figure, w, h, 25);
  const say = ([x, y]) => `(${round(x / unit, 3)},${round((h - y) / unit, 3)})`;
  const name = p => `(${p.toUpperCase()})`;

  const lines = [];
  const chains = [];
  for (const curve of figure.curves) {
    const { ends, o, r } = outline(curve, figure, view, w, h) ?? {};
    if (o) lines.push(`  \\draw ${say(o)} circle [radius=${round(r / unit, 3)}];`);
    if (!ends) continue;
    if (curve.as !== 'segment') {
      lines.push(`  \\draw[thin] ${say(ends[0])} -- ${say(ends[1])};`);
      continue;
    }
    // Sides that follow each other become one path
    const [a, b] = curve.call.slice(1);
    const chain = chains.find(c => c.at(-1) === a && c[0] !== a);
    if (chain) chain.push(b);
    else chains.push([a, b]);
  }
  for (const chain of chains) {
    const closed = chain[0] === chain.at(-1);
    const path = (closed ? chain.slice(0, -1) : chain).map(name).join(' -- ');
    lines.push(`  \\draw[semithick] ${path}${closed ? ' -- cycle' : ''};`);
  }

  const points = figure.shown.filter(p => exists(figure.at[p])).map(p => [p, view.to(figure.at[p])]);
  const beside = letterPlaces(figure, points, 1);
  const directions = ['right', 'below right', 'below', 'below left', 'left', 'above left', 'above', 'above right'];
  const label = ([p, at], i) => {
    const angle = Math.atan2(beside[i][1] - at[1], beside[i][0] - at[0]);
    const where = directions[(Math.round(angle / (Math.PI / 4)) + 8) % 8];
    const text = p.length > 1 ? `${p[0].toUpperCase()}_{${p.slice(1)}}` : p.toUpperCase();
    return `  \\fill ${name(p)} circle [radius=1.3pt] node[${where}] {$${text}$};`;
  };
  return [
    '\\begin{tikzpicture}',
    ...points.map(([p, at]) => `  \\coordinate ${name(p)} at ${say(at)};`),
    ...lines,
    ...points.map(label),
    '\\end{tikzpicture}',
    '',
  ].join('\n');
}

/** What the prover reads, with the places of the points: porism solve, porism discover. */
export function text(figure, goal = '') {
  const place = name => (dist(figure.at[name], [0, 0]) < Infinity ? `${name}@${figure.at[name].map(v => round(v, 4)).join('_')}` : name);
  const clauses = figure.clauses.map(({ made, calls }) => `${made.map(place).join(' ')} = ${calls.map(c => c.join(' ')).join(', ')}`);
  return `${clauses.join('; ')}${goal && ` ? ${goal}`}\n`;
}
