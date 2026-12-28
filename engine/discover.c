/* What is always true about a figure?
 *
 * Pictures propose: the figure is moved a little, twice, and what holds on both pictures is taken
 * to hold in general. The closure decides which of these facts follow, and after how many rounds
 * of theorems.
 *
 * What is left is to say it well, because a hundred true facts are usually a few theorems and
 * their shadows. So facts are collected in their largest form (all points on a circle, all equal
 * lengths), sorted by how interesting they are likely to be, and left out if they are a corollary
 * of what has been said before.
 *
 * Points whose name starts with an underscore are hidden: they only mark the direction of a line
 * that was drawn through one point, and no fact is about them.
 */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "porism.h"

enum {
  MOVES = 2, /* pictures */
  SETS = 6,  /* point sets in one finding */
  GOALS = 24,
  EXTRA = 3, /* points without a name that a finding is about */
  ROUNDS = 60,
  CIRCLES = 128,
  NPAIR = MAXP * (MAXP - 1) / 2
};

#define TOL 1e-9 /* how far from true a fact may be on a picture of size 1 */
#define VAR(i, j) pair_var[i][j]
#define DEG (180 / 3.14159265358979323846)

typedef enum {
  K_SAME,    /* two names for one point */
  K_LINE,    /* points on a line */
  K_CIRCLE,  /* points on a circle */
  K_MEET,    /* lines and circles through a point that has no name */
  K_TANGENT, /* a line that touches a circle */
  K_TOUCH,   /* two circles that touch */
  K_EQUILATERAL,
  K_SQUARE,
  K_RECTANGLE,
  K_RHOMBUS,
  K_PARALLELOGRAM,
  K_MIDPOINT,
  K_BISECTOR,
  K_ISOGONAL, /* two lines that are mirror images in the bisector of an angle */
  K_PERPENDICULAR,
  K_PARALLEL,
  K_EQUAL, /* equal lengths */
  K_ANGLE, /* an angle that is always the same */
  K_RATIO, /* lengths in a ratio of small numbers */
  K_SIMILAR,
  K_CORNERS, /* equal angles */
  NKIND
} kind_id;

static const struct {
  const char *name;
  int most;  /* how many to mention */
  int minor; /* a list of them is seldom what one wants to read */
} kinds[NKIND] = {
    [K_SAME] = {"same", 8, 0},
    [K_LINE] = {"line", 12, 0},
    [K_CIRCLE] = {"circle", 12, 0},
    [K_MEET] = {"meet", 8, 0},
    [K_TANGENT] = {"tangent", 6, 0},
    [K_TOUCH] = {"touch", 6, 0},
    [K_EQUILATERAL] = {"equilateral", 6, 0},
    [K_SQUARE] = {"square", 6, 0},
    [K_RECTANGLE] = {"rectangle", 4, 0},
    [K_RHOMBUS] = {"rhombus", 4, 0},
    [K_PARALLELOGRAM] = {"parallelogram", 3, 0},
    [K_MIDPOINT] = {"midpoint", 6, 0},
    [K_BISECTOR] = {"bisector", 6, 0},
    [K_ISOGONAL] = {"isogonal", 4, 0},
    [K_PERPENDICULAR] = {"perpendicular", 6, 0},
    [K_PARALLEL] = {"parallel", 5, 0},
    [K_EQUAL] = {"equal", 6, 0},
    [K_ANGLE] = {"angle", 5, 1},
    [K_RATIO] = {"ratio", 5, 1},
    [K_SIMILAR] = {"similar", 6, 1},
    [K_CORNERS] = {"corners", 6, 1},
};

/* What a problem-setter asks for. The score of a fact is linear in these features: its kind, then
 * how it was found, how much of the figure it needs and how much of it is drawn. */
enum {
  F_OPEN = NKIND, /* true on the pictures, but no theorem gives it: it needs an idea */
  F_LEVEL1,
  F_LEVEL2,
  F_LEVEL3,
  F_DEEP,   /* four rounds of theorems or more */
  F_RIGID,  /* a property of one shape, such as the diagonals of a square */
  F_MORE,   /* points on the line or circle beyond the first three or four */
  F_LAST,   /* it is about what was constructed last */
  F_LAST2,  /* or about what came before that */
  F_LATE,   /* how late its points were constructed, 0 to 1 */
  F_SIGHT,  /* how much of it is drawn, 0 to 1 */
  F_JOINED, /* two segments with an end in common, or on one line */
  F_SIZE,   /* number of points / 4 */
  F_BASE,   /* the part of its points that the figure starts from */
  NFEATURE
};

/* Written by scripts/fit_interest.py: the probability that a true fact is the question that comes
 * with a figure goes with the exponential of its score. No problem ever asks whether two points are
 * the same, or whether curves touch or meet in a point without a name; those weights are a guess. */
static const double weight[NFEATURE] = {
    [K_SAME] = 8.80,
    [K_LINE] = 7.54,
    [K_CIRCLE] = 6.34,
    [K_MEET] = 8.00,
    [K_TANGENT] = 7.53,
    [K_TOUCH] = 8.64,
    [K_EQUILATERAL] = 8.75,
    [K_SQUARE] = 8.78,
    [K_RECTANGLE] = 7.75,
    [K_RHOMBUS] = 7.56,
    [K_PARALLELOGRAM] = 5.96,
    [K_MIDPOINT] = 6.88,
    [K_BISECTOR] = 5.80,
    [K_ISOGONAL] = 4.79,
    [K_PERPENDICULAR] = 6.53,
    [K_PARALLEL] = 6.12,
    [K_EQUAL] = 6.02,
    [K_ANGLE] = 5.29,
    [K_RATIO] = 3.79,
    [K_SIMILAR] = 3.23,
    [K_CORNERS] = 2.70,
    [F_OPEN] = 3.03,
    [F_LEVEL1] = -0.74,
    [F_LEVEL2] = 0.53,
    [F_LEVEL3] = 1.20,
    [F_DEEP] = 2.23,
    [F_RIGID] = -3.21,
    [F_MORE] = 0.04,
    [F_LAST] = 1.91,
    [F_LAST2] = 0.51,
    [F_LATE] = 1.10,
    [F_SIGHT] = 1.58,
    [F_JOINED] = 1.12,
    [F_SIZE] = -0.02,
    [F_BASE] = -0.03,
};

typedef enum { A_LINE, A_CIRCLE, A_ROUND } curve_id; /* through points, or around the first */

typedef struct {
  uint8_t n, p[MAXP], curve;
} set;

typedef struct {
  uint8_t kind, nset, ngoal, nextra;
  int8_t centre, touch;   /* of a circle, where a line or circle touches it; or -1 */
  int16_t num[2];         /* ratio, or degrees */
  set s[SETS];            /* the points of a line or circle; the pairs of equal lengths; ... */
  fact goal[GOALS];       /* what has to be proved */
  char extra[EXTRA][160]; /* constructions of points that the goals need */
  vec spot[EXTRA];        /* and where they are on the first picture */
  int level;              /* 0: given; n: after n rounds of theorems; -1: never */
  int minor;              /* say it only if one round of theorems does not give it away */
  double sight;           /* how much of it is drawn: 0 to 1 */
  int joined;             /* two segments that have an end in common, or lie on one line */
  double x[NFEATURE], score;
} finding;

typedef struct {
  finding *v;
  int n, cap;
} findings;

typedef struct {
  uint64_t on;
  int centre; /* a point of the figure, or -1 */
  int drawn;
  vec c[MOVES];
  double r[MOVES];
} ring;

/* The figure as the eye sees it: its lines, their directions, its circles, what is drawn. */
typedef struct {
  const problem *p;
  int n;
  uint64_t hidden;
  vec at[MOVES][MAXP];
  double unit; /* the size of the figure */
  double dir[MOVES][MAXV], len[MOVES][MAXV];
  uint8_t drawn[MAXP][MAXP];
  int nline, nway;
  uint64_t line[NPAIR];  /* all points on it */
  uint8_t end[NPAIR][2]; /* two of them, far apart */
  uint8_t seen[NPAIR];   /* whether it is drawn */
  int16_t way[NPAIR];    /* class of parallel lines */
  int16_t first[NPAIR];  /* a line of each class, by direction */
  int16_t line_of[MAXP][MAXP];
  int nring;
  ring rings[CIRCLES];
} view;

/* What does not have to be said any more. */
typedef struct {
  figure *literal;         /* what the constructions say in so many words, circles and angles aside */
  figure *told;            /* that, and what has been said */
  figure *given;           /* everything given or said, and what follows by adding angles */
  figure *near;            /* that, and one round of theorems */
  uint64_t round[CIRCLES]; /* circles that are given or have been said */
  int nround;
  vec spot[CIRCLES]; /* points without a name about which something has been said */
  int nspot;
} ledger;

static double gap180(double x) { return fabs(remainder(x, 180)); }
static int bit(uint64_t m, int i) { return (int)(m >> i & 1); }
static int count(uint64_t m) { return __builtin_popcountll(m); }
static double distance(vec a, vec b) { return hypot(a.x - b.x, a.y - b.y); }
static double area2(vec a, vec b, vec c) { return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); }
static int list_of(uint64_t m, uint8_t *out) {
  int n = 0;
  for (; m; m &= m - 1) out[n++] = (uint8_t)__builtin_ctzll(m);
  return n;
}

/* ---------- the view ---------- */

static int flat(const view *w, int i, int j, int k) {
  for (int d = 0; d < MOVES; d++) {
    const vec *q = w->at[d];
    const double longest = fmax(distance(q[i], q[j]), fmax(distance(q[j], q[k]), distance(q[k], q[i])));
    if (fabs(area2(q[i], q[j], q[k])) > TOL * w->unit * longest) return 0;
  }
  return 1;
}

static int circumcircle(const view *w, int i, int j, int k, ring *o) {
  for (int d = 0; d < MOVES; d++) {
    const vec a = w->at[d][i], b = w->at[d][j], c = w->at[d][k];
    const double s = 2 * area2(a, b, c);
    const double bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y;
    const double bb = bx * bx + by * by, cc = cx * cx + cy * cy;
    if (fabs(s) < 1e-5 * (bb + cc)) return 0;
    const double x = (cy * bb - by * cc) / s, y = (bx * cc - cx * bb) / s;
    o->c[d] = (vec){a.x + x, a.y + y};
    o->r[d] = hypot(x, y);
    if (o->r[d] > 1e3 * w->unit) return 0;
  }
  return 1;
}

