/* Python binding: strings and numbers in, one JSON string out. */
#define PY_SSIZE_T_CLEAN
#include <Python.h>
#include <stdlib.h>

#include "porism.h"

static PyObject *solve(PyObject *self, PyObject *args, PyObject *kwargs) {
  (void)self;
  static char *names[] = {"name", "text", "use", "points", "contest", "forget", "attempts",
                          "seconds", "threads", "seed", "drafts", NULL};
  const char *name, *text;
  search_options o = {0};
  unsigned long long seed = 1;
  int drafts = 0;
  if (!PyArg_ParseTupleAndKeywords(args, kwargs, "ss|$iiipldiKi", names, &name, &text, &o.use,
                                   &o.points, &o.contest, &o.forget, &o.attempts, &o.seconds,
                                   &o.threads, &seed, &drafts))
    return NULL;
  o.seed = seed;
  char *json;
  Py_BEGIN_ALLOW_THREADS
  json = porism_solve(name, text, &o, drafts);
  Py_END_ALLOW_THREADS
  PyObject *out = PyUnicode_FromString(json);
  free(json);
  return out;
}

static PyMethodDef methods[] = {
    {"solve", (PyCFunction)(void (*)(void))solve, METH_VARARGS | METH_KEYWORDS,
     "Search for a proof; returns a JSON object."},
    {NULL, NULL, 0, NULL},
};

static struct PyModuleDef module = {
    PyModuleDef_HEAD_INIT, "_engine", "The deductive engine.", -1, methods, NULL, NULL, NULL, NULL,
};

PyMODINIT_FUNC PyInit__engine(void) { return PyModule_Create(&module); }
