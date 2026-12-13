import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFile, mkdir, writeFile, rename, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { evaluate, preview as previewDesign, validateSettings, fittingAlternative } from './layout.js';
import { dimensions, fail, Issue, profileOf } from './geometry.js';
import { inspect } from './inspector.js';
import { reviewDesign } from './design-review.js';
import { packet } from './export.js';
import { keys, t } from './strings.js';
const root = fileURLToPath(new URL('../', import.meta.url));
const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const sample = await json(path.join(root, 'examples/house.json')),
  stock = await json(path.join(root, 'examples/stock.json'));
const archived = await json(path.join(root, 'examples/star-radar.json'));
const shark = await json(path.join(root, 'examples/shark-fountain.json'));
const starWorks = await json(path.join(root, 'examples/star-works.json'));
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
  '/workshop.webp': ['public/workshop.webp', 'image/webp'],
  '/young-serif.woff2': ['node_modules/@fontsource/young-serif/files/young-serif-latin-400-normal.woff2', 'font/woff2'],
  '/dm-sans.woff2': ['node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2', 'font/woff2'],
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
          sentences
            .filter((s) => !accounting.test(s))
            .join('')
            .trim(),
          playful,
        ]
          .filter(Boolean)
          .join(' ') || t(lang, 'designReady'),
      ];
    }),
  );
}
// Only these fields travel with an alternative. Its house, sketch and thread
// belong to the same brief, and the pair never contains nested alternatives.
function designFields({ design, title, features, assumptions, nextIdeas, verdict, aside }) {
  return {
    design,
    title,
    features,
    assumptions,
    nextIdeas: nextIdeas ?? [],
    verdict: aside ? designVerdict(verdict, aside) : verdict,
  };
}
function structureKey(d) {
  return JSON.stringify([
    d.base ?? 'cottage',
    (d.forms ?? []).map((f) => [f.id, f.on, f.x, f.z, f.width, f.depth, f.height, f.walls, f.lid]),
    (d.silhouettes ?? []).map((p) => [
      p.id,
      p.on,
      p.x,
      p.z,
      p.width,
      p.height,
      p.direction,
      p.crest.map((k) => [k.x, k.y]),
    ]),
  ]);
}
function differentBuildings(a, b) {
  return (
    structureKey(a) !== structureKey(b) ||
    dimensions.some((k) => a[k] !== b[k]) ||
    (a.base !== 'free' && JSON.stringify(profileOf(a)) !== JSON.stringify(profileOf(b)))
  );
}
function validTitle(title) {
  return ['fi', 'en'].every(
    (l) => typeof title?.[l] === 'string' && title[l].trim() && title[l].length < 150,
  );
}
function placements(before, after) {
  const members = (d) => [...(d.forms ?? []), ...(d.silhouettes ?? [])];
  const old = new Map(members(before).map((p) => [p.id, p]));
  return members(after).flatMap((p) => {
    const previous = old.get(p.id);
    if (!previous)
      return [{ id: p.id, on: p.on, size: [p.width, p.depth, p.height].filter((n) => n !== undefined) }];
    if (previous.on !== p.on) return [{ id: p.id, on: p.on, wasOn: previous.on }];
    if (previous.x !== p.x || previous.z !== p.z)
      return [{ id: p.id, on: p.on, dx: p.x - previous.x, dz: p.z - previous.z }];
    return [];
  });
}
function changes(from, to, oldDesign, design) {
  const before = new Map(from.parts.map((p) => [p.id, p]));
  return {
    placements: placements(oldDesign, design),
    engraved: to.parts
      .filter((p) => before.has(p.id) && (JSON.stringify(p.lines) !== JSON.stringify(before.get(p.id).lines) ||
        JSON.stringify(p.circles) !== JSON.stringify(before.get(p.id).circles)))
      .map((p) => p.id),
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
  let state,
    stage = null,
    repairAttempt = 0;
  try {
    state = await json(statefile);
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    state = { seq: 1, lastRevision: 1, threads: {}, history: [initial()], settings: stock };
  }
  const current = () => state.history.at(-1);
  // Revisions and settings are replaced on every edit. Reuse the measured
  // layout while showing, comparing and accepting the same revision.
  const layouts = new WeakMap();
  function preview(design, settings) {
    const saved = layouts.get(design);
    if (saved?.settings === settings) return saved.result;
    const result = previewDesign(design, settings);
    layouts.set(design, { settings, result });
    return result;
  }
  function checkedLayout(design) {
    const saved = layouts.get(design);
    if (saved?.settings === state.settings && !saved.result.issue) return saved.result;
    const result = evaluate(design, state.settings);
    layouts.set(design, { settings: state.settings, result });
    return result;
  }
  const expose = () => {
    const c = current();
    return {
      seq: state.seq,
      proposal: state.pending
        ? {
            image: state.pending.image ? '/api/sketch?v=' + state.pending.house : '/example.png',
            title: state.pending.title,
            otherTitle:
              state.pending.other &&
              (state.pending.house !== c.house || differentBuildings(state.pending.other.design, c.design))
                ? state.pending.other.title
                : null,
            design: state.pending.design,
            features: state.pending.features,
            assumptions: state.pending.assumptions,
            verdict: state.pending.verdict,
            nextIdeas: state.pending.nextIdeas ?? [],
            evaluation: preview(state.pending.design, state.settings),
            study: state.pending.study,
            delta: state.pending.delta,
          }
        : null,

      revision: c.revision,
      design: c.design,
      settings: state.settings,
      demoBoards: { food: stock.food, laser: stock.laser },
      image: c.image ? '/api/sketch?v=' + c.house : '/example.png',
      title: c.title,
      otherTitle: c.other?.title,
      nextIdeas: c.nextIdeas ?? (c.event === 'initial' ? [bi('chimneyBrief'), bi('roofMarkBrief')] : []),
      features: c.features,
      assumptions: c.assumptions,
      canUndo: state.history.length > 1,
      history: state.history
        .filter((r) => r.house === c.house)
        .slice(-12)
        .map(({ verdict, request, event, delta, revision }) => ({
          verdict: event === 'initial' ? bi('initial') : verdict,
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
  let activeTurn = null;
  async function commit(rec) {
    const from = preview(current().design, state.settings),
      to = checkedLayout(rec.design);
    rec.delta = changes(from, to, current().design, rec.design);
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
        if (url === '/api/examples') return send(200, {
          example: sample, archive: archived.design, sharkArchive: shark.design, starWorks: starWorks.design,
        });
        if (url === '/api/progress') return send(200, { stage, repairAttempt });
        if (url === '/api/state') return send(200, expose());
        if (url === '/api/sketch') {
          const id = new URL(req.url, 'http://' + host).searchParams.get('v');
          const active = [state.pending, current()].find((rec) => rec?.image && rec.house === id);
          if (!active) return send(404, { code: 'unavailable' });
          return send(200, await readFile(path.join(data, active.house, 'sketch.png')), 'image/png');
        }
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
      // The stop button belongs to the tab that started this specific turn.
      // It must bypass the write lock without cancelling a later request.
      if (req.method === 'POST' && url === '/api/cancel') {
        const { turnId } = await body(req);
        if (!turnId || activeTurn?.id !== turnId) return send(409, { code: 'stale' });
        activeTurn.controller.abort();
        return send(200, { cancelled: true });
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
          '/api/alternative',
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
          ![
            '/api/surprise',
            '/api/accept',
            '/api/discard',
            '/api/turn',
            '/api/settings',
            '/api/alternative',
          ].includes(url)
        )
          fail('chooseIdea');
        if (url === '/api/alternative') {
          const source = state.pending ?? current();
          if (!source.other) fail('unavailable');
          const candidate = preview(source.other.design, state.settings);
          await save({
            ...state,
            pending: {
              ...source,
              ...source.other,
              other: designFields(source),
              study: candidate.issue ?? null,
              delta: changes(
                preview(current().design, state.settings),
                candidate,
                current().design,
                source.other.design,
              ),
            },
          });
        } else if (url === '/api/accept') {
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
              delta: changes(
                preview(current().design, b.settings),
                candidate,
                current().design,
                pending.design,
              ),
            };
          }
          await save({ ...state, settings: b.settings, pending });
        } else if (url === '/api/undo') {
          if (state.history.length < 2) fail('noUndo');
          preview(state.history.at(-2).design, state.settings);
          await save({ ...state, history: state.history.slice(0, -1) });
        } else if (url === '/api/example') {
          const rec = { ...initial(), event: 'localExample' };
          if (b.variant === 'star-works') Object.assign(rec, starWorks);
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
            other: null,
            design,
            nextIdeas: [],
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
            ['fi', 'en'].map((l) => [
              l,
              t(
                l,
                design.opening
                  ? 'rearOpen'
                  : design.rear === 'plain'
                    ? 'rearPlain'
                    : design.rear === 'sketchMotif'
                      ? 'rearDrawn'
                      : 'rearEngraved',
              ),
            ]),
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
          const controller = new AbortController();
          const { signal } = controller;
          activeTurn = { id: b.turnId, controller };
          res.once('close', () => {
            if (!res.writableEnded) controller.abort();
          });
          if (res.destroyed) controller.abort();
          if (
            !surprise &&
            (b.request !== undefined || !fresh) &&
            (typeof b.request !== 'string' || b.request.length > 1500 || (!fresh && !b.request.trim()))
          )
            fail('empty');
          const brief = surprise ? t(b.lang, 'surprise') : b.request?.trim() || t(b.lang, 'interpret');
          const shown = (b.fromCurrent !== true && state.pending) || current();
          // A new drawing gets a clean scale reference, independent of the last house.
          const c = fresh
              ? {
                  ...shown,
                  design: {
                    ...sample,
                    facade: 'plain',
                    sides: 'plain',
                    roof: 'plain',
                    rear: 'plain',
                  },
                }
              : shown,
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
              signal,
              dir,
              threadId,
              image: bytes ? image : null,
              design: c.design,
              settings: state.settings,
              language: b.lang,
              request: brief,
              fresh,
              allowHole: b.allowHole === true && !surprise,
              surprise,
              previous: state.ideas?.[house] || [],
              resizeExample: stockTradeoff ? fittingAlternative(c.design, state.settings) : null,
              allowResize: !surprise && b.allowResize === true,
              stockTradeoff,
            };
            stage = 'drawing';
            signal.throwIfAborted();
            proposed = await inspector(context);
            signal.throwIfAborted();
            const validatePhysical = (candidate) => {
              const ev = checkedLayout(candidate);
              if (surprise && structureKey(candidate) === structureKey(c.design)) fail('ideaError');
              return ev;
            };
            const checkReply = (p) => {
              if (!p?.design) fail('badDesign');
              if (p.title !== undefined && !validTitle(p.title)) fail('badDesign');
              for (const k of ['features', 'assumptions', 'verdict'])
                if (
                  !['fi', 'en'].every(
                    (l) => typeof p?.[k]?.[l] === 'string' && p[k][l].trim() && p[k][l].length <= 1200,
                  )
                )
                  fail('badDesign');
              if (
                (!fresh && !stockTradeoff &&
                  dimensions.some((k) => {
                    if (p.design[k] === c.design[k]) return false;
                    if (surprise) return true;
                    if (b.allowResize === true) return false;
                    const quote = p.sizeRequests?.[k];
                    return typeof quote !== 'string' || !quote.trim() || !brief.includes(quote.trim());
                  })) ||
                (b.allowHole !== true && p.design.opening && !c.design.opening) ||
                (surprise && p.design.opening !== c.design.opening)
              )
                fail('resizeError');
              if (
                p.nextIdeas !== undefined &&
                (!Array.isArray(p.nextIdeas) ||
                  p.nextIdeas.length > 2 ||
                  p.nextIdeas.some(
                    (idea) =>
                      !['fi', 'en'].every(
                        (l) => typeof idea?.[l] === 'string' && idea[l].trim() && idea[l].length <= 240,
                      ),
                  ))
              )
                fail('badDesign');
            };
            const validatedReading = (draft) => {
              checkReply(draft);
              if (!validTitle(draft.title)) fail('badDesign');
              return { draft, evaluation: validatePhysical(draft.design) };
            };
            const repair = (draft, error, tradeoff) =>
              inspector({
                ...context,
                repairing: true,
                failedProposal: draft,
                stockTradeoff: tradeoff,
                resizeExample: tradeoff ? fittingAlternative(draft.design, state.settings) : null,
                threadId: proposed.threadId,
                image: null,
                problem: {
                  code: error.code,
                  ...error.args,
                  message: t('en', error.code, error.args),
                },
              });
            let alternative = null,
              rejectedReading = null;
            if (surprise && proposed.alternative) {
              try {
                alternative = validatedReading(proposed.alternative);
              } catch (err) {
                if (!(err instanceof Issue)) throw err;
                rejectedReading = { draft: proposed.alternative, err };
              }
            }
            let study = null,
              evaluation;
            const failedDrafts = new Set();
            for (let attempt = 0; ; attempt++) {
              try {
                checkReply(proposed.proposal);
                evaluation = validatePhysical(proposed.proposal.design);
                break;
              } catch (err) {
                if (!(err instanceof Issue)) throw err;
                if (alternative) {
                  rejectedReading = { draft: proposed.proposal, err };
                  proposed = { ...proposed, proposal: alternative.draft };
                  evaluation = alternative.evaluation;
                  alternative = null;
                  break;
                }
                if (err.code === 'resizeError' || (err.code === 'badDesign' && !proposed.proposal?.design))
                  throw err;
                // Several independent details on one panel can fail the same
                // check. Stop on an actual cycle, not a repeated error code.
                const signature = JSON.stringify([err.code, err.args, proposed.proposal.design]);
                if (attempt >= 5 || failedDrafts.has(signature)) {
                  if (err.code === 'ideaError') throw err;
                  const draft = preview(proposed.proposal.design, state.settings);
                  if (!draft.issue) throw err;
                  study = draft.issue;
                  break;
                }
                failedDrafts.add(signature);
                stockTradeoff ||= stockIssue(err);
                stage = 'repairing';
                repairAttempt++;
                proposed = await repair(proposed.proposal, err, stockTradeoff);
                signal.throwIfAborted();
              }
            }
            // Once one model fits, allow its sibling one targeted correction.
            // A second reading cannot grant itself new size or cut permissions.
            if (!study && rejectedReading && rejectedReading.err.code !== 'resizeError') {
              stage = 'repairing';
              repairAttempt++;
              try {
                const corrected = await repair(rejectedReading.draft, rejectedReading.err, stockTradeoff);
                alternative = validatedReading(corrected.proposal);
              } catch (err) {
                signal.throwIfAborted();
                console.warn('Using one validated reading:', err.code || err.name);
              }
            }
            let p = proposed.proposal,
              other = null;
            checkReply(p);
            // Re-read the same drawing against an actual valid assembly. Keep a
            // buildable draft in hand throughout this optional editorial turn.
            if (!study && (fresh || surprise)) {
              stage = 'reviewing';
              const reviewed = await reviewDesign({
                draft: p,
                alternative,
                evaluation,
                inspector,
                context: { ...context, image, threadId: proposed.threadId, stockTradeoff },
                validate(refinement) {
                  checkReply(refinement);
                  validatePhysical(refinement.design);
                  if (!validTitle(refinement.title)) fail('badDesign');
                },
              });
              p = reviewed.chosen;
              other = reviewed.other;
            }
            // From here the result is being committed. A late cancellation
            // cannot be acknowledged after this point.
            signal.throwIfAborted();
            activeTurn = null;
            const rec = {
              ...designFields(p),
              other: other && differentBuildings(other.design, p.design) ? designFields(other) : null,
              study,
              house,
              image: fresh || c.image,
              threadId: proposed.threadId,
              event: 'codex',
              request: surprise ? bi('surprise') : b.request?.trim() || null,
            };
            const changedProfile = differentBuildings(c.design, p.design);
            if (
              study ||
              surprise ||
              dimensions.some((k) => p.design[k] !== c.design[k]) ||
              (!fresh && (state.pending || changedProfile))
            ) {
              if (!validTitle(p.title)) fail('badDesign');
              rec.delta = changes(
                preview(current().design, state.settings),
                preview(p.design, state.settings),
                current().design,
                p.design,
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
            if (signal.aborted) return send(200, { code: 'cancelled' });
            if (e instanceof Issue) throw e;
            console.error('Inspector turn failed:', e.name);
            fail('codexError');
          }
        }
        return send(200, expose());
      } finally {
        activeTurn = null;
        stage = null;
        repairAttempt = 0;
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
    server = await makeServer({
      data: process.env.WORKSHOP_DATA ? path.resolve(process.env.WORKSHOP_DATA) : undefined,
    });
  server.listen(port, '127.0.0.1', () => console.log('Piparkakkutarkastamo  http://127.0.0.1:' + port));
}