static int on_ring(const view *w, const ring *o, int i) {
  for (int d = 0; d < MOVES; d++)
    if (fabs(distance(w->at[d][i], o->c[d]) - o->r[d]) > 4 * TOL * (w->unit + o->r[d])) return 0;
  return 1;
}

static int is_centre(const view *w, const ring *o, int i) {
  for (int d = 0; d < MOVES; d++)
    if (distance(w->at[d][i], o->c[d]) > 4 * TOL * (w->unit + o->r[d])) return 0;
  return !bit(w->hidden, i);
}

/* A circle that is drawn: through a, b, c, or around `centre` through a. */
static void draw_ring(view *w, int centre, int a, int b, int c) {
  ring o = {.centre = centre, .drawn = 1};
  if (centre >= 0)
    for (int d = 0; d < MOVES; d++) o.c[d] = w->at[d][centre], o.r[d] = distance(o.c[d], w->at[d][a]);
  else if (!circumcircle(w, a, b, c, &o))
    return;
  for (int i = 0; i < w->n; i++) {
    if (o.centre < 0 && is_centre(w, &o, i)) o.centre = i;
    if (!bit(w->hidden, i) && on_ring(w, &o, i)) o.on |= 1ull << i;
  }
  for (int i = 0; i < w->nring; i++)
    if (w->rings[i].on == o.on && (count(o.on) > 2 || w->rings[i].centre == o.centre)) {
      w->rings[i].drawn = 1;
      return;
    }
  if (w->nring < CIRCLES) w->rings[w->nring++] = o;
}

static void draw_side(view *w, int a, int b) {
  if (a != b) w->drawn[a][b] = w->drawn[b][a] = 1;
}

/* What a figure shows are the lines and circles that its constructions name. */
static void draw_named(view *w, int circles) {
  static const struct {
    const char *name;
    int centre, a, b, c;
  } round_[] = {
      {"on_circle", 1, 2, 0, 0},  {"circle", 0, 1, 0, 0},    {"circumcenter", 0, 1, 0, 0},
      {"incenter2", 3, 0, 0, 0},  {"excenter2", 3, 0, 0, 0}, {"tangent", 3, 4, 0, 0},
      {"on_circum", -1, 1, 2, 3},
  };
  for (int k = 0; k < w->p->nclause; k++) {
    const clause *c = &w->p->cl[k];
    for (int j = 0; j < c->ncall; j++) {
      const call *q = &c->calls[j];
      if (circles) {
        for (size_t i = 0; i < sizeof round_ / sizeof *round_; i++)
          if (!strcmp(definitions[q->def].name, round_[i].name))
            draw_ring(w, round_[i].centre < 0 ? -1 : q->arg[round_[i].centre], q->arg[round_[i].a],
                      q->arg[round_[i].b], q->arg[round_[i].c]);
        continue;
      }
      if (q->narg == c->npt && q->narg > 1) /* the sides of a polygon that starts the figure */
        for (int a = 0; a < q->narg; a++) draw_side(w, q->arg[a], q->arg[(a + 1) % q->narg]);
    }
    fact h[16];
    const int n = circles ? 0 : clause_facts(w->p, k, h, 16);
    for (int i = 0; i < n; i++) {
      const uint8_t *q = h[i].p;
      if (h[i].pred == P_COLL)
        for (int a = 0; a + 1 < h[i].n; a++) draw_side(w, q[a], q[a + 1]);
      if (h[i].pred == P_PARA || h[i].pred == P_PERP || h[i].pred == P_EQANGLE)
        for (int a = 0; a + 1 < h[i].n; a += 2) draw_side(w, q[a], q[a + 1]);
    }
  }
}

/* "a b, c d e, o (f)": a segment, the circle through three points, the circle around o through f. */
static void draw_given(view *w, const char *text, int circles) {
  while (*text) {
    int q[3], n = 0, centre = 0;
    for (; *text && *text != ','; text += strspn(text, " )")) {
      char word[NAMELEN] = "";
      centre |= *text == '(';
      text += strspn(text, " (");
      const size_t len = strcspn(text, " (),");
      if (!len) break;
      if (len < NAMELEN) memcpy(word, text, len);
      text += len;
      const int i = problem_find(w->p, word);
      if (n < 3 && i >= 0) q[n++] = i;
    }
    if (!circles && n == 2 && !centre) draw_side(w, q[0], q[1]);
    if (circles && n == 2 && centre) draw_ring(w, q[0], q[1], 0, 0);
    if (circles && n == 3) draw_ring(w, -1, q[0], q[1], q[2]);
    text += strcspn(text, ",");
    text += strspn(text, ", ");
  }
}

static double way_of(const view *w, int d, int l) { return w->dir[d][VAR(w->end[l][0], w->end[l][1])]; }

static int same_way(const view *w, int i, int j, double turn) {
  for (int d = 0; d < MOVES; d++)
    if (gap180(way_of(w, d, j) - way_of(w, d, i) - turn) > 60 * TOL) return 0;
  return 1;
}

static void find_line_through(view *w, int i, int j) {
  uint64_t on = 1ull << i | 1ull << j;
  for (int k = 0; k < w->n; k++)
    if (k != i && k != j && flat(w, i, j, k)) on |= 1ull << k;
  const int l = w->nline++;
  double far = 0;
  uint8_t q[MAXP];
  const int m = list_of(on, q);
  w->line[l] = on;
  for (int b = 1; b < m; b++)
    for (int a = 0; a < b; a++) {
      double shortest = 1e300; /* directions should be sharp on all pictures */
      for (int d = 0; d < MOVES; d++) shortest = fmin(shortest, w->len[d][VAR(q[a], q[b])]);
      if (shortest < 1e-6 * w->unit) continue;
      w->line_of[q[a]][q[b]] = w->line_of[q[b]][q[a]] = (int16_t)l;
      w->seen[l] |= w->drawn[q[a]][q[b]];
      if (shortest > far) far = shortest, w->end[l][0] = q[a], w->end[l][1] = q[b];
    }
}

/* Lines by direction, so that parallels are neighbours. */
static void find_ways(view *w) {
  int order[NPAIR];
  for (int i = 0; i < w->nline; i++) {
    int j = i;
    for (; j > 0 && way_of(w, 0, order[j - 1]) > way_of(w, 0, i); j--) order[j] = order[j - 1];
    order[j] = i;
    w->way[i] = -1;
  }
  for (int i = 0; i < w->nline; i++) {
    if (w->way[order[i]] >= 0) continue;
    for (int j = i; j < w->nline && way_of(w, 0, order[j]) - way_of(w, 0, order[i]) < 1e-6; j++)
      if (w->way[order[j]] < 0 && same_way(w, order[i], order[j], 0)) w->way[order[j]] = (int16_t)w->nway;
    w->first[w->nway++] = (int16_t)order[i];
  }
}

static void find_rings(view *w) {
  const int n = w->n;
  uint8_t *done = calloc((size_t)(n * n * n), 1), q[MAXP];
  for (int i = 0; i < n; i++)
    for (int j = i + 1; j < n; j++)
      for (int k = j + 1; k < n && w->nring < CIRCLES; k++) {
        if (done[(i * n + j) * n + k] || (1ull << i | 1ull << j | 1ull << k) & w->hidden) continue;
        ring o = {.on = 1ull << i | 1ull << j | 1ull << k, .centre = -1};
        if (!circumcircle(w, i, j, k, &o)) continue;
        for (int x = 0; x < n; x++) {
          if (!bit(w->hidden, x) && on_ring(w, &o, x)) o.on |= 1ull << x;
          if (o.centre < 0 && is_centre(w, &o, x)) o.centre = x;
        }
        const int m = list_of(o.on, q);
        if (m < 4) continue;
        for (int a = 0; a < m; a++)
          for (int b = a + 1; b < m; b++)
            for (int c = b + 1; c < m; c++) done[(q[a] * n + q[b]) * n + q[c]] = 1;
        w->rings[w->nring++] = o;
      }
  free(done);
}

static int view_init(view *w, const problem *p, const char *drawn) {
  w->p = p;
  w->n = p->npt;
  w->unit = 1e300;
  for (int i = 0; i < p->npt; i++)
    if (p->pt[i][0] == '_') w->hidden |= 1ull << i;
  for (int d = 0; d < MOVES; d++) {
    double size = 0;
    for (int j = 0; j < w->n; j++)
      for (int i = 0; i < j; i++) {
        const vec a = w->at[d][i], b = w->at[d][j];
        const double l = distance(a, b), way = atan2(b.y - a.y, b.x - a.x) * DEG;
        if (!isfinite(l) || l > 1e5) return 0;
        size = fmax(size, l);
        w->len[d][VAR(i, j)] = l;
        w->dir[d][VAR(i, j)] = way < 0 ? way + 180 : way >= 180 ? way - 180 : way;
      }
    w->unit = fmin(w->unit, size);
  }
  if (drawn)
    draw_given(w, drawn, 0);
  else
    draw_named(w, 0);
  memset(w->line_of, 0xff, sizeof w->line_of);
  for (int i = 0; i < w->n; i++)
    for (int j = i + 1; j < w->n; j++) {
      double shortest = 1e300;
      for (int d = 0; d < MOVES; d++) shortest = fmin(shortest, w->len[d][VAR(i, j)]);
      if (w->line_of[i][j] < 0 && shortest > 1e-6 * w->unit) find_line_through(w, i, j);
    }
  find_ways(w);
  return 1;
}

/* ---------- findings ---------- */

static finding *put(findings *l, kind_id kind) {
  if (l->n == l->cap) l->v = realloc(l->v, (size_t)(l->cap = 2 * l->cap + 32) * sizeof *l->v);
  finding *g = &l->v[l->n++];
  memset(g, 0, sizeof *g);
  g->kind = (uint8_t)kind;
  g->centre = g->touch = -1;
  g->level = -1;
  g->sight = 1;
  g->minor = kinds[kind].minor;
  return g;
}

static void put_goal(finding *g, int pred, int n, const uint8_t *p) {
  if (g->ngoal == GOALS) return;
  fact *f = &g->goal[g->ngoal++];
  f->pred = (uint8_t)pred;
  f->n = (uint8_t)n;
  memcpy(f->p, p, (size_t)n);
}
#define U(i) ((uint8_t)(i))
#define LIST_(...) \
  (int)sizeof((const uint8_t[]){__VA_ARGS__}), (const uint8_t[]) { __VA_ARGS__ }
#define GOAL(g, pred, ...) put_goal(g, pred, LIST_(__VA_ARGS__))
#define KNOWN(f, pred, ...) known(f, pred, LIST_(__VA_ARGS__))

