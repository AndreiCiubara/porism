// The engine at work beside the page. One worker discovers and writes the short proofs; searches for
// new points can take seconds, so they run in workers of their own, which are stopped when the figure
// changes.

/** A worker that answers tasks in their order. */
class Desk {
  constructor(module) {
    this.module = module;
    this.worker = null;
    this.waiting = new Map();
    this.count = 0;
  }

  start() {
    this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    this.worker.postMessage({ module: this.module });
    this.worker.onmessage = ({ data: { id, answer, error } }) => {
      const task = this.waiting.get(id);
      this.waiting.delete(id);
      if (error) task?.reject(new Error(error));
      else task?.resolve(answer);
    };
  }

  ask(task, ...input) {
    const id = ++this.count;
    if (!this.worker) this.start();
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.worker.postMessage({ id, task, input });
    });
  }

  /** Drops all tasks, also the one at work. */
  stop() {
    if (!this.waiting.size) return;
    this.worker.terminate();
    this.worker = null;
    this.waiting.forEach(task => task.resolve(null));
    this.waiting.clear();
  }
}

export class Prover {
  constructor(module) {
    this.quick = new Desk(module);
    // Searches with different random numbers race each other; two cores are left to the page
    const others = Math.min(Math.max((navigator.hardwareConcurrency || 4) - 2, 1), 3);
    this.search = Array.from({ length: others }, () => new Desk(module));
    this.queue = Promise.resolve();
    this.round = 0;
  }

  discover(brief) {
    return this.quick.ask('discover', brief.text, brief.places, brief.drawn, 24);
  }

  /** The proof of a goal that needs no new point; null if there is none. It fits the picture. */
  async prove(problem, places) {
    const answer = await this.quick.ask('solve', problem, { places });
    return answer?.status === 'proved' ? answer : null;
  }

  /** Looks for new points that make a proof possible, for so many seconds; null if it finds none. */
  find(problem, places, seconds) {
    const { round } = this;
    this.queue = this.queue.then(() => (round === this.round ? this.race(problem, places, seconds) : null));
    return this.queue;
  }

  async race(problem, places, seconds) {
    const options = { places, attempts: 1e6, seconds };
    const proved = desk => desk.then(a => (a?.status === 'proved' ? a : Promise.reject(a)));
    const runs = this.search.map((d, i) => proved(d.ask('solve', problem, { ...options, seed: i + 1 })));
    try {
      return await Promise.any(runs);
    } catch {
      return null;
    } finally {
      this.search.forEach(desk => desk.stop());
    }
  }

  /** The figure has changed: nobody waits for these searches any more. */
  forget() {
    this.round++;
    this.search.forEach(desk => desk.stop());
  }
}
