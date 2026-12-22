/* Auxiliary points.
 *
 * When the closure of a figure does not contain the goal, a proof may still exist that talks about
 * points nobody drew. An attempt adds a handful of constructions at once to the closed figure and
 * closes it again; points that turn out to be unnecessary are removed afterwards.
 *
 * Which points? The diagram is a good judge: a point through which an unusual number of lines and
 * circles pass is worth a name. Each point is the winner of a small contest between random
 * constructions, scored by the coincidences they create.
 */
#include <math.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include "porism.h"

static double now(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return (double)t.tv_sec + 1e-9 * (double)t.tv_nsec;
}

static int below(uint64_t *rng, int n) { return (int)(mix64(rng) % (uint64_t)n); }

/* The menu of constructions. Letters are existing points; `x` is the new one. */
static const struct {
  int weight, n;
  const char *def[2], *arg[2];
} menu[] = {
    {24, 4, {"on_line", "on_line"}, {"xab", "xcd"}},
    {14, 3, {"foot", 0}, {"xabc", 0}},
    {9, 2, {"midpoint", 0}, {"xab", 0}},
    {8, 3, {"circle", 0}, {"xabc", 0}},
    {8, 3, {"reflect", 0}, {"xabc", 0}},
    {5, 2, {"mirror", 0}, {"xab", 0}},
    {10, 4, {"on_line", "on_circum"}, {"xab", "xacd"}},
    {6, 4, {"on_line", "on_circle"}, {"xab", "xcd"}},
    {7, 5, {"on_circum", "on_circum"}, {"xabc", "xade"}},
    {7, 5, {"on_pline", "on_line"}, {"xabc", "xde"}},
    {6, 5, {"on_tline", "on_line"}, {"xabc", "xde"}},
    {3, 3, {"parallelogram", 0}, {"abcx", 0}},
    {3, 3, {"on_circle", "on_line"}, {"xab", "xac"}},
    {2, 4, {"on_bline", "on_line"}, {"xab", "xcd"}},
    {2, 3, {"incenter", 0}, {"xabc", 0}},
};
enum { NMENU = sizeof menu / sizeof menu[0] };

static int menu_def[NMENU][2], menu_total;

static void menu_init(void) {
  if (menu_total) return;
  int total = 0;
  for (int i = 0; i < NMENU; i++) {
    for (int j = 0; j < 2; j++)
      menu_def[i][j] = menu[i].def[j] ? definition_find(menu[i].def[j], strlen(menu[i].def[j])) : -1;
    total += menu[i].weight;
  }
  menu_total = total;
}

/* Lines and circles through x that meet the figure in more points than any generic point would. */
static int coincidences(const vec *P, int n, vec x) {
  double dir[MAXP], d2[MAXP];
  vec inv[MAXP];
  int score = 0;
  for (int i = 0; i < n; i++) {
    const double ux = P[i].x - x.x, uy = P[i].y - x.y;
    d2[i] = ux * ux + uy * uy;
    dir[i] = atan2(uy, ux);
    inv[i] = (vec){ux / d2[i], uy / d2[i]};
  }
  for (int i = 0; i < n; i++) {
    int line = 0, equal = 0;
    for (int j = 0; j < n; j++) {
      if (j == i) continue;
      const double t = remainder(dir[i] - dir[j], 3.14159265358979323846);
      if (fabs(t) < 1e-9) {
        if (j < i) { line = -1; break; }
        line++;
      }
      if (j > i && fabs(d2[i] - d2[j]) < 1e-9 * d2[i]) equal++;
    }
    if (line > 0) score += 2 * line;
    score += equal;
  }
  /* an inversion centred at x turns circles through x into lines */
  for (int k = 2; k < n; k++)
    for (int j = 1; j < k; j++) {
      const double ax = inv[k].x - inv[j].x, ay = inv[k].y - inv[j].y;
      const double m = fabs(ax) + fabs(ay);
      for (int i = 0; i < j; i++) {
        const double bx = inv[i].x - inv[j].x, by = inv[i].y - inv[j].y;
        const double c = ax * by - ay * bx;
        if (fabs(c) < 1e-9 * m * (fabs(bx) + fabs(by))) {
          const double l = P[i].x * (P[j].y - P[k].y) + P[j].x * (P[k].y - P[i].y) + P[k].x * (P[i].y - P[j].y);
          if (fabs(l) > 1e-7) score += 1;
        }
      }
    }
  return score;
}