static int known(const figure *f, int pred, int n, const uint8_t *p) {
  fact g = {.pred = U(pred), .n = U(n)};
  memcpy(g.p, p, (size_t)n);
  return figure_knows(f, &g);
}

static set *put_points(finding *g, int n, const uint8_t *p) {
  set *s = &g->s[g->nset++];
  s->n = U(n);
  memcpy(s->p, p, (size_t)n);
  return s;
}
static void put_pair(finding *g, int a, int b) {
  if (g->nset < SETS) put_points(g, 2, (const uint8_t[]){U(a < b ? a : b), U(a < b ? b : a)});
}

/* 1 if the segment is drawn, a little less if it lies on a drawn line, half if it is not visible */
static double sight(const view *w, int a, int b) {
  return w->drawn[a][b] ? 1 : w->line_of[a][b] >= 0 && w->seen[w->line_of[a][b]] ? 0.92 : 0.5;
}

/* The two points that name a line best: drawn, visible, early in the alphabet. */
static double name_line(const view *w, int l, int must, int *pa, int *pb) {
  double best = -9, seen = 0;
  uint8_t q[MAXP];
  const int m = list_of(w->line[l], q);
  for (int j = 1; j < m; j++)
    for (int i = 0; i < j; i++) {
      const int a = q[i], b = q[j];
      if ((must >= 0 && a != must && b != must) || w->line_of[a][b] != l) continue;
      const double s = sight(w, a, b);
      const double v = s - 1e-3 * (a + b) / w->n - 2 * (bit(w->hidden, a) || bit(w->hidden, b));
      if (v > best) best = v, seen = s, *pa = a, *pb = b;
    }
  return seen;
}

/* A name that no point has yet. */
static void fresh_name(const problem *p, int k, char *out) {
  for (int i = 1;; i++) {
    snprintf(out, NAMELEN, "z%d", i);
    if (problem_find(p, out) < 0 && !k--) return;
  }
}

/* One more point, which has no name in the figure; returns its index. */
static int put_extra(const view *w, finding *g, vec at, const char *how, int a, int b, int c, int d) {
  char name[NAMELEN];
  fresh_name(w->p, g->nextra, name);
  const char *q[4];
  const int i[4] = {a, b, c, d};
  char other[4][NAMELEN];
  for (int k = 0; k < 4; k++) {
    q[k] = i[k] < 0 ? "" : i[k] < w->n ? w->p->pt[i[k]] : other[k];
    if (i[k] >= w->n) fresh_name(w->p, i[k] - w->n, other[k]);
  }
  snprintf(g->extra[g->nextra], sizeof g->extra[0], "%s = %s %s %s %s %s %s", name, how, name, q[0], q[1],
           q[2], q[3]);
  for (char *s = g->extra[g->nextra] + strlen(g->extra[g->nextra]); s[-1] == ' ';) *--s = 0;
  g->spot[g->nextra] = at;
  return w->n + g->nextra++;
}

/* ---------- two names for one point ---------- */

static void find_same(view *w, const ledger *k, findings *out) {
  for (int q = 1; q < w->n; q++)
    for (int p = 0; p < q && !bit(w->hidden, q); p++) {
      if (bit(w->hidden, p)) continue;
      int same = 1;
      for (int d = 0; d < MOVES && same; d++) same = w->len[d][VAR(p, q)] < 4 * TOL * w->unit;
      if (!same) continue;
      /* two lines through both: one that is given, if there is one, and a visible one */
      int a = -1, b = -1;
      double best = -1;
      for (int i = 0; i < w->n; i++)
        if (w->line_of[i][p] >= 0 && a < 0 && KNOWN(k->literal, P_PARA, U(i), U(p), U(i), U(q))) a = i;
      for (int i = 0; i < w->n; i++) {
        if (w->line_of[i][p] < 0 || i == a || (a >= 0 && w->line_of[i][p] == w->line_of[a][p])) continue;
        const double v = sight(w, i, q) + 0.5 * sight(w, i, p);
        if (v > best) best = v, b = i;
      }
      finding *g = put(out, K_SAME);
      put_points(g, LIST_(U(p), U(q)));
      for (int i = 0; i < w->n && a < 0; i++)
        if (i != b && b >= 0 && w->line_of[i][p] >= 0 && w->line_of[i][p] != w->line_of[b][p]) a = i;
      if (a >= 0 && !KNOWN(k->literal, P_PARA, U(a), U(p), U(a), U(q)))
        GOAL(g, P_PARA, U(a), U(p), U(a), U(q));
      if (b >= 0) GOAL(g, P_PARA, U(b), U(p), U(b), U(q));
      w->hidden |= 1ull << q; /* all other facts are about p */
    }
}

/* ---------- points on lines and circles ---------- */

static void find_lines(const view *w, const ledger *k, findings *out) {
  for (int l = 0; l < w->nline; l++) {
    uint8_t q[MAXP];
    const int m = list_of(w->line[l] & ~w->hidden, q);
    if (m < 3) continue;
    int a = 0, b = 1, most = -1; /* the pair that most points are given to be in line with */
    for (int i = 0; i < m; i++)
      for (int j = i + 1; j < m; j++) {
        int c = 0;
        for (int x = 0; x < m; x++) c += x != i && x != j && KNOWN(k->literal, P_COLL, q[i], q[j], q[x]);
        if (c > most) most = c, a = i, b = j;
      }
    finding *g = put(out, K_LINE);
    put_points(g, m, q);
    for (int x = 0; x < m; x++)
      if (x != a && x != b && !KNOWN(k->literal, P_COLL, q[a], q[b], q[x])) GOAL(g, P_COLL, q[a], q[b], q[x]);
  }
}

/* Whether the points are on one circle that is given or has been said. */
static int covered(const ledger *k, uint64_t m) {
  for (int i = 0; i < k->nround; i++)
    if (!(m & ~k->round[i])) return 1;
  return 0;
}

static void find_circles(const view *w, const ledger *k, findings *out) {
  for (int l = 0; l < w->nring; l++) {
    uint8_t q[MAXP];
    const int m = list_of(w->rings[l].on, q), c = w->rings[l].centre;
    if (m < 4) continue;
    finding *g = put(out, K_CIRCLE);
    put_points(g, m, q);
    g->centre = (int8_t)c;
    if (covered(k, w->rings[l].on)) continue;
    if (c >= 0) { /* points at the distance that defines the circle */
      int a = -1, most = 0;
      for (int i = 0; i < m; i++) {
        int s = 0;
        for (int x = 0; x < m; x++) s += x != i && KNOWN(k->literal, P_CONG, U(c), q[i], U(c), q[x]);
        if (s > most) most = s, a = i;
      }
      for (int x = 0; x < m && most > 1; x++)
        if (x != a && !KNOWN(k->literal, P_CONG, U(c), q[a], U(c), q[x]))
          GOAL(g, P_CONG, U(c), q[a], U(c), q[x]);
      if (most > 1) continue;
    }
    uint64_t base = 7; /* three points of the largest part that is given to be on a circle */
    int most = -1;
    for (int i = 0; i < m; i++)
      for (int j = i + 1; j < m; j++)
        for (int x = j + 1; x < m; x++) {
          const uint64_t t = 1ull << q[i] | 1ull << q[j] | 1ull << q[x];
          int s = 0;
          for (int e = 0; e < m; e++) s += !bit(t, q[e]) && covered(k, t | 1ull << q[e]);
          if (s > most) most = s, base = t;
        }
    uint8_t t[MAXP];
    list_of(base, t);
    for (int e = 0; e < m; e++)
      if (!bit(base, q[e]) && !covered(k, base | 1ull << q[e])) GOAL(g, P_CYCLIC, t[0], t[1], t[2], q[e]);
  }
}

/* ---------- lines and circles that meet or touch where no point is ---------- */

typedef struct {
  int ring, l; /* a circle, or a line */
} curve;

static vec nearest(vec p, vec a, vec b) {
  const double ux = b.x - a.x, uy = b.y - a.y,
               t = ((p.x - a.x) * ux + (p.y - a.y) * uy) / (ux * ux + uy * uy);
  return (vec){a.x + t * ux, a.y + t * uy};
}

/* Where two curves cross, first or second time; 0 if they do not. */
static int crossing(const view *w, int d, curve a, curve b, int second, vec *x) {
  if (a.ring && !b.ring) return crossing(w, d, b, a, second, x);
  const ring *o = &w->rings[b.l];
  if (!a.ring) {
    const vec p = w->at[d][w->end[a.l][0]], q = w->at[d][w->end[a.l][1]];
    if (!b.ring) {
      const vec r = w->at[d][w->end[b.l][0]], s = w->at[d][w->end[b.l][1]];
      const double m = (q.x - p.x) * (s.y - r.y) - (q.y - p.y) * (s.x - r.x);
      const double t = ((r.x - p.x) * (s.y - r.y) - (r.y - p.y) * (s.x - r.x)) / m;
      *x = (vec){p.x + t * (q.x - p.x), p.y + t * (q.y - p.y)};
      return !second && fabs(t) < 1e4;
    }
    const vec f = nearest(o->c[d], p, q);
    const double h2 = o->r[d] * o->r[d] - distance(f, o->c[d]) * distance(f, o->c[d]);
    if (h2 < 1e-6 * o->r[d] * o->r[d]) return 0;
    const double h = (second ? -1 : 1) * sqrt(h2) / distance(p, q);
    *x = (vec){f.x + h * (q.x - p.x), f.y + h * (q.y - p.y)};
    return 1;
  }
  const ring *e = &w->rings[a.l];
  const double r = e->r[d], s = o->r[d], g = distance(e->c[d], o->c[d]);
  if (g < 1e-6 * (r + s)) return 0;
  const double t = (g * g + r * r - s * s) / (2 * g), h2 = r * r - t * t;
  if (h2 < 1e-6 * r * r) return 0;
  const double h = (second ? -1 : 1) * sqrt(h2), ux = (o->c[d].x - e->c[d].x) / g,
               uy = (o->c[d].y - e->c[d].y) / g;
  *x = (vec){e->c[d].x + t * ux - h * uy, e->c[d].y + t * uy + h * ux};
  return 1;
}

static int passes(const view *w, curve a, const vec *x) {
  for (int d = 0; d < MOVES; d++) {
    if (a.ring) {
      const ring *o = &w->rings[a.l];
      if (fabs(distance(x[d], o->c[d]) - o->r[d]) > 100 * TOL * (w->unit + o->r[d])) return 0;
    } else {
      const vec p = w->at[d][w->end[a.l][0]], q = w->at[d][w->end[a.l][1]];
      if (fabs(area2(p, q, x[d])) > 100 * TOL * (w->unit + distance(p, x[d])) * distance(p, q)) return 0;
    }
  }
  return 1;
}

