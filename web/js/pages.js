// What opens on top of the board: the gallery, and the ways to take a figure away.

import * as files from './export.js';
import { animate, gallery } from './gallery.js';
import { latex } from './latex.js';

const icon = name => `<svg aria-hidden="true"><use href="icons.svg#${name}"/></svg>`;

/** Writes to the clipboard; what may take a moment comes as a promise. */
async function copy(type, content) {
  if (type === 'text/plain') return navigator.clipboard.writeText(await content);
  return navigator.clipboard.write([new ClipboardItem({ [type]: content })]);
}

function save(name, type, content) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

export class Pages {
  constructor(dialog, engine) {
    Object.assign(this, { dialog, engine });
    this.kinds = [];
    this.moving = null;
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    dialog.addEventListener('click', e => this.click(e));
    dialog.addEventListener('close', () => this.rest());
    dialog.addEventListener('pointerover', e => e.pointerType === 'mouse' && this.over(e.target.closest('.plate')));
    dialog.addEventListener('pointerleave', () => this.rest());
    dialog.addEventListener('focusin', e => this.over(e.target.matches(':focus-visible') ? e.target.closest('.plate') : null));
  }

  show(kind, title, html) {
    const { dialog } = this;
    if (dialog.className !== kind || kind !== 'gallery') {
      dialog.className = kind;
      dialog.innerHTML = `<div class="top"><h2 id="dialog-title">${title}</h2>
        <button type="button" data-close title="Close">${icon('close')}<span class="hidden">Close</span></button></div>
        <div class="page" tabindex="-1">${html()}</div>`;
    }
    if (!dialog.open) dialog.showModal();
  }

  examples() {
    this.show('gallery', 'Examples', () => gallery(this.engine));
  }

  /* ---------- plates ---------- */

  over(plate) {
    if (plate === this.moving?.plate) return;
    this.rest();
    if (plate && !this.still.matches) this.moving = { plate, stop: animate(plate, this.engine) };
  }

  rest() {
    this.moving?.stop();
    this.moving = null;
  }

  /* ---------- export ---------- */

  /**
   * @param {{ figure, goal: string, name: string, theorem?: object, title?: string }} what `theorem` is
   *   the one whose proof goes into the LaTeX document
   */
  export({ figure, goal, name, theorem, title }) {
    const drawing = files.svg(figure);
    this.kinds = [
      ['SVG', 'the drawing, sharp at every size', 'svg', 'image/svg+xml', () => drawing],
      ['PNG', 'the drawing, 2560 by 1920 pixels', 'png', 'image/png', () => files.png(figure)],
      ['TikZ', 'the drawing for a LaTeX document', 'tikz.tex', 'text/x-tex', () => files.tikz(figure)],
      ['Text', 'the construction, as the command line reads it', 'txt', 'text/plain', () => files.text(figure, goal)],
    ];
    if (theorem)
      this.kinds.splice(3, 0, ['LaTeX', `a page with the drawing and the proof that ${theorem.html}`, 'tex', 'text/x-tex', () => latex(figure, theorem, title)]);
    this.name = name || 'figure';
    const row = ([kind, what], i) => `<li><strong>${kind}</strong><span>${what}</span>
      <button type="button" class="link" data-copy="${i}">Copy</button><button type="button" class="link" data-save="${i}">Save</button></li>`;
    this.show('export', 'Export', () => `<div class="sheet">${drawing}</div><ul class="kinds">${this.kinds.map(row).join('')}</ul>`);
  }

  async click({ target }) {
    if (target === this.dialog || target.closest('[data-close], .plate')) this.dialog.close();
    const button = target.closest('[data-copy], [data-save]');
    if (!button) return;
    const { copy: copied, save: saved } = button.dataset;
    const [, , ending, type, make] = this.kinds[copied ?? saved];
    const was = button.textContent;
    try {
      if (saved !== undefined) save(`${this.name}.${ending}`, type, await make());
      else await copy(type === 'image/png' ? type : 'text/plain', make());
      button.textContent = copied === undefined ? 'Saved' : 'Copied';
    } catch {
      button.textContent = 'Not possible here';
    }
    setTimeout(() => (button.textContent = was), 1600);
  }
}