static int random_clause(problem *p, vec *pts, uint64_t *rng, int recent, clause *c) {
  int w = below(rng, menu_total), k = 0;
  while (w >= menu[k].weight) w -= menu[k++].weight;
  const int n = p->npt;
  uint8_t pick[6];
  for (int i = 0; i < menu[k].n; i++) {
    int again;
    do {
      pick[i] = (uint8_t)below(rng, n);
      again = 0;
      for (int j = 0; j < i; j++) again |= pick[j] == pick[i];
    } while (again);
  }
  /* sometimes insist on the most recent auxiliary point */
  if (recent && (mix64(rng) & 1)) {
    const uint8_t last = (uint8_t)(n - 1);
    int seen = 0;
    for (int i = 0; i < menu[k].n; i++) seen |= pick[i] == last;
    if (!seen) pick[below(rng, menu[k].n)] = last;
  }
  memset(c, 0, sizeof *c);
  c->npt = 1;
  c->pt[0] = (uint8_t)n;
  for (int j = 0; j < 2 && menu_def[k][j] >= 0; j++) {
    call *q = &c->calls[c->ncall++];
    q->def = (uint8_t)menu_def[k][j];
    for (const char *s = menu[k].arg[j]; *s; s++) q->arg[q->narg++] = *s == 'x' ? (uint8_t)n : pick[*s - 'a'];
  }
  p->cl[p->nclause] = *c;
  p->nclause++;
  const int ok = sketch_clause(p, p->nclause - 1, pts, rng);
  p->nclause--;
  if (!ok) return 0;
  const vec x = pts[n];
  if (!(fabs(x.x) < 12 && fabs(x.y) < 12)) return 0;
  for (int i = 0; i < n; i++)
    if (hypot(x.x - pts[i].x, x.y - pts[i].y) < 1e-3) return 0;
  return 1;
}

/* Append one auxiliary point to a problem and its diagram: the best of `contest` candidates. */
int propose(problem *p, vec *pts, uint64_t *rng, int contest, int recent) {
  menu_init();
  if (p->npt >= MAXP || p->nclause >= MAXP) return 0;
  clause best, c;
  vec at = {0, 0};
  int top = -1;
  for (int i = 0, tries = 0; i < contest && tries < 40 * contest; tries++) {
    if (!random_clause(p, pts, rng, recent, &c)) continue;
    i++;
    const int s = contest > 1 ? coincidences(pts, p->npt, pts[p->npt]) : 0;
    if (s > top) top = s, best = c, at = pts[p->npt];
  }
  if (top < 0) return 0;
  const int n = p->npt;
  int id = 1;
  for (int used = 1; used; id++) {
    p->pt[n][0] = 'x';
    int v = id, len = 1;
    char d[8];
    int nd = 0;
    while (v) d[nd++] = (char)('0' + v % 10), v /= 10;
    while (nd) p->pt[n][len++] = d[--nd];
    p->pt[n][len] = 0;
    used = 0;
    for (int i = 0; i < n; i++) used |= !strcmp(p->pt[i], p->pt[n]);
  }
  p->owner[n] = (uint8_t)p->nclause;
  p->cl[p->nclause++] = best;
  p->npt++;
  pts[n] = at;
  return 1;
}

static int closes(const problem *p, const vec *pts, int use) {
  figure *f = figure_new(p->npt, use, 1);
  figure_load(f, p, pts);
  const int ok = figure_close(f, &p->goal, 200) && !f->bad;
  figure_free(f);
  return ok;
}

/* Remove point k, which belongs to the last clauses, if nothing else uses it. */
static int remove_point(problem *p, vec *pts, int k) {
  const int cl = p->owner[k];
  for (int i = cl + 1; i < p->nclause; i++)
    for (int j = 0; j < p->cl[i].ncall; j++)
      for (int a = 0; a < p->cl[i].calls[j].narg; a++)
        if (p->cl[i].calls[j].arg[a] == k) return 0;
  for (int i = k; i + 1 < p->npt; i++) {
    memcpy(p->pt[i], p->pt[i + 1], NAMELEN);
    pts[i] = pts[i + 1];
    p->owner[i] = (uint8_t)(p->owner[i + 1] - 1);
  }
  for (int i = cl; i + 1 < p->nclause; i++) {
    p->cl[i] = p->cl[i + 1];
    p->cl[i].pt[0]--;
    for (int j = 0; j < p->cl[i].ncall; j++)
      for (int a = 0; a < p->cl[i].calls[j].narg; a++)
        if (p->cl[i].calls[j].arg[a] > k) p->cl[i].calls[j].arg[a]--;
  }
  p->npt--;
  p->nclause--;
  return 1;
}