/* A curve as a set of points: two of a line, three or more of a circle, or the centre and one. */
static void put_curve(const view *w, finding *g, curve a) {
  if (g->nset == SETS) return;
  int x = 0, y = 0;
  uint8_t q[MAXP];
  if (!a.ring) {
    name_line(w, a.l, -1, &x, &y);
    put_pair(g, x, y);
    return;
  }
  const ring *o = &w->rings[a.l];
  const int m = list_of(o->on, q);
  if (m > 2)
    put_points(g, m, q)->curve = A_CIRCLE;
  else
    put_points(g, LIST_(U(o->centre), q[0]))->curve = A_ROUND;
}

/* "z is on this curve", as a construction and as a fact */
static void say_curve(const problem *p, const set *s, const char *z, char *out, size_t cap) {
  static const char *const how[] = {[A_LINE] = "on_line", [A_CIRCLE] = "on_circum", [A_ROUND] = "on_circle"};
  snprintf(out, cap, "%s %s %s %s%s%s", how[s->curve], z, p->pt[s->p[0]], p->pt[s->p[1]],
           s->curve == A_CIRCLE ? " " : "", s->curve == A_CIRCLE ? p->pt[s->p[2]] : "");
}
static void goal_curve(finding *g, const set *s, int z) {
  if (s->curve == A_LINE)
    GOAL(g, P_COLL, U(z), s->p[0], s->p[1]);
  else if (s->curve == A_CIRCLE)
    GOAL(g, P_CYCLIC, s->p[0], s->p[1], s->p[2], U(z));
  else
    GOAL(g, P_CONG, s->p[0], U(z), s->p[0], s->p[1]);
}

static void find_meetings(const view *w, findings *out) {
  enum { CURVES = 64, MOST = 12 };
  curve c[CURVES];
  vec old[MOST];
  int n = 0, found = 0;
  for (int i = 0; i < w->nring && n < CURVES / 2; i++)
    if (w->rings[i].drawn) c[n++] = (curve){1, i};
  for (int i = 0; i < w->nline && n < CURVES; i++)
    if (w->seen[i]) c[n++] = (curve){0, i};
  for (int i = 0; i < n; i++)
    for (int j = i + 1; j < n; j++)
      for (int second = 0; second < 2 && found < MOST; second++) {
        vec x[MOVES];
        int ok = c[i].ring || c[j].ring || w->way[c[i].l] != w->way[c[j].l];
        for (int d = 0; d < MOVES && ok; d++)
          ok = crossing(w, d, c[i], c[j], second, &x[d]) && distance(x[d], w->at[d][0]) < 20 * w->unit;
        for (int k = 0; k < found && ok; k++) ok = distance(old[k], x[0]) > 1e-6 * w->unit;
        for (int k = 0; k < w->n && ok; k++) ok = distance(w->at[0][k], x[0]) > 1e-6 * w->unit;
        if (!ok) continue;
        int through[CURVES], m = 0;
        for (int k = 0; k < n; k++)
          if (passes(w, c[k], x)) through[m++] = k;
        if (m < 3) continue;
        old[found++] = x[0];
        finding *g = put(out, K_MEET);
        for (int ring = 0; ring < 2; ring++) /* lines first: they cross only once */
          for (int k = 0; k < m; k++)
            if (c[through[k]].ring == ring) put_curve(w, g, c[through[k]]);
        char how[2][64], name[NAMELEN];
        fresh_name(w->p, 0, name);
        for (int k = 0; k < 2; k++) say_curve(w->p, &g->s[k], name, how[k], sizeof how[k]);
        snprintf(g->extra[0], sizeof g->extra[0], "%s = %s, %s", name, how[0], how[1]);
        g->spot[g->nextra++] = x[0];
        for (int k = 2; k < g->nset; k++) goal_curve(g, &g->s[k], w->n);
      }
}

/* the centre of a circle, with a name of its own if the figure has none */
static int centre_of(const view *w, finding *g, const ring *o) {
  uint8_t q[MAXP];
  list_of(o->on, q);
  return o->centre >= 0 ? o->centre : put_extra(w, g, o->c[0], "circle", q[0], q[1], q[2], -1);
}

static void find_tangents(const view *w, findings *out) {
  for (int i = 0; i < w->nring; i++) {
    const ring *o = &w->rings[i];
    if (!o->on || (!o->drawn && count(o->on) < 5)) continue;
    for (int l = 0; l < w->nline; l++) {
      int touches = w->seen[l], a = 0, b = 0;
      for (int d = 0; d < MOVES && touches; d++) {
        const vec p = w->at[d][w->end[l][0]], q = w->at[d][w->end[l][1]];
        touches =
            fabs(fabs(area2(p, q, o->c[d])) / distance(p, q) - o->r[d]) < 100 * TOL * (w->unit + o->r[d]);
      }
      if (!touches) continue;
      const uint64_t both = w->line[l] & o->on;
      const int t = both ? __builtin_ctzll(both) : -1;
      finding *g = put(out, K_TANGENT);
      name_line(w, l, t, &a, &b);
      put_pair(g, a, b);
      put_curve(w, g, (curve){1, i});
      g->centre = (int8_t)o->centre;
      g->touch = (int8_t)t;
      const int c = centre_of(w, g, o);
      if (t >= 0) {
        GOAL(g, P_PERP, U(c), U(t), U(a), U(b));
      } else {
        const int f = put_extra(w, g, nearest(o->c[0], w->at[0][a], w->at[0][b]), "foot", c, a, b, -1);
        GOAL(g, P_CONG, U(c), U(f), U(c), U(__builtin_ctzll(o->on)));
      }
    }
  }
}

static void find_touching(const view *w, findings *out) {
  for (int i = 0; i < w->nring; i++)
    for (int j = i + 1; j < w->nring; j++) {
      const ring *o = &w->rings[i], *e = &w->rings[j];
      if (!o->on || !e->on || (!o->drawn && count(o->on) < 5) || (!e->drawn && count(e->on) < 5) ||
          (!o->drawn && !e->drawn))
        continue;
      int touches = 1;
      for (int d = 0; d < MOVES && touches; d++) {
        const double g = distance(o->c[d], e->c[d]), r = o->r[d], s = e->r[d];
        touches = g > 1e-6 * w->unit &&
                  fmin(fabs(g - r - s), fabs(g - fabs(r - s))) < 100 * TOL * (w->unit + r + s);
      }
      if (!touches) continue;
      const uint64_t both = o->on & e->on;
      const int t = both ? __builtin_ctzll(both) : -1;
      finding *g = put(out, K_TOUCH);
      put_curve(w, g, (curve){1, i});
      put_curve(w, g, (curve){1, j});
      g->touch = (int8_t)t;
      const int a = centre_of(w, g, o), b = centre_of(w, g, e);
      if (t >= 0) {
        GOAL(g, P_COLL, U(a), U(b), U(t));
        continue;
      }
      /* the point of the first circle on the line of centres, towards or away from the second */
      const vec p = o->c[0], q = e->c[0];
      const double d = distance(p, q),
                   k = (fabs(d - o->r[0] - e->r[0]) < fabs(d - fabs(o->r[0] - e->r[0])) || o->r[0] > e->r[0]
                            ? 1
                            : -1) *
                       o->r[0] / d;
      char na[NAMELEN], nb[NAMELEN], nz[NAMELEN];
      if (a < w->n)
        strcpy(na, w->p->pt[a]);
      else
        fresh_name(w->p, a - w->n, na);
      if (b < w->n)
        strcpy(nb, w->p->pt[b]);
      else
        fresh_name(w->p, b - w->n, nb);
      fresh_name(w->p, g->nextra, nz);
      const int x = __builtin_ctzll(o->on), y = __builtin_ctzll(e->on), z = w->n + g->nextra;
      snprintf(g->extra[g->nextra], sizeof g->extra[0], "%s = on_line %s %s %s, on_circle %s %s %s", nz, nz,
               na, nb, nz, na, w->p->pt[x]);
      g->spot[g->nextra++] = (vec){p.x + k * (q.x - p.x), p.y + k * (q.y - p.y)};
      GOAL(g, P_CONG, U(b), U(z), U(b), U(y));
    }
}

/* ---------- directions ---------- */

/* Lines of one direction, one for each group that is given to be parallel; the best first. */
static int groups(const view *w, const ledger *k, int way, int *line, double *worth, int max) {
  int n = 0, a = 0, b = 0;
  for (int l = 0; l < w->nline; l++) {
    if (w->way[l] != way) continue;
    const double v = name_line(w, l, -1, &a, &b);
    int g = 0;
    while (g < n &&
           !KNOWN(k->literal, P_PARA, w->end[line[g]][0], w->end[line[g]][1], w->end[l][0], w->end[l][1]))
      g++;
    if (g == max || (g < n && worth[g] >= v)) continue;
    if (g == n) n++;
    line[g] = l;
    worth[g] = v;
  }
  for (int i = 1; i < n; i++)
    for (int j = i; j > 0 && worth[j] > worth[j - 1]; j--) {
      const int t = line[j];
      const double v = worth[j];
      line[j] = line[j - 1], worth[j] = worth[j - 1];
      line[j - 1] = t, worth[j - 1] = v;
    }
  return n;
}

static void find_parallels(const view *w, const ledger *k, findings *out) {
  enum { MOST = 16 };
  for (int way = 0; way < w->nway; way++) {
    int line[MOST], a = 0, b = 0, c = 0, d = 0;
    double worth[MOST];
    const int n = groups(w, k, way, line, worth, MOST);
    if (n < 2) continue;
    finding *g = put(out, K_PARALLEL);
    name_line(w, line[0], -1, &a, &b);
    put_pair(g, a, b);
    for (int i = 1; i < n && i < 4; i++) {
      if (i > 1 && worth[i] < 0.6 && worth[1] > 0.6) break;
      name_line(w, line[i], -1, &c, &d);
      put_pair(g, c, d);
      GOAL(g, P_PARA, U(a), U(b), U(c), U(d));
    }
    g->sight = (worth[0] + worth[1]) / 2;
  }
}

