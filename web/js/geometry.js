// Lines and circles on a picture. A line is { p, u }, a point and a unit vector; a circle is { o, r }.

export const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const mul = (a, k) => [a[0] * k, a[1] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
export const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
export const turn = a => [-a[1], a[0]];
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
export const unit = a => mul(a, 1 / (Math.hypot(...a) || NaN));
export const exists = p => !!p && Number.isFinite(p[0]) && Number.isFinite(p[1]);

export const line = (p, along) => ({ p, u: unit(along) });

/** The circle through three points. */
export function around(a, b, c) {
  const u = sub(b, a);
  const v = sub(c, a);
  const d = 2 * cross(u, v);
  const o = [(v[1] * dot(u, u) - u[1] * dot(v, v)) / d, (u[0] * dot(v, v) - v[0] * dot(u, u)) / d];
  return { o: add(a, o), r: Math.hypot(...o) };
}

// The constructions that leave one curve open for their new point, by the name of the engine
const curves = {
  on_line: (a, b) => line(a, sub(b, a)),
  on_pline: (p, a, b) => line(p, sub(b, a)),
  on_tline: (p, a, b) => line(p, turn(sub(b, a))),
  on_bline: (a, b) => line(mid(a, b), turn(sub(b, a))),
  angle_bisector: (a, b, c) => line(b, add(unit(sub(a, b)), unit(sub(c, b)))),
  lc_tangent: (a, o) => line(a, turn(sub(a, o))),
  on_circle: (o, a) => ({ o, r: dist(o, a) }),
  on_circum: around,
  on_dia: (a, b) => ({ o: mid(a, b), r: dist(a, b) / 2 }),
  eqdistance: (o, a, b) => ({ o, r: dist(a, b) }),
};
export const isCurve = name => Object.hasOwn(curves, name);
export const isRound = call => ['on_circle', 'on_circum', 'on_dia', 'eqdistance'].includes(call[0]);

/** The curve of a call without its new point, such as ['on_line', 'a', 'b'], where the points are. */
export const shape = (call, at) => curves[call[0]](...call.slice(1).map(p => at[p] ?? [NaN, NaN]));

/** The place on a line or circle that is nearest to p. */
export function nearest(s, p) {
  if (s.r === undefined) return add(s.p, mul(s.u, dot(sub(p, s.p), s.u)));
  const d = sub(p, s.o);
  return add(s.o, mul(d, s.r / (Math.hypot(...d) || 1)));
}
export const gap = (s, p) => dist(nearest(s, p), p);

/** Where two curves meet: no, one or two places. */
export function meet(s, t) {
  if (s.r !== undefined && t.r === undefined) return meet(t, s);
  if (s.r === undefined && t.r === undefined) {
    const d = cross(s.u, t.u);
    return Math.abs(d) < 1e-9 ? [] : [add(s.p, mul(s.u, cross(sub(t.p, s.p), t.u) / d))];
  }
  if (s.r === undefined) {
    const f = nearest(s, t.o);
    const h = t.r ** 2 - dist(f, t.o) ** 2;
    if (h < 0) return [];
    return [1, -1].map(k => add(f, mul(s.u, k * Math.sqrt(h))));
  }
  const way = sub(t.o, s.o);
  const d = Math.hypot(...way);
  const x = (d ** 2 + s.r ** 2 - t.r ** 2) / (2 * d);
  const h = s.r ** 2 - x ** 2;
  if (!(h >= 0)) return [];
  const foot = add(s.o, mul(way, x / d));
  return [1, -1].map(k => add(foot, mul(turn(way), (k * Math.sqrt(h)) / d)));
}
