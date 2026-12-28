/* Text in, JSON out. */
#include <pthread.h>
#include <stdlib.h>
#include <string.h>

#include "porism.h"

void porism_ready(void) {
  static pthread_once_t once = PTHREAD_ONCE_INIT;
  pthread_once(&once, porism_init);
}

static int terms(const figure *f, const proof *r) {
  int n = 0;
  for (int i = 0; i < r->nstep; i++)
    for (int j = 0; j < f->steps.v[r->id[i]].nprem; j++) n += r->prem[i][j].n;
  return n;
}

/* Close the figure while recording and write the shortest proof over a few diagrams. If `near`, they
 * are all next to the first. */
static int write_proof(strbuf *b, const problem *p, const vec *pts, int use, int drafts, int near) {
  strbuf best = {0};
  long top = 0;
  for (int i = 0; i < drafts; i++) {
    vec at[MAXP];
    uint64_t rng = 1000 + (uint64_t)i;
    memcpy(at, pts, (size_t)p->npt * sizeof(vec));
    if (i && near && !(sketch_near(p, pts, at, NEARBY, &rng) && fact_holds(&p->goal, at, 1e-7))) continue;
    if (i && !near && !sketch_problem(p, at, &rng, 2000, 10)) continue;
    figure *f = figure_new(p->npt, use, 1 + (uint64_t)i);
    f->recording = 1;
    figure_load(f, p, at);
    if (figure_close(f, &p->goal, 200) && !f->bad) {
      proof *r = proof_find(f, &p->goal);
      if (r) {
        const long w = 1000L * r->nstep + terms(f, r);
        if (!best.n || w < top) {
          top = w;
          sb_free(&best);
          proof_json(&best, p, f, r);
        }
        proof_free(r, f);
      }
    }
    figure_free(f);
  }
  const int ok = best.n > 0;
  if (ok) sb_put(b, ",\"proof\":%s", best.s);
  sb_free(&best);
  return ok;
}

/* A diagram is used only if the goal is true on it, so when there is none, look again without. */
static const char *outcome(problem *p, const search_result *r) {
  if (r->solved) return "proved";
  if (r->drawn) return "open";
  vec at[MAXP];
  uint64_t rng = 1;
  p->has_goal = 0;
  const int drawn = sketch_problem(p, at, &rng, 2000, 10);
  p->has_goal = 1;
  return drawn ? "false" : "no diagram";
}

char *porism_solve(const char *name, const char *text, const search_options *o, int drafts) {
  porism_ready();
  strbuf b = {0};
  char err[256] = "", line[8192];
  problem *p = malloc(sizeof *p);
  search_result *r = malloc(sizeof *r);
  if (!problem_parse(p, name, text, err, sizeof err)) {
    sb_put(&b, "{\"status\":\"error\",\"message\":\"");
    for (const char *s = err; *s; s++) sb_put(&b, *s == '"' || *s == '\\' ? "\\%c" : "%c", *s);
    sb_put(&b, "\"}");
  } else if (!p->has_goal) {
    sb_put(&b, "{\"status\":\"error\",\"message\":\"the problem has no goal\"}");
  } else {
    search_options with = *o;
    vec at[MAXP];
    if (o->picture) {
      memcpy(at, o->picture, (size_t)p->npt * sizeof(vec));
      with.picture = board_complete(text, at) ? at : NULL;
      uint64_t rng = o->seed;
      sketch_upright(at, p->npt, &rng);
    }
    search_solve(p, &with, r);
    sb_put(&b, "{\"status\":\"%s\",\"attempts\":%ld,\"seconds\":%.6f,\"auxiliary\":[",
           outcome(p, r), r->attempts, r->seconds);
    for (int k = p->nclause; r->solved && k < r->extended.nclause; k++) {
      clause_print(&r->extended, k, line, sizeof line);
      sb_put(&b, "%s\"%s\"", k > p->nclause ? "," : "", line);
    }
    sb_put(&b, "]");
    if (r->solved && drafts > 0) write_proof(&b, &r->extended, r->pts, o->use, drafts, with.picture != NULL);
    sb_put(&b, "}");
  }
  free(r);
  free(p);
  return b.s;
}
