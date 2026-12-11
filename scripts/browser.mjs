import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { unzipSync } from 'fflate';
import { makeServer } from '../src/server.js';
import { inspect } from '../src/inspector.js';
const live = process.argv.includes('--live'),
  capture = process.argv.includes('--screenshots');
if (capture && !live) throw Error('README captures use live inspector turns');
const temp = await mkdtemp(path.join(tmpdir(), 'gingerbread-browser-'));
const shots = path.resolve('docs/screenshots');
if (capture) await mkdir(shots, { recursive: true });
const calls = [];
let failNext = false;
let invalidSize = false,
  releaseTurn,
  turnStarted;
async function inspector(ctx) {
  if (invalidSize)
    return {
      threadId: 'fixture',
      proposal: {
        design: { ...ctx.design, width: ctx.design.width - 1 },
        features: { fi: 'Koe', en: 'Test' },
        assumptions: { fi: 'Koe', en: 'Test' },
        verdict: { fi: 'Koe', en: 'Test' },
      },
    };
  if (turnStarted) {
    turnStarted();
    await new Promise((ok) => (releaseTurn = ok));
  }
  if (failNext) throw Error('Deliberate service outage');
  calls.push({ threadId: ctx.threadId, language: ctx.language, image: !!ctx.image });
  if (live) return inspect(ctx);
  if (ctx.surprise)
    return {
      threadId: 'fixture-thread',
      proposal: {
        design: {
          ...ctx.design,
          roofline: [
            { x: 0.26, y: 1 },
            { x: 0.62, y: 1 },
          ],
          secret: 'ladder',
        },
        title: { fi: 'Lyhtyasema', en: 'Lantern station' },
        verdict: { fi: 'Lyhty avautuu!', en: 'The lantern opens!' },
        features: { fi: 'Robottisilmät', en: 'Robot eyes' },
        assumptions: { fi: 'Peilatut sivut', en: 'Matching sides' },
      },
    };
  return {
    threadId: 'fixture-thread',
    proposal: {
      design: { ...ctx.design, roof: ctx.threadId ? 'snow' : 'shingles' },
      verdict: { fi: 'Robottisilmät hyväksytty.', en: 'Robot eyes approved.' },
      features: { fi: 'Robotti ja paanut.', en: 'Robot and shingles.' },
      assumptions: { fi: 'Symmetriset sivut.', en: 'Matching sides.' },
    },
  };
}
const server = await makeServer({
  data: path.join(temp, 'state'),
  output: path.join(temp, 'output'),
  inspector,
});
await new Promise((ok, no) => server.once('error', no).listen(0, '127.0.0.1', ok));
const base = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1380, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const q = (id) => page.locator('#' + id),
    click = (id) => q(id).click(),
    get = async () => (await fetch(base + '/api/state')).json();
  const post = async (id, route, status = 200) => {
    const wait = page.waitForResponse(
      (r) => r.url() === base + '/api/' + route && r.request().method() === 'POST',
      { timeout: 150000 },
    );
    await click(id);
    const resp = await wait;
    const data = await resp.json();
    assert.equal(resp.status(), status, JSON.stringify(data.code || ''));
    await page.waitForFunction(() => !document.querySelector('#submit')?.disabled);
    return data;
  };
  const top = async () => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(140);
  };
  const shot = async (name, selector) => {
    if (!capture) return;
    await top();
    await (selector ? page.locator(selector) : page).screenshot({ path: path.join(shots, name + '.png') });
  };
  await page.goto(base);
  await q('submit').waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'fi');
  await q('upload').setInputFiles('examples/sketch.png');
  await page.waitForFunction(() => document.querySelector('#sketch-img').src.startsWith('data:'));
  let state = await post('submit', 'turn');
  assert.equal(calls[0].image, true);
  assert.equal(calls[0].language, 'fi');
  await shot('01-lupatiski');
  const before = state.design;
  await click('en');
  await page.reload();
  await q('submit').waitFor();
  assert.deepEqual((await get()).design, before);
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  await q('request').fill('Keep the robot eyes. Engrave snowflakes on the roof.');
  state = await post('revise', 'turn');
  assert.equal(state.design.roof, 'snow');
  assert.deepEqual({ ...state.design, roof: before.roof }, before);
  assert.ok(calls[1].threadId);
  assert.equal(calls[1].image, false);
  await click('exploded');
  await q('viewport').focus();
  await page.keyboard.press('ArrowLeft');
  await shot('02-exploded', '.workgrid');
  await click('flat');
  assert.equal(await page.locator('.flatSvg').count(), 1);
  await click('stock-food');
  if (state.evaluation.food.length > 1) await q('sheet').selectOption('1');
  await click('stock-laser');
  const paths = await page.locator('.flatSvg path').count();
  await q('showCut').uncheck();
  assert.ok((await page.locator('.flatSvg path').count()) < paths);
  await q('showCut').check();
  await q('showMark').uncheck();
  assert.ok((await page.locator('.flatSvg path').count()) < paths);
  await q('showMark').check();
  await shot('03-laser-sheets', '.modelCard');
  await click('toggleSheets');
  await q('laser-0-width').fill('20');
  await q('laser-0-height').fill('20');
  const bad = await post('saveSettings', 'settings', 422);
  assert.equal(bad.code, 'stockSmall');
  assert.match(await q('notice').textContent(), /needs at least/);
  await click('fi');
  assert.match(await q('notice').textContent(), /tarvitsee käyttöalaa/);
  await click('discard');
  await click('en');
  failNext = true;
  await q('request').fill('Please inspect the windows.');
  const last = (await get()).design;
  assert.equal((await post('revise', 'turn', 422)).code, 'codexError');
  assert.deepEqual((await get()).design, last);
  await click('toggleManual');
  await q('d-sides').selectOption('bricks');
  state = await post('apply', 'manual');
  assert.equal(state.design.sides, 'bricks');
  state = await post('undo', 'undo');
  assert.deepEqual(state.design, last);
  await click('permit');
  assert.match(await q('notice').textContent(), /Confirm the measurements/);
  await q('projectName').fill('Robot Bakery');
  await q('drawnBy').fill('Team 007');
  await q('confirmed').check();
  await q('layersConfirmed').check();
  state = await post('saveSettings', 'settings');
  const downloading = page.waitForEvent('download');
  await post('permit', 'permit');
  const dl = await downloading;
  await dl.saveAs(path.join(temp, 'permit.zip'));
  const files = unzipSync(await readFile(path.join(temp, 'permit.zip')));
  assert.ok(files['architectural-drawings-A3.pdf']);
  assert.ok(files['mock-01.svg']);
  if (capture) {
    await mkdir('test-results', { recursive: true });
    await writeFile('test-results/readme-permit.zip', await readFile(path.join(temp, 'permit.zip')));
  }
  await click('assembled');
  await click('dismiss');
  failNext = false;
  const approved = (await get()).design;
  state = await post('surprise', 'surprise');
  assert.deepEqual(state.design, approved);
  assert.notDeepEqual(state.proposal.design.roofline, approved.roofline);
  assert.ok(state.proposal.evaluation.parts.length >= 6 && state.proposal.evaluation.parts.length <= 8);
  assert.ok(state.proposal.design.secret !== 'none');
  await click('pick-current');
  await click('pick-proposal');
  await click('fi');
  assert.equal(await q('accept').textContent(), 'Valitse tämä talo');
  await shot('05-surprise', '.modelCard');
  const pitch = state.proposal;
  console.log(
    'Creative inspection:',
    pitch.title.en,
    pitch.verdict.en,
    JSON.stringify(pitch.design.roofline),
    pitch.evaluation.parts.length,
  );
  state = await post('accept', 'accept');
  assert.deepEqual(state.design, pitch.design);
  assert.equal(state.proposal, null);
  await click('toggleSheets');
  await q('projectName').fill('');
  await post('saveSettings', 'settings');
  const secondDownload = page.waitForEvent('download');
  await post('permit', 'permit');
  const permit2 = await secondDownload;
  await permit2.saveAs(path.join(temp, 'creative.zip'));
  const creative = unzipSync(await readFile(path.join(temp, 'creative.zip')));
  assert.ok(creative['paapiirustukset-A3.pdf']);
  assert.deepEqual(JSON.parse(new TextDecoder().decode(creative['design.json'])).design, pitch.design);
  if (capture)
    await writeFile('test-results/creative-permit.zip', await readFile(path.join(temp, 'creative.zip')));
  state = await post('undo', 'undo');
  assert.deepEqual(state.design, approved);
  await click('en');
  await click('dismiss');
  failNext = true;
  await top();
  const renderer = await page.locator('#viewport [data-renderer]').getAttribute('data-renderer');
  await page.setViewportSize({ width: 390, height: 844 });
  await top();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const archive = await post('archive', 'example');
  assert.equal(archive.design.secret, 'comet');
  assert.equal(archive.evaluation.parts.length, 7);
  state = await post('undo', 'undo');
  assert.deepEqual(state.design, approved);
  const current = await get();
  const api = async (route, payload) => {
    const response = await fetch(base + '/api/' + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seq: current.seq, lang: 'en', ...payload }),
    });
    return response.json();
  };
  assert.equal((await api('turn', { first: true, image: 'data:image/png;base64,Zm9v' })).code, 'imageError');
  assert.equal((await api('manual', { seq: 0, design: current.design })).code, 'stale');
  invalidSize = true;
  assert.equal((await api('turn', { request: 'Keep all dimensions.' })).code, 'resizeError');
  invalidSize = false;
  const started = new Promise((ok) => (turnStarted = ok));
  const pending = api('turn', { request: 'Request during recovery.' });
  await started;
  assert.equal((await api('manual', { design: current.design })).code, 'busy');
  releaseTurn();
  assert.equal((await pending).code, 'codexError');
  assert.deepEqual((await get()).design, current.design);
  const reopened = await makeServer({
    data: path.join(temp, 'state'),
    output: path.join(temp, 'output'),
    inspector,
  });
  await new Promise((ok) => reopened.listen(0, '127.0.0.1', ok));
  try {
    const again = await (await fetch('http://127.0.0.1:' + reopened.address().port + '/api/state')).json();
    assert.deepEqual(again.design, current.design);
    assert.equal(again.seq, current.seq);
    assert.equal(again.settings.drawnBy, 'Team 007');
  } finally {
    await new Promise((ok) => reopened.close(ok));
  }
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        provider: live ? 'real Codex SDK' : 'structured fixture',
        renderer,
        turns: calls.length,
        download: Object.keys(files),
        mobileWidth: 390,
        errors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  await new Promise((ok) => server.close(ok));
  await rm(temp, { recursive: true, force: true });
}
