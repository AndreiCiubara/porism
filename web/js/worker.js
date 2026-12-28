// The engine off the main thread. The first message brings the compiled module, every other one a task.

import { start } from './engine.js';

let engine;
onmessage = async ({ data: { module, id, task, input } }) => {
  if (module) {
    engine = start(module);
    return;
  }
  try {
    postMessage({ id, answer: (await engine)[task](...input) });
  } catch (error) {
    postMessage({ id, error: String(error) });
  }
};
