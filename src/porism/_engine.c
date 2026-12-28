/* Python binding: strings and numbers in, one JSON string out. */
#define PY_SSIZE_T_CLEAN
#include <Python.h>
#include <stdlib.h>

#include "porism.h"

static PyObject *to_python(char *text) {
  PyObject *out = PyUnicode_FromString(text);
  free(text);
  return out;
}

/* x and y of every point from a sequence of numbers, with room for the largest figure. */
static double *coordinates(PyObject *list) {
  PyObject *numbers = PySequence_Fast(list, "coordinates must be a sequence");
  if (!numbers) return NULL;
  const Py_ssize_t n = PySequence_Size(numbers);
  double *xy = calloc((size_t)(n > 2 * MAXP ? n : 2 * MAXP), sizeof *xy);
  if (!xy) PyErr_NoMemory();
  for (Py_ssize_t i = 0; i < n && xy; i++) {
    PyObject *x = PySequence_GetItem(numbers, i);
    xy[i] = x ? PyFloat_AsDouble(x) : -1;
    Py_XDECREF(x);
  }
  Py_DECREF(numbers);
  if (!PyErr_Occurred()) return xy;
  free(xy);
  return NULL;
}

static PyObject *solve(PyObject *self, PyObject *args, PyObject *kwargs) {
  (void)self;
  static char *names[] = {"name", "text", "use", "points", "contest", "forget", "attempts",
                          "seconds", "threads", "seed", "drafts", "ideas", "xy", NULL};
  const char *name, *text;
  search_options o = {0};
  unsigned long long seed = 1;
  int drafts = 0;
  PyObject *list = NULL, *places = Py_None;
  if (!PyArg_ParseTupleAndKeywords(args, kwargs, "ss|$iiipldiKiO!O", names, &name, &text, &o.use,
                                   &o.points, &o.contest, &o.forget, &o.attempts, &o.seconds,
                                   &o.threads, &seed, &drafts, &PyList_Type, &list, &places))
    return NULL;
  o.seed = seed;
  const Py_ssize_t n = list ? PyList_Size(list) : 0;
  const char **ideas = calloc((size_t)n + 1, sizeof *ideas);
  if (!ideas) return PyErr_NoMemory();
  for (Py_ssize_t i = 0; i < n; i++) { /* the list keeps the strings alive */
    ideas[i] = PyUnicode_AsUTF8AndSize(PyList_GetItem(list, i), NULL);
    if (!ideas[i]) {
      free(ideas);
      return NULL;
    }
  }
  o.ideas = ideas;
  o.nideas = (int)n;
  double *xy = NULL;
  if (places != Py_None && !(xy = coordinates(places))) {
    free(ideas);
    return NULL;
  }
  o.picture = (const vec *)xy;
  char *json;
  Py_BEGIN_ALLOW_THREADS
  json = porism_solve(name, text, &o, drafts);
  Py_END_ALLOW_THREADS
  free(xy);
  free(ideas);
  return to_python(json);
}

static PyObject *examples(PyObject *self, PyObject *args) {
  (void)self;
  unsigned long long seed;
  int figures, attempts, use;
  if (!PyArg_ParseTuple(args, "Kiii", &seed, &figures, &attempts, &use)) return NULL;
  char *lines;
  Py_BEGIN_ALLOW_THREADS
  lines = porism_examples(seed, figures, attempts, use);
  Py_END_ALLOW_THREADS
  return to_python(lines);
}

static PyObject *audit(PyObject *self, PyObject *args) {
  (void)self;
  unsigned long long seed;
  int figures, extra, attempts, use;
  if (!PyArg_ParseTuple(args, "Kiiii", &seed, &figures, &extra, &attempts, &use)) return NULL;
  char *json;
  Py_BEGIN_ALLOW_THREADS
  json = porism_audit(seed, figures, extra, attempts, use);
  Py_END_ALLOW_THREADS
  return to_python(json);
}

static PyObject *discover(PyObject *self, PyObject *args) {
  (void)self;
  const char *text, *drawn;
  PyObject *list;
  int use, limit;
  if (!PyArg_ParseTuple(args, "sOzii", &text, &list, &drawn, &use, &limit)) return NULL;
  double *xy = NULL;
  if (list != Py_None && !(xy = coordinates(list))) return NULL;
  char *json;
  Py_BEGIN_ALLOW_THREADS
  json = porism_discover(text, xy, drawn, use, limit);
  Py_END_ALLOW_THREADS
  free(xy);
  return to_python(json);
}

static PyMethodDef methods[] = {
    {"solve", (PyCFunction)(void (*)(void))solve, METH_VARARGS | METH_KEYWORDS,
     "Search for a proof; returns a JSON object."},
    {"discover", discover, METH_VARARGS,
     "discover(text, xy, drawn, use, limit): what is always true about a figure, as JSON."},
    {"examples", examples, METH_VARARGS,
     "examples(seed, figures, attempts, use): theorems that need auxiliary points, as JSON lines."},
    {"audit", audit, METH_VARARGS,
     "audit(seed, figures, extra, attempts, use): true facts that the closure misses, as JSON."},
    {NULL, NULL, 0, NULL},
};

static struct PyModuleDef module = {
    PyModuleDef_HEAD_INIT, "_engine", "The deductive engine.", -1, methods, NULL, NULL, NULL, NULL,
};

PyMODINIT_FUNC PyInit__engine(void) { return PyModule_Create(&module); }
