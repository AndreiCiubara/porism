// What pointer and keyboard do on the board: drag points, move the view, and use the tools.

import { isRound } from './geometry.js';
import { build, CIRCLE, LINE, POINT, wants } from './tools.js';

const REACH = { mouse: 11, pen: 15, touch: 24 };
const FAR = 9; // pixels that make a press a drag

export class Hand {
  /**
   * @param board the board
   * @param engine the engine of the page
   * @param {{ change: Function, moved: Function, choose: Function, say: Function }} tell
   *   change(figure): something was made or deleted; moved(before): points were dragged;
   *   choose(): other points are chosen; say(text): what to do next
   */
  constructor(board, engine, tell) {
    Object.assign(this, { board, engine, tell });
    this.tool = null; // null moves things
    this.deleting = false;
    this.picks = [];
    this.live = null;
    this.pointers = new Map();
    this.drag = null;
    const on = (type, how) => board.canvas.addEventListener(type, how);
    on('pointerdown', e => this.down(e));
    on('pointermove', e => this.move(e));
    on('pointerup', e => this.up(e));
    on('pointercancel', e => this.up(e));
    on('pointerleave', e => e.pointerType === 'mouse' && this.point(null));
    on('wheel', e => this.wheel(e));
    on('keydown', e => this.key(e));
    on('blur', () => {
      board.cursor = null;
      board.redraw();
    });
  }

  /** Takes the figure of the board into the hand. */
  hold(figure, goal) {
    const live = figure.open(this.engine, goal);
    this.live?.close();
    this.live = live;
    this.picks = [];
    return new Map(figure.names.map((name, i) => [name, this.live.freedom(i)]));
  }

  /** Chooses a tool: one of tools.js, 'delete', or null to move things. */
  take(tool) {
    this.deleting = tool === 'delete';
    this.tool = this.deleting ? null : tool;
    this.drop();
    this.board.canvas.dataset.tool = tool ? 'draw' : 'move';
  }

  /** Forgets what was picked so far. */
  drop() {
    this.picks = [];
    Object.assign(this.board, { ghost: null, hover: null, chosen: [] });
    this.board.redraw();
    this.tell.choose();
    this.hint();
  }

  hint(trouble) {
    if (this.deleting) return this.tell.say('Delete: choose a point or a line. What was built on it goes too.');
    if (!this.tool) return this.tell.say('');
    const { tool, picks } = this;
    let which = picks.flatMap(pick => pick.ends ?? [pick]).length;
    if (tool.any && which) which = picks[0].curve ? 2 : 1;
    return this.tell.say(`${tool.name}: ${trouble ?? tool.say[which]}.`, Boolean(trouble));
  }

  /* ---------- picking ---------- */

  /** What a click at this place would give the tool; null if it is nothing that it needs. */
  pickAt(place, reach) {
    const { board, tool, picks } = this;
    const kinds = wants(tool, picks);
    const spot = board.spot(place, reach);
    if (kinds.includes(POINT) && spot.point) return spot;
    if (tool.short && !picks.length) {
      const side = board.curveAt(place, c => c.as === 'segment', reach);
      if (side) return { ends: side.call.slice(1), side };
    }
    const curve = board.curveAt(place, c => kinds.includes(isRound(c.call) ? CIRCLE : LINE), reach);
    if (curve) return { curve };
    return kinds.includes(POINT) ? spot : null;
  }

  /** Shows what a click would do. */
  point(place, reach = REACH.mouse) {
    const { board } = this;
    board.ghost = board.hover = null;
    if (place && this.deleting) {
      const target = board.spot(place, reach).point ?? board.curveAt(place, () => true, reach);
      board.hover = target;
      if (target) board.ghost = { without: true, figure: board.figure.without(target) };
    } else if (place && this.tool) {
      const pick = this.pickAt(place, reach);
      board.hover = pick?.point ?? pick?.curve ?? pick?.side ?? null;
      if (pick) this.preview([...this.picks, pick]);
    } else if (place) {
      board.hover = board.spot(place, reach).point ?? board.curveAt(place, () => true, reach);
    }
    board.canvas.style.cursor = !this.tool && board.hover && !this.deleting ? 'grab' : '';
    board.redraw();
  }

  preview(picks) {
    const { board, tool, engine } = this;
    try {
      const { figure, done } = build(tool, board.figure, picks, engine);
      board.ghost = { figure, path: done ? null : picks.filter(p => p.at).map(p => p.at) };
    } catch {
      board.ghost = null;
    }
  }

  pick(place, reach) {
    const { board } = this;
    if (this.deleting) {
      const target = board.spot(place, reach).point ?? board.curveAt(place, () => true, reach);
      if (target) this.tell.change(board.figure.without(target));
      return;
    }
    const pick = this.pickAt(place, reach);
    if (!pick) return this.hint();
    const same = p => p.at && pick.at && Math.hypot(p.at[0] - pick.at[0], p.at[1] - pick.at[1]) * board.view.k < 4;
    if (this.picks.some(same)) return;
    try {
      const picks = [...this.picks, pick];
      const { figure, done } = build(this.tool, board.figure, picks, this.engine);
      if (done) {
        this.tell.change(figure);
        board.chosen = [];
      } else {
        this.picks = picks;
        board.chosen = picks.flatMap(p => p.point ?? p.curve ?? []);
      }
      this.hint();
    } catch (error) {
      this.hint(error.message);
    }
    this.point(place, reach);
  }

