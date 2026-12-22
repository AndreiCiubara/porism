/* Theorems nobody asked for.
 *
 * Two uses of random figures. The audit lists what is numerically true about a figure and asks the
 * engine for each fact: the ones it cannot derive show which theorem or which point is missing. The
 * generator goes the other way: it draws a figure, adds points to it, and keeps the facts about the
 * original figure that only the larger one can prove. Each is a theorem whose proof needs auxiliary
 * points, together with the points: what a language model has to learn to suggest.
 */
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "porism.h"

static int below(uint64_t *rng, int n) { return (int)(mix64(rng) % (uint64_t)n); }

static const char *const starts[] = {
    "a b c = triangle a b c",
    "a b c = triangle a b c",
    "a b c = triangle a b c; d = circle d a b c",
    "a b c = r_triangle a b c",
    "a b c = iso_triangle a b c",
    "a b c d = quadrangle a b c d",
    "a b c = triangle a b c; d = on_circum d a b c",
    "a b c = triangle a b c; d = incenter d a b c",
    "a b c = triangle a b c; d = orthocenter d a b c",
    "a b c = triangle a b c; d = midpoint d b c",
    "a b c = triangle a b c; d = foot d a b c",
    "a b c = triangle a b c; d = circle d a b c; e = on_circle e d a",
};
enum { NSTART = sizeof starts / sizeof starts[0] };

/* `x` is the new point, other letters are existing ones */
static const struct {
  int weight, n;
  const char *text;
} steps[] = {
    {5, 2, "on_line x a b"},
    {6, 3, "on_circum x a b c"},
    {3, 2, "on_circle x a b"},
    {2, 2, "on_bline x a b"},
    {2, 3, "on_tline x a b c"},
    {2, 3, "on_pline x a b c"},
    {3, 3, "angle_bisector x a b c"},
    {12, 4, "on_line x a b, on_line x c d"},
    {10, 3, "foot x a b c"},
    {10, 2, "midpoint x a b"},
    {6, 3, "circle x a b c"},
    {5, 3, "incenter x a b c"},
    {3, 3, "orthocenter x a b c"},
    {2, 3, "excenter x a b c"},
    {6, 3, "reflect x a b c"},
    {5, 2, "mirror x a b"},
    {3, 3, "parallelogram a b c x"},
    {8, 4, "on_line x a b, on_circum x a c d"},
    {4, 4, "on_line x a b, on_circle x c d"},
    {4, 5, "on_circum x a b c, on_circum x a d e"},
    {4, 5, "on_pline x a b c, on_line x d e"},
    {4, 5, "on_tline x a b c, on_line x d e"},
    {2, 4, "on_bline x a b, on_line x c d"},
    {3, 3, "angle_bisector x a b c, on_line x a c"},
    {3, 3, "angle_bisector x a b c, on_circum x a b c"},
    {2, 5, "on_tline x a b c, on_circum x a d e"},
    {2, 5, "on_pline x a b c, on_circum x a d e"},
};
enum { NSTEP = sizeof steps / sizeof steps[0] };

/* Append one random construction and draw it. */
static int grow(drawing *d, uint64_t *rng) {
  problem *p = &d->p;
  int total = 0, k = 0;
  for (int i = 0; i < NSTEP; i++) total += steps[i].weight;
  int w = below(rng, total);
  while (w >= steps[k].weight) w -= steps[k++].weight;
  const int n = p->npt;
  if (steps[k].n > n) return 0;
  uint8_t pick[6], used[MAXP] = {0};
  for (int i = 0; i < steps[k].n; i++) {
    do pick[i] = (uint8_t)below(rng, n);
    while (used[pick[i]]);
    used[pick[i]] = 1;
  }
  char text[256], name[NAMELEN], err[64];
  snprintf(name, sizeof name, "p%d", n);
  int len = snprintf(text, sizeof text, "%s = ", name);
  const char *s = steps[k].text;
  for (int start = 1; *s; s++) {
    const int alone = !start && s[-1] == ' ' && (s[1] == ' ' || s[1] == ',' || !s[1]);
    start = 0;
    if (alone && *s == 'x') len += snprintf(text + len, sizeof text - (size_t)len, "%s", name);
    else if (alone) len += snprintf(text + len, sizeof text - (size_t)len, "%s", p->pt[pick[*s - 'a']]);
    else text[len++] = *s, text[len] = 0;
  }
  const int before = p->nclause;
  if (!clause_append(p, text, err, sizeof err)) return 0;
  for (int tries = 0; tries < 4; tries++) {
    if (!sketch_clause(p, before, d->pts, rng)) continue;
    const vec x = d->pts[n];
    int ok = x.x * x.x + x.y * x.y < 64;
    for (int i = 0; i < n && ok; i++) {
      const double ux = x.x - d->pts[i].x, uy = x.y - d->pts[i].y;
      ok = ux * ux + uy * uy > 1e-4;
    }
    if (ok) return 1;
  }
  p->npt = n;
  p->nclause = before;
  return 0;
}

