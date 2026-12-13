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
const calls = [],
  reviews = [];
const arrivalBrief = 'Add a covered porch on the right side of the house.';
let failNext = false;
let readingToRepair = null;
let readingRepairCount = 0;
let invalidSize = false,
  releaseTurn,
  turnStarted;
async function inspector(ctx) {
  if (!live && ctx.request === 'Cancel this drawing') {
    await new Promise((resolve, reject) => {
      ctx.signal.addEventListener('abort', () => reject(ctx.signal.reason), { once: true });
    });
  }
  if (ctx.review) {
    assert.ok(ctx.threadId);
    for (const file of [ctx.image, ctx.review.image])
      assert.deepEqual((await readFile(file)).subarray(1, 4).toString(), 'PNG');
    assert.ok(ctx.review.stockUse.food.length && ctx.review.stockUse.laser.length);
    let result;
    if (live) result = await inspect(ctx);
    else {
      if (ctx.surprise) {
        assert.ok(ctx.review.alternative.stockUse.food.length);
        const first = await readFile(ctx.review.image),
          second = await readFile(ctx.review.alternativeImage);
        assert.equal(second.subarray(1, 4).toString(), 'PNG');
        assert.ok(!first.equals(second));
        result = { selection: 'alternative', refinement: null, threadId: ctx.threadId };
      } else {
        const draft = ctx.review.draft;
        result = {
          selection: 'primary',
          refinement: { ...draft, design: { ...draft.design, opening: true } },
          threadId: ctx.threadId,
        };
      }
    }
    reviews.push({ request: ctx.request, refined: !!result.refinement });
    return result;
  }
  if (!live && ctx.repairing && readingToRepair) {
    assert.equal(ctx.threadId, 'fixture-thread');
    assert.equal(ctx.allowResize, false);
    readingRepairCount++;
    const repaired = readingToRepair;
    readingToRepair = null;
    return { threadId: ctx.threadId, proposal: repaired };
  }
  if (ctx.request.startsWith('Study fit')) {
    const candidate = {
      ...ctx.design,
      forms: [
        {
          id: 'F1',
          on: 'ground',
          x: 450,
          z: 0,
          width: 420,
          depth: 50,
          height: 35,
          walls: 'closed',
          lid: false,
          detail: 'bricks',
        },
      ],
    };
    return {
      threadId: 'fixture-study',
      proposal: {
        design: candidate,
        title: { fi: 'Leveä siipi', en: 'Broad wing' },
        verdict: { fi: 'Pitkä sali.', en: 'A long hall.' },
        features: { fi: 'Robotti', en: 'Robot' },
        assumptions: { fi: 'Umpriseinä', en: 'Solid wall' },
      },
    };
  }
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
  calls.push({ request: ctx.request, threadId: ctx.threadId, language: ctx.language, image: !!ctx.image });
  if (live) return inspect(ctx);
  if (ctx.request.startsWith(arrivalBrief))
    return {
      threadId: 'fixture-thread',
      proposal: {
        design: {
          ...ctx.design,
          forms: [
            {
              id: 'F1',
              on: 'ground',
              x: ctx.design.width / 2 + 21 + Math.min(ctx.design.eave, 42 * 0.18),
              z: 0,
              width: 42,
              depth: 36,
              height: 38,
              walls: 'openFront',
              lid: true,
              detail: 'bricks',
            },
          ],
        },
        title: { fi: 'Kuisti', en: 'Covered porch' },
        verdict: { fi: 'Lisäsin kuistin oikealle sivulle.', en: 'I added a porch on the right wall.' },
        features: { fi: 'Robottisilmät', en: 'Robot eyes' },
        assumptions: { fi: 'Peilatut sivut', en: 'Matching sides' },
      },
    };
  const proposal = {
    title: { fi: 'Tähtipaja', en: 'Star workshop' },
    design: { ...ctx.design, facade: 'robot', sides: 'windows', roof: ctx.threadId ? 'snow' : 'shingles' },
    nextIdeas: [{ fi: 'Piirrä tähtikartta robotin seinään.', en: 'Draw a star chart on the robot wall.' }],
    verdict: { fi: 'Robottisilmät hyväksytty.', en: 'Robot eyes approved.' },
    features: { fi: 'Robotti ja paanut.', en: 'Robot and shingles.' },
    assumptions: { fi: 'Symmetriset sivut.', en: 'Matching sides.' },
  };
  if (ctx.fresh) proposal.design.wall = ctx.design.wall + 3;
  if (ctx.surprise)
    proposal.design = {
      ...ctx.design,
      silhouettes: [],
      forms: [
        {
          id: 'F1',
          on: 'ground',
          x: 160,
          z: 0,
          width: 42,
          depth: 36,
          height: 38,
          walls: 'openFront',
          lid: true,
          detail: 'plain',
        },
      ],
    };
  const alternative = ctx.surprise
    ? {
        ...proposal,
        title: { fi: 'Tähtikorva', en: 'Star ear' },
        design: {
          ...proposal.design,
          forms: proposal.design.forms.map((f) => ({ ...f, x: 145 })),
          secret: 'comet',
          roofline: [{ x: 0.38, y: 1 }],
        },
      }
    : null;
  if (alternative) {
    readingToRepair = structuredClone(alternative);
    alternative.design.roofline = [{ x: 0.01, y: 1 }];
  }
  return { threadId: 'fixture-thread', proposal, alternative };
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
      { timeout: live ? 900000 : 15000 },
    );
    const [resp] = await Promise.all([wait, click(id)]);
    const data = await resp.json();
    assert.equal(resp.status(), status, JSON.stringify(data.code || ''));
    await page.waitForFunction(() => !document.querySelector('#home').disabled);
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
  await q('choose').waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'fi');
  assert.equal(await q('submit').count(), 0);
  const submissions = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && ['/api/turn', '/api/surprise'].includes(new URL(r.url()).pathname))
      submissions.push(r.url());
  });
  await click('help');
  await click('closeHelp');
  const chooser = page.waitForEvent('filechooser');
  await click('choose');
  await (await chooser).setFiles('examples/sketch.png');
  await q('submit').waitFor();
  assert.match(await q('sketch-img').getAttribute('src'), /^data:image\/png/);
  assert.deepEqual(submissions, []);
  assert.equal(calls.length, 0);
  if (!live) {
    await q('request').fill('Cancel this drawing');
    const before = await get();
    await click('submit');
    await q('stop').waitFor();
    await page.waitForFunction(async () => (await (await fetch('/api/progress')).json()).stage === 'drawing');
    const stale = await fetch(base + '/api/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ turnId: 'stale' }),
    });
    assert.equal(stale.status, 409);
    await click('stop');
    await q('submit').waitFor();
    assert.match(await q('notice').textContent(), /keskeytetty/);
    assert.equal((await get()).seq, before.seq);
    assert.equal(await q('request').inputValue(), 'Cancel this drawing');
    assert.equal((await (await fetch(base + '/api/progress')).json()).stage, null);
    await click('removeImage');
    assert.equal(await q('submit').count(), 0);
    const dropped = await page.evaluateHandle(async () => {
      const transfer = new DataTransfer();
      const file = await (await fetch('/example.png')).blob();
      transfer.items.add(new File([file], 'dropped.png', { type: 'image/png' }));
      return transfer;
    });
    await q('choose').dispatchEvent('drop', { dataTransfer: dropped });
    await dropped.dispose();
    await q('submit').waitFor();
    assert.equal(submissions.length, 1, 'Dropping a file must only preview it');
  }
  const brief = 'Tee kuvan mukainen harjakatto sekä robottikasvot ja ruutuikkunat.';
  await q('request').fill(brief);
  let state = await post('submit', 'turn');
  assert.equal(calls[0].request, brief);
  assert.equal(reviews[0].request, brief);
  if (state.proposal) state = await post('accept', 'accept');
  assert.equal(state.history.at(-1).request, brief);
  assert.ok(state.nextIdeas.length >= 1);
  assert.equal(state.evaluation.parts.length, 6);
  assert.equal(state.otherTitle, undefined);
  assert.equal(await q('alternative').count(), 0);
  assert.equal(state.design.facade, 'robot');
  assert.equal(state.design.sides, 'windows');
  if (!live) {
    assert.equal(readingRepairCount, 0);
    assert.equal(calls.length, 1);
    assert.equal(state.design.wall, 75);
    // A precise drawing must survive even a reviewer suggesting an unapproved opening.
    assert.equal(state.design.opening, false);
  }
  assert.equal(calls[0].image, true);
  assert.equal(calls[0].language, 'fi');
  await shot('01-lupatiski');
  const before = state.design;
  await click('en');
  await page.reload();
  await q('viewport').waitFor();
  assert.deepEqual((await get()).design, before);
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  await click('nextIdea-0');
  assert.equal(await q('request').inputValue(), state.nextIdeas[0].en);
  await q('request').fill('Keep the robot eyes. Engrave snowflakes on the roof.');
  state = await post('revise', 'turn');
  assert.equal(reviews.length, 1, 'A focused engraving edit should need one turn');
  assert.equal(state.design.roof, 'snow');
  assert.deepEqual({ ...state.design, roof: before.roof }, before);
  const focusedTurn = calls.find((c) => c.request === 'Keep the robot eyes. Engrave snowflakes on the roof.');
  assert.ok(focusedTurn.threadId);
  assert.equal(focusedTurn.image, false);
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
  await click('openFiles');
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
  await click('dismiss');
  await click('returnModel');
  failNext = false;
  const approved = (await get()).design;
  await q('request').fill(arrivalBrief);
  state = await post('revise', 'turn');
  assert.deepEqual(state.design, approved);
  assert.ok(state.proposal.design.forms?.length || state.proposal.design.silhouettes?.length);
  assert.ok(!state.proposal.study, JSON.stringify(state.proposal.study));
  assert.ok(state.proposal.evaluation.food.length <= state.settings.food.count);
  if (!live) assert.equal(state.proposal.design.opening, approved.opening);
  await click('pick-current');
  await click('pick-proposal');
  await click('fi');
  assert.equal(await q('accept').textContent(), 'Valitse tämä talo');
  await shot('05-landing-shelter', '.modelCard');
  const pitch = state.proposal;
  console.log(
    'Ordinary architectural revision:',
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
  await click('openFiles');
  const secondDownload = page.waitForEvent('download');
  await post('permit', 'permit');
  const permit2 = await secondDownload;
  await permit2.saveAs(path.join(temp, 'creative.zip'));
  const creative = unzipSync(await readFile(path.join(temp, 'creative.zip')));
  assert.ok(creative['paapiirustukset-A3.pdf']);
  assert.deepEqual(JSON.parse(new TextDecoder().decode(creative['design.json'])).design, pitch.design);
  if (capture)
    await writeFile('test-results/creative-permit.zip', await readFile(path.join(temp, 'creative.zip')));
  await click('returnModel');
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
  await click('newDrawing');
  const archive = await post('archive', 'example');
  assert.equal(archive.design.secret, 'comet');
  assert.equal(archive.evaluation.parts.length, 7);
  state = await post('undo', 'undo');
  assert.deepEqual(state.design, approved);
  await click('dismiss');
  await click('newDrawing');
  const shark = await post('sharkArchive', 'example');
  assert.equal(shark.evaluation.parts.length, 13);
  assert.equal(shark.evaluation.food.length, 6);
  assert.equal(shark.evaluation.laser.length, 2);
  await click('fi');
  await page.setViewportSize({ width: 1380, height: 1000 });
  await click('assembled');
  await q('viewport').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  if (await q('dismiss').count()) await click('dismiss');
  if (process.argv.includes('--shark-screenshot') || capture) {
    await page.locator('.workgrid').screenshot({ path: path.join(shots, '06-haievamokki.png') });
  }
  await click('flat');
  await click('stock-laser');
  const mockIds = [];
  for (const [i, board] of shark.evaluation.laser.entries()) {
    await q('sheet').selectOption(String(i));
    assert.deepEqual([board.width, board.height], [200, 150]);
    mockIds.push(
      ...(await page.locator('[data-part]').evaluateAll((nodes) => nodes.map((n) => n.dataset.part))),
    );
  }
  for (const id of ['P1-A', 'P2-A', 'P1-B', 'P2-B', 'F1-B'])
    assert.equal(mockIds.filter((v) => v === id).length, 1);
  await click('toggleManual');
  await q('P1-height').fill('32');
  const manualFin = await post('apply', 'manual');
  assert.equal(manualFin.design.silhouettes[0].height, 32);
  await post('undo', 'undo');
  await post('undo', 'undo');
  await click('en');
  await click('toggleSheets');
  await q('food-0-count').fill('1');
  await q('confirmed').check();
  assert.equal((await post('saveSettings', 'settings', 422)).code, 'addSheet');
  const locked = await post('fixedStock', 'settings');
  assert.equal(locked.settings.food.count, 1);
  assert.equal(locked.evaluation.issue.code, 'addSheet');
  await click('openFiles');
  assert.equal((await post('permit', 'permit', 422)).code, 'addSheet');
  await click('toggleSheets');
  await click('food-small');
  assert.equal(await q('food-0-count').inputValue(), '6');
  await post('saveSettings', 'settings');
  await click('returnModel');
  await q('request').fill('Study fit');
  const study = await post('revise', 'turn');
  assert.ok(study.proposal.study);
  assert.ok(study.proposal.evaluation.issue);
  assert.equal(await q('accept').count(), 0);
  assert.deepEqual(study.design, approved);
  await post('discardIdea', 'discard');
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
  assert.equal((await (await fetch(base + '/api/progress')).json()).stage, 'drawing');
  assert.equal((await api('manual', { design: current.design })).code, 'busy');
  releaseTurn();
  assert.equal((await pending).code, 'codexError');
  assert.deepEqual((await get()).design, current.design);
  assert.equal((await (await fetch(base + '/api/progress')).json()).stage, null);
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
  await page.reload();
  await click('newDrawing');
  await q('starWorks').waitFor();
  const deck = await post('starWorks', 'example');
  assert.equal(deck.design.base, 'free');
  assert.deepEqual(
    [deck.evaluation.parts.length, deck.evaluation.food.length, deck.evaluation.laser.length],
    [7, 3, 2],
  );
  const second = await post('alternative', 'alternative');
  assert.equal(second.proposal.design.base, 'cottage');
  assert.deepEqual(
    [
      second.proposal.evaluation.parts.length,
      second.proposal.evaluation.food.length,
      second.proposal.evaluation.laser.length,
    ],
    [10, 6, 2],
  );
  assert.deepEqual((await post('accept', 'accept')).design, second.proposal.design);
  if (!live) {
    failNext = false;
    turnStarted = null;
    const beforeIdeas = submissions.length;
    await click('surprise');
    assert.ok(await q('newIdea').isVisible());
    await click('closeIdea');
    assert.equal(submissions.length, beforeIdeas);
    await click('surprise');
    const idea = await post('confirmSurprise', 'surprise');
    assert.ok(idea.proposal);
    assert.equal(readingRepairCount, 1);
    assert.ok(idea.proposal.otherTitle);
  }
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        provider: live ? 'real Codex SDK' : 'structured fixture',
        renderer,
        turns: calls.length,
        reviews,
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