static void find_perpendiculars(const view *w, const ledger *k, findings *out) {
  int from = 0; /* classes are in order of direction, so the partner moves along */
  for (int x = 0; x < w->nway; x++) {
    const double want = way_of(w, 0, w->first[x]) + 90;
    if (want > 180) break;
    while (from < w->nway && way_of(w, 0, w->first[from]) < want - 1e-6) from++;
    for (int y = from; y < w->nway && way_of(w, 0, w->first[y]) < want + 1e-6; y++) {
      if (!same_way(w, w->first[x], w->first[y], 90)) continue;
      double best = -1; /* two visible lines that cross at a point of the figure say it best */
      int s[4] = {0};
      for (int i = 0; i < w->nline; i++)
        for (int j = 0; j < w->nline && w->way[i] == x; j++) {
          if (w->way[j] != y) continue;
          const uint64_t both = w->line[i] & w->line[j] & ~w->hidden;
          const int at = both ? __builtin_ctzll(both) : -1;
          int a = 0, b = 0, c = 0, d = 0;
          double v = (name_line(w, i, at, &a, &b) + name_line(w, j, at, &c, &d)) / 2 + (at >= 0 ? 0.12 : 0);
          if (KNOWN(k->literal, P_PERP, U(a), U(b), U(c), U(d))) v = 9; /* nothing new */
          if (v > best) best = v, s[0] = a, s[1] = b, s[2] = c, s[3] = d;
        }
      if (best > 8) continue;
      finding *g = put(out, K_PERPENDICULAR);
      put_pair(g, s[0], s[1]);
      put_pair(g, s[2], s[3]);
      GOAL(g, P_PERP, U(s[0]), U(s[1]), U(s[2]), U(s[3]));
      g->sight = fmin(best, 1);
    }
  }
}

/* an angle at p from a to b, as the eye measures it: 0 to 180 degrees */
static double opening(const view *w, int d, int p, int a, int b) {
  const vec o = w->at[d][p], u = w->at[d][a], v = w->at[d][b];
  const double x = (u.x - o.x) * (v.x - o.x) + (u.y - o.y) * (v.y - o.y);
  return atan2(fabs(area2(o, u, v)), x) * DEG;
}

/* the points that a line shows on either side of p, the best of each side */
static int arms(const view *w, int l, int p, int *arm) {
  double best[2] = {-1, -1};
  int side[2] = {-1, -1}, n = 0;
  uint8_t q[MAXP];
  const int m = list_of(w->line[l] & ~w->hidden & ~(1ull << p), q);
  const vec o = w->at[0][p], s = w->at[0][w->end[l][0]], e = w->at[0][w->end[l][1]];
  for (int i = 0; i < m; i++) {
    const vec x = w->at[0][q[i]];
    const int k = (x.x - o.x) * (e.x - s.x) + (x.y - o.y) * (e.y - s.y) > 0;
    const double v = sight(w, p, q[i]) - 1e-3 * q[i] / w->n;
    if (v > best[k]) best[k] = v, side[k] = q[i];
  }
  if (side[0] >= 0) arm[n++] = side[0];
  if (side[1] >= 0) arm[n++] = side[1];
  return n;
}

/* the lines through p that a second point marks */
static int spokes(const view *w, int p, int seen, int *l) {
  int n = 0;
  for (int i = 0; i < w->nline; i++)
    if (bit(w->line[i], p) && (w->seen[i] || !seen) && w->line[i] & ~w->hidden & ~(1ull << p)) l[n++] = i;
  return n;
}

static void find_bisectors(const view *w, findings *out) {
  for (int p = 0; p < w->n; p++) {
    int at[MAXP];
    const int n = bit(w->hidden, p) ? 0 : spokes(w, p, 0, at);
    for (int m = 0; m < n; m++)
      for (int i = 0; i < n; i++)
        for (int j = i + 1; j < n; j++) {
          if (i == m || j == m || w->seen[at[i]] + w->seen[at[j]] + w->seen[at[m]] < 2) continue;
          int equal = 1;
          for (int d = 0; d < MOVES && equal; d++)
            equal = gap180(2 * way_of(w, d, at[m]) - way_of(w, d, at[i]) - way_of(w, d, at[j])) < 120 * TOL;
          if (!equal) continue;
          int a[2], x[2], b[2], pick[3] = {-1, -1, -1};
          double best = -1;
          const int na = arms(w, at[i], p, a), nx = arms(w, at[m], p, x), nb = arms(w, at[j], p, b);
          for (int k = 0; k < na * nx * nb; k++) {
            const int s = a[k % na], y = x[k / na % nx], t = b[k / na / nx];
            if (fabs(opening(w, 0, p, s, y) + opening(w, 0, p, y, t) - opening(w, 0, p, s, t)) > 1e-3)
              continue;
            const double v = sight(w, p, s) + sight(w, p, t) + sight(w, p, y);
            if (v > best) best = v, pick[0] = s, pick[1] = y, pick[2] = t;
          }
          if (pick[0] < 0) continue;
          finding *g = put(out, K_BISECTOR); /* the vertex, the bisector, the sides */
          put_points(g, LIST_(U(p), U(pick[1]), U(pick[0]), U(pick[2])));
          GOAL(g, P_EQANGLE, U(p), U(pick[0]), U(p), U(pick[1]), U(p), U(pick[1]), U(p), U(pick[2]));
          g->sight = best / 3;
        }
  }
}

/* Two pairs of lines through p with the same bisectors: equal angles at p. */
static void find_isogonals(const view *w, findings *out) {
  for (int p = 0; p < w->n; p++) {
    int at[MAXP], x[4], y[4];
    const int n = bit(w->hidden, p) ? 0 : spokes(w, p, 0, at);
    for (int i = 0; i < n; i++)
      for (int j = i + 1; j < n; j++)
        for (int k = i + 1; k < n; k++)
          for (int l = k + 1; l < n; l++) {
            if (k == j || l == j) continue;
            const int q[4] = {i, j, k, l};
            int equal = 1, hidden = 0;
            for (int d = 0; d < MOVES && equal; d++)
              equal = gap180(way_of(w, d, at[i]) + way_of(w, d, at[j]) - way_of(w, d, at[k]) -
                             way_of(w, d, at[l])) < 120 * TOL;
            if (!equal) continue;
            double v[4];
            for (int e = 0; e < 4; e++) {
              v[e] = name_line(w, at[q[e]], p, &x[e], &y[e]);
              if (x[e] == p) x[e] = y[e];
              hidden |= bit(w->hidden, x[e]);
            }
            const double one = v[0] + v[1],
                         two = v[2] + v[3]; /* one of the pairs has to be an angle that one sees */
            if (hidden || fmax(one, two) < 1.8) continue;
            const int s = one >= two ? 0 : 2, t = 2 - s;
            finding *g = put(out, K_ISOGONAL); /* the vertex, the sides, the two lines */
            put_points(g, LIST_(U(p), U(x[s]), U(x[s + 1]), U(x[t]), U(x[t + 1])));
            GOAL(g, P_EQANGLE, U(p), U(x[s]), U(p), U(x[t]), U(p), U(x[t + 1]), U(p), U(x[s + 1]));
            g->sight = (one + two) / 4;
          }
  }
}

/* An angle of a whole number of degrees on every picture. */
static void find_constants(const view *w, findings *out) {
  for (int p = 0; p < w->n; p++) {
    int at[MAXP];
    const int n = bit(w->hidden, p) ? 0 : spokes(w, p, 0, at);
    for (int i = 0; i < n; i++)
      for (int j = i + 1; j < n; j++) {
        const double turn = remainder(way_of(w, 0, at[j]) - way_of(w, 0, at[i]), 180);
        const int k = (int)lround(turn);
        if (k % 90 == 0 || fabs(turn - k) > 1e-6 || !same_way(w, at[i], at[j], k)) continue;
        int a = 0, b = 0, c = 0, d = 0;
        const double v = name_line(w, at[i], p, &a, &b) + name_line(w, at[j], p, &c, &d);
        const int x = a == p ? b : a, y = c == p ? d : c;
        if (bit(w->hidden, x) || bit(w->hidden, y)) continue;
        finding *g = put(out, K_ANGLE);
        put_points(g, LIST_(U(x), U(p), U(y)));
        g->num[0] = (int16_t)lround(opening(w, 0, p, x, y));
        GOAL(g, P_ACONST, U(x), U(p), U(y));
        g->goal[0].num[0] = (int16_t)((k + 180) % 180);
        g->sight = v / 2;
      }
  }
}

/* ---------- lengths ---------- */

typedef struct {
  int n;
  int first[NPAIR + 1]; /* where each class starts in `pair`; pairs of one class are equally long */
  uint8_t pair[NPAIR][2];
  int16_t of[MAXV]; /* class of a pair */
} lengths;

static int same_length(const view *w, int v, int u, double k) {
  for (int d = 0; d < MOVES; d++)
    if (fabs(w->len[d][v] - k * w->len[d][u]) > TOL * (w->unit + w->len[d][v])) return 0;
  return 1;
}

static void length_classes(const view *w, lengths *c) {
  uint8_t q[NPAIR][2];
  int n = 0, m = 0;
  c->n = 0;
  memset(c->of, 0xff, sizeof c->of);
  for (int j = 1; j < w->n; j++)
    for (int i = 0; i < j; i++)
      if (!((1ull << i | 1ull << j) & w->hidden) && w->line_of[i][j] >= 0) q[n][0] = U(i), q[n++][1] = U(j);
  for (int i = 0; i < n; i++) {
    if (c->of[VAR(q[i][0], q[i][1])] >= 0) continue;
    c->first[c->n] = m;
    for (int j = i; j < n; j++) {
      const int v = VAR(q[j][0], q[j][1]);
      if (c->of[v] >= 0 || !same_length(w, v, VAR(q[i][0], q[i][1]), 1)) continue;
      c->of[v] = (int16_t)c->n;
      memcpy(c->pair[m++], q[j], 2);
    }
    c->n++;
  }
  c->first[c->n] = m;
}