/* A random figure with `extra` points added to one of the starting shapes. */
static int random_figure(drawing *d, uint64_t *rng, int extra) {
  char err[64];
  if (!problem_parse(&d->p, "random", starts[below(rng, NSTART)], err, sizeof err)) return 0;
  if (!sketch_problem(&d->p, d->pts, rng, 200, 4)) return 0;
  for (int i = 0, tries = 0; i < extra && tries < 20 * extra; tries++) i += grow(d, rng);
  return d->p.npt > 3;
}

/* the points that must be there to state the fact */
static uint64_t needed(const problem *p, const fact *g) {
  uint64_t need = 0;
  for (int i = 0; i < g->n; i++) need |= 1ull << g->p[i];
  for (int k = p->nclause - 1; k >= 0; k--) {
    const clause *c = &p->cl[k];
    uint64_t own = 0;
    for (int i = 0; i < c->npt; i++) own |= 1ull << c->pt[i];
    if (!(need & own)) continue;
    need |= own;
    for (int j = 0; j < c->ncall; j++)
      for (int a = 0; a < c->calls[j].narg; a++) need |= 1ull << c->calls[j].arg[a];
  }
  return need;
}

/* ---------- facts of a figure, by kind ---------- */

typedef struct {
  fact *v;
  int n, cap;
} factlist;

static void put_fact(factlist *l, int pred, int n, const uint8_t *p) {
  if (l->n == l->cap) l->v = realloc(l->v, (size_t)(l->cap = 2 * l->cap + 64) * sizeof *l->v);
  fact *g = &l->v[l->n++];
  memset(g, 0, sizeof *g);
  g->pred = (uint8_t)pred;
  g->n = (uint8_t)n;
  memcpy(g->p, p, (size_t)n);
}

/* Simple statements of one kind about points 0..n-1 that `yes` accepts. */
typedef int (*judge)(const void *ctx, const fact *g);

static void collect(factlist *l, int pred, int n, judge yes, const void *ctx) {
#define TRY(count, ...)                                                  \
  do {                                                                   \
    const uint8_t q_[] = {__VA_ARGS__};                                  \
    fact g_ = {.pred = (uint8_t)pred, .n = count};                       \
    memcpy(g_.p, q_, count);                                             \
    if (yes(ctx, &g_)) put_fact(l, pred, count, q_);                     \
  } while (0)
#define U(i) ((uint8_t)(i))
  switch (pred) {
    case P_COLL:
      for (int a = 0; a < n; a++)
        for (int b = a + 1; b < n; b++)
          for (int c = b + 1; c < n; c++) TRY(3, U(a), U(b), U(c));
      break;
    case P_CYCLIC:
      for (int a = 0; a < n; a++)
        for (int b = a + 1; b < n; b++)
          for (int c = b + 1; c < n; c++)
            for (int d = c + 1; d < n; d++) TRY(4, U(a), U(b), U(c), U(d));
      break;
    case P_CONG:
    case P_PARA:
    case P_PERP:
      for (int a = 0; a < n; a++)
        for (int b = a + 1; b < n; b++)
          for (int c = a; c < n; c++)
            for (int d = c + 1; d < n; d++) {
              if (c == a && d <= b) continue;
              if (pred == P_PARA && (c == a || c == b || d == a || d == b)) continue;
              TRY(4, U(a), U(b), U(c), U(d));
            }
      break;
    case P_EQANGLE:
    case P_EQRATIO:
      for (int a = 0; a < n; a++)
        for (int b = 0; b < n; b++)
          for (int c = b + 1; c < n; c++) {
            if (a == b || a == c) continue;
            for (int d = a; d < n; d++)
              for (int e = 0; e < n; e++)
                for (int f = 0; f < n; f++) {
                  if (d == e || d == f || e == f || (d == a && e * MAXP + f <= b * MAXP + c)) continue;
                  TRY(8, U(a), U(b), U(a), U(c), U(d), U(e), U(d), U(f));
                }
          }
      break;
    default: break;
  }
#undef TRY
#undef U
}

