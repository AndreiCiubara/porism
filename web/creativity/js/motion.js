// What moves by itself does so only while it is seen, while the reader has not paused it, and not at
// all for readers who asked their system for less motion.

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const button = document.querySelector('.motion');
const items = new Map(); // canvas: { seen, step }
let paused = calm.matches;
let before = 0;
let asked = false;

const watch = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) items.get(target).seen = isIntersecting;
  wake();
}, { rootMargin: '80px' });

/** Calls step(seconds) before every frame in which the canvas is seen. */
export function drive(canvas, step) {
  items.set(canvas, { seen: false, step });
  watch.observe(canvas);
}

function wake() {
  if (asked || paused || document.hidden || ![...items.values()].some(item => item.seen)) return;
  asked = true;
  before = 0;
  requestAnimationFrame(frame);
}

function frame(now) {
  asked = false;
  if (paused) return;
  const seconds = before ? Math.min((now - before) / 1000, 0.05) : 0;
  for (const { seen, step } of items.values()) if (seen) step(seconds);
  if (document.hidden || ![...items.values()].some(item => item.seen)) return;
  before = now;
  asked = true;
  requestAnimationFrame(frame);
}

function show() {
  const say = paused ? 'Move the figures' : 'Pause the figures';
  button.setAttribute('aria-pressed', String(paused));
  button.title = say;
  button.querySelector('span').textContent = say;
  button.querySelector('path').setAttribute('d', paused ? 'M8.5 5.5v13l10-6.5z' : 'M9 6v12M15 6v12');
}
button.addEventListener('click', () => {
  paused = !paused;
  show();
  wake();
});
calm.addEventListener('change', () => {
  paused = calm.matches;
  show();
  wake();
});
document.addEventListener('visibilitychange', wake);
show();

export const isCalm = () => calm.matches;