static void find_equal(const view *w, const ledger *k, const lengths *c, findings *out) {
  enum { MOST = 16 };
  for (int x = 0; x < c->n; x++) {
    int rep[MOST], n = 0; /* one segment for each group that is given to be equal */
    double worth[MOST];
    for (int i = c->first[x]; i < c->first[x + 1]; i++) {
      const uint8_t *q = c->pair[i];
      const double v = sight(w, q[0], q[1]) - 1e-3 * (q[0] + q[1]) / w->n;
      int g = 0;
      while (g < n && !KNOWN(k->literal, P_CONG, c->pair[rep[g]][0], c->pair[rep[g]][1], q[0], q[1])) g++;
      if (g == MOST || (g < n && worth[g] >= v)) continue;
      if (g == n) n++;
      rep[g] = i;
      worth[g] = v;
    }
    if (n < 2) continue;
    for (int i = 1; i < n; i++)
      for (int j = i; j > 0 && worth[j] > worth[j - 1]; j--) {
        const int t = rep[j];
        const double v = worth[j];
        rep[j] = rep[j - 1], worth[j] = worth[j - 1];
        rep[j - 1] = t, worth[j - 1] = v;
      }
    const uint8_t *a = c->pair[rep[0]], *e = c->pair[rep[1]];
    const int joined = a[0] == e[0] || a[0] == e[1] || a[1] == e[0] || a[1] == e[1];
    if (n == 2 && joined && w->line_of[a[0]][a[1]] == w->line_of[e[0]][e[1]]) continue; /* a midpoint */
    finding *g = put(out, K_EQUAL);
    g->joined = joined;
    put_pair(g, a[0], a[1]);
    for (int i = 1; i < n && i < SETS; i++) {
      if (i > 1 && worth[i] < 0.6 && worth[1] > 0.6) break;
      const uint8_t *b = c->pair[rep[i]];
      put_pair(g, b[0], b[1]);
      GOAL(g, P_CONG, a[0], a[1], b[0], b[1]);
    }
    g->sight = (worth[0] + worth[1]) / 2;
  }
}

/* Lengths as 2 : 1, 3 : 1, 3 : 2, 4 : 1, 4 : 3. */
static void find_ratios(const view *w, const lengths *c, findings *out) {
  static const int8_t ratio[][2] = {{2, 1}, {3, 1}, {3, 2}, {4, 1}, {4, 3}};
  int best[NPAIR];
  double worth[NPAIR];
  for (int k = 0; k < c->n; k++) {
    worth[k] = -1;
    for (int i = c->first[k]; i < c->first[k + 1]; i++) {
      const double v = sight(w, c->pair[i][0], c->pair[i][1]);
      if (v > worth[k]) worth[k] = v, best[k] = i;
    }
  }
  for (int x = 0; x < c->n; x++)
    for (int y = 0; y < c->n; y++)
      for (int r = 0; r < 5; r++) {
        const uint8_t *a = c->pair[best[x]], *b = c->pair[best[y]];
        if (x == y || !same_length(w, VAR(a[0], a[1]), VAR(b[0], b[1]), (double)ratio[r][0] / ratio[r][1]))
          continue;
        finding *g = put(out, K_RATIO);
        put_pair(g, a[0], a[1]);
        put_pair(g, b[0], b[1]);
        g->num[0] = ratio[r][0], g->num[1] = ratio[r][1];
        GOAL(g, P_RCONST, a[0], a[1], b[0], b[1]);
        g->goal[0].num[0] = g->num[0], g->goal[0].num[1] = g->num[1];
        g->sight = (worth[x] + worth[y]) / 2 - (r ? 0.3 : 0);         /* halves are what one looks for */
        g->joined = w->line_of[a[0]][a[1]] == w->line_of[b[0]][b[1]]; /* parts of a segment */
        if (g->joined) g->minor = 0;
      }
}

static void find_midpoints(const view *w, const lengths *c, findings *out) {
  for (int l = 0; l < w->nline; l++) {
    uint8_t q[MAXP];
    const int n = list_of(w->line[l] & ~w->hidden, q);
    for (int m = 0; m < n; m++)
      for (int a = 0; a < n; a++)
        for (int b = a + 1; b < n; b++) {
          if (m == a || m == b || c->of[VAR(q[m], q[a])] != c->of[VAR(q[m], q[b])]) continue;
          if (w->line_of[q[a]][q[b]] != l || w->line_of[q[m]][q[a]] != l) continue;
          finding *g = put(out, K_MIDPOINT);
          put_points(g, LIST_(q[m], q[a], q[b]));
          GOAL(g, P_MIDP, q[m], q[a], q[b]);
          g->sight = sight(w, q[a], q[b]);
        }
  }
}

/* ---------- shapes ---------- */

static void find_shapes(const view *w, const lengths *c, findings *out) {
  const int n = w->n;
  for (int a = 0; a < n; a++)
    for (int b = a + 1; b < n; b++)
      for (int d = b + 1; d < n; d++) {
        if ((1ull << a | 1ull << b | 1ull << d) & w->hidden || c->of[VAR(a, b)] < 0) continue;
        if (c->of[VAR(a, b)] != c->of[VAR(b, d)] || c->of[VAR(a, b)] != c->of[VAR(a, d)]) continue;
        finding *g = put(out, K_EQUILATERAL);
        put_points(g, LIST_(U(a), U(b), U(d)));
        GOAL(g, P_CONG, U(a), U(b), U(b), U(d));
        GOAL(g, P_CONG, U(b), U(d), U(d), U(a));
      }
  /* a is the first corner, b and d its neighbours, e the corner across */
  for (int a = 0; a < n; a++)
    for (int b = a + 1; b < n; b++)
      for (int d = b + 1; d < n; d++) {
        const int s = w->line_of[a][b], t = w->line_of[a][d];
        if ((1ull << a | 1ull << b | 1ull << d) & w->hidden || s < 0 || t < 0 || s == t) continue;
        for (int e = a + 1; e < n; e++) {
          if (e == b || e == d || bit(w->hidden, e) || w->line_of[e][d] < 0 || w->line_of[e][b] < 0) continue;
          if (w->way[s] != w->way[w->line_of[e][d]] || w->way[t] != w->way[w->line_of[b][e]]) continue;
          const int right = same_way(w, s, t, 90), equal = c->of[VAR(a, b)] == c->of[VAR(a, d)];
          finding *g = put(out, right && equal ? K_SQUARE
                                : right        ? K_RECTANGLE
                                : equal        ? K_RHOMBUS
                                               : K_PARALLELOGRAM);
          put_points(g, LIST_(U(a), U(b), U(e), U(d)));
          GOAL(g, P_PARA, U(a), U(b), U(d), U(e));
          GOAL(g, P_PARA, U(a), U(d), U(b), U(e));
          if (right) GOAL(g, P_PERP, U(a), U(b), U(a), U(d));
          if (equal) GOAL(g, P_CONG, U(a), U(b), U(a), U(d));
          g->sight = (sight(w, a, b) + sight(w, b, e) + sight(w, e, d) + sight(w, d, a)) / 4;
        }
      }
}

typedef struct {
  double small, middle;
  uint8_t p[3]; /* by size of the angle */
} trio;

static int by_shape(const void *a, const void *b) {
  const trio *x = a, *y = b;
  if (x->small != y->small) return x->small < y->small ? -1 : 1;
  return memcmp(x->p, y->p, 3);
}

static double sides(const view *w, const uint8_t *q) {
  return sight(w, q[0], q[1]) + sight(w, q[1], q[2]) + sight(w, q[2], q[0]);
}

static void find_similar(const view *w, findings *out) {
  enum { MOST = 400 };
  trio *t = malloc((size_t)(w->n * w->n * w->n / 6 + 1) * sizeof *t);
  int n = 0, found = 0;
  for (int a = 0; a < w->n; a++)
    for (int b = a + 1; b < w->n; b++)
      for (int c = b + 1; c < w->n; c++) {
        if ((1ull << a | 1ull << b | 1ull << c) & w->hidden) continue;
        if (w->line_of[a][b] < 0 || w->line_of[b][c] < 0 || w->line_of[a][c] < 0 ||
            w->line_of[a][b] == w->line_of[a][c])
          continue;
        trio x = {0, 0, {U(a), U(b), U(c)}};
        if (sides(w, x.p) < 2) continue; /* sides that nobody sees */
        double s[3] = {opening(w, 0, a, b, c), opening(w, 0, b, c, a), opening(w, 0, c, a, b)};
        for (int i = 1; i < 3; i++)
          for (int j = i; j > 0 && s[j] < s[j - 1]; j--) {
            const double u = s[j];
            const uint8_t v = x.p[j];
            s[j] = s[j - 1], x.p[j] = x.p[j - 1];
            s[j - 1] = u, x.p[j - 1] = v;
          }
        x.small = s[0], x.middle = s[1];
        t[n++] = x;
      }
  qsort(t, (size_t)n, sizeof *t, by_shape);
  for (int i = 0; i < n; i++)
    for (int j = i + 1; j < n && t[j].small - t[i].small < 1e-6 && found < MOST; j++) {
      const uint8_t *p = t[i].p, *q = t[j].p;
      const double v = sides(w, p) + sides(w, q);
      if (fabs(t[j].middle - t[i].middle) > 1e-6 || v < 4.5) continue;
      const fact h = {.pred = P_SIMTRI, .n = 6, .p = {p[0], p[1], p[2], q[0], q[1], q[2]}};
      int same = 1;
      for (int d = 0; d < MOVES && same; d++) same = fact_holds(&h, w->at[d], 10 * TOL);
      if (!same) continue;
      found++;
      finding *g = put(out, K_SIMILAR);
      put_points(g, 3, p);
      put_points(g, 3, q);
      put_goal(g, P_SIMTRI, 6, h.p);
      g->sight = v / 6;
    }
  free(t);
}

typedef struct {
  double turn; /* from the first side to the second, 0 to 180 */
  uint8_t p, a, b;
} corner;

static int by_turn(const void *a, const void *b) {
  const corner *x = a, *y = b;
  if (x->turn != y->turn) return x->turn < y->turn ? -1 : 1;
  return x->p != y->p ? x->p - y->p : x->a != y->a ? x->a - y->a : x->b - y->b;
}

/* Equal angles between visible sides. */
static void find_corners(const view *w, findings *out) {
  enum { MOST = 300 };
  corner *c = NULL;
  int n = 0, cap = 0, found = 0;
  for (int p = 0; p < w->n; p++) {
    int at[MAXP];
    const int m = bit(w->hidden, p) ? 0 : spokes(w, p, 1, at);
    for (int i = 0; i < m; i++)
      for (int j = 0; j < m; j++) {
        if (i == j) continue;
        int a[2], b[2];
        const int na = arms(w, at[i], p, a), nb = arms(w, at[j], p, b);
        for (int k = 0; k < na * nb; k++) { /* counterclockwise, less than half a turn */
          const int x = a[k % na], y = b[k / na];
          if (area2(w->at[0][p], w->at[0][x], w->at[0][y]) <= 0) continue;
          if (n == cap) c = realloc(c, (size_t)(cap = 2 * cap + 256) * sizeof *c);
          c[n++] = (corner){opening(w, 0, p, x, y), U(p), U(x), U(y)};
        }
      }
  }
  if (n) qsort(c, (size_t)n, sizeof *c, by_turn);
  for (int i = 0; i < n; i++)
    for (int j = i + 1; j < n && c[j].turn - c[i].turn < 1e-6 && found < MOST; j++) {
      const corner x = c[i], y = c[j];
      int same = x.p != y.p && fabs(x.turn - 90) > 1e-6;
      for (int d = 1; d < MOVES && same; d++)
        same = fabs(opening(w, d, x.p, x.a, x.b) - opening(w, d, y.p, y.a, y.b)) < 1e-6;
      if (!same) continue;
      found++;
      finding *g = put(out, K_CORNERS);
      put_points(g, LIST_(x.a, x.p, x.b));
      put_points(g, LIST_(y.a, y.p, y.b));
      GOAL(g, P_EQANGLE, x.p, x.a, x.p, x.b, y.p, y.a, y.p, y.b);
      g->sight = (sight(w, x.p, x.a) + sight(w, x.p, x.b) + sight(w, y.p, y.a) + sight(w, y.p, y.b)) / 4;
    }
  free(c);
}

