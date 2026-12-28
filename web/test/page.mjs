// Uses the page as a person would, with mouse, keyboard and finger, and looks at what it says. It needs
// Playwright (npm install --no-save playwright-core) and a Chrome, or the browser of Playwright:
//
//   node web/test/page.mjs [address]      without an address it serves the folder itself

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname } from 'node:path';

const require = createRequire(import.meta.url);
const load = name => {
  try {
    return require(name);
  } catch {
    return null;
  }
};
const { chromium } = load('playwright') ?? load('playwright-core');

const root = new URL('../', import.meta.url);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname).replace(/^\/+/, '').replace(/(^|\/)$/, '$1index.html');
  try {
    const body = await readFile(new URL(path, root));
    response.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(body);
  } catch {
    response.writeHead(404).end();
  }
});
const address = process.argv[2] ?? (await new Promise(done => server.listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${server.address().port}/`))));

const scenarios = [];
const test = (name, options, act) => scenarios.push({ name, options, act });

async function run(browser, { name, options, act }) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce', ...options });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.stack));
  page.on('console', message => message.type() === 'error' && errors.push(message.text()));
  page.on('response', response => response.status() >= 400 && errors.push(`${response.status()} ${response.url()}`));
  try {
    await act(page);
    assert.deepEqual(errors, []);
    console.log(`ok    ${name}`);
  } catch (error) {
    process.exitCode = 1;
    console.log(`WRONG ${name}\n${error.stack}`);
  }
  await context.close();
}

const open = async (page, hash = '') => {
  await page.goto(address + (hash && `#${hash}`));
  await page.waitForFunction(() => window.porism?.theorems.all.length > 0);
};
/** The theorems on the page, as they are read. */
const listed = page => page.locator('.facts .what').allInnerTexts();
const until = (page, text) => page.waitForFunction(
  text => [...document.querySelectorAll('.facts .what')].some(e => e.innerText.replace(/\s+/g, ' ').includes(text)), text, { timeout: 8000 });
/** Where a point of the figure is on the screen. */
const place = (page, name) => page.evaluate(name => {
  const { left, top } = document.querySelector('#board').getBoundingClientRect();
  const [x, y] = window.porism.board.at(name);
  return [left + x, top + y];
}, name);
const text = page => page.evaluate(() => window.porism.board.figure.text);

/* ---------- mouse ---------- */

test('draw a triangle and two altitudes: the third one goes through the same point', {}, async page => {
  await open(page);
  await page.click('[data-do="new"]');
  for (const [x, y] of [[640, 160], [420, 560], [800, 560]]) await page.mouse.click(x, y);
  await page.keyboard.press('v');
  const [a, b, c] = [await place(page, 'a'), await place(page, 'b'), await place(page, 'c')];
  const between = ([x, y], [u, v]) => [(x + u) / 2 + 3, (y + v) / 2];
  await page.click('[data-tool="foot"]');
  for (const [point, line] of [[a, between(b, c)], [b, between(a, c)], [c, between(a, b)]]) {
    await page.mouse.click(...point);
    await page.mouse.click(...line);
  }
  await page.waitForTimeout(400);
  const all = (await listed(page)).join('\n');
  assert.match(all, /AD, BE, CF|meet in one point/, all);
});

test('drag a point, undo and redo', {}, async page => {
  await open(page, 'nine-point-circle');
  const before = await place(page, 'a');
  await page.mouse.move(...before);
  await page.mouse.down();
  await page.mouse.move(before[0] + 60, before[1] + 20, { steps: 6 });
  await page.mouse.up();
  const after = await place(page, 'a');
  assert.ok(Math.abs(after[0] - before[0] - 60) < 1 && Math.abs(after[1] - before[1] - 20) < 1);
  await page.keyboard.press('Control+z');
  assert.ok(Math.abs((await place(page, 'a'))[0] - before[0]) < 1);
  await page.keyboard.press('Control+Shift+z');
  assert.ok(Math.abs((await place(page, 'a'))[0] - after[0]) < 1);
});

test('read a proof, line by line', {}, async page => {
  await open(page, 'simson-line');
  await page.waitForFunction(() => window.porism.theorems.asked.state === 'proved');
  await page.click('[data-do="open"]');
  const lines = page.locator('.lines [data-line]');
  assert.ok((await lines.count()) >= 5);
  await lines.nth(4).click();
  assert.equal(await page.locator('.lines .now').count(), 1);
  assert.ok((await page.locator('.law').innerText()).length > 20);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.lines').count(), 0);
});

/* ---------- keyboard ---------- */

test('draw a triangle and its medians with the keyboard alone', {}, async page => {
  await open(page);
  await page.focus('[data-do="new"]');
  await page.keyboard.press('Enter');
  await page.focus('#board');
  const walk = async (dx, dy) => {
    for (const [key, n] of [[dx < 0 ? 'ArrowLeft' : 'ArrowRight', dx], [dy < 0 ? 'ArrowUp' : 'ArrowDown', dy]])
      for (let i = 0; i < Math.abs(n); i++) await page.keyboard.press(key);
    await page.keyboard.press('Enter');
  };
  await walk(4, -22);
  await walk(-28, 40);
  await walk(52, 0);
  assert.equal((await text(page)).split(';').length, 3);
});

test('move a chosen point with the arrow keys; it counts as one move', {}, async page => {
  await open(page, 'altitudes');
  const [x, y] = await place(page, 'a');
  await page.mouse.click(x, y);
  await page.focus('#board');
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  assert.ok(Math.abs((await place(page, 'a'))[0] - x - 40) < 1);
  await page.keyboard.press('Control+z');
  assert.ok(Math.abs((await place(page, 'a'))[0] - x) < 1);
});

/* ---------- finger ---------- */

const phone = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
test('draw with a finger', phone, async page => {
  await open(page);
  await page.tap('[data-do="menu"]');
  await page.tap('[data-do="new"]');
  for (const [x, y] of [[200, 100], [70, 300], [330, 300]]) await page.touchscreen.tap(x, y);
  assert.equal((await text(page)).split(';').length, 3);
});

test('two fingers enlarge the view, one drags a point', phone, async page => {
  await open(page, 'napoleon');
  const client = await page.context().newCDPSession(page);
  const touch = (type, ...points) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const view = () => page.evaluate(() => ({ ...window.porism.board.view }));
  const [x, y] = await place(page, 'a');

  // From 100 pixels to 200, around a place between points
  const before = await view();
  await touch('touchStart', [150, 330]);
  await touch('touchStart', [150, 330], [250, 330]);
  for (let i = 1; i <= 5; i++) await touch('touchMove', [150 - 10 * i, 330], [250 + 10 * i, 330]);
  await touch('touchEnd');
  const after = await view();
  assert.ok(Math.abs(after.k / before.k - 2) < 0.05, `${after.k / before.k} times`);
  const moved = await place(page, 'a');
  assert.ok(Math.abs(moved[0] - (200 + 2 * (x - 200))) < 3 && Math.abs(moved[1] - (330 + 2 * (y - 330))) < 3);

  // A point under the first finger stays where it was let go when the second finger comes
  await page.click('[data-do="fit"]');
  await page.waitForTimeout(500);
  const [u, v] = await place(page, 'a');
  await touch('touchStart', [u, v]);
  for (let i = 1; i <= 4; i++) await touch('touchMove', [u + 5 * i, v + 5 * i]);
  await touch('touchStart', [u + 20, v + 20], [u + 100, v + 100]);
  await touch('touchEnd');
  const [r, s] = await place(page, 'a');
  assert.ok(Math.hypot(r - u - 20, s - v - 20) < 3);
  await page.click('[data-do="undo"]');
  const [m, n] = await place(page, 'a');
  assert.ok(Math.hypot(m - u, n - v) < 1);
});

/* ---------- pages, address, export ---------- */

test('the gallery opens a theorem, the address keeps it', {}, async page => {
  await open(page);
  await page.click('[data-do="gallery"]');
  assert.ok((await page.locator('.plate').count()) > 60);
  await page.click('.plate[href="#butterfly"]');
  await page.waitForFunction(() => window.porism.theorems.asked?.state === 'proved');
  assert.equal(new URL(page.url()).hash, '#butterfly');
  await page.waitForFunction(() => /butterfly/i.test(document.title));
});

test('a link brings the figure back', {}, async page => {
  await open(page, 'butterfly');
  const [x, y] = await place(page, 'c');
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 25, y + 15, { steps: 4 });
  await page.mouse.up();
  await page.click('[data-do="share"]');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(link, /#a@/);
  const [construction, theorems] = [await text(page), await listed(page)];
  await page.goto('about:blank');
  await page.goto(link);
  await page.waitForFunction(() => window.porism?.theorems.all.length > 0);
  assert.equal(await text(page), construction);
  assert.deepEqual(await listed(page), theorems);
});

test('an address without a figure gives an empty board and a reason', {}, async page => {
  await page.goto(`${address}#a+=+nothing+a+b`);
  await page.waitForFunction(() => /^There is no figure under this address: /.test(document.querySelector('.hint').textContent), null, { timeout: 5000 });
  assert.ok((await page.locator('.tools button').count()) > 15);
});

test('take a figure away in five ways', {}, async page => {
  await open(page, 'simson-line');
  await page.waitForFunction(() => window.porism.theorems.asked.state === 'proved');
  await page.click('[data-do="export"]');
  assert.equal(await page.locator('.kinds li').count(), 5);
  const copied = async n => {
    await page.locator('[data-copy]').nth(n).click();
    await page.waitForFunction(n => document.querySelectorAll('[data-copy]')[n].textContent === 'Copied', n);
    return page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      const blob = await item.getType(item.types[0]);
      return blob.type === 'image/png' ? blob.size : blob.text();
    });
  };
  assert.match(await copied(0), /^<svg xmlns/);
  assert.ok((await copied(1)) > 20000);
  assert.match(await copied(2), /\\begin\{tikzpicture\}/);
  assert.match(await copied(3), /\\begin\{proof\}/);
  assert.match(await copied(4), /on_circum/);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-save]').nth(1).click()]);
  assert.equal(download.suggestedFilename(), 'simson-line.png');
});

