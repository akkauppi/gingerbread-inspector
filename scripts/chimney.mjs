import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { makeServer } from '../src/server.js';
const oneSheet = process.argv.includes('--one-sheet'),
  fins = oneSheet || process.argv.includes('--fins');
const dir = await mkdtemp(path.join(tmpdir(), 'permit-chimney-'));
const server = await makeServer({ data: path.join(dir, 'state'), output: path.join(dir, 'output') });
await new Promise((ok, no) => server.once('error', no).listen(0, '127.0.0.1', ok));
const url = 'http://127.0.0.1:' + server.address().port + '/api/';
try {
  let state = await (await fetch(url + 'state')).json();
  const post = async (route, payload) => {
    const response = await fetch(url + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang: 'fi', seq: state.seq, ...payload }),
    });
    const result = await response.json();
    assert.equal(response.status, 200, result.code + ' ' + JSON.stringify(result.args));
    state = result;
  };
  if (oneSheet) await post('example', { variant: 'shark-fountain' });
  else
    await post('turn', {
      first: true,
      image: 'data:image/png;base64,' + (await readFile('examples/sketch.png')).toString('base64'),
    });
  const initial = state.design;
  if (oneSheet) {
    await post('settings', {
      fixedStock: true,
      settings: {
        ...state.settings,
        food: { ...state.settings.food, width: 315, height: 230, margin: 7, count: 1 },
      },
    });
    assert.equal(state.evaluation.issue.code, 'addSheet');
    await post('turn', {
      request:
        'Meillä on tasan yksi tämän kokoinen taikinalevy. Säilytä molemmat erikseen leikattavat hainevät ja pihan suihkulähde. Talon mitat, lisäosien koot ja lähteen rakenne ovat neuvoteltavissa. Ehdota sopivaa kokonaisuutta ja kerro kompromissi. Älä lisää levyjä.',
    });
  } else if (fins)
    await post('turn', {
      request:
        'Haluan katolle kaksi erikseen leikattavaa hain evää ja pihalle suihkulähteen. Keksi miltä ne näyttävät. Pidä palamäärä hallittavana, taikinalevyjä on vain annettu määrä.',
    });
  else {
    await post('turn', { request: 'Tarvitaan savupiippu.' });
    console.log('First chimney request:', state.proposal?.verdict.fi ?? state.history.at(-1).verdict.fi);
    await post('turn', { request: 'Lisätään paloja. Haluan oikean, ylöspäin avoimen savupiipun.' });
  }
  const p = state.proposal;
  assert.ok(p);
  if (oneSheet) {
    if (p.study) console.log('Study retained', p.study, JSON.stringify(p.design));
    assert.equal(p.study, null);
    assert.equal(p.evaluation.food.length, 1);
    assert.equal(state.settings.food.count, 1);
  }
  if (fins) {
    assert.ok(
      p.design.silhouettes.filter((f) => /^R[0-9]+$/.test(f.on)).length >= 2,
      'two independent physical roof contours',
    );
    assert.ok(
      p.design.forms.some((f) => f.on === 'ground') || p.design.silhouettes.some((f) => f.on === 'ground'),
      'yard feature',
    );
  } else {
    const chimney = p.design.forms.find((f) => /^R\d+$/.test(f.on) && f.walls === 'closed' && !f.lid);
    assert.ok(chimney, 'Expected a hollow upright four-panel chimney');
    assert.equal(p.evaluation.parts.filter((part) => part.frame?.id === chimney.id).length, 4);
  }
  assert.deepEqual(initial, state.design);
  await post('accept', {});
  await post('settings', { settings: { ...state.settings, confirmed: true, layersConfirmed: true } });
  await post('permit', { guide: true });
  await mkdir('test-results', { recursive: true });
  await writeFile(
    'test-results/' + (oneSheet ? 'one-sheet' : fins ? 'fins' : 'chimney') + '-live.zip',
    Buffer.from(await (await fetch(url + 'download')).arrayBuffer()),
  );
  await writeFile(
    'test-results/' + (oneSheet ? 'one-sheet' : fins ? 'fins' : 'chimney') + '-live.json',
    JSON.stringify(
      {
        title: p.title,
        verdict: p.verdict,
        features: p.features,
        assumptions: p.assumptions,
        design: p.design,
      },
      null,
      2,
    ),
  );
  console.log(
    'Accepted:',
    p.title,
    p.verdict,
    p.design.silhouettes,
    p.evaluation.parts.length,
    p.evaluation.food.length,
    p.evaluation.laser.length,
  );
} finally {
  await new Promise((ok) => server.close(ok));
  await rm(dir, { recursive: true, force: true });
}