/* ---------- what has been said ---------- */

/* All angles over the chords of a circle. */
static void teach_round(figure *f, uint64_t on) {
  uint8_t q[MAXP];
  const int n = list_of(on, q);
  for (int j = 3; j < n; j++)
    for (int i = 2; i < j; i++) {
      const fact h = {.pred = P_CYCLIC, .n = 4, .p = {q[0], q[1], q[i], q[j]}};
      figure_given(f, &h);
    }
}

/* Two circles with three common points are one. */
static void add_round(ledger *k, uint64_t on) {
  for (int i = 0; i < k->nround; i++)
    if (count(k->round[i] & on) > 2) {
      if (!(on & ~k->round[i])) return;
      on |= k->round[i];
      k->round[i] = k->round[--k->nround];
      i = -1;
    }
  if (k->nround < CIRCLES) k->round[k->nround++] = on;
}

static void ledger_init(ledger *k, const problem *p, const vec *at, int use) {
  memset(k, 0, sizeof *k);
  k->given = figure_new(p->npt, use, 2);
  figure_load(k->given, p, at);
  k->literal = figure_new(p->npt, use, 3);
  figure_place(k->literal, at, p->npt);
  for (int c = 0; c < p->nclause; c++) {
    fact h[16];
    const int n = clause_facts(p, c, h, 16);
    for (int i = 0; i < n; i++) {
      uint64_t on = 0;
      for (int a = 0; a < h[i].n; a++) on |= 1ull << h[i].p[a];
      if (h[i].pred == P_CYCLIC)
        add_round(k, on);
      else if (h[i].pred != P_EQANGLE && h[i].pred != P_EQRATIO)
        figure_given(k->literal, &h[i]);
    }
  }
  figure_tidy(k->literal);
  for (int o = 0; o < p->npt; o++) /* points at the same distance from o */
    for (int a = 0; a < p->npt; a++) {
      uint64_t on = 1ull << a;
      for (int b = a + 1; b < p->npt && a != o; b++)
        if (b != o && KNOWN(k->literal, P_CONG, U(o), U(a), U(o), U(b))) on |= 1ull << b;
      if (count(on) > 2) add_round(k, on);
    }
  k->told = figure_copy(k->literal, p->npt);
  for (int i = 0; i < k->nround; i++) teach_round(k->given, k->round[i]);
  figure_tidy(k->given);
}

static void ledger_free(ledger *k) {
  figure_free(k->literal);
  figure_free(k->told);
  figure_free(k->given);
  figure_free(k->near);
}

static int all_known(const figure *f, const finding *g) {
  for (int i = 0; i < g->ngoal; i++)
    if (!figure_knows(f, &g->goal[i])) return 0;
  return 1;
}

static uint64_t points_of(const set *s) {
  uint64_t m = 0;
  for (int i = 0; i < s->n; i++) m |= 1ull << s->p[i];
  return m;
}

/* Whether the constructions already say it. */
static int is_given(const ledger *k, const finding *g) {
  if (g->nextra) return 0;
  if (!g->ngoal) return 1;
  if (g->kind == K_CIRCLE) return covered(k, points_of(&g->s[0]));
  const int angles =
      g->kind == K_BISECTOR || g->kind == K_ISOGONAL || g->kind == K_CORNERS || g->kind == K_SIMILAR;
  return all_known(angles ? k->given : k->literal, g);
}

/* 0 if it has been said in other words, 1 if it is a corollary, 2 if it is news. */
static int news(ledger *k, const finding *g) {
  if (g->nextra) {
    for (int i = 0; i < k->nspot; i++)
      if (distance(k->spot[i], g->spot[g->nextra - 1]) < 1e-6) return 0;
    return 2;
  }
  if (g->kind == K_CIRCLE ? covered(k, points_of(&g->s[0])) : all_known(k->told, g)) return 0;
  if (!g->minor && (g->level == 1 || g->kind == K_RATIO)) return 2;
  if (!k->near) {
    k->near = figure_copy(k->given, k->given->n);
    k->near->recording = 1; /* one layer of theorems */
    figure_close(k->near, NULL, 1);
  }
  return all_known(k->near, g) ? 1 : 2;
}

static void say(ledger *k, const finding *g) {
  if (g->nextra) {
    if (k->nspot < CIRCLES) k->spot[k->nspot++] = g->spot[g->nextra - 1];
    return;
  }
  if (g->kind == K_CIRCLE || g->kind == K_SQUARE || g->kind == K_RECTANGLE) {
    const uint64_t on = points_of(&g->s[0]);
    add_round(k, on);
    teach_round(k->given, on);
  }
  for (int i = 0; i < g->ngoal; i++) {
    if (g->goal[i].pred != P_CYCLIC) figure_given(k->told, &g->goal[i]);
    figure_given(k->given, &g->goal[i]);
  }
  figure_tidy(k->told);
  figure_tidy(k->given);
  figure_free(k->near);
  k->near = NULL;
}

/* ---------- how deep ---------- */

/* The figure with the points that a finding is about. */
static problem *with_extra(const problem *p, const finding *g) {
  problem *q = malloc(sizeof *q);
  char err[128];
  *q = *p;
  for (int i = 0; i < g->nextra; i++)
    if (!clause_append(q, g->extra[i], err, sizeof err)) {
      free(q);
      return NULL;
    }
  return q;
}

/* Rounds of theorems until all that can be known is known; sets the levels. While recording, the
 * theorems of a round only see what earlier rounds have found, so a level is a depth. */
static int climb(figure *f, finding **g, int n) {
  int round = 0;
  f->recording = 1;
  for (int left = n; left && round < ROUNDS; round++) {
    left = 0;
    for (int i = 0; i < n; i++) {
      if (g[i]->level >= 0) continue;
      if (all_known(f, g[i]))
        g[i]->level = round ? round : 1;
      else
        left++;
    }
    const long before = f->added;
    if (left) figure_close(f, NULL, 1);
    if (f->added == before) break;
  }
  return round;
}

/* Returns the number of rounds, or -1 if the engine contradicts the picture. */
static int find_levels(const view *w, const ledger *k, findings *l, int use) {
  finding **open = malloc((size_t)(l->n + 1) * sizeof *open);
  int n = 0;
  for (int i = 0; i < l->n; i++) {
    finding *g = &l->v[i];
    g->level = is_given(k, g) ? 0 : -1;
    if (g->level && !g->nextra) open[n++] = g;
  }
  figure *f = figure_copy(k->given, w->n);
  const int rounds = climb(f, open, n);
  int bad = f->bad;
  figure_free(f);
  free(open);
  for (int i = 0; i < l->n; i++) {
    finding *g = &l->v[i];
    problem *p = g->nextra ? with_extra(w->p, g) : NULL;
    if (!p) continue;
    vec at[MAXP];
    memcpy(at, w->at[0], sizeof at);
    memcpy(at + w->n, g->spot, (size_t)g->nextra * sizeof *at);
    f = figure_new(p->npt, use, 1);
    figure_load(f, p, at);
    climb(f, &g, 1);
    bad += f->bad;
    figure_free(f);
    free(p);
  }
  return bad ? -1 : rounds;
}

/* The points that each point depends on, and how freely they move. */
typedef struct {
  uint64_t from[MAXP];
  int own[MAXP];   /* freedom of a point that nothing binds, or of its clause */
  int bound[MAXP]; /* whether its clause states facts */
} roots;

static void find_roots(const view *w, roots *r) {
  for (int k = 0; k < w->p->nclause; k++) {
    const clause *c = &w->p->cl[k];
    fact h[16];
    const int bound = clause_facts(w->p, k, h, 16) > 0;
    uint64_t from = 0, own = 0;
    for (int i = 0; i < c->npt; i++) own |= 1ull << c->pt[i];
    for (int j = 0; j < c->ncall; j++) {
      int number = 0; /* the last argument may be one, instead of a point */
      const int points = definition_params(c->calls[j].def, NULL, &number) - number;
      for (int a = 0; a < points; a++)
        if (!bit(own, c->calls[j].arg[a])) from |= r->from[c->calls[j].arg[a]];
    }
    for (int i = 0; i < c->npt; i++) {
      const int x = c->pt[i];
      r->from[x] = from | (bound ? own : 1ull << x);
      r->bound[x] = bound;
      r->own[x] = bound ? sketch_freedom(w->p, k, w->at[0]) : 2;
    }
  }
}

/* The shapes that the points can take, apart from moving, turning and scaling them all. */
static int freedom(const view *w, const roots *r, uint64_t on) {
  uint64_t all = 0;
  int sum = -4;
  for (int i = 0; i < w->n; i++)
    if (bit(on, i)) all |= r->from[i];
  for (int i = 0; i < w->n; i++)
    if (bit(all, i) && (!r->bound[i] || w->p->cl[w->p->owner[i]].pt[0] == i)) sum += r->own[i];
  return sum;
}

static void find_scores(const view *w, findings *l) {
  roots r;
  find_roots(w, &r);
  const int last = w->p->nclause - 1;
  for (int i = 0; i < l->n; i++) {
    finding *g = &l->v[i];
    uint64_t on = 0;
    uint8_t q[MAXP];
    for (int s = 0; s < g->nset; s++) on |= points_of(&g->s[s]);
    const int n = list_of(on, q);
    double *x = g->x;
    x[g->kind] = 1;
    x[F_OPEN] = g->level < 0;
    x[F_LEVEL1] = g->level == 1;
    x[F_LEVEL2] = g->level == 2;
    x[F_LEVEL3] = g->level == 3;
    x[F_DEEP] = g->level > 3;
    x[F_RIGID] = freedom(w, &r, on) <= 0; /* a property of one shape, such as the diagonals of a square */
    if (g->kind == K_LINE || g->kind == K_CIRCLE)
      x[F_MORE] = fmin(g->s[0].n - (g->kind == K_LINE ? 3 : 4), 3);
    for (int k = 0; k < n; k++) {
      const int c = w->p->owner[q[k]];
      if (c == last) x[F_LAST] = 1;
      if (c == last - 1) x[F_LAST2] = 1;
      if (c == 0) x[F_BASE] += 1.0 / n;
      x[F_LATE] += (q[k] + 1.0) / w->n / n;
    }
    x[F_SIGHT] = g->sight;
    x[F_JOINED] = g->joined;
    x[F_SIZE] = n / 4.0;
    g->score = 0;
    for (int k = 0; k < NFEATURE; k++) g->score += weight[k] * x[k];
  }
}

