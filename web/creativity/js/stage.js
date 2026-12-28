// The drawing board of the page with less on it: points are dragged, nothing is drawn, and the page
// scrolls on when a finger does not touch a point. Between visits the free points wander a little.

import { Board } from '../../js/board.js';
import { clamp, colour, segment, stroke } from '../../js/draw.js';
import { Figure } from '../../js/figure.js';
import { drive } from './motion.js';

const REACH = { mouse: 14, pen: 18, touch: 30 };

export class Stage extends Board {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ text: string, at?: object, free: string[], frame: number[], follow: Function,
   *   sides?: boolean, wander?: object, returns?: number, moved?: Function }} what
   *   text: the figure in the language of the engine; free: the points that can be dragged;
   *   frame: left, right, bottom and top of what is always seen; follow(at): puts the other points in
   *   their places; sides: whether of all lines only the sides of the triangle abc are drawn;
   *   wander: for a free point how far it goes in x and y; returns: seconds after which it wanders
   *   again when the reader has let go
   */
  constructor(canvas, { text, at = {}, free, frame, follow, sides, wander = {}, returns = Infinity, moved }) {
    super(canvas);
    canvas.stage = this; // for the tests
    Object.assign(this, { free, frame, follow, wander, returns, moved });
    const { figure } = Figure.read(text);
    Object.assign(figure.at, at);
    if (sides) figure.items = figure.items.filter(({ call }) => !call || (call[1] + call[2]).match(/^[abc]{2}$/));
    this.base = Object.fromEntries(free.map(name => [name, [...figure.at[name]]]));
    this.time = 0;
    this.rest = 0; // seconds until the points wander again
    this.held = null; // the point in the hand
    this.waiting = false; // while the reader looks at something
    this.picked = null; // the point that the arrow keys move
    follow(figure.at);
    this.set(figure, new Map(figure.names.map(name => [name, Number(free.includes(name))])));
    this.show(true);
    drive(canvas, seconds => this.step(seconds));
    const on = (type, how, options) => canvas.addEventListener(type, how, options);
    on('pointerdown', e => this.down(e));
    on('pointermove', e => this.move(e));
    on('pointerup', e => this.up(e));
    on('pointercancel', e => this.up(e));
    on('pointerleave', () => this.over(null));
    on('keydown', e => this.key(e));
    // A finger on a point drags it; anywhere else it scrolls the page
    on('touchstart', e => {
      const { left, top } = canvas.getBoundingClientRect();
      const [touch] = e.changedTouches;
      if (this.near([touch.clientX - left, touch.clientY - top], REACH.touch)) e.preventDefault();
    }, { passive: false });
  }

  /** The frame of the figure, always the same part of the plane. */
  fit() {
    const [l, r, b, t] = this.frame ?? [-1, 1, -1, 1];
    const k = Math.min(this.w / (r - l), this.h / (t - b));
    return { x: this.w / 2 - (k * (l + r)) / 2, y: this.h / 2 + (k * (b + t)) / 2, k };
  }

  resize() {
    super.resize();
    if (this.figure) this.show(true);
  }

  /** Without a trace on the parent: this view does not move. */
  stray() {}

  /* ---------- hooks for what a figure draws besides ---------- */

  paintGhost() {
    this.under?.(this.g);
    super.paintGhost();
  }

  paintCursor() {
    this.above?.(this.g);
  }

  /** Letters keep clear of lines and circles, and of the places that `around` gives. */
  obstacles() {
    const places = this.around?.() ?? [];
    return [...super.obstacles(), ...places.map(place => p => Math.hypot(p[0] - place[0], p[1] - place[1]) - 2)];
  }

  /* ---------- moving ---------- */

  offset(name) {
    const [x, y, slow = 1] = this.wander[name] ?? [0, 0];
    const t = this.time / slow;
    return [x * Math.sin(t * 0.53), y * Math.sin(t * 0.37)];
  }

  step(seconds) {
    if (this.held || this.waiting) return;
    if (this.rest > 0) {
      this.rest -= seconds;
      return;
    }
    if (!Object.keys(this.wander).length) return;
    this.time += seconds;
    this.arrange();
  }

  /** Puts all points in their places. */
  arrange() {
    const { at } = this.figure;
    for (const name of this.free) {
      const [dx, dy] = this.offset(name);
      at[name] = [this.base[name][0] + dx, this.base[name][1] + dy];
    }
    this.follow(at);
    this.moved?.(at);
    this.redraw();
  }

  /** Moves a point by hand. It stays within the frame. */
  carry(name, [x, y]) {
    const [l, t] = this.toFigure([0, 0]);
    const [r, b] = this.toFigure([this.w, this.h]);
    const pad = 16 / this.view.k;
    const [dx, dy] = this.offset(name);
    this.base[name] = [clamp(x, l + pad, r - pad) - dx, clamp(y, b + pad, t - pad) - dy];
    this.rest = this.returns;
    this.arrange();
  }

  /* ---------- pointer and keys ---------- */

  near(place, reach) {
    const far = name => Math.hypot(this.at(name)[0] - place[0], this.at(name)[1] - place[1]);
    const [best] = [...this.free].sort((a, b) => far(a) - far(b));
    return best && far(best) <= reach ? best : null;
  }

  over(name) {
    if (this.hover === name) return;
    this.hover = name;
    this.canvas.style.cursor = name ? 'grab' : '';
    this.redraw();
  }

  down(e) {
    const place = [e.offsetX, e.offsetY];
    const name = e.button === 0 && this.near(place, REACH[e.pointerType] ?? REACH.mouse);
    if (!name) return;
    const at = this.at(name);
    this.held = { name, shift: [at[0] - place[0], at[1] - place[1]] };
    this.canvas.setPointerCapture(e.pointerId);
    this.over(name);
    this.canvas.style.cursor = 'grabbing';
  }

  move(e) {
    const place = [e.offsetX, e.offsetY];
    if (this.held) {
      const { name, shift } = this.held;
      this.carry(name, this.toFigure([place[0] + shift[0], place[1] + shift[1]]));
    } else if (e.pointerType === 'mouse') this.over(this.near(place, REACH.mouse));
  }

  up(e) {
    if (!this.held) return;
    this.held = null;
    this.over(e.pointerType === 'mouse' ? this.near([e.offsetX, e.offsetY], REACH.mouse) : null);
    if (e.pointerType === 'mouse') this.canvas.style.cursor = this.hover ? 'grab' : '';
  }

  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const letter = e.key.toLowerCase();
    if (this.free.includes(letter)) {
      this.chosen = [letter];
      this.redraw();
    } else if (way) {
      const name = this.chosen[0] ?? this.free[0];
      this.chosen = [name];
      const [x, y] = this.at(name);
      const far = e.shiftKey ? 2 : 10;
      this.carry(name, this.toFigure([x + far * way[0], y + far * way[1]]));
    } else return;
    e.preventDefault();
  }

  /* ---------- drawing helpers ---------- */

  /** A segment between two places of the figure. */
  draw(a, b, color = colour.ink, width = 1.3, { alpha = 1, dash = [], t = 1 } = {}) {
    const { g } = this;
    g.globalAlpha = alpha;
    segment(g, this.toScreen(a), this.toScreen(b), t);
    stroke(g, color, width, dash);
    g.globalAlpha = 1;
  }

  /** The sign of a right angle at v, between the ways to a and to b. */
  right(v, a, b, color = colour.ink, { size = 10, alpha = 1, width = 1.3 } = {}) {
    const { g } = this;
    const [o, p, q] = [v, a, b].map(this.toScreen);
    const way = ([x, y]) => {
      const d = Math.hypot(x - o[0], y - o[1]) || 1;
      return [((x - o[0]) / d) * size, ((y - o[1]) / d) * size];
    };
    const [u, w] = [way(p), way(q)];
    g.globalAlpha = alpha;
    g.beginPath();
    g.moveTo(o[0] + u[0], o[1] + u[1]);
    g.lineTo(o[0] + u[0] + w[0], o[1] + u[1] + w[1]);
    g.lineTo(o[0] + w[0], o[1] + w[1]);
    stroke(g, color, width);
    g.globalAlpha = 1;
  }
}
