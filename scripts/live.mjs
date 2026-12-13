import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { makeServer } from '../src/server.js';
import { inspect } from '../src/inspector.js';

const dir = await mkdtemp(join(tmpdir(), 'gingerbread-live-'));
const turns = [];
const server = await makeServer({
  data: join(dir, 'state'),
  output: join(dir, 'output'),
  async inspector(ctx) {
    const result = await inspect(ctx);
    turns.push({ thread: result.threadId, review: Boolean(ctx.review), repairing: ctx.repairing });
    return result;
  },
});
try {
  await new Promise((ok, no) => server.once('error', no).listen(0, '127.0.0.1', ok));
  const url = 'http://127.0.0.1:' + server.address().port + '/api/';
  let state = await (await fetch(url + 'state')).json();
  async function post(route, payload) {
    const response = await fetch(url + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seq: state.seq, ...payload }),
    });
    state = await response.json();
    assert.equal(response.status, 200, state.code);
  }
  async function accept() {
    if (state.proposal) {
      assert.ok(!state.proposal.study, JSON.stringify(state.proposal.study));
      await post('accept', { lang: 'fi' });
    }
    assert.ok(!state.otherTitle);
  }
  const bytes = await readFile(new URL('../examples/plain-gable.png', import.meta.url));
  await post('turn', { first: true, lang: 'fi', image: 'data:image/png;base64,' + bytes.toString('base64') });
  await accept();
  const drawn = state.design;
  console.log(
    'Sketch alone:',
    state.history.at(-1).verdict.fi,
    drawn.facade,
    drawn.roof,
    drawn.sides,
    drawn.rear,
    state.evaluation.parts.length,
  );
  assert.equal(state.evaluation.parts.length, 6);
  assert.equal(drawn.roof, 'plain');
  assert.equal(drawn.sides, 'plain');
  const front = state.evaluation.parts.find((p) => p.id === 'G1');
  const bounds = front.lines.map((line) => {
    const xs = line.map(([x]) => x),
      ys = line.map(([, y]) => y);
    return {
      points: line.length,
      top: Math.min(...ys),
      bottom: Math.max(...ys),
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
    };
  });
  const circle = front.circles?.find((c) => c.r * 2 > front.w * 0.08);
  const window = circle
    ? { bottom: circle.y + circle.r }
    : bounds.find((b) => b.points >= 7 && b.width / b.height > 0.72 && b.width / b.height < 1.38);
  assert.ok(window, 'The gable has a round engraved window.');
  assert.ok(
    bounds.some((b) => b.top > window.bottom && b.height > b.width && b.width > front.w * 0.08),
    'The door sits below the window.',
  );
  await post('turn', { lang: 'fi', request: 'Lisää katolle yksi 45 mm korkea savupiippu.' });
  await accept();
  const built = state.design,
    chimney = built.forms.find((f) => /^R\d+$/.test(f.on) && f.walls === 'closed' && !f.lid);
  assert.ok(chimney, 'A chimney is a real open-topped volume.');
  assert.equal(chimney.height, 45);
  assert.deepEqual({ ...built, forms: drawn.forms }, drawn);
  assert.equal(state.evaluation.parts.length, 10);
  console.log(
    'Added:',
    state.history.at(-1).verdict.fi,
    chimney.id,
    chimney.on,
    chimney.width,
    chimney.depth,
    chimney.height,
  );
  await post('turn', { lang: 'en', request: 'Move the chimney 10 mm toward the front of the house.' });
  await accept();
  assert.deepEqual(state.design, {
    ...built,
    forms: built.forms.map((f) => (f.id === chimney.id ? { ...f, z: f.z + 10 } : f)),
  });
  assert.deepEqual(state.history.at(-1).delta.placements, [
    { id: chimney.id, on: chimney.on, dx: 0, dz: 10 },
  ]);
  assert.deepEqual(state.history.at(-1).delta.parts, []);
  assert.equal(new Set(turns.map((t) => t.thread)).size, 1);
  assert.equal(turns.filter((t) => t.review).length, 1);
  console.log(
    'Moved:',
    state.history.at(-1).verdict.en,
    'Boards',
    state.evaluation.food.length,
    state.evaluation.laser.length,
  );
  await post('settings', {
    lang: 'en',
    settings: { ...state.settings, confirmed: true, layersConfirmed: true },
  });
  await post('permit', { lang: 'en' });
  await mkdir('test-results', { recursive: true });
  await writeFile(
    'test-results/plain-gable-permit.zip',
    Buffer.from(await (await fetch(url + 'download')).arrayBuffer()),
  );
  if (process.argv.includes('--screenshots')) {
    const { chromium } = await import('playwright');
    const browser = await chromium.launch({
      args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
    });
    try {
      const page = await browser.newPage({ viewport: { width: 1380, height: 1040 }, deviceScaleFactor: 1 });
      await page.goto(url.replace('/api/', '/#model'));
      await page.locator('#en').click();
      await page.locator('#viewport [data-renderer]').waitFor();
      await page.locator('#viewport').focus();
      await page.keyboard.press('ArrowDown');
      await page.locator('.changeRecord summary').last().click();
      await page.locator('.workgrid').screenshot({ path: 'docs/screenshots/09-chimney.png' });
      await page.locator('#flat').click();
      await page.locator('#stock-laser').click();
      const sheet = state.evaluation.laser.findIndex((board) => board.items.some((it) => it.id === 'G1'));
      await page.locator('#sheet').selectOption(String(sheet));
      await page.locator('.modelCard').screenshot({ path: 'docs/screenshots/10-chimney-sheet.png' });
    } finally {
      await browser.close();
    }
  }
  const beforeHeight = state.design;
  await post('turn', { lang: 'en', request: 'Lower the house walls by 4 mm. Keep the same roof rise.' });
  assert.deepEqual(state.design, beforeHeight);
  assert.deepEqual(state.proposal?.design, { ...beforeHeight, wall: beforeHeight.wall - 4 });
  await accept();
  console.log('Confirmed wall edit:', beforeHeight.wall, '→', state.design.wall, 'mm');
} finally {
  if (server.listening) await new Promise((ok) => server.close(ok));
  await rm(dir, { recursive: true, force: true });
}
