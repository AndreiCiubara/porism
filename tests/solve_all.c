/* Solves the problems of a file and prints how; no Python. CI builds this with sanitizers, and once
 * more without 128-bit integers, which must not change anything: ./solve_all FILE ATTEMPTS */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "porism.h"

int main(int argc, char **argv) {
  FILE *file = argc == 3 ? fopen(argv[1], "r") : NULL;
  if (!file) return 2;
  const search_options o = {.use = USE_ALL, .points = 4, .contest = 64, .attempts = atol(argv[2]), .threads = 4, .seed = 1};
  static char name[256], text[8192];
  while (fgets(name, sizeof name, file) && fgets(text, sizeof text, file)) {
    name[strcspn(name, "\r\n")] = text[strcspn(text, "\r\n")] = 0;
    char *answer = porism_solve(name, text, &o, 1);
    const char *clock = strstr(answer, "\"seconds\":"); /* the only part that may differ */
    if (clock) printf("%.*s", (int)(clock - answer), answer);
    puts(clock ? clock + strcspn(clock, ",}") : answer);
    free(answer);
  }
  fclose(file);
  return 0;
}
