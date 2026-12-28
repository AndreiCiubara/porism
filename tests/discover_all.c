/* Lists the discoveries about every figure of a file; no Python. CI builds this with sanitizers, and
 * once more with another compiler, which must not change anything: ./discover_all FILE LIMIT */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "porism.h"

int main(int argc, char **argv) {
  FILE *file = argc == 3 ? fopen(argv[1], "r") : NULL;
  if (!file) return 2;
  static char name[256], text[8192];
  while (fgets(name, sizeof name, file) && fgets(text, sizeof text, file)) {
    name[strcspn(name, "\r\n")] = text[strcspn(text, "\r\n")] = 0;
    char *answer = porism_discover(text, NULL, NULL, USE_ALL, atoi(argv[2]));
    printf("%s\n%s\n", name, answer);
    free(answer);
  }
  fclose(file);
  return 0;
}