/* ---------- the generator ---------- */

typedef struct {
  const figure *small, *large;
} news;

static int is_news(const void *ctx, const fact *g) {
  const news *w = ctx;
  return figure_knows(w->large, g) && !figure_knows(w->small, g);
}

/* Reorder a drawing so that the points in `first` come first; the goal follows. */
static void reorder(const drawing *d, uint64_t first, drawing *out) {
  uint8_t to[MAXP];
  memset(out, 0, sizeof *out);
  snprintf(out->p.name, sizeof out->p.name, "%s", d->p.name);
  for (int pass = 0; pass < 2; pass++)
    for (int k = 0; k < d->p.nclause; k++) {
      clause c = d->p.cl[k];
      if ((int)(first >> c.pt[0] & 1) == pass) continue;
      for (int i = 0; i < c.npt; i++) {
        const int n = out->p.npt++;
        to[c.pt[i]] = (uint8_t)n;
        out->pts[n] = d->pts[c.pt[i]];
        out->p.owner[n] = (uint8_t)out->p.nclause;
        c.pt[i] = (uint8_t)n;
      }
      for (int j = 0; j < c.ncall; j++)
        for (int a = 0; a < c.calls[j].narg; a++) c.calls[j].arg[a] = to[c.calls[j].arg[a]];
      out->p.cl[out->p.nclause++] = c;
    }
  out->p.has_goal = d->p.has_goal;
  out->p.goal = d->p.goal;
  for (int i = 0; i < d->p.goal.n; i++) out->p.goal.p[i] = to[d->p.goal.p[i]];
  /* names by position: a, b, ..., z, a1, b1, ... */
  for (int i = 0; i < out->p.npt; i++)
    if (i < 26) snprintf(out->p.pt[i], NAMELEN, "%c", 'a' + i);
    else snprintf(out->p.pt[i], NAMELEN, "%c%d", 'a' + i % 26, i / 26);
}

/* Print the statement and the auxiliary points of one theorem, if it needs any. */
static int put_example(strbuf *b, const drawing *d, int use) {
  drawing *e = malloc(sizeof *e), *t = malloc(sizeof *t);
  reorder(d, needed(&d->p, &d->p.goal), e);
  int n = 0; /* points of the statement */
  const uint64_t need = needed(&e->p, &e->p.goal);
  while (n < e->p.npt && need >> n & 1) n++;
  for (int k = e->p.npt - 1; k >= n; k--) {
    *t = *e;
    if (drawing_remove(&t->p, t->pts, k) && drawing_closes(&t->p, t->pts, use)) *e = *t;
  }
  int ok = e->p.npt > n;
  if (ok) {
    char text[4096];
    const int from = e->p.owner[n], total = e->p.nclause;
    e->p.nclause = from;
    problem_print(&e->p, 1, text, sizeof text);
    sb_put(b, "{\"problem\":\"%s\",\"auxiliary\":[", text);
    e->p.nclause = total;
    for (int k = from; k < total; k++) {
      clause_print(&e->p, k, text, sizeof text);
      sb_put(b, "%s\"%s\"", k > from ? "," : "", text);
    }
    sb_put(b, "]}\n");
  }
  free(e);
  free(t);
  return ok;
}

/* Theorems from `figures` random figures, as JSON lines. A figure that has given nothing after
 * PATIENCE attempts is left; one that gives is used for `attempts`. */
