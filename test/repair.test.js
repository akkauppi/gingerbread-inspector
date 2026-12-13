import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeServer } from '../src/server.js';

test('a drawing can recover from a wrong wall ID and successive clearance errors on that wall', async (t) => {
  const data = await mkdtemp(join(tmpdir(), 'workshop-repair-'));
  t.after(() => rm(data, { recursive: true, force: true }));
  const errors = [];
  const title = { en: 'Terrace', fi: 'Terassi' };
  const server = await makeServer({
    data,
    async inspector(context) {
      if (context.review) return { selection: 'primary', refinement: null };
      assert.equal(context.request, 'Tulkitse luonnos');
      if (context.repairing) {
        assert.equal(context.threadId, 'drawing');
        errors.push(context.problem);
        const proposal = structuredClone(context.failedProposal);
        const mark = proposal.design.sketchMarks[0];
        if (errors.length === 1) mark.target = 'F1-F';
        else mark.points[0].x += 0.01;
        return { threadId: 'drawing', proposal };
      }
      const design = {
        ...context.design,
        base: 'free',
        forms: [{
          id: 'F1', on: 'ground', x: 0, z: 0, width: 100, depth: 60, height: 50,
          walls: 'closed', lid: true, detail: 'plain',
        }],
        sketchMarks: [{ target: 'F1-A', points: [{ x: 0.005, y: 0.2 }, { x: 0.2, y: 0.5 }] }],
      };
      return {
        threadId: 'drawing',
        proposal: { design, title, features: title, verdict: title, assumptions: title },
      };
    },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port + '/api/';
  const first = await (await fetch(base + 'state')).json();
  const response = await fetch(base + 'turn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ seq: first.seq, lang: 'fi', first: true }),
  });
  const state = await response.json();
  assert.equal(response.status, 200, state.code);
  assert.deepEqual(errors.map(({ code, id }) => [code, id]), [
    ['missingMarkOwner', 'F1-A'],
    ['clearance', 'F1-F'],
    ['clearance', 'F1-F'],
  ]);
  const result = state.proposal ?? state;
  assert.ok(!result.evaluation.issue);
  assert.equal(result.evaluation.parts.find((p) => p.id === 'F1-F').lines.length, 1);
});