typedef struct {
  const problem *p;
  const search_options *o;
  const figure *base;
  const vec *pts;
  double start;
  atomic_long next, found; /* next attempt to run, smallest attempt that succeeded */
} job;

static void setup(const job *j, long attempt, problem *q, vec *pts) {
  uint64_t rng = j->o->seed * 0x2545F4914F6CDD1Dull + (uint64_t)attempt * 0x9E3779B97F4A7C15ull;
  *q = *j->p;
  memcpy(pts, j->pts, (size_t)q->npt * sizeof(vec));
  for (int i = 0; i < j->o->points; i++)
    if (!propose(q, pts, &rng, j->o->contest, i > 0)) break;
}

static void *work(void *arg) {
  job *j = arg;
  const int n = j->p->npt;
  problem *q = malloc(sizeof *q);
  vec pts[MAXP];
  for (;;) {
    const long i = atomic_fetch_add(&j->next, 1);
    if (i >= j->o->attempts || i > atomic_load(&j->found)) break;
    if (j->o->seconds > 0 && now() - j->start > j->o->seconds) break;
    setup(j, i, q, pts);
    if (q->npt == n) continue;
    figure *f = figure_copy(j->base, q->npt);
    figure_place(f, pts + n, q->npt - n);
    for (int k = j->p->nclause; k < q->nclause; k++) {
      fact h[16];
      const int m = clause_facts(q, k, h, 16);
      for (int a = 0; a < m; a++) figure_given(f, &h[a]);
    }
    if (figure_close(f, &q->goal, 200) && !f->bad) {
      long old = atomic_load(&j->found);
      while (i < old && !atomic_compare_exchange_weak(&j->found, &old, i)) {}
    }
    figure_free(f);
  }
  free(q);
  return NULL;
}

/* Returns 1 if the goal was proved, possibly with auxiliary points. The answer depends on the seed
 * but not on the number of threads. */
int search_solve(const problem *p, const search_options *o, search_result *r) {
  memset(r, 0, sizeof *r);
  menu_init();
  r->extended = *p;
  uint64_t rng = o->seed;
  if (!sketch_problem(p, r->pts, &rng, 5000, 20)) return 0;
  job j = {.p = p, .o = o, .pts = r->pts, .start = now()};
  figure *base = figure_new(p->npt, o->use, o->seed);
  figure_load(base, p, r->pts);
  r->solved = figure_close(base, &p->goal, 200) && !base->bad;
  if (r->solved || o->attempts <= 0) {
    r->seconds = now() - j.start;
    figure_free(base);
    return r->solved;
  }
  j.base = base;
  atomic_init(&j.next, 0);
  atomic_init(&j.found, o->attempts);
  pthread_t th[64];
  const int nt = o->threads < 1 ? 1 : o->threads > 64 ? 64 : o->threads;
  for (int i = 1; i < nt; i++) pthread_create(&th[i], NULL, work, &j);
  work(&j);
  for (int i = 1; i < nt; i++) pthread_join(th[i], NULL);
  const long hit = atomic_load(&j.found);
  r->solved = hit < o->attempts;
  if (r->solved) {
    r->attempts = hit + 1;
    setup(&j, hit, &r->extended, r->pts);
    for (int k = r->extended.npt - 1; k >= p->npt; k--) {
      problem q = r->extended;
      vec pts[MAXP];
      memcpy(pts, r->pts, sizeof pts);
      if (remove_point(&q, pts, k) && closes(&q, pts, o->use)) {
        r->extended = q;
        memcpy(r->pts, pts, sizeof pts);
      }
    }
    r->extra = r->extended.npt - p->npt;
  } else {
    const long made = atomic_load(&j.next);
    r->attempts = made < o->attempts ? made : o->attempts;
  }
  r->seconds = now() - j.start;
  figure_free(base);
  return r->solved;
}