  /** Chooses a point or a curve, or lets go of it. */
  choose(target) {
    const { chosen } = this.board;
    if (!target) this.board.chosen = [];
    else this.board.chosen = chosen.includes(target) ? chosen.filter(c => c !== target) : [...chosen, target];
    this.board.redraw();
    this.tell.choose();
  }

  deleteChosen() {
    let { figure } = this.board;
    for (const target of this.board.chosen) figure = figure.without(target);
    if (this.board.chosen.length) this.tell.change(figure);
  }

  /** Moves a point; one that is constructed takes along what it depends on. */
  carry(name, [x, y]) {
    const { figure } = this.board;
    const i = figure.names.indexOf(name);
    if (this.live.freedom(i)) this.live.put(i, x, y);
    else this.live.pull(i, x, y);
    figure.read(this.live);
    this.board.redraw();
    this.tell.moving();
  }

  /* ---------- the pointer ---------- */

  down(e) {
    const { board, pointers } = this;
    const place = [e.offsetX, e.offsetY];
    board.cursor = null;
    pointers.set(e.pointerId, place);
    board.canvas.setPointerCapture(e.pointerId);
    if (pointers.size === 2) {
      // Two fingers move the view. A point that the first one was dragging stays where it is
      if (this.drag?.far && this.drag.point) this.tell.moved(this.drag.before);
      this.drag = { pinch: true };
      board.ghost = null;
      return;
    }
    if (pointers.size > 2) return;
    const reach = REACH[e.pointerType] ?? REACH.mouse;
    const draws = (this.tool || this.deleting) && e.button === 0;
    this.drag = { from: place, reach, draws, picked: this.picks.length };
    if (draws) {
      if (e.pointerType === 'mouse') this.pick(place, reach);
      else this.point(place, reach);
      return;
    }
    const spot = board.spot(place, reach);
    if (spot.point && e.button === 0) {
      const at = board.at(spot.point);
      const before = board.figure.copy();
      Object.assign(this.drag, { point: spot.point, shift: [at[0] - place[0], at[1] - place[1]], before });
    }
  }

  move(e) {
    const { board, pointers, drag } = this;
    const place = [e.offsetX, e.offsetY];
    const last = pointers.get(e.pointerId);
    if (!last) {
      if (e.pointerType === 'mouse') this.point(place);
      return;
    }
    if (drag?.pinch) {
      const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const [now, then] = [place, last].map(p => Math.hypot(p[0] - other[0], p[1] - other[1]));
        board.zoom(now / (then || 1), [(place[0] + other[0]) / 2, (place[1] + other[1]) / 2]);
        board.pan((place[0] - last[0]) / 2, (place[1] - last[1]) / 2);
      }
    } else if (drag?.draws) {
      this.point(place, drag.reach);
    } else if (drag) {
      drag.far ||= Math.hypot(place[0] - drag.from[0], place[1] - drag.from[1]) > (drag.point ? 3 : FAR);
      if (drag.far && drag.point) {
        board.canvas.style.cursor = 'grabbing';
        this.carry(drag.point, board.toFigure([place[0] + drag.shift[0], place[1] + drag.shift[1]]));
      } else if (drag.far) {
        board.pan(place[0] - last[0], place[1] - last[1]);
      }
    }
    pointers.set(e.pointerId, place);
  }

  up(e) {
    const { board, pointers, drag } = this;
    if (!pointers.delete(e.pointerId) || !drag) return;
    if (drag.pinch) {
      if (!pointers.size) this.drag = null;
      return;
    }
    this.drag = null;
    const place = [e.offsetX, e.offsetY];
    const cancelled = e.type === 'pointercancel';
    if (drag.draws) {
      // Press, draw and release makes both ends of a segment at once
      const far = Math.hypot(place[0] - drag.from[0], place[1] - drag.from[1]) > 2 * FAR;
      if (e.pointerType === 'mouse') {
        if (far && this.picks.length > drag.picked && !cancelled) this.pick(place, drag.reach);
      } else if (!cancelled) {
        if (far && !this.deleting && this.tool.asks.length > 1) this.pick(drag.from, drag.reach);
        this.pick(place, drag.reach);
        this.point(null);
      }
      return;
    }
    if (drag.far && drag.point) this.tell.moved(drag.before);
    else if (!drag.far && !cancelled && e.button === 0) {
      this.choose(drag.point ?? board.curveAt(place, () => true, drag.reach));
    }
    this.point(e.pointerType === 'mouse' ? place : null);
  }

  wheel(e) {
    e.preventDefault();
    const pixels = e.deltaY * [1, 16, 400][e.deltaMode];
    this.board.zoom(Math.exp(-pixels * (e.ctrlKey ? 0.01 : 0.0016)), [e.offsetX, e.offsetY]);
  }

  /* ---------- the keyboard ---------- */

  key(e) {
    const { board } = this;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (way) {
      e.preventDefault();
      const step = way.map(v => v * (e.shiftKey ? 1 : 8));
      const [name] = board.chosen;
      if (!this.tool && !this.deleting && board.chosen.length === 1 && typeof name === 'string') {
        const before = board.figure.copy();
        const at = board.at(name);
        this.carry(name, board.toFigure([at[0] + step[0], at[1] + step[1]]));
        this.tell.moved(before, name);
        return;
      }
      const [x, y] = board.cursor ?? [board.w / 2, board.h / 2];
      board.cursor = [x + step[0], y + step[1]];
      this.point(board.cursor);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      board.cursor ??= [board.w / 2, board.h / 2];
      if (this.tool || this.deleting) this.pick(board.cursor, REACH.mouse);
      else this.choose(board.hover);
    }
  }
}
