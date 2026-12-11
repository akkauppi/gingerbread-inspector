import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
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
    turns.push({ thread: result.threadId, review: Boolean(ctx.review) });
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
  const bytes = await readFile(new URL('../examples/sketch.png', import.meta.url));
  await post('turn', { first: true, lang: 'fi', image: 'data:image/png;base64,' + bytes.toString('base64') });
  if (state.proposal) await post('accept', { lang: 'fi' });
  assert.ok(
    turns.some((t) => t.review),
    'The drawing alone gets an assembled visual review.',
  );
  assert.ok(state.nextIdeas.length);
  console.log('Sketch alone:', state.title.en, state.history.at(-1).verdict.en);
  console.log(
    'Actual parts:',
    state.evaluation.parts.map((p) => p.id).join(', '),
    '· boards:',
    state.evaluation.food.length,
    state.evaluation.laser.length,
  );
  const original = state.design;
  const roof = original.roof === 'snow' ? 'circuits' : 'snow';
  await post('turn', {
    lang: 'en',
    request: roof === 'snow' ? 'Give my roof snowflakes.' : 'Give my roof circuit traces.',
  });
  assert.equal(state.proposal, null);
  assert.equal(state.design.roof, roof);
  assert.deepEqual({ ...state.design, roof: original.roof }, original);
  assert.equal(new Set(turns.map((t) => t.thread)).size, 1);
  console.log('Same house and thread. Roof:', roof, '·', state.history.at(-1).verdict.en);
} finally {
  if (server.listening) await new Promise((ok) => server.close(ok));
  await rm(dir, { recursive: true, force: true });
}