test('the construction can be written', {}, async page => {
  await open(page);
  await page.click('[data-tab="construction"], .tabs button:nth-child(2)');
  await page.fill('textarea', 'a b c = triangle a b c; o = circle o a b c; h = orthocenter h a b c; x y z g = centroid x y z g a b c');
  await page.waitForTimeout(1200);
  await page.click('.tabs button:nth-child(1)');
  await until(page, 'lie on a line');
});

/* ---------- the essay ---------- */

const figure = name => `[data-figure="${name}"]`;
/** Brings a figure of the essay into view and waits until it is drawn. */
async function look(page, name) {
  await page.locator(figure(name)).evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForFunction(selector => {
    const canvas = document.querySelector(`${selector} canvas`);
    return canvas ? canvas.width !== 300 : document.querySelector(`${selector} svg`).childElementCount > 1;
  }, figure(name));
}
const essay = page => page.goto(`${address}creativity/`);
const words = (page, selector) => page.locator(selector).first().innerText().then(text => text.replace(/\s+/g, ' '));
const reads = (page, selector, text) => page.waitForFunction(
  ([selector, text]) => document.querySelector(selector)?.innerText.replace(/\s+/g, ' ').includes(text), [selector, text], { timeout: 8000 });

test('the essay: add a point to the altitudes and read the proof', {}, async page => {
  await essay(page);
  await look(page, 'idea');
  const tokens = page.locator('.tokens button');
  assert.equal(await tokens.count(), 25);
  await tokens.nth(7).click(); // the foot of the altitude from B
  await reads(page, '.idea .steps h3', 'Proved, with the foot of the perpendicular from B to AC');
  assert.ok((await page.locator('.idea .steps li').count()) > 5);
  await page.click('.idea .again');
  await tokens.nth(0).click(); // the midpoint of AB
  await reads(page, '.idea .answer', 'midpoint of AB');
  assert.equal(await page.locator('.idea .steps').isVisible(), false);
});

