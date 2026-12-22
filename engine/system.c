/* Systems of homogeneous linear equations over F_p, kept solved.
 *
 * The solution space is stored as one random solution x and a basis of directions. A relation
 * follows from the equations exactly when it vanishes on x (up to a 2^-61 chance), which costs a
 * few additions. Adding an equation that does not follow moves x and drops one direction.
 */
#include <stdlib.h>
#include <string.h>

#include "porism.h"

void sys_init(linsys *s, int cap) {
  s->nv = s->nf = 0;
  s->cap = cap;
  s->x = calloc((size_t)cap, sizeof(fe));
  s->basis = calloc((size_t)cap * (size_t)cap, sizeof(fe));
  s->nz = calloc((size_t)cap, sizeof(int32_t));
}

void sys_free(linsys *s) {
  free(s->x);
  free(s->basis);
  free(s->nz);
}

void sys_copy(linsys *dst, const linsys *src) {
  size_t cap = (size_t)src->cap;
  dst->nv = src->nv;
  dst->nf = src->nf;
  memcpy(dst->x, src->x, (size_t)src->nv * sizeof(fe));
  memcpy(dst->nz, src->nz, (size_t)src->nf * sizeof(int32_t));
  if (dst->cap == src->cap)
    for (size_t v = 0; v < (size_t)src->nv; v++)
      memcpy(dst->basis + v * cap, src->basis + v * cap, (size_t)src->nf * sizeof(fe));
  else
    for (size_t v = 0; v < (size_t)src->nv; v++)
      memcpy(dst->basis + v * (size_t)dst->cap, src->basis + v * cap,
             (size_t)src->nf * sizeof(fe));
}

/* New variables are unconstrained: a random value and a direction of their own. */
void sys_grow(linsys *s, int nv, uint64_t *rng) {
  size_t cap = (size_t)s->cap;
  for (int v = s->nv; v < nv; v++) {
    fe *row = s->basis + (size_t)v * cap;
    memset(row, 0, (size_t)(s->nf + 1) * sizeof(fe));
    for (int w = 0; w < v; w++) s->basis[(size_t)w * cap + (size_t)s->nf] = 0;
    row[s->nf] = 1;
    s->nz[s->nf] = 1;
    s->nf++;
    s->x[v] = fe_random(rng);
    s->nv = v + 1;
  }
}

fe sys_eval(const linsys *s, const rel *r) {
  fe sum = 0;
  for (int i = 0; i < r->n; i++) sum = fe_add(sum, fe_scale(s->x[r->t[i].v], r->t[i].c));
  return sum;
}

void sys_add(linsys *s, const rel *r, fe value) {
  const size_t cap = (size_t)s->cap;
  const int nf = s->nf;
  fe g[MAXP * MAXP / 2 + NCONST];
  int16_t idx[MAXP * MAXP / 2 + NCONST];
  /* gradient of the relation along each direction */
  memset(g, 0, (size_t)nf * sizeof(fe));
  for (int i = 0; i < r->n; i++) {
    const fe *row = s->basis + (size_t)r->t[i].v * cap;
    const int c = r->t[i].c;
    for (int k = 0; k < nf; k++)
      if (row[k]) g[k] = fe_add(g[k], fe_scale(row[k], c));
  }
  int m = 0, piv = -1;
  for (int k = 0; k < nf; k++)
    if (g[k]) {
      idx[m++] = (int16_t)k;
      if (piv < 0 || s->nz[k] < s->nz[piv]) piv = k;
    }
  if (piv < 0) return; /* contradiction: cannot happen for a relation that is true */
  const fe inv = fe_inv(g[piv]);
  for (int v = 0; v < s->nv; v++) {
    fe *row = s->basis + (size_t)v * cap;
    if (!row[piv]) continue;
    const fe f = fe_mul(row[piv], inv);
    for (int i = 0; i < m; i++) {
      const int k = idx[i];
      const fe old = row[k], now = fe_sub(old, fe_mul(f, g[k]));
      row[k] = now;
      s->nz[k] += (now != 0) - (old != 0);
    }
    s->x[v] = fe_sub(s->x[v], fe_mul(f, value));
  }
  /* column piv is now zero: replace it by the last one */
  const int last = nf - 1;
  if (piv != last) {
    for (int v = 0; v < s->nv; v++) {
      fe *row = s->basis + (size_t)v * cap;
      row[piv] = row[last];
      row[last] = 0;
    }
    s->nz[piv] = s->nz[last];
  }
  s->nf = last;
}
