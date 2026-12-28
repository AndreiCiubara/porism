// Drawing on a canvas: colours from the stylesheet, strokes, and the letters of points.

export const TAU = 2 * Math.PI;
export const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = t => {
  const u = clamp(t);
  return u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2;
};

/** The colours of the page: ground, ink, and the three that mean something in a proof. */
export const colour = {};
export function readColours() {
  const style = getComputedStyle(document.documentElement);
  for (const name of ['bg', 'ink', 'ink-2', 'ink-3', 'rule', 'border', 'claim', 'goal', 'added'])
    colour[name] = style.getPropertyValue(`--${name}`).trim();
}

export function stroke(g, color, width = 1, dash = []) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.setLineDash(dash);
  g.stroke();
  g.setLineDash([]);
}

export function fill(g, color) {
  g.fillStyle = color;
  g.fill();
}

export function disc(g, [x, y], r) {
  g.beginPath();
  g.arc(x, y, Math.max(r, 0), 0, TAU);
}

/** A line that has grown to a part of its length. */
export function segment(g, a, b, t = 1) {
  g.beginPath();
  g.moveTo(...a);
  g.lineTo(lerp(a[0], b[0], t), lerp(a[1], b[1], t));
}

export function arrowhead(g, [x, y], angle, size, color) {
  const side = k => [x - size * Math.cos(angle + k), y - size * Math.sin(angle + k)];
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(...side(0.42));
  g.lineTo(...side(-0.42));
  g.closePath();
  fill(g, color);
}

const face = '"CM Sans", Arial, sans-serif';

/** The name of a point: its letter, slanted, and what follows as an index. */
export function letter(g, name, [x, y], { size = 18, color = colour.ink, halo = colour.bg } = {}) {
  const parts = [[name[0].toUpperCase(), `italic ${size}px ${face}`, 0]];
  if (name.length > 1) parts.push([name.slice(1), `${size * 0.68}px ${face}`, size * 0.2]);
  const widths = parts.map(([text, font]) => {
    g.font = font;
    return g.measureText(text).width;
  });
  let at = x - widths.reduce((a, b) => a + b) / 2;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  parts.forEach(([text, font, down], i) => {
    g.font = font;
    g.strokeStyle = halo;
    g.lineWidth = 4;
    g.strokeText(text, at, y + size * 0.34 + down);
    g.fillStyle = color;
    g.fillText(text, at, y + size * 0.34 + down);
    at += widths[i];
  });
}

export function text(g, string, [x, y], { size = 14, color = colour.ink, halo = colour.bg } = {}) {
  g.font = `${size}px ${face}`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  g.strokeStyle = halo;
  g.lineWidth = 4;
  g.strokeText(string, x, y + size * 0.34);
  g.fillStyle = color;
  g.fillText(string, x, y + size * 0.34);
}