test('the essay: dice, squares and theorems', {}, async page => {
  await essay(page);
  await look(page, 'dice');
  for (let i = 0; i < 3; i++) {
    await page.click(`${figure('dice')} .act`);
    assert.deepEqual(await page.locator('[data-of="thrown 0"], [data-of="thrown 1"]').allInnerTexts(), ['90°', '90°']);
    assert.notEqual(await words(page, '[data-of="thrown 2"]'), '90°');
  }
  assert.equal(await words(page, '[data-of="seen 2"]'), '90°');
  await look(page, 'squares');
  for (const n of [0, 1]) await page.locator(`${figure('squares')} .switch`).nth(n).click();
  await reads(page, `${figure('squares')} .answer`, 'All three are level');
  await look(page, 'theorems');
  const [squares, sines] = [0, 1].map(n => page.locator(`${figure('theorems')} .switch`).nth(n));
  const sum = text => reads(page, `${figure('theorems')} .sum`, text);
  await sum('103');
  await squares.click();
  await sum('110');
  await sines.click();
  await sum('226');
  await squares.click();
  await sum('222');
});

test('the essay: a round of the game', {}, async page => {
  await essay(page);
  await look(page, 'question');
  const answers = page.locator('.four button');
  await answers.nth(3).waitFor();
  await answers.nth(0).click();
  await reads(page, `${figure('question')} .score`, 'of 1, the program');
  assert.equal(await page.locator('.four .asked').count(), 1);
  const link = await page.locator(`${figure('question')} .answer a`).getAttribute('href');
  await page.click(`${figure('question')} .next`);
  await page.waitForFunction(() => !document.querySelector('.four .asked'));
  // The link leads to the figure in the playground
  const name = link.split('#')[1];
  assert.match(name, /^imo-\d{4}-\d/);
  await page.goto(new URL(link, `${address}creativity/`).href);
  await page.waitForFunction(() => window.porism?.theorems.asked && window.porism.theorems.all.length > 0);
  assert.ok((await words(page, '.panel h2')).startsWith(name.replace(/^imo-(\d{4})-(\d).*/, 'IMO $1, problem $2')));
});

