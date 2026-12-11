import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFile, mkdir, writeFile, rename, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { evaluate, preview, validateSettings, fittingAlternative } from './layout.js';
import { dimensions, fail, Issue, profileOf } from './geometry.js';
import { inspect } from './inspector.js';
import { packet } from './export.js';
import { keys, t } from './strings.js';
const root = fileURLToPath(new URL('../', import.meta.url));
const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const sample = await json(path.join(root, 'examples/house.json')),
  stock = await json(path.join(root, 'examples/stock.json'));
const archived = await json(path.join(root, 'examples/star-radar.json'));
const shark = await json(path.join(root, 'examples/shark-fountain.json'));
const bi = (k) => ({ fi: t('fi', k), en: t('en', k) });
const initial = () => ({
  house: randomUUID(),
  threadId: null,
  image: null,
  design: sample,
  features: bi('exampleFeatures'),
  assumptions: bi('exampleAssume'),
  verdict: bi('initial'),
  event: 'initial',
  revision: 1,
});
async function imageBytes(data) {
  if (typeof data !== 'string' || data.length > 7_000_000) fail('imageError');
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(data);
  if (!match) fail('imageError');
  const raw = Buffer.from(match[2], 'base64');
  if (raw.length > 5 * 1024 * 1024) fail('imageError');
  try {
    const img = sharp(raw, { limitInputPixels: 16_000_000, failOn: 'warning' }),
      meta = await img.metadata();
    if (meta.format !== match[1] || (meta.pages || 1) > 1) fail('imageError');
    return await img
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
  } catch {
    fail('imageError');
  }
}
async function body(req) {
  if (req.headers['content-type'] !== 'application/json') fail('invalid');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 7_100_000) fail('imageError');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    fail('invalid');
  }
}
const staticFiles = {
  '/': ['public/index.html', 'text/html'],
  '/style.css': ['public/style.css', 'text/css'],
  '/app.js': ['public/app.js', 'text/javascript'],
  '/model.js': ['public/model.js', 'text/javascript'],
  '/strings.js': ['src/strings.js', 'text/javascript'],
  '/issue.js': ['src/issue.js', 'text/javascript'],
  '/forms.js': ['src/forms.js', 'text/javascript'],
  '/geometry.js': ['src/geometry.js', 'text/javascript'],
  '/node_modules/three/src/extras/lib/earcut.js': [
    'node_modules/three/src/extras/lib/earcut.js',
    'text/javascript',
  ],
  '/views.js': ['src/views.js', 'text/javascript'],
  '/layout.js': ['src/layout.js', 'text/javascript'],
  '/three.module.js': ['node_modules/three/build/three.module.js', 'text/javascript'],
  '/three.core.js': ['node_modules/three/build/three.core.js', 'text/javascript'],
  '/example.png': ['examples/sketch.png', 'image/png'],
  '/icon.svg': ['public/icon.svg', 'image/svg+xml'],
};
// Counts and plate assignments belong to the nester. Drop unsolicited
// estimates from model copy before displaying it beside the measured results.
export function designVerdict(verdict, aside) {
  const accounting =
    /(?:taikinalev|piparkakkulev|mallilev|dough sheets?|mock-up sheets?|first sheet|second sheet|third sheet|ensimmäiselle tulevat|toiselle tulevat|kolmannelle tulevat|use the first for|yhteensä [\d]+ pal|[\d]+ pieces in (?:all|total))/i;
  return Object.fromEntries(
    ['fi', 'en'].map((lang) => {
      const sentences = verdict[lang].match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [];
      const line = aside?.[lang];
      const playful =
        typeof line === 'string' && line.length <= 240 && !accounting.test(line) ? line.trim() : '';
      return [
        lang,
        [
          playful,
          sentences
            .filter((s) => !accounting.test(s))
            .join('')
            .trim(),
        ]
          .filter(Boolean)
          .join(' ') || t(lang, 'designReady'),
      ];
    }),
  );
}
function changes(from, to) {
  const before = new Map(from.parts.map((p) => [p.id, p]));
  return {
    parts: to.parts.flatMap((p) => {
      const old = before.get(p.id);
      return old && (old.w !== p.w || old.h !== p.h)
        ? [{ id: p.id, old: [old.w, old.h], now: [p.w, p.h] }]
        : [];
    }),
    added: to.parts.filter((p) => !before.has(p.id)).map((p) => p.id),
    removed: from.parts.filter((p) => !to.parts.some((q) => q.id === p.id)).map((p) => p.id),
    profile: JSON.stringify(from.parts[0].outline) !== JSON.stringify(to.parts[0].outline),
    outside: from.structure.outside.some((v, i) => Math.abs(v - to.structure.outside[i]) > 0.001)
      ? [from.structure.outside, to.structure.outside]
      : null,
    count: [from.parts.length, to.parts.length],
    food: [from.food.length || null, to.food.length || null],
    laser: [from.laser.length || null, to.laser.length || null],
  };
}
export async function makeServer({
  data = path.join(root, '.workshop'),
  output = path.join(root, 'output'),
  inspector = inspect,
} = {}) {
  await mkdir(data, { recursive: true, mode: 0o700 });
  const statefile = path.join(data, 'desk.json');
  let state;
  try {
    state = await json(statefile);
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    state = { seq: 1, lastRevision: 1, threads: {}, history: [initial()], settings: stock };
  }
  const current = () => state.history.at(-1);
  const expose = () => {
    const c = current();
    return {
      seq: state.seq,
      proposal: state.pending
        ? {
            title: state.pending.title,
            design: state.pending.design,
            features: state.pending.features,
            assumptions: state.pending.assumptions,
            verdict: state.pending.verdict,
            evaluation: preview(state.pending.design, state.settings),
            study: state.pending.study,
            delta: state.pending.delta,
          }
        : null,

      revision: c.revision,
      design: c.design,
      settings: state.settings,
      demoBoards: { food: stock.food, laser: stock.laser },
      image: (state.pending ?? c).image ? '/api/sketch?v=' + (state.pending ?? c).house : '/example.png',
      title: c.title,
      features: c.features,
      assumptions: c.assumptions,
      canUndo: state.history.length > 1,
      history: state.history
        .filter((r) => r.house === c.house)
        .slice(-12)
        .map(({ verdict, request, event, delta, revision }) => ({
          verdict,
          request,
          event,
          delta,
          revision,
        })),
      evaluation: preview(c.design, state.settings),
    };
  };
  const save = async (next) => {
    next.seq = state.seq + 1;
    const tmp = statefile + '.tmp';
    await writeFile(tmp, JSON.stringify(next), { mode: 0o600 });
    await rename(tmp, statefile);
    state = next;
  };
  let busy = false;
  async function commit(rec) {
    const from = preview(current().design, state.settings),
      to = evaluate(rec.design, state.settings);
    rec.delta = changes(from, to);
    rec.revision = state.lastRevision + 1;
    await save({
      ...state,
      threads: rec.threadId ? { ...state.threads, [rec.house]: rec.threadId } : state.threads,
      pending: null,
      lastRevision: rec.revision,
      history: [...state.history, rec].slice(-60),
    });
  }
  return http.createServer(async (req, res) => {
    const send = (status, value, mime = 'application/json') => {
      res.writeHead(status, {
        'Content-Type':
          mime + (mime.startsWith('text') || mime === 'application/json' ? '; charset=utf-8' : ''),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
      });
      res.end(mime === 'application/json' ? JSON.stringify(value) : value);
    };
    const host = req.headers.host || '';
    const localPort = req.socket.localPort;
    if (
      !['127.0.0.1', 'localhost', '[::1]'].some((h) => host === h + ':' + localPort) ||
      (req.headers.origin && req.headers.origin !== 'http://' + host)
    )
      return send(403, { code: 'invalid' });
    const url = new URL(req.url, 'http://' + host).pathname;
    try {
      if (req.method === 'GET') {
        if (url === '/api/state') return send(200, expose());
        if (url === '/api/sketch' && (state.pending ?? current()).image)
          return send(
            200,
            await readFile(path.join(data, (state.pending ?? current()).house, 'sketch.png')),
            'image/png',
          );
        if (url === '/api/download' && state.permit?.seq === state.seq) {
          res.setHeader('Content-Disposition', 'attachment; filename="' + state.permit.name + '"');
          return send(200, await readFile(path.join(output, state.permit.name)), 'application/zip');
        }
        if (staticFiles[url]) {
          const [f, m] = staticFiles[url];
          return send(200, await readFile(path.join(root, f)), m);
        }
        return send(404, { code: 'unavailable' });
      }
      if (
        req.method !== 'POST' ||
        ![
          '/api/turn',
          '/api/manual',
          '/api/undo',
          '/api/settings',
          '/api/permit',
          '/api/example',
          '/api/surprise',
          '/api/accept',
          '/api/discard',
        ].includes(url)
      )
        return send(404, { code: 'unavailable' });
      if (busy) return send(409, { code: 'busy' });
      busy = true;
      try {
        const b = await body(req);
        if (b.seq !== state.seq) fail('stale');
        if (!['fi', 'en'].includes(b.lang)) fail('invalid');
        if (
          state.pending &&
          !['/api/surprise', '/api/accept', '/api/discard', '/api/turn', '/api/settings'].includes(url)
        )
          fail('chooseIdea');
        if (url === '/api/accept') {
          if (!state.pending) fail('stale');
          if (state.pending.study) fail('studyOnly');
          await commit(state.pending);
        } else if (url === '/api/discard') {
          await save({ ...state, pending: null });
        } else if (url === '/api/settings') {
          validateSettings(b.settings);
          if (b.fixedStock !== true) evaluate(current().design, b.settings);
          let pending = state.pending;
          if (pending) {
            const candidate = preview(pending.design, b.settings);
            pending = {
              ...pending,
              study: candidate.issue ?? null,
              delta: changes(preview(current().design, b.settings), candidate),
            };
          }
          await save({ ...state, settings: b.settings, pending });
        } else if (url === '/api/undo') {
          if (state.history.length < 2) fail('noUndo');
          preview(state.history.at(-2).design, state.settings);
          await save({ ...state, history: state.history.slice(0, -1) });
        } else if (url === '/api/example') {
          const rec = { ...initial(), event: 'localExample' };
          if (b.variant === 'shark-fountain') Object.assign(rec, shark, { request: bi('sharkArchive') });
          if (b.variant === 'star-radar') {
            Object.assign(rec, archived, {
              features: bi('radarFeatures'),
              assumptions: bi('radarAssume'),
              request: bi('archive'),
            });
          }
          await commit(rec);
        } else if (url === '/api/manual') {
          if (b.choice && !['snow', 'circuits'].includes(b.choice)) fail('invalid');
          const design = b.choice ? { ...current().design, roof: b.choice } : b.design;
          evaluate(design, state.settings);
          const rec = {
            ...current(),
            design,
            event: b.choice ? 'localChoice' : 'manualSaved',
            verdict: bi(b.choice ? 'localChoice' : 'manualSaved'),
            request: b.choice ? bi(b.choice === 'snow' ? 'addSnow' : 'addCircuits') : null,
          };
          if (b.image) {
            const bytes = await imageBytes(b.image);
            rec.house = randomUUID();
            rec.threadId = null;
            rec.image = true;
            const dir = path.join(data, rec.house);
            await mkdir(dir, { mode: 0o700 });
            await writeFile(path.join(dir, 'sketch.png'), bytes, { mode: 0o600 });
          }
          rec.features = Object.fromEntries(
            ['fi', 'en'].map((l) => [
              l,
              ['facade', 'roof', 'sides'].map((k) => t(l, design[k])).join(', ') + '.',
            ]),
          );
          rec.assumptions = Object.fromEntries(
            ['fi', 'en'].map((l) => [l, t(l, design.opening ? 'rearOpen' : 'rearEngraved')]),
          );
          await commit(rec);
        } else if (url === '/api/permit') {
          const name =
            'PP-007-R' + current().revision + '-' + b.lang + '-' + randomUUID().slice(0, 8) + '.zip';
          const bytes = packet({
            design: current().design,
            settings: state.settings,
            lang: b.lang,
            revision: current().revision,
            guide: b.guide !== false,
            concept: current().title ? { title: current().title, verdict: current().verdict } : null,
          });
          await mkdir(output, { recursive: true });
          await writeFile(path.join(output, name), bytes, { flag: 'wx' });
          await save({ ...state, permit: { name, seq: state.seq + 1 } });
          return send(200, { ...expose(), download: '/api/download', name });
        } else {
          const surprise = url === '/api/surprise',
            fresh = !surprise && b.first === true;
          if (
            !surprise &&
            !fresh &&
            (typeof b.request !== 'string' || !b.request.trim() || b.request.length > 1500)
          )
            fail('empty');
          const c = (!fresh && state.pending) || current(),
            house = fresh ? randomUUID() : c.house,
            dir = path.join(data, house);
          const previousSketch = c.image
            ? path.join(data, c.house, 'sketch.png')
            : path.join(root, 'examples/sketch.png');
          const threadId = fresh ? null : state.threads?.[house] || c.threadId;
          const bytes =
            fresh || !threadId
              ? b.image
                ? await imageBytes(b.image)
                : await readFile(previousSketch)
              : null;
          await mkdir(dir, { recursive: true, mode: 0o700 });
          const image = path.join(dir, 'sketch.png');
          if (bytes) await writeFile(image, bytes, { mode: 0o600 });
          let proposed;
          try {
            // Fixed stock can make the current size impossible. In that case the
            // inspector may negotiate a different size as a reviewable proposal.
            const stockIssue = (issue) => ['stockSmall', 'addSheet'].includes(issue?.code);
            let stockTradeoff = stockIssue(preview(c.design, state.settings).issue);
            const context = {
              dir,
              threadId,
              image: bytes ? image : null,
              design: c.design,
              settings: state.settings,
              language: b.lang,
              request: fresh ? t(b.lang, 'interpret') : surprise ? t(b.lang, 'surprise') : b.request,
              surprise,
              previous: state.ideas?.[house] || [],
              resizeExample: stockTradeoff ? fittingAlternative(c.design, state.settings) : null,
              allowResize: !surprise && b.allowResize === true,
              stockTradeoff,
            };
            proposed = await inspector(context);
            const structureKey = (design) =>
              JSON.stringify([
                design.base ?? 'cottage',
                (design.forms ?? []).map((f) => [
                  f.id,
                  f.on,
                  f.x,
                  f.z,
                  f.width,
                  f.depth,
                  f.height,
                  f.walls,
                  f.lid,
                ]),
                design.silhouettes ?? [],
              ]);
            const validatePhysical = (candidate) => {
              evaluate(candidate, state.settings);
              if (surprise && structureKey(candidate) === structureKey(c.design)) fail('ideaError');
            };
            let study = null;
            const seenIssues = new Set();
            for (let attempt = 0; ; attempt++) {
              try {
                validatePhysical(proposed.proposal.design);
                break;
              } catch (err) {
                if (!(err instanceof Issue)) throw err;
                const signature = JSON.stringify([err.code, err.args]);
                if (attempt >= 2 || seenIssues.has(signature)) {
                  if (err.code === 'ideaError') throw err;
                  const draft = preview(proposed.proposal.design, state.settings);
                  if (!draft.issue) throw err;
                  study = draft.issue;
                  break;
                }
                seenIssues.add(signature);
                stockTradeoff ||= stockIssue(err);
                const rejected = proposed.proposal.design;
                proposed = await inspector({
                  ...context,
                  stockTradeoff,
                  resizeExample: stockTradeoff ? fittingAlternative(rejected, state.settings) : null,
                  threadId: proposed.threadId,
                  image: null,
                  request:
                    context.request +
                    '\nThe deterministic desk rejected the last draft: ' +
                    t('en', err.code, err.args) +
                    '. Repair this specific issue on the same thread. Preserve the requested physical features, measured stock, and all independent parts. Prior draft: ' +
                    JSON.stringify(rejected),
                });
              }
            }
            const p = proposed.proposal;
            for (const k of ['features', 'assumptions', 'verdict'])
              if (
                !['fi', 'en'].every(
                  (l) => typeof p?.[k]?.[l] === 'string' && p[k][l].trim() && p[k][l].length <= 1200,
                )
              )
                fail('badDesign');
            if (
              (!stockTradeoff &&
                (surprise || b.allowResize !== true) &&
                dimensions.some((k) => p.design[k] !== c.design[k])) ||
              (b.allowHole !== true && p.design.opening && !c.design.opening) ||
              (surprise && p.design.opening !== c.design.opening)
            )
              fail('resizeError');
            const rec = {
              title: p.title,
              study,
              house,
              image: fresh || c.image,
              threadId: proposed.threadId,
              design: p.design,
              features: p.features,
              assumptions: p.assumptions,
              verdict: designVerdict(p.verdict, p.aside),
              event: 'codex',
              request: fresh ? null : surprise ? bi('surprise') : b.request,
            };
            const changedProfile =
              JSON.stringify(profileOf(c.design)) !== JSON.stringify(profileOf(p.design)) ||
              structureKey(c.design) !== structureKey(p.design);
            if (
              study ||
              surprise ||
              dimensions.some((k) => p.design[k] !== c.design[k]) ||
              (!fresh && (state.pending || changedProfile))
            ) {
              if (
                !['fi', 'en'].every(
                  (l) => typeof p.title?.[l] === 'string' && p.title[l].trim() && p.title[l].length < 150,
                )
              )
                fail('badDesign');
              rec.delta = changes(
                preview(current().design, state.settings),
                preview(p.design, state.settings),
              );
              await save({
                ...state,
                pending: rec,
                threads: { ...state.threads, [house]: rec.threadId },
                ideas: {
                  ...state.ideas,
                  [house]: [
                    ...(state.ideas?.[house] || []),
                    {
                      title: p.title.en,
                      base: p.design.base,
                      forms: p.design.forms,
                      silhouettes: p.design.silhouettes,
                      roofline: profileOf(p.design),
                    },
                  ].slice(-4),
                },
              });
            } else await commit(rec);
          } catch (e) {
            if (fresh) await rm(dir, { recursive: true, force: true });
            if (e instanceof Issue) throw e;
            console.error('Inspector turn failed:', e.name);
            fail('codexError');
          }
        }
        return send(200, expose());
      } finally {
        busy = false;
      }
    } catch (e) {
      return send(e instanceof Issue ? 422 : 500, {
        code: keys.includes(e.code) ? e.code : 'invalid',
        args: e.args || {},
      });
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 4377),
    server = await makeServer();
  server.listen(port, '127.0.0.1', () => console.log('Piparkakkutarkastamo  http://127.0.0.1:' + port));
}
