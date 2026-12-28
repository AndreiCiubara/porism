/* The engine as the page calls it: text and numbers in, JSON out. build.py compiles it. */
#include <stdlib.h>
#include <string.h>

#include "porism.h"

#define EXPORT(name) __attribute__((export_name(#name)))

EXPORT(alloc) void *alloc(int size) { return malloc((size_t)size); }
EXPORT(release) void release(void *p) { free(p); }

/* What is always true about a figure: see porism_discover. */
EXPORT(discover) char *discover(const char *text, const double *xy, const char *drawn, int limit) {
  return porism_discover(text, xy, drawn, USE_ALL, limit);
}

/* A proof of the goal at the end of the text that fits the picture `xy`, where there is one. The
 * search stops after so many attempts or seconds; `use` says which theorems it may use (USE_*). */
EXPORT(solve)
char *solve(const char *text, const double *xy, int attempts, double seconds, int drafts, int seed, int use) {
  search_options o = {0};
  o.picture = (const vec *)xy;
  o.use = use;
  o.points = 4;
  o.contest = attempts < 256 ? 8 : 64;
  o.attempts = attempts;
  o.seconds = seconds;
  o.threads = 1;
  o.seed = (uint64_t)seed;
  return porism_solve("figure", text, &o, drafts);
}

/* Whether the goal at the end of the text is so in the picture. */
EXPORT(holds) int holds(const char *text, const double *xy) {
  char err[256];
  vec at[MAXP];
  problem *p = malloc(sizeof *p);
  memcpy(at, xy, sizeof at);
  const int ok = board_complete(text, at) && problem_parse(p, "figure", text, err, sizeof err) &&
                 p->has_goal && fact_holds(&p->goal, at, 1e-7);
  free(p);
  return ok;
}

/* The figure under the hand: see board.c. */
static char trouble[256];
EXPORT(message) const char *message(void) { return trouble; }
EXPORT(open) board *open_(const char *text, const double *xy) {
  trouble[0] = 0;
  return board_open(text, xy, trouble, sizeof trouble);
}
EXPORT(close) void close_(board *b) { board_close(b); }
EXPORT(draw) void draw(board *b, double *xy) { board_draw(b, (vec *)xy); }
EXPORT(place) void place(board *b, const double *xy) { board_place(b, (const vec *)xy); }
EXPORT(freedom) int freedom(const board *b, int point) { return board_freedom(b, point); }
EXPORT(put) void put(board *b, int point, double x, double y) { board_put(b, point, (vec){x, y}); }
EXPORT(pull) int pull(board *b, int point, double x, double y) { return board_pull(b, point, (vec){x, y}); }
