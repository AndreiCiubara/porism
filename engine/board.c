/* A figure under a hand: its free points are put somewhere, and the others follow.
 *
 * sketch_near moves a figure in small steps and takes the nearest solution each time. Here the
 * picture depends only on where the free points are, not on the way that led there: a point on a
 * curve keeps its place on it, and where two curves meet twice, a point remains the solution that it
 * was. So a figure that is pulled apart and put back is the same figure. */
#include <math.h>
#include <stdlib.h>
#include <string.h>

#include "sketch.h"

typedef enum {
  FREE,    /* nothing holds its points */
  ALONG,   /* on a curve: at the same place of it */
  PLACE,   /* one of up to two solutions, by number */
  APART,   /* the solution that is not an older point */
  TOGETHER, /* the one that is */
  DIRECT,  /* the construction puts all its points at once, in one of a few ways */
  SHAPE    /* the points move until the facts hold */
} habit;

/* What a hand can change. */
typedef struct {
  vec at[MAXP];       /* FREE and SHAPE: where the points are */
  double along[MAXP]; /* ALONG: a length on a line, an angle on a circle */
} pose;

struct board {
  problem p;
  pose now;
  uint8_t how[MAXP];   /* the habit of each clause */
  uint8_t which[MAXP]; /* PLACE: the number of the solution; APART, TOGETHER: the older point;
                        * DIRECT: the seed of the way */
};

static vec add(vec a, vec b) { return (vec){a.x + b.x, a.y + b.y}; }
static vec sub(vec a, vec b) { return (vec){a.x - b.x, a.y - b.y}; }
static vec mul(vec a, double k) { return (vec){a.x * k, a.y * k}; }
static double dot(vec a, vec b) { return a.x * b.x + a.y * b.y; }
static double norm(vec a) { return sqrt(dot(a, a)); }
static double dist(vec a, vec b) { return norm(sub(a, b)); }
static int exists(vec a) { return isfinite(a.x) && isfinite(a.y); }
static const vec nowhere = {NAN, NAN};

/* ---------- places on a curve ---------- */

/* On the line ab a place is a fraction of ab, so that a third of the way remains one. On other
 * lines it is a length. */
static double unit(const call *q, const locus *l) {
  return definitions[q->def].sketch == SK_LINE ? 1 : 1 / norm(l->u);
}

static double place_of(const call *q, const locus *l, vec p) {
  const vec d = sub(p, l->p);
  if (l->k == CIRCLE) return atan2(d.y, d.x);
  const double t = dot(d, l->u) / dot(l->u, l->u) / unit(q, l);
  return l->k == RAY ? fmax(t, 0) : t;
}

static vec at_place(const call *q, const locus *l, double t) {
  if (l->k == CIRCLE) return add(l->p, mul((vec){cos(t), sin(t)}, l->r));
  return add(l->p, mul(l->u, t * unit(q, l)));
}

/* ---------- drawing ---------- */

/* The curves of clause k, or the places where they meet. Returns the number of places, -1 for a
 * curve, -2 if the points have been put directly and -3 if there is nothing. */
static int solve(const board *b, int k, vec *P, uint64_t seed, locus *l, vec *place) {
  const clause *c = &b->p.cl[k];
  const double scale = sketch_size(P, c->pt[0]);
  uint64_t rng = seed;
  for (int j = 0; j < c->ncall; j++) {
    const int r = sketch_call(&c->calls[j], P, c->pt[0], scale, &rng, &l[j]);
    if (r != 1) return r ? -2 : -3;
  }
  return c->ncall == 1 && l[0].k != POINTS ? -1 : sketch_meet(c, l, scale, place);
}

static int nearest(const vec *place, int n, vec p) {
  int best = 0;
  for (int i = 1; i < n; i++)
    if (dist(place[i], p) < dist(place[best], p)) best = i;
  return best;
}

static void draw(board *b, int k, vec *P) {
  const clause *c = &b->p.cl[k];
  const int first = c->pt[0];
  locus l[4];
  vec place[4];
  int ok = 1;
  if (b->how[k] == FREE || b->how[k] == SHAPE) {
    for (int i = 0; i < c->npt; i++) P[c->pt[i]] = b->now.at[c->pt[i]];
    ok = b->how[k] == FREE || sketch_pull(&b->p, k, P);
    for (int i = 0; i < c->npt && ok; i++) b->now.at[c->pt[i]] = P[c->pt[i]];
  } else {
    const int which = b->which[k];
    const int n = solve(b, k, P, b->how[k] == DIRECT ? (uint64_t)which : 1, l, place);
    if (n == -1) {
      P[first] = at_place(&c->calls[0], &l[0], b->now.along[first]);
    } else if (n != -2) {
      int i = which;
      if (b->how[k] != PLACE && n > 0) i = nearest(place, n, P[which]) ^ (b->how[k] == APART && n > 1);
      ok = i < n;
      if (ok) P[first] = place[i];
    }
  }
  for (int i = 0; i < c->npt; i++) ok = ok && exists(P[c->pt[i]]) && norm(P[c->pt[i]]) < 1e6;
  for (int i = 0; i < c->npt && !ok; i++) P[c->pt[i]] = nowhere;
}

