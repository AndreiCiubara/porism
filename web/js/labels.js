// Letters look for a free place around their points, and glide there when the figure moves.

import { dist, exists } from './geometry.js';

const PLACES = 24;
const angleOf = i => (2 * Math.PI * i) / PLACES;

export class Labels {
  constructor() {
    this.at = new Map(); // name: { angle, to }
    this.turn = 0;
  }

  /**
   * Chooses places for a few of the letters, for all of them the first time.
   * @param {Map<string, number[]>} points where the points are on the screen
   * @param {((p: number[]) => number)[]} obstacles how far a place is from each line and circle
   * @param {(p: number[]) => boolean} inside whether a place is on the board
   */
  look(points, obstacles, inside, reach = 17) {
    const names = [...points.keys()].filter(name => exists(points.get(name)));
    if (!names.length) return;
    const spot = (name, angle) => {
      const [x, y] = points.get(name);
      return [x + reach * Math.cos(angle), y + reach * Math.sin(angle)];
    };
    const middle = [0, 1].map(i => names.reduce((s, n) => s + points.get(n)[i], 0) / names.length);

    const find = name => {
      const here = points.get(name);
      const near = obstacles.filter(far => far(here) < 2.2 * reach);
      const others = names.filter(n => n !== name && dist(points.get(n), here) < 4 * reach);
      const away = Math.atan2(here[1] - middle[1], here[0] - middle[0]);
      const old = this.at.get(name);
      let best = 0;
      let most = -Infinity;
      for (let i = 0; i < PLACES; i++) {
        const angle = angleOf(i);
        const p = spot(name, angle);
        let clear = 1.4 * reach;
        for (const far of near) clear = Math.min(clear, far(p));
        for (const other of others) {
          clear = Math.min(clear, dist(points.get(other), p));
          const label = this.at.get(other);
          if (label) clear = Math.min(clear, 0.62 * dist(spot(other, label.to), p));
        }
        if (!inside(p)) clear -= 30;
        clear += 1.5 * Math.cos(angle - away) + (old?.to === angle ? 2.5 : 0);
        if (clear > most) [most, best] = [clear, angle];
      }
      if (old) old.to = best;
      else this.at.set(name, { angle: best, to: best });
    };

    const fresh = names.filter(name => !this.at.has(name));
    fresh.forEach(find);
    for (let i = 0; i < Math.min(4, names.length); i++) find(names[this.turn++ % names.length]);
  }

  /** Moves the letters towards their places; false when all have arrived. */
  glide(seconds) {
    const part = 1 - Math.exp(-9 * seconds);
    let moving = false;
    for (const label of this.at.values()) {
      const turn = Math.atan2(Math.sin(label.to - label.angle), Math.cos(label.to - label.angle));
      label.angle += Math.abs(turn) < 0.01 ? turn : turn * part;
      moving ||= Math.abs(turn) >= 0.01;
    }
    return moving;
  }

  place(name, [x, y], reach = 17) {
    const { angle } = this.at.get(name) ?? { angle: -Math.PI / 4 };
    return [x + reach * Math.cos(angle), y + reach * Math.sin(angle)];
  }

  clear() {
    this.at.clear();
  }
}
