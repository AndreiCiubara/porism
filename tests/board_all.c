/* Drags every figure of a file about and back; no Python: ./board_all FILE DRAGS
 *
 * After every move each point is either gone or where its construction wants it, and a figure whose
 * points are put back where they were is the same figure. A picture can also be taken over as a whole,
 * and completed when points are missing. */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "porism.h"

static double unif(uint64_t *rng) { return (double)(mix64(rng) >> 11) * 0x1p-53; }

static double size_of(const vec *P, int n) {
  double size = 0;
  for (int i = 0; i < n; i++)
    for (int j = 0; j < i; j++) {
      const double d = hypot(P[i].x - P[j].x, P[i].y - P[j].y);
      if (d > size) size = d; /* never if a point is gone */
    }
  return size;
}

static double apart(const vec *P, const vec *Q, int n) {
  double most = 0;
  for (int i = 0; i < n; i++) most = fmax(most, hypot(P[i].x - Q[i].x, P[i].y - Q[i].y));
  return most;
}

/* Whether two points of the fact are so close that it says nothing about directions. */
static int close(const fact *h, const vec *P, double size) {
  for (int i = 0; i < h->n; i++)
    for (int j = 0; j < i; j++) {
      const vec a = P[h->p[i]], b = P[h->p[j]];
      if (h->p[i] != h->p[j] && hypot(a.x - b.x, a.y - b.y) < 3e-3 * size) return 1;
    }
  return 0;
}

/* The number of points that are there; -1 if one of them is in the wrong place. */
static int seen(const problem *p, const vec *P) {
  const double size = size_of(P, p->npt);
  int n = 0;
  for (int k = 0; k < p->nclause; k++) {
    fact h[16];
    const int m = clause_facts(p, k, h, 16);
    if (!isfinite(P[p->cl[k].pt[0]].x)) continue;
    n += p->cl[k].npt;
    for (int i = 0; i < m; i++)
      if (!close(&h[i], P, size) && !fact_holds(&h[i], P, 1e-5)) return -1;
  }
  return n;
}

/* Takes over the picture Q in a figure that was opened at `xy`, and completes it without the points
 * that follow from the others. */
static int copies(const problem *p, const char *text, const double *xy, const vec *Q, double size) {
  char err[256];
  vec R[MAXP], S[MAXP];
  board *b = board_open(text, xy, err, sizeof err);
  if (!b) return 0;
  board_place(b, Q);
  board_draw(b, R);
  int same = apart(Q, R, p->npt) < 1e-6 * size;
  for (int i = 0; i < p->npt; i++) S[i] = board_freedom(b, i) ? Q[i] : (vec){NAN, NAN};
  board_close(b);
  /* one place may be impossible for a point that is chosen without the hand */
  if (!same || !board_complete(text, S)) return same;
  for (int i = 0; i < p->npt; i++) R[i] = isfinite(S[i].x) ? S[i] : Q[i];
  return seen(p, R) == p->npt;
}

int main(int argc, char **argv) {
  FILE *file = argc == 3 ? fopen(argv[1], "r") : NULL;
  if (!file) return 2;
  static char name[256], text[8192];
  int figures = 0, wrong = 0, lost = 0, moves = 0, gone = 0, pulls = 0, pulled = 0;
  while (fgets(name, sizeof name, file) && fgets(text, sizeof text, file)) {
    name[strcspn(name, "\r\n")] = text[strcspn(text, "\r\n")] = 0;
    char err[256] = "";
    vec P[MAXP], Q[MAXP], R[MAXP];
    double xy[2 * MAXP];
    problem *p = malloc(sizeof *p);
    board *b = board_open(text, NULL, err, sizeof err);
    figures++;
    if (!b || !problem_parse(p, name, text, err, sizeof err)) {
      printf("%s: %s\n", name, err);
      wrong++, free(p), b ? board_close(b) : (void)0;
      continue;
    }
    board_draw(b, P);
    /* the same figure again, from rounded positions */
    const double size = size_of(P, p->npt);
    for (int i = 0; i < p->npt; i++) {
      xy[2 * i] = round(P[i].x * 1e4) / 1e4;
      xy[2 * i + 1] = round(P[i].y * 1e4) / 1e4;
    }
    board_close(b);
    b = board_open(text, xy, err, sizeof err);
    if (!b) {
      printf("%s: %s\n", name, err);
      wrong++, free(p);
      continue;
    }
    board_draw(b, Q);
    int bad = seen(p, Q) < p->npt || apart(P, Q, p->npt) > 0.05 * size;
    uint64_t rng = 7;
    int shapes = 0; /* a clause with several points and facts keeps no memory of where it began */
    for (int k = 0; k < p->nclause; k++) shapes += p->cl[k].npt > 1 && board_freedom(b, p->cl[k].pt[0]) == 2 && *definitions[p->cl[k].calls[0].def].facts;
    for (int d = 0; d < atoi(argv[2]) && !bad; d++) {
      const int i = (int)(mix64(&rng) % (uint64_t)p->npt), free_ = board_freedom(b, i);
      vec way = {(unif(&rng) - 0.5) * size, (unif(&rng) - 0.5) * size};
      if (!free_) { /* pull a constructed point a little */
        const vec to = {Q[i].x + 0.1 * way.x, Q[i].y + 0.1 * way.y};
        pulls++;
        if (board_pull(b, i, to)) {
          board_draw(b, R);
          pulled += hypot(R[i].x - to.x, R[i].y - to.y) < 0.02 * size;
          bad = seen(p, R) < p->npt;
          memcpy(Q, R, sizeof Q);
        }
        continue;
      }
      for (int s = 1; s <= 20 && !bad; s++) {
        const double t = s < 10 ? s / 10.0 : (20 - s) / 10.0; /* there and back */
        board_put(b, i, (vec){Q[i].x + t * way.x, Q[i].y + t * way.y});
        board_draw(b, R);
        const int n = seen(p, R);
        moves++, gone += n < p->npt, bad = n < 0;
      }
      if (!bad && !shapes && !(apart(Q, R, p->npt) < 1e-6 * size)) bad = 1, lost++;
      if (shapes) memcpy(Q, R, sizeof Q), bad = bad || seen(p, R) < 0;
      if (shapes && seen(p, R) < p->npt) break;
    }
    if (!bad && seen(p, Q) == p->npt && !copies(p, text, xy, Q, size)) bad = 1, printf("%s: no copy\n", name);
    if (bad) printf("%s: wrong\n", name), wrong++;
    free(p);
    board_close(b);
  }
  fclose(file);
  printf("%d figures, %d wrong (%d not the same when put back); %d moves, %d with a point gone; "
         "%d of %d constructed points followed the hand\n", figures, wrong, lost, moves, gone, pulled, pulls);
  return wrong > 0;
}