char *porism_examples(uint64_t seed, int figures, int attempts, int use) {
  static const int kinds[] = {P_COLL, P_CYCLIC, P_CONG, P_PARA, P_PERP, P_EQANGLE, P_EQRATIO};
  enum { NKIND = sizeof kinds / sizeof kinds[0], EACH = 12, PATIENCE = 12 };
  porism_ready();
  strbuf b = {0};
  sb_put(&b, "%s", "");
  uint64_t rng = stream(seed, 3, 0);
  drawing *base = malloc(sizeof *base), *d = malloc(sizeof *d);
  factlist list = {0};
  frames w;
  memset(&w, 0, sizeof w);
  for (int i = 0; i < figures; i++) {
    if (!random_figure(base, &rng, 1 + below(&rng, 8))) continue;
    figure *f = figure_new(base->p.npt, use, 1);
    if (!figure_load(f, &base->p, base->pts) || (figure_close(f, NULL, 200), f->bad)) {
      figure_free(f);
      continue;
    }
    frames_set(&w, f);
    const int n = f->n;
    int made = 0;
    for (int k = 0; k < attempts && made < EACH && (made || k < PATIENCE); k++) {
      *d = *base;
      const int points = 1 + below(&rng, 4), contest = 1 << below(&rng, 4);
      for (int j = 0; j < points; j++) propose(&d->p, d->pts, &rng, contest, j > 0);
      if (d->p.npt == n) continue;
      figure *g = figure_extend(f, d);
      figure_close(g, NULL, 200);
      if (!g->bad && figure_gain(f, &w, g, 0)) {
        const news pair = {f, g};
        /* one goal of each kind; angles and ratios are many, so only when there is nothing simpler,
         * and then one time in three */
        const int last = below(&rng, 3) ? NKIND - 2 : NKIND;
        for (int t = 0, simple = 0; t < last && (t < NKIND - 2 || !simple); t++) {
          list.n = 0;
          collect(&list, kinds[t], n, is_news, &pair);
          if (!list.n) continue;
          simple = 1;
          d->p.goal = list.v[below(&rng, list.n)];
          d->p.has_goal = 1;
          made += put_example(&b, d, use);
        }
      }
      figure_free(g);
    }
    figure_free(f);
  }
  frames_free(&w);
  free(list.v);
  free(base);
  free(d);
  return b.s;
}

/* ---------- the audit ---------- */

typedef struct {
  const vec *x, *y;
} pictures;

static int is_true(const void *ctx, const fact *g) {
  const pictures *p = ctx;
  return fact_holds(g, p->x, 1e-10) && fact_holds(g, p->y, 1e-10);
}

/* For `figures` random figures with up to `extra` added points: how many simple facts are true on
 * two different diagrams, and which of them the closure misses. The simplest miss of each figure is
 * searched for with `attempts` attempts. */
char *porism_audit(uint64_t seed, int figures, int extra, int attempts, int use) {
  porism_ready();
  strbuf b = {0}, open = {0};
  uint64_t rng = stream(seed, 4, 0);
  drawing *d = malloc(sizeof *d), *e = malloc(sizeof *e);
  search_result *r = malloc(sizeof *r);
  vec y[MAXP];
  factlist list = {0};
  long drawn = 0, facts = 0, missed = 0, gaps = 0, found = 0;
  while (drawn < figures) {
    if (!random_figure(d, &rng, 1 + below(&rng, extra))) continue;
    if (!sketch_problem(&d->p, y, &rng, 200, 4)) continue;
    figure *f = figure_new(d->p.npt, use, 1);
    if (!figure_load(f, &d->p, d->pts) || (figure_close(f, NULL, 200), f->bad)) {
      figure_free(f);
      continue;
    }
    drawn++;
    const pictures both = {d->pts, y};
    int best = -1, size = MAXP + 1;
    list.n = 0;
    for (int k = P_COLL; k <= P_CYCLIC; k++) collect(&list, k, f->n, is_true, &both);
    facts += list.n;
    for (int i = 0; i < list.n; i++) {
      if (figure_knows(f, &list.v[i])) continue;
      missed++;
      const int s = __builtin_popcountll(needed(&d->p, &list.v[i]));
      if (s < size) size = s, best = i;
    }
    figure_free(f);
    if (best < 0) continue;
    gaps++;
    d->p.goal = list.v[best];
    d->p.has_goal = 1;
    reorder(d, needed(&d->p, &d->p.goal), e);
    while (e->p.npt > size) drawing_remove(&e->p, e->pts, e->p.npt - 1);
    const search_options o = {.use = use, .points = 4, .contest = 8, .attempts = attempts, .threads = 1, .seed = seed};
    if (search_solve(&e->p, &o, r)) {
      found++;
      continue;
    }
    char text[4096];
    problem_print(&e->p, 1, text, sizeof text);
    sb_put(&open, "%s\"%s\"", open.n ? "," : "", text);
  }
  sb_put(&b, "{\"figures\":%ld,\"facts\":%ld,\"missed\":%ld,\"gaps\":%ld,\"closed_by_search\":%ld,\"open\":[%s]}",
         drawn, facts, missed, gaps, found, open.s ? open.s : "");
  sb_free(&open);
  free(list.v);
  free(r);
  free(d);
  free(e);
  return b.s;
}