void board_draw(board *b, vec *out) {
  for (int k = 0; k < b->p.nclause; k++) draw(b, k, out);
}

/* ---------- opening ---------- */

/* A clause may put its points directly, but leave the way to chance: a square lies on one side of
 * its segment or on the other. Returns a seed with which it puts them where they are, 0 if none does. */
static int direct(const board *b, int k, const vec *P, double near) {
  const clause *c = &b->p.cl[k];
  if (c->ncall == 1 && c->calls[0].narg == c->npt) return 0; /* a shape that stands on nothing */
  vec ways[8];
  int nway = 0, best = 0;
  for (int seed = 1; seed < 64; seed++) {
    vec Q[MAXP], place[4];
    locus l[4];
    memcpy(Q, P, sizeof Q);
    if (solve(b, k, Q, (uint64_t)seed, l, place) != -2) return 0;
    const vec first = Q[c->pt[0]];
    int known = 0;
    while (known < nway && dist(ways[known], first) > 1e-9) known++;
    if (known == 8) return 0; /* not a few ways, but a point that can move */
    if (known == nway) ways[nway++] = first;
    double off = 0;
    for (int i = 0; i < c->npt; i++) off = fmax(off, dist(Q[c->pt[i]], P[c->pt[i]]));
    if (!best && off < near) best = seed;
  }
  return best;
}

static int speaks_of(const clause *c, int point) {
  for (int i = 0; i < c->ncall; i++)
    if (memchr(c->calls[i].arg, point, c->calls[i].narg)) return 1;
  return 0;
}

/* Points that came without a place get one that their construction allows, away from the others:
 * the second point in which a line through A meets a circle through A is not A. It may well be a
 * point that has nothing to do with the construction, by a theorem. */
static int settle(const board *b, int k, vec *P, double size, unsigned *other) {
  const clause *c = &b->p.cl[k];
  const int first = c->pt[0];
  locus l[4];
  vec place[4];
  const int n = solve(b, k, P, 1, l, place);
  if (n == -1) {
    const int share = l[0].k != CIRCLE && unit(&c->calls[0], &l[0]) == 1;
    P[first] = at_place(&c->calls[0], &l[0], l[0].k == CIRCLE ? 2 : share ? 0.4 : 0.4 * size);
  }
  double most = -1;
  int best = 0;
  for (int i = 0; i < n; i++) {
    double room = INFINITY;
    int old = 0;
    for (int j = 0; j < first; j++) {
      room = fmin(room, dist(place[i], P[j]));
      old = old || (dist(place[i], P[j]) < 1e-7 * size && speaks_of(c, j));
    }
    if (!old) room += size;
    if (room > most) most = room, best = i;
  }
  if (n == 2) best ^= *other & 1, *other >>= 1;
  if (n > 0) P[first] = place[best];
  return n != -3 && n != 0;
}

/* How clause k finds its points again, learned from where they are. The bits of `other` say for
 * points without a place whether they take the second choice where there are two. */
static int learn(board *b, int k, vec *P, unsigned *other) {
  const clause *c = &b->p.cl[k];
  const int first = c->pt[0];
  const double size = sketch_size(P, b->p.npt);
  locus l[4];
  vec place[4];
  int known = 1;
  for (int i = 0; i < c->npt; i++) known = known && exists(P[c->pt[i]]);
  if (!known && !settle(b, k, P, size, other)) return 0;
  const vec was = P[first];
  for (int i = 0; i < c->npt; i++) b->now.at[c->pt[i]] = P[c->pt[i]];
  if (c->ncall == 1 && !*definitions[c->calls[0].def].facts) {
    b->how[k] = FREE;
    return 1;
  }
  const int n = c->npt > 1 ? -2 : solve(b, k, P, 1, l, place);
  P[first] = was;
  if (n == -3 || n == 0) return 0;
  if (n == -2) {
    b->which[k] = (uint8_t)direct(b, k, P, 0.02 * size);
    b->how[k] = b->which[k] ? DIRECT : SHAPE;
  } else if (n == -1) {
    b->how[k] = ALONG;
    b->now.along[first] = place_of(&c->calls[0], &l[0], was);
  } else {
    const int i = nearest(place, n, was);
    b->how[k] = PLACE, b->which[k] = (uint8_t)i;
    for (int j = 0; j < first; j++) {
      const int here = dist(place[i], P[j]) < 1e-7 * size;
      if (!here && !(n > 1 && dist(place[1 - i], P[j]) < 1e-7 * size)) continue;
      if (n > 1) b->how[k] = here ? TOGETHER : APART, b->which[k] = (uint8_t)j;
      break;
    }
  }
  draw(b, k, P);
  return exists(P[first]);
}