test('the essay: every figure on a phone, and a corner moved by a finger', { ...phone, colorScheme: 'dark' }, async page => {
  await essay(page);
  for (const name of ['altitudes', 'idea', 'dice', 'squares', 'theorems', 'places', 'race', 'question', 'rest']) await look(page, name);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), phone.viewport.width);
  await look(page, 'dice');
  const corner = () => page.evaluate(selector => {
    const canvas = document.querySelector(`${selector} canvas`);
    const { left, top } = canvas.getBoundingClientRect();
    const [x, y] = canvas.stage.toScreen(canvas.stage.figure.at.a);
    return [left + x, top + y];
  }, figure('dice'));
  const [x, y] = await corner();
  const client = await page.context().newCDPSession(page);
  const touch = (type, ...points) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  await touch('touchStart', [x, y]);
  for (let i = 1; i <= 5; i++) await touch('touchMove', [x + 5 * i, y + 3 * i]);
  await touch('touchEnd');
  const [u, v] = await corner();
  assert.ok(Math.hypot(u - x - 25, v - y - 15) < 4, `${u - x} ${v - y}`);
  assert.equal(await words(page, '[data-of="seen 2"]'), '90°');
});

/* ---------- three browsers share the work ---------- */

console.log(`${scenarios.length} scenarios`);
await Promise.all(
  Array.from({ length: 3 }, async () => {
    const browser = await chromium.launch(process.env.CHROME ? { channel: 'chrome' } : {});
    while (scenarios.length) await run(browser, scenarios.shift());
    await browser.close();
  }),
);
server.close();
