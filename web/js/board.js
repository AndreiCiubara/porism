// The board: a figure on a canvas, with the lights that proofs and theorems throw on it. It knows
// what is under the pointer, but not what a click means: that is the hand's business (hand.js).

import { clamp, colour, disc, ease, fill, letter, lerp, segment, stroke, TAU } from './draw.js';
import { add, cross, dist, dot, exists, gap, isRound, meet, mul, nearest, shape, sub } from './geometry.js';
import { Labels } from './labels.js';
import { paint } from './marks.js';

// What was drawn as a segment stands out; lines and circles that go on stay behind
const LOOK = {
  segment: { width: 1.7, strength: 1 },
  line: { width: 1.2, strength: 0.5 },
  ray: { width: 1.2, strength: 0.5 },
  circle: { width: 1.3, strength: 0.62 },
};
const GROW = 0.55; // seconds that a line takes to draw itself

export class Board {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.figure = null;
    this.freedom = new Map();
    this.view = { x: 0, y: 0, k: 200 }; // the origin on the screen, and pixels for a unit
    this.aim = null;
    this.labels = new Labels();
    this.born = new Map(); // when an item of the figure was drawn, for its entrance
    this.lights = new Map();
    this.extra = null; // points of a proof that the figure does not have: { names, at }
    this.ghost = null; // a figure that a click would make
    this.hover = null;
    this.chosen = [];
    this.cursor = null; // a cross for the keyboard
    this.dim = 0;
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    this.before = 0;
    this.asked = false;
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    const ratio = window.devicePixelRatio || 1;
    if (this.w) {
      // What was in the middle stays there
      this.view.x += (w - this.w) / 2;
      this.view.y += (h - this.h) / 2;
    }
    [this.w, this.h] = [w, h];
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    this.paint(performance.now());
  }

  /* ---------- places ---------- */

  toScreen = ([x, y]) => [this.view.x + this.view.k * x, this.view.y - this.view.k * y];
  toFigure = ([x, y]) => [(x - this.view.x) / this.view.k, (this.view.y - y) / this.view.k];
  /** A point of the figure or of the proof, in the figure's coordinates. */
  where = name => this.figure.at[name] ?? this.extra?.at[name] ?? [NaN, NaN];
  at = name => this.toScreen(this.where(name));

  /** Scale and origin that show the whole figure; `room` is left free below for the caption. */
  fit(room = this.room ?? 0) {
    const f = this.figure;
    const corners = f.shown.map(name => f.at[name]).filter(exists);
    if (!corners.length) return { x: this.w / 2, y: this.h / 2, k: Math.min(this.w, this.h) / 3.4 };
    const frame = points => {
      const [xs, ys] = [0, 1].map(i => points.map(p => p[i]));
      const [l, r, b, t] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const [w, h] = [this.w - 2 * pad, this.h - room - 2 * pad];
      const k = Math.min(w / Math.max(r - l, 1e-9), h / Math.max(t - b, 1e-9), Math.min(this.w, this.h) / 1.2);
      return { x: this.w / 2 - (k * (l + r)) / 2, y: (this.h - room) / 2 + (k * (b + t)) / 2, k };
    };
    const pad = clamp(Math.min(this.w, this.h) * 0.11, 34, 84);
    let view = frame(corners);
    // Circles belong into the picture unless they would make everything else small
    for (const curve of f.curves.filter(c => isRound(c.call))) {
      const { o, r } = shape(curve.call, f.at);
      if (!Number.isFinite(r)) continue;
      const wider = [...corners, add(o, [r, r]), sub(o, [r, r])];
      if (frame(wider).k > 0.62 * view.k) {
        corners.push(...wider.slice(-2));
        view = frame(corners);
      }
    }
    return view;
  }

  /** Whether a point is on the board, not too near to the edge. */
  sees(name) {
    const [x, y] = this.at(name);
    return !(x < 12 || y < 12 || x > this.w - 12 || y > this.h - 12);
  }

  /** Moves the view so that the whole figure is seen. */
  show(now = false) {
    if (!this.w || !this.figure) return;
    this.stray(false);
    if (now || this.still.matches) this.view = this.fit();
    else this.aim = this.fit();
    this.redraw();
  }

  /** Notes that the view was moved by hand. Only then a phone shows the button that brings it back. */
  stray(yes = true) {
    this.canvas.parentElement.classList.toggle('strayed', yes);
  }

  zoom(factor, [x, y] = [this.w / 2, this.h / 2]) {
    this.stray();
    this.aim = null;
    const k = clamp(this.view.k * factor, 8, 40000);
    const by = k / this.view.k;
    this.view = { x: x + (this.view.x - x) * by, y: y + (this.view.y - y) * by, k };
    this.redraw();
  }

  pan(dx, dy) {
    this.stray();
    this.aim = null;
    this.view = { ...this.view, x: this.view.x + dx, y: this.view.y + dy };
    this.redraw();
  }

  /* ---------- the figure ---------- */

  /** Shows a figure. What it has and the last one did not have draws itself. */
  set(figure, freedom) {
    const now = performance.now();
    const born = new Map();
    let wait = 0;
    for (const item of figure.items) {
      const key = item.made ? item.made.join() : item.call.join();
      const old = this.born.get(key);
      if (old === undefined && item.call && this.figure) wait += 0.06;
      born.set(key, old ?? (this.figure ? now + 1000 * wait : -Infinity));
    }
    this.born = born;
    this.figure = figure;
    this.freedom = freedom;
    this.ghost = null;
    this.redraw();
  }

  /** Lights up marks in a colour until they are put out. */
  light(id, marks, color, { width, delay = 0 } = {}) {
    this.lights.set(id, { marks, color, width, from: performance.now() + 1000 * delay, to: Infinity });
    this.redraw();
  }

  unlight(id) {
    const light = this.lights.get(id);
    if (light && light.to === Infinity) light.to = performance.now() + 180;
    this.redraw();
  }

  /* ---------- what is under the pointer ---------- */

  /** The curve is here if its visible part is: a segment ends, a ray begins. */
  covers(curve, p, slack) {
    const s = shape(curve.call, this.figure.at);
    if (!(gap(s, p) <= slack)) return false;
    if (curve.as === 'segment') {
      const [a, b] = curve.call.slice(1).map(this.where);
      const along = dot(sub(p, a), sub(b, a)) / dot(sub(b, a), sub(b, a));
      const more = slack / dist(a, b);
      return along > -more && along < 1 + more;
    }
    return curve.as !== 'ray' || dot(sub(p, s.p), s.u) > -slack;
  }

  /**
   * What a click at this place of the screen would mean, the nearest first:
   * { point }, or the place `at` with the one or two curves that it is `on`.
   */
  spot(place, reach = 11) {
    const { figure } = this;
    const p = this.toFigure(place);
    const slack = reach / this.view.k;
    let best = null;
    for (const name of figure.shown) {
      const d = dist(this.at(name), place);
      if (d <= reach + 2 && !(d >= best?.d)) best = { point: name, at: this.where(name), d };
    }
    if (best) return best;
    const near = figure.curves.filter(curve => this.covers(curve, p, slack));
    near.sort((a, b) => gap(shape(a.call, figure.at), p) - gap(shape(b.call, figure.at), p));
    for (const [i, a] of near.slice(0, 5).entries())
      for (const b of near.slice(0, i))
        for (const at of meet(shape(a.call, figure.at), shape(b.call, figure.at))) {
          const d = dist(at, p);
          if (d > slack || d >= best?.d || !this.covers(a, at, 1e-9) || !this.covers(b, at, 1e-9)) continue;
          best = { on: [b, a], at, d };
        }
    if (best) return best;
    if (near.length) return { on: [near[0]], at: nearest(shape(near[0].call, figure.at), p) };
    return { at: p };
  }

  /** The curve under the pointer that `wanted` accepts. */
  curveAt(place, wanted = () => true, reach = 11) {
    const p = this.toFigure(place);
    const near = this.figure.curves.filter(c => wanted(c) && this.covers(c, p, reach / this.view.k));
    const far = c => gap(shape(c.call, this.figure.at), p);
    return near.sort((a, b) => far(a) - far(b))[0] ?? null;
  }

  /** Where three curves meet, or two touch. */
  crossing(calls) {
    const shapes = calls.map(call => shape(call, new Proxy({}, { get: (_, name) => this.where(name) })));
    const [s, t] = shapes;
    let places = meet(s, t);
    if (!places.length && t.r !== undefined) {
      const way = sub(t.o, s.o ?? t.o);
      places = [s.r === undefined ? nearest(s, t.o) : add(s.o, mul(way, s.r / Math.hypot(...way)))];
    }
    const off = p => shapes.reduce((sum, c) => sum + gap(c, p), 0);
    return places.filter(exists).sort((a, b) => off(a) - off(b))[0] ?? null;
  }

  /* ---------- painting ---------- */

  redraw() {
    if (this.asked) return;
    this.asked = true;
    requestAnimationFrame(now => {
      this.asked = false;
      this.paint(now);
    });
  }

  /** The path of a curve, grown to a part of its length. */
  trace(call, as, t = 1, places = this.where) {
    const { g, w, h } = this;
    const at = new Proxy({}, { get: (_, name) => places(name) });
    const s = shape(call, at);
    g.beginPath();
    if (s.r !== undefined) {
      const [o, r] = [this.toScreen(s.o), s.r * this.view.k];
      if (!exists(o) || !(r < 1e5)) return;
      const start = Math.PI / 2;
      g.arc(...o, r, start, start + TAU * clamp(t, 0.0001));
      return;
    }
    if (as === 'segment') {
      const [a, b] = call.slice(1).map(name => this.toScreen(places(name)));
      if (exists(a) && exists(b)) segment(g, a, b, t);
      return;
    }
    // Lines end at the edge of the board
    const [p, u] = [this.toScreen(s.p), [s.u[0], -s.u[1]]];
    if (!exists(p) || !exists(u)) return;
    const middle = add(p, mul(u, dot(sub([w / 2, h / 2], p), u)));
    const reach = Math.hypot(w, h) / 2 + 20;
    const foot = as === 'ray' ? p : middle;
    const from = as === 'ray' ? foot : sub(foot, mul(u, reach * t));
    const length = as === 'ray' ? Math.max(dot(sub(middle, p), u) + reach, 0) : reach;
    g.moveTo(...from);
    g.lineTo(...add(foot, mul(u, length * t)));
  }

  paint(now) {
    const { g, figure, canvas } = this;
    if (!figure || !this.w) return;
    const seconds = clamp((now - this.before) / 1000, 0, 0.05);
    this.before = now;
    const still = this.still.matches;
    let moving = false;

    if (this.aim) {
      const part = 1 - Math.exp(-7 * seconds);
      const { view, aim } = this;
      this.view = { x: lerp(view.x, aim.x, part), y: lerp(view.y, aim.y, part), k: lerp(view.k, aim.k, part) };
      const off = Math.abs(view.x - aim.x) + Math.abs(view.y - aim.y) + Math.abs(view.k / aim.k - 1) * 200;
      if (off < 0.3) [this.view, this.aim] = [aim, null];
      moving = true;
    }
    const bright = [...this.lights.values()].some(l => l.to === Infinity) ? 1 : 0;
    this.dim = still ? bright : lerp(this.dim, bright, 1 - Math.exp(-10 * seconds));
    moving ||= Math.abs(this.dim - bright) > 0.01;

    g.setTransform(canvas.width / this.w, 0, 0, canvas.height / this.h, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    g.lineCap = g.lineJoin = 'round';

    const age = key => {
      const t = still ? 1 : clamp((now - (this.born.get(key) ?? -Infinity)) / 1000 / GROW);
      moving ||= t < 1;
      return t;
    };
    const lost = this.ghost?.without ? new Set(this.ghost.figure.items) : null;
    for (const curve of figure.curves.toSorted((a, b) => LOOK[a.as].strength - LOOK[b.as].strength)) {
      const { width, strength } = LOOK[curve.as];
      const t = age(curve.call.join());
      if (!t) continue;
      this.trace(curve.call, curve.as, ease(t));
      const over = curve === this.hover || this.chosen.includes(curve);
      g.globalAlpha = lost && !lost.has(curve) ? 0.15 : strength * (1 - 0.45 * this.dim);
      stroke(g, colour.ink, over ? width + 1.6 : width);
    }
    g.globalAlpha = 1;
    this.paintGhost();
    moving = this.paintLights(now) || moving;

    const names = [...figure.shown, ...(this.extra?.names ?? [])];
    const points = new Map(names.map(name => [name, this.at(name)]));
    const obstacles = this.obstacles();
    const inside = ([x, y]) => x > 14 && y > 14 && x < this.w - 14 && y < this.h - 14;
    this.labels.look(points, obstacles, inside);
    moving = this.labels.glide(still ? 9 : seconds) || moving;

    for (const [name, place] of points) {
      if (!exists(place)) continue;
      const own = this.extra?.names.includes(name);
      const maker = figure.clauses.find(clause => clause.made.includes(name));
      const t = own ? 1 : age(maker.made.join());
      if (!t) continue;
      const over = this.hover === name;
      const chosen = this.chosen.includes(name);
      const ink = own ? colour.added : colour.ink;
      g.globalAlpha = lost && !own && !lost.has(maker) ? 0.15 : 1;
      if (over || chosen) {
        const alpha = g.globalAlpha;
        disc(g, place, 12);
        g.globalAlpha = 0.13 * alpha;
        fill(g, colour.ink);
        g.globalAlpha = alpha;
        if (chosen) stroke(g, colour.ink, 1.4);
      }
      disc(g, place, (over ? 5 : 4.2) * ease(t));
      fill(g, !own && this.freedom.get(name) ? ink : colour.bg);
      stroke(g, ink, 1.6);
      letter(g, name, this.labels.place(name, place), { color: ink, size: this.w < 520 ? 16.5 : 18.5 });
      g.globalAlpha = 1;
    }
    this.paintCursor();
    if (moving) this.redraw();
  }

  paintGhost() {
    const { g, ghost, figure } = this;
    if (!ghost || ghost.without) return;
    const at = name => ghost.figure.at[name] ?? [NaN, NaN];
    g.globalAlpha = 0.75;
    const there = new Set(figure.curves);
    for (const curve of ghost.figure.curves) {
      if (there.has(curve)) continue;
      this.trace(curve.call, curve.as, 1, at);
      stroke(g, colour.claim, 1.5);
    }
    if (ghost.path?.length > 1) {
      g.beginPath();
      ghost.path.forEach((p, i) => (i ? g.lineTo(...this.toScreen(p)) : g.moveTo(...this.toScreen(p))));
      stroke(g, colour.claim, 1.2, [3, 5]);
    }
    for (const name of ghost.figure.shown) {
      if (figure.at[name] || !exists(at(name))) continue;
      disc(g, this.toScreen(at(name)), 4.2);
      fill(g, colour.bg);
      stroke(g, colour.claim, 1.6);
    }
    g.globalAlpha = 1;
  }

  paintLights(now) {
    const { g } = this;
    let moving = false;
    for (const [id, light] of this.lights) {
      if (now >= light.to) {
        this.lights.delete(id);
        continue;
      }
      const t = this.still.matches ? 1 : clamp((now - light.from) / 1000 / GROW);
      const leaving = light.to === Infinity ? 1 : (light.to - now) / 180;
      moving ||= t < 1 || leaving < 1;
      if (!t) continue;
      const { marks, color, width = 2.4 } = light;
      g.globalAlpha = leaving;
      const x = marks.crossing && this.crossing(marks.crossing);
      const curve = (call, part) => {
        const drawn = this.figure.curves.find(c => c.call.join() === call.join());
        const as = drawn?.as ?? (call[0] === 'on_line' ? 'segment' : isRound(call) ? 'circle' : 'line');
        if (as === 'segment' && x) {
          // To the common point, also if that lies outside of the segment
          const ends = [...call.slice(1).map(this.where), x].map(this.toScreen);
          const [a, b, c] = ends;
          const far = dist(a, c) > dist(b, c) ? a : b;
          segment(g, far, dist(far, c) > dist(a, b) ? c : far === a ? b : a, part);
        } else this.trace(call, as, part);
      };
      paint(g, marks, { at: this.at, curve }, { color, t, width, reach: this.w + this.h });
      if (x && t > 0.5) {
        disc(g, this.toScreen(x), 5.5 * ease(2 * t - 1));
        fill(g, colour.bg);
        stroke(g, color, 2.4);
      }
      g.globalAlpha = 1;
    }
    return moving;
  }

  paintCursor() {
    if (!this.cursor) return;
    const { g } = this;
    const [x, y] = this.cursor;
    for (const [a, b] of [[[x - 9, y], [x + 9, y]], [[x, y - 9], [x, y + 9]]]) {
      segment(g, a, b);
      stroke(g, colour['ink-3'], 1.4);
    }
  }

  /** How far a place of the screen is from each visible curve. */
  obstacles() {
    return this.figure.curves.map(curve => {
      const s = shape(curve.call, this.figure.at);
      if (s.r !== undefined) {
        const [o, r] = [this.toScreen(s.o), s.r * this.view.k];
        return p => Math.abs(dist(p, o) - r);
      }
      if (curve.as === 'segment') {
        const [a, b] = curve.call.slice(1).map(this.at);
        const way = sub(b, a);
        return p => dist(p, add(a, mul(way, clamp(dot(sub(p, a), way) / (dot(way, way) || 1)))));
      }
      const [q, u] = [this.toScreen(s.p), [s.u[0], -s.u[1]]];
      return p => Math.abs(cross(sub(p, q), u));
    });
  }
}