/* Learns the whole figure from its picture. Returns 0 if it cannot be drawn, 1 if it can, and 2 if
 * the goal holds, too. */
static int learn_all(board *b, const vec *picture, unsigned other) {
  vec P[MAXP];
  memcpy(P, picture, sizeof P);
  for (int k = 0; k < b->p.nclause; k++)
    if (!learn(b, k, P, &other)) return 0;
  return b->p.has_goal && fact_holds(&b->p.goal, P, 1e-7) ? 2 : 1;
}

board *board_open(const char *text, const double *xy, char *err, size_t nerr) {
  porism_ready();
  board *b = calloc(1, sizeof *b);
  vec P[MAXP] = {{0, 0}};
  uint64_t rng = 1;
  int ok = problem_parse(&b->p, "figure", text, err, nerr), known = 0;
  for (int i = 0; i < b->p.npt && ok && xy; i++) {
    P[i] = (vec){xy[2 * i], xy[2 * i + 1]};
    known = known || exists(P[i]);
  }
  if (ok && !known) {
    ok = sketch_problem(&b->p, P, &rng, 5000, 20);
    const int asks = b->p.has_goal;
    b->p.has_goal = 0;
    if (!ok) ok = sketch_problem(&b->p, P, &rng, 5000, 20) || sketch_loose(&b->p, P, &rng, 5000, 20);
    b->p.has_goal = asks;
    if (!ok) strncpy(err, "the figure cannot be drawn", nerr);
  }
  if (ok) {
    int unknown = 0;
    for (int i = 0; i < b->p.npt; i++) unknown += !exists(P[i]);
    const unsigned ways = unknown && b->p.has_goal ? 1u << (unknown < 6 ? unknown : 6) : 1;
    int drawn = learn_all(b, P, 0);
    for (unsigned way = 1; way < ways && drawn < 2; way++) drawn = learn_all(b, P, way);
    if (ways > 1 && drawn < 2) drawn = learn_all(b, P, 0);
    ok = drawn > 0;
    if (!ok) strncpy(err, "the figure cannot be drawn there", nerr);
  }
  if (ok) return b;
  board_close(b);
  return NULL;
}

void board_close(board *b) { free(b); }

/* ---------- moving ---------- */

int board_freedom(const board *b, int point) {
  const int how = b->how[b->p.owner[point]];
  return how == FREE || how == SHAPE ? 2 : how == ALONG;
}

/* The other points of a shape give way in small steps: in one long step a square could shrink to a
 * point. A shape of its own then moves as a whole, until the hand has the point where it wants it. */
static void put_shape(board *b, int k, int point, vec to) {
  const clause *c = &b->p.cl[k];
  const int own = c->ncall == 1 && c->calls[0].narg == c->npt;
  vec *at = b->now.at, P[MAXP], shape[8];
  for (int step = 0; step < 50; step++) {
    for (int i = 0; i < c->npt; i++) shape[i] = at[c->pt[i]];
    const vec way = sub(to, at[point]);
    const double most = 0.1 * sketch_size(shape, c->npt);
    const int last = norm(way) <= most;
    at[point] = last ? to : add(at[point], mul(way, most / norm(way)));
    const vec want = at[point];
    board_draw(b, P);
    for (int i = 0; i < c->npt; i++) {
      if (!exists(P[point])) at[c->pt[i]] = shape[i];
      else if (own) at[c->pt[i]] = add(at[c->pt[i]], sub(want, P[point]));
    }
    if (last || !exists(P[point])) return;
  }
}

void board_put(board *b, int point, vec to) {
  const int k = b->p.owner[point];
  const clause *c = &b->p.cl[k];
  if (b->how[k] == ALONG) {
    vec P[MAXP], place[4];
    locus l[4];
    board_draw(b, P);
    if (solve(b, k, P, 1, l, place) == -1) b->now.along[point] = place_of(&c->calls[0], &l[0], to);
  } else if (b->how[k] == FREE) {
    b->now.at[point] = to;
  } else if (b->how[k] == SHAPE) {
    put_shape(b, k, point, to);
  }
}

