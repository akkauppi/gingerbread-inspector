import { mkdtemp, copyFile, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { inspect } from '../src/inspector.js';
const dir = await mkdtemp(join(tmpdir(), 'gingerbread-live-'));
const image = join(dir, 'sketch.png');
await copyFile(resolve('examples/sketch.png'), image);
const load = async (file) => JSON.parse(await readFile(file, 'utf8'));
const context = {
  dir,
  design: await load('examples/house.json'),
  settings: await load('examples/stock.json'),
  language: 'fi',
  allowResize: false,
};
const first = await inspect({ ...context, image, request: 'Tulkitse luonnos.' });
console.log('Image turn:', first.proposal.features.fi);
const edit = await inspect({
  ...context,
  threadId: first.threadId,
  design: first.proposal.design,
  language: 'en',
  request: 'Give my roof snowflakes.',
});
if (first.threadId !== edit.threadId || edit.proposal.design.roof !== 'snow')
  throw Error('Resumed edit mismatch');
console.log('Same thread, roof=snow:', edit.proposal.verdict.en);
