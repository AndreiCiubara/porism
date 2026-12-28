// Takes the picture that a link to the page shows, share.png, from the page itself. It needs Playwright
// and a server for this folder:
//
//   python3 -m http.server -d web 8124 & node web/share.mjs http://127.0.0.1:8124/

import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const [, , address = 'http://127.0.0.1:8124/'] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: 'light', reducedMotion: 'reduce' });
await page.goto(`${address}#nine-point-circle`);
await page.addStyleTag({ content: `
  header, .tools, .panel, .hint, .history, .zoom, .caption { display: none !important; }
  main { display: block; }
  .stage { position: absolute; inset: 0 0 0 470px; }
  .card { position: absolute; left: 72px; top: 0; bottom: 0; width: 460px; display: flex; flex-direction: column; justify-content: center; }
  .card strong { font: 600 104px/1 var(--title); color: var(--ink); margin-left: -4px; }
  .card span { margin-top: 30px; font: 600 41px/1.2 var(--title); color: var(--ink); }
  .card em { margin-top: 30px; font: 400 25px/1.4 var(--text); color: var(--ink-3); }` });
await page.waitForFunction(() => window.porism?.theorems.asked?.state === 'proved');
await page.evaluate(() => {
  document.body.insertAdjacentHTML('beforeend', `<div class="card"><strong>porism</strong>
    <span>Draw a figure,<br>read its theorems.</span><em>A theorem prover in your browser<br>finds them and writes the proofs.</em></div>`);
  window.porism.board.room = 0;
});
await page.waitForTimeout(300);
await page.evaluate(() => window.porism.board.show(true));
await page.waitForTimeout(1500);
await page.screenshot({ path: new URL('share.png', import.meta.url).pathname });
await browser.close();