static int by_interest(const void *a, const void *b) {
  const finding *x = a, *y = b;
  if (x->score != y->score) return x->score > y->score ? -1 : 1;
  if (x->kind != y->kind) return x->kind - y->kind;
  return memcmp(x->s, y->s, sizeof x->s);
}

/* ---------- output ---------- */

static void put_finding(strbuf *b, const problem *p, const finding *g) {
  static const char *const curve_name[] = {"line", "circle", "round"};
  char text[512];
  sb_put(b, "{\"kind\":\"%s\",\"points\":[", kinds[g->kind].name);
  for (int i = 0; i < g->nset; i++) {
    sb_put(b, "%s[", i ? "," : "");
    for (int k = 0; k < g->s[i].n; k++) sb_put(b, "%s\"%s\"", k ? "," : "", p->pt[g->s[i].p[k]]);
    sb_put(b, "]");
  }
  sb_put(b, "]");
  if (g->kind == K_MEET || g->kind == K_TANGENT || g->kind == K_TOUCH) {
    sb_put(b, ",\"curves\":[");
    for (int i = 0; i < g->nset; i++) sb_put(b, "%s\"%s\"", i ? "," : "", curve_name[g->s[i].curve]);
    sb_put(b, "]");
  }
  if (g->centre >= 0) sb_put(b, ",\"centre\":\"%s\"", p->pt[g->centre]);
  if (g->touch >= 0) sb_put(b, ",\"touch\":\"%s\"", p->pt[g->touch]);
  if (g->kind == K_RATIO) sb_put(b, ",\"ratio\":[%d,%d]", g->num[0], g->num[1]);
  if (g->kind == K_ANGLE) sb_put(b, ",\"degrees\":%d", g->num[0]);
  problem *q = g->nextra ? with_extra(p, g) : NULL;
  if (g->nextra) {
    sb_put(b, ",\"with\":[");
    for (int i = 0; i < g->nextra; i++) sb_put(b, "%s\"%s\"", i ? "," : "", g->extra[i]);
    sb_put(b, "]");
  }
  sb_put(b, ",\"goals\":[");
  for (int k = 0; k < g->ngoal; k++) {
    fact_print(q ? q : p, &g->goal[k], text, sizeof text);
    sb_put(b, "%s\"%s\"", k ? "," : "", text);
  }
  sb_put(b, "],\"level\":%d,\"score\":%.3f", g->level, g->score);
  free(q);
}

/* Size one, and directions that keep away from 0 = 180 degrees. */
static void settle(vec *at, int n, uint64_t *rng) {
  double size = 0, best = -1, turn = 0;
  for (int i = 0; i < n; i++)
    for (int j = 0; j < i; j++) size = fmax(size, distance(at[i], at[j]));
  for (int k = 0; k < 24; k++) {
    const double t = (double)(mix64(rng) >> 11) * 0x1p-53 * 180;
    double least = 180;
    for (int i = 0; i < n; i++)
      for (int j = 0; j < i; j++)
        if (distance(at[i], at[j]) > 1e-9 * size)
          least = fmin(least, gap180(atan2(at[i].y - at[j].y, at[i].x - at[j].x) * DEG + t));
    if (least > best) best = least, turn = t / DEG;
  }
  const double c = cos(turn) / (size > 0 ? size : 1), s = sin(turn) / (size > 0 ? size : 1);
  const vec o = at[0];
  for (int i = 0; i < n; i++) {
    const double x = at[i].x - o.x, y = at[i].y - o.y;
    at[i] = (vec){x * c - y * s, x * s + y * c};
  }
}

static const char *look(view *w, problem *p, const double *xy, const char *drawn, vec *at) {
  uint64_t rng = stream(1, 5, 0);
  const int asks = p->has_goal;
  int ok = xy != NULL;
  for (int i = 0; i < p->npt && xy; i++) at[i] = (vec){xy[2 * i], xy[2 * i + 1]};
  if (!ok && asks) ok = sketch_problem(p, at, &rng, 5000, 20); /* a picture that shows the goal */
  p->has_goal = 0;
  if (!ok) ok = sketch_problem(p, at, &rng, 5000, 20) || sketch_loose(p, at, &rng, 5000, 20);
  p->has_goal = asks;
  if (!ok) return "the figure cannot be drawn";
  vec from[MAXP];
  memcpy(from, at, sizeof from);
  settle(from, p->npt, &rng);
  for (int d = 0; d < MOVES; d++)
    if (!sketch_near(p, from, w->at[d], 0.12, &rng)) return "the figure cannot be moved";
  return view_init(w, p, drawn) ? NULL : "the figure is out of proportion";
}

static void find_all(view *w, const char *drawn, ledger *k, findings *all) {
  lengths *c = malloc(sizeof *c);
  find_same(w, k, all);
  if (drawn)
    draw_given(w, drawn, 1);
  else
    draw_named(w, 1);
  find_rings(w);
  length_classes(w, c);
  find_lines(w, k, all);
  find_circles(w, k, all);
  find_meetings(w, all);
  find_tangents(w, all);
  find_touching(w, all);
  find_shapes(w, c, all);
  find_midpoints(w, c, all);
  find_bisectors(w, all);
  find_isogonals(w, all);
  find_perpendiculars(w, k, all);
  find_parallels(w, k, all);
  find_equal(w, k, c, all);
  find_constants(w, all);
  find_ratios(w, c, all);
  find_similar(w, all);
  find_corners(w, all);
  free(c);
}

/* Teach f a fact; returns whether it now knows the goal, by adding angles and ratios. */
static int teach(figure *f, const finding *g, const fact *goal) {
  if (g->kind == K_CIRCLE) teach_round(f, points_of(&g->s[0]));
  for (int i = 0; i < g->ngoal && !g->nextra; i++) figure_given(f, &g->goal[i]);
  figure_tidy(f);
  return figure_knows(f, goal);
}

/* Every true fact with its features, and whether it is what the problem asks for. */
static void list_features(strbuf *b, const problem *p, const ledger *k, const findings *all) {
  int n = 0;
  for (int i = 0; i < all->n; i++) {
    const finding *g = &all->v[i];
    if (!g->level || (!g->nextra && all_known(k->literal, g))) continue;
    sb_put(b, n++ ? ",\n" : "\n");
    put_finding(b, p, g);
    sb_put(b, ",\"features\":[");
    for (int j = 0; j < NFEATURE; j++) sb_put(b, "%s%.4g", j ? "," : "", g->x[j]);
    int asked = 0;
    if (p->has_goal) {
      figure *f = figure_copy(k->given, p->npt);
      asked = teach(f, g, &p->goal);
      figure_free(f);
    }
    sb_put(b, "],\"asked\":%d}", asked);
  }
}

static void list_facts(strbuf *b, const problem *p, ledger *k, const findings *all, int limit) {
  figure *f = p->has_goal ? figure_copy(k->given, p->npt) : NULL; /* to look for the goal */
  int asked = f && figure_knows(f, &p->goal) ? 0 : -1, place = 0, of_kind[NKIND] = {0};
  uint8_t *left = calloc((size_t)all->n + 1, 1);
  for (int minor = 0; minor < 2; minor++)
    for (int i = 0; i < all->n && place < limit; i++) {
      const finding *g = &all->v[i];
      const int is = g->minor != minor || !g->level ? 0 : news(k, g);
      left[i] |= is > 0;
      if (is < 2 || of_kind[g->kind] == kinds[g->kind].most) continue;
      sb_put(b, place++ ? ",\n" : "\n");
      put_finding(b, p, g);
      sb_put(b, "}");
      say(k, g);
      of_kind[g->kind]++;
      left[i] = 0;
      if (f && asked < 0 && teach(f, g, &p->goal)) asked = place;
    }
  sb_put(b, "],\"more\":["); /* corollaries, and what would be too much of one kind */
  for (int i = 0, more = 0; i < all->n && more < limit; i++) {
    const finding *g = &all->v[i];
    if (!left[i] || !news(k, g)) continue;
    sb_put(b, more++ ? ",\n" : "\n");
    put_finding(b, p, g);
    sb_put(b, "}");
    if (f && asked < 0 && teach(f, g, &p->goal)) asked = place + more;
  }
  sb_put(b, "]");
  if (f) sb_put(b, ",\"asked\":%d", asked);
  figure_free(f);
  free(left);
}

char *porism_discover(const char *text, const double *xy, const char *drawn, int use, int limit) {
  porism_ready();
  strbuf b = {0};
  char err[256] = "";
  problem *p = malloc(sizeof *p);
  view *w = calloc(1, sizeof *w);
  vec at[MAXP] = {{0}};
  const char *trouble = problem_parse(p, "figure", text, err, sizeof err) ? look(w, p, xy, drawn, at) : err;
  if (trouble) {
    sb_put(&b, "{\"status\":\"error\",\"message\":\"%s\"}", trouble);
  } else {
    findings all = {0};
    ledger k;
    ledger_init(&k, p, w->at[0], use);
    find_all(w, drawn, &k, &all);
    const int rounds = find_levels(w, &k, &all, use);
    find_scores(w, &all);
    if (all.n) qsort(all.v, (size_t)all.n, sizeof *all.v, by_interest);
    sb_put(&b, "{\"status\":\"ok\",\"rounds\":%d,\"picture\":{", rounds);
    for (int i = 0; i < p->npt; i++)
      sb_put(&b, "%s\"%s\":[%.12g,%.12g]", i ? "," : "", p->pt[i], at[i].x, at[i].y);
    sb_put(&b, "},\"facts\":[");
    if (limit > 0)
      list_facts(&b, p, &k, &all, limit);
    else
      list_features(&b, p, &k, &all);
    sb_put(&b, limit > 0 ? "}" : "]}");
    ledger_free(&k);
    free(all.v);
  }
  free(w);
  free(p);
  return b.s;
}