void board_place(board *b, const vec *at) {
  vec P[MAXP], place[4];
  locus l[4];
  for (int k = 0; k < b->p.nclause; k++) {
    const clause *c = &b->p.cl[k];
    for (int i = 0; i < c->npt; i++)
      if (exists(at[c->pt[i]])) b->now.at[c->pt[i]] = at[c->pt[i]];
    if (b->how[k] == ALONG && exists(at[c->pt[0]]) && solve(b, k, P, 1, l, place) == -1)
      b->now.along[c->pt[0]] = place_of(&c->calls[0], &l[0], at[c->pt[0]]);
    draw(b, k, P);
  }
}

int board_complete(const char *text, vec *at) {
  char err[256];
  board *b = board_open(text, (const double *)at, err, sizeof err);
  if (!b) return 0;
  int n = b->p.npt;
  board_draw(b, at);
  for (int i = 0; i < b->p.npt; i++)
    if (!exists(at[i])) n = 0;
  board_close(b);
  return n;
}

/* One number that a hand can change, in units of length. */
typedef struct {
  int point, axis; /* axis 2: along the curve */
  double unit;
} knob;

static void turn(board *b, const knob *q, double by) {
  if (q->axis == 2) b->now.along[q->point] += by * q->unit;
  else if (q->axis) b->now.at[q->point].y += by;
  else b->now.at[q->point].x += by;
}

static int knobs(board *b, int before, vec *P, knob *q) {
  int n = 0;
  for (int i = 0; i < before; i++) {
    const int k = b->p.owner[i], how = b->how[k];
    if (how == FREE || how == SHAPE) q[n++] = (knob){i, 0, 1}, q[n++] = (knob){i, 1, 1};
    if (how != ALONG) continue;
    locus l[4];
    vec place[4], Q[MAXP];
    memcpy(Q, P, sizeof Q);
    if (solve(b, k, Q, 1, l, place) != -1) continue;
    const call *c = &b->p.cl[k].calls[0];
    q[n++] = (knob){i, 2, l[0].k == CIRCLE ? 1 / l[0].r : 1 / (norm(l[0].u) * unit(c, &l[0]))};
  }
  return n;
}

int board_pull(board *b, int point, vec to) {
  if (board_freedom(b, point)) {
    board_put(b, point, to);
    return 1;
  }
  const pose kept = b->now;
  vec P[MAXP], Q[MAXP];
  board_draw(b, P);
  if (!exists(P[point])) return 0;
  const double size = sketch_size(P, b->p.npt), h = 1e-6 * size;
  double off = dist(to, P[point]);
  for (int round = 0; round < 12 && off > 1e-7 * size; round++) {
    knob q[2 * MAXP];
    vec J[2 * MAXP], r = sub(to, P[point]);
    const int n = knobs(b, point, P, q);
    double xx = 1e-6, xy = 0, yy = 1e-6; /* J Jt, kept regular */
    const pose before = b->now;
    for (int i = 0; i < n; i++) {
      turn(b, &q[i], h);
      board_draw(b, Q);
      b->now = before;
      J[i] = exists(Q[point]) ? mul(sub(Q[point], P[point]), 1 / h) : (vec){0, 0};
      xx += J[i].x * J[i].x, xy += J[i].x * J[i].y, yy += J[i].y * J[i].y;
    }
    if (norm(r) > 0.1 * size) r = mul(r, 0.1 * size / norm(r));
    const double det = xx * yy - xy * xy;
    const vec y = {(yy * r.x - xy * r.y) / det, (xx * r.y - xy * r.x) / det};
    double longest = 0, step = 1;
    for (int i = 0; i < n; i++) longest = fmax(longest, fabs(dot(J[i], y)));
    if (longest > 0.2 * size) step = 0.2 * size / longest;
    int better = 0;
    for (int half = 0; half < 6 && !better; half++, step /= 2) {
      for (int i = 0; i < n; i++) turn(b, &q[i], step * dot(J[i], y));
      board_draw(b, Q);
      better = exists(Q[point]) && dist(to, Q[point]) < off;
      if (!better) b->now = before;
    }
    if (!better) break;
    memcpy(P, Q, sizeof P);
    off = dist(to, P[point]);
  }
  for (int i = 0; i < b->p.npt; i++)
    if (!exists(P[i])) off = INFINITY;
  if (isfinite(off)) return 1;
  b->now = kept;
  return 0;
}
