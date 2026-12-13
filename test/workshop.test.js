import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { evaluate, nest, placePoints } from '../src/layout.js';
import { ids, world, round, ribbon, panels, edges, pathDistance } from '../src/geometry.js';
import { projectFaces } from '../src/views.js';
import { fabrication, packet, templates } from '../src/export.js';
import { keys, t } from '../src/strings.js';

const load = (k) => JSON.parse(readFileSync(new URL('../examples/' + k + '.json', import.meta.url)));
const d = load('house'),
  s = load('stock'),
  ready = { ...s, confirmed: true, layersConfirmed: true };
const near = (a, b, tol = 0.005) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);
const issue = (fn, k) => assert.throws(fn, (e) => e.code === k);
const decode = (bytes) => Buffer.from(bytes).toString('latin1');
const coords = (path) => [...path.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => m.slice(1).map(Number));
const group = (xml, id) => xml.match(new RegExp('<g id="' + id + '"[^>]*>([\\s\\S]*?)</g>'))[1];
const paths = (xml) => [...xml.matchAll(/<path d="([^"]*)"\/>/g)].map((m) => m[1]);
const pointKey = ([x, y]) => round(x) + ',' + round(y);

test('six butt-jointed panels retain the same cut files at different thicknesses', () => {
  const a = evaluate(d, s),
    b = evaluate(d, { ...s, minT: 3, maxT: 10, mockT: 4 });
  assert.deepEqual(
    a.parts.map((p) => p.id),
    ids,
  );
  assert.deepEqual(a.parts, b.parts);
  assert.deepEqual(a.food, b.food);
  assert.deepEqual(a.laser, b.laser);
  assert.equal(fabrication(a.laser[0], a.parts, s), fabrication(b.laser[0], b.parts, s));
  assert.notDeepEqual(a.structure.high, b.structure.high);
  assert.equal(a.structure.food.sets, 64);
  assert.equal(a.structure.mock.sets, 1);
  near(a.structure.food.overhang, d.endExtension - s.maxT);
  near(a.structure.food.bearing, s.minT);
  near(a.structure.food.corner, s.minT);
  near(a.structure.food.interior, d.width - 2 * s.maxT);
  near(a.structure.mock.overhang, d.endExtension * s.scale - s.mockT);
  const ts = [s.minT, s.maxT, s.maxT, s.minT, s.maxT, s.minT],
    face = a.parts[0],
    roof = a.parts[5];
  near(world(d, face, [0, 0], ts, true)[2] - world(d, face, [0, 0], ts, false)[2], s.minT);
  const [x, y] = world(d, roof, [0, 0], ts, false);
  near(y, d.wall + d.rise * (1 - x / (d.width / 2)));
  const views = projectFaces(d, a.parts, ts, 0.72, 0.44, 0),
    exploded = projectFaces(d, a.parts, ts, 0.72, 0.44, 36);
  assert.notDeepEqual(views, exploded);
  issue(() => evaluate(d, { ...s, maxT: 13 }), 'bearing');
});

test('each layout fits true outlines with its own rotation, gaps, bed and margins', () => {
  const config = {
    ...s,
    laser: { ...s.laser, width: 100, height: 155, count: 6, margin: 4 },
    bedWidth: 98,
    bedHeight: 153,
  };
  const a = evaluate(d, config);
  assert.ok(a.laser.length > 1);
  assert.deepEqual(a.food, evaluate(d, s).food);
  assert.equal(a.laser.flatMap((b) => b.items).length, 6);
  assert.ok(a.laser.some((sh) => sh.items.some((it) => it.rot)));
  for (const sh of a.laser) {
    assert.equal(sh.width, 98);
    assert.equal(sh.height, 153);
    for (const [i, it] of sh.items.entries()) {
      for (const [x, y] of it.poly)
        assert.ok(x >= 4 - 1e-8 && y >= 4 - 1e-8 && x <= 94 + 1e-8 && y <= 149 + 1e-8);
      for (const other of sh.items.slice(0, i))
        assert.ok(pathDistance(it.poly, other.poly) >= config.laser.gap - 1e-8);
    }
  }
  issue(() => evaluate(d, { ...config, laser: { ...config.laser, rotate: false } }), 'stockSmall');
  const stock = {
    ...s.food,
    width: 15,
    height: 15,
    count: 1,
    extra: [{ width: 315, height: 230, count: 2 }],
  };
  assert.equal(nest(panels(d), { ...s, food: stock }, 'food').length, 2);
});
test('small stock reports a specific panel and localized stock remedy', () => {
  const orig = structuredClone(d);
  for (const key of ['food', 'laser']) {
    assert.throws(
      () => evaluate(d, { ...s, [key]: { ...s[key], width: 25, height: 25 } }),
      (e) => {
        assert.equal(e.code, 'stockSmall');
        assert.ok(ids.includes(e.args.id) && e.args.width > 25);
        for (const lang of ['en', 'fi']) assert.match(t(lang, e.code, e.args), new RegExp(e.args.id));
        assert.match(t('fi', e.code, e.args), /käyttöalaa/);
        assert.match(t('en', e.code, e.args), /needs at least/);
        return true;
      },
    );
  }
  assert.deepEqual(d, orig);
  issue(() => evaluate(d, { ...s, food: { ...s.food, count: 1 } }), 'addSheet');
});
test('SVGs contain precisely approved paths in two calibrated colours across nesting and rotation', () => {
  for (const mode of ['line', 'fill']) {
    const cfg = {
      ...s,
      mode,
      cut: '#123456',
      engrave: '#8899aa',
      laser: { ...s.laser, width: 108, height: 158, count: 6 },
    };
    const ev = evaluate({ ...d, opening: true, facade: 'bakery' }, cfg);
    let openings = 0,
      rotations = 0;
    for (const sh of ev.laser) {
      const xml = fabrication(sh, ev.parts, cfg);
      assert.deepEqual([...new Set(xml.match(/#[\da-f]{6}/gi))].sort(), [cfg.cut, cfg.engrave].sort());
      assert.equal((xml.match(/<g /g) || []).length, 2);
      assert.doesNotMatch(xml, /<(?:text|image|use|rect|line|polyline|polygon|circle)\b/);
      assert.ok(
        xml.includes(
          'width="' +
            sh.width +
            'mm" height="' +
            sh.height +
            'mm" viewBox="0 0 ' +
            sh.width +
            ' ' +
            sh.height +
            '"',
        ),
      );
      const cuts = paths(group(xml, 'CUT')),
        marks = paths(group(xml, 'ENGRAVE')),
        expectedHoles = [],
        expectedPerimeters = [],
        expectedMarks = [];
      assert.ok(cuts.every((path) => path.endsWith(' Z')));
      assert.ok(marks.every((path) => path.endsWith(' Z') === (mode === 'fill')));
      const seen = new Set();
      for (const c of cuts)
        for (const edge of edges(coords(c))) {
          const k = edge.map(pointKey).sort().join('/');
          assert.ok(!seen.has(k));
          seen.add(k);
        }
      for (const item of sh.items) {
        if (item.rot) rotations++;
        const p = ev.parts.find((p) => p.id === item.id);
        const map = (points) =>
          points.map(([x, y]) =>
            item.rot
              ? [round(item.x + (p.h - y) * cfg.scale), round(item.y + x * cfg.scale)]
              : [round(item.x + x * cfg.scale), round(item.y + y * cfg.scale)],
          );
        expectedPerimeters.push(map(p.outline));
        expectedHoles.push(...p.holes.map(map));
        openings += p.holes.length;
        expectedMarks.push(...p.lines.map((l) => map(mode === 'fill' ? ribbon(l) : l)));
      }
      assert.deepEqual(cuts.map(coords), [...expectedHoles, ...expectedPerimeters]);
      assert.deepEqual(marks.map(coords), expectedMarks);
    }
    assert.equal(openings, 1);
    assert.ok(rotations > 0);
  }
});
test('minimum detail, material webs and calibrated setup gate manufacturing', () => {
  for (const [cfg, code] of [
    [{ mode: 'unset' }, 'modeError'],
    [{ cut: '#0000FF' }, 'colors'],
    [{ minDetail: 3 }, 'detail'],
    [{ cutClearance: 18 }, 'clearance'],
  ])
    issue(() => evaluate(d, { ...s, ...cfg }), code);
  issue(() => evaluate({ ...d, opening: true }, { ...s, foodWeb: 50 }), 'fragile');
  for (const k of ['confirmed', 'layersConfirmed'])
    issue(
      () => packet({ design: d, settings: { ...ready, [k]: false }, lang: 'en', revision: 4 }),
      'confirmError',
    );
});
test('sketch-specific linework belongs to the outward face and passes the same detail tests', () => {
  const custom = {
    ...d,
    facade: 'sketchMotif',
    sketchMarks: [
      {
        target: 'facade',
        points: [
          { x: 0.25, y: 0.75 },
          { x: 0.32, y: 0.47 },
          { x: 0.43, y: 0.55 },
          { x: 0.58, y: 0.55 },
          { x: 0.68, y: 0.47 },
          { x: 0.75, y: 0.75 },
        ],
      },
    ],
  };
  const ev = evaluate(custom, s),
    g1 = ev.parts[0];
  assert.equal(g1.lines.length, 1);
  assert.deepEqual(ev.parts.slice(1), panels(d).slice(1));
  const marks = ev.laser.flatMap((sh) =>
    sh.items.filter((i) => i.id === 'G1').map((i) => placePoints(g1.lines[0], g1, i, s.scale)),
  );
  assert.equal(marks.length, 1);
  issue(() => evaluate({ ...custom, sketchMarks: [] }, s), 'missingSketchMark');
  const invalid = structuredClone(custom);
  invalid.sketchMarks[0].points[0] = { x: 0.02, y: 0.02 };
  issue(() => evaluate(invalid, s), 'clearance');
});
test('one bespoke engraving stays on its named piece through assembly and both fabrication modes', () => {
  const mark = {
    target: 'S1',
    points: [
      { x: 0.08, y: 0.08 },
      { x: 0.16, y: 0.08 },
      { x: 0.16, y: 0.16 },
    ],
  };
  const custom = { ...d, sketchMarks: [mark] };
  const originals = panels(d);
  for (const mode of ['line', 'fill']) {
    const cfg = { ...s, mode, laser: { ...s.laser, width: 67, height: 112, count: 12 } };
    const piece = panels(custom).find((p) => p.id === 'S1');
    const base = originals.find((p) => p.id === 'S1');
    const stroke = piece.lines.at(-1);
    assert.deepEqual(piece.lines.slice(0, -1), base.lines);
    assert.deepEqual(
      panels(custom).filter((p) => p.id !== 'S1'),
      originals.filter((p) => p.id !== 'S1'),
    );
    // Choose a narrow board for this panel so it can only nest rotated.
    const [board] = nest([piece], cfg, 'laser');
    assert.ok(board.items[0].rot);
    const xml = fabrication(board, [piece], cfg);
    const expected = placePoints(mode === 'line' ? stroke : ribbon(stroke), piece, board.items[0], cfg.scale);
    assert.deepEqual(coords(paths(group(xml, 'ENGRAVE')).at(-1)).map(pointKey), expected.map(pointKey));
    evaluate(custom, { ...s, mode });
  }
  issue(() => panels({ ...d, sketchMarks: [{ ...mark, target: 'F9-B' }] }), 'missingMarkOwner');
  issue(
    () =>
      evaluate(
        {
          ...d,
          sketchMarks: [
            {
              target: 'S1',
              points: [
                { x: 0.001, y: 0.2 },
                { x: 0.001, y: 0.3 },
              ],
            },
          ],
        },
        s,
      ),
    'clearance',
  );
});
test('1:1 paper geometry, A4 tiling, 50 mm scale check, A3 title block and assembly IDs', () => {
  for (const lang of ['fi', 'en']) {
    const files = unzipSync(packet({ design: d, settings: ready, revision: 7, lang, date: '2026-12-11' }));
    const names = Object.keys(files);
    assert.ok(names.includes('mock-01.svg'));
    const templatesPDF = decode(
      files[names.find((n) => n.includes(lang === 'fi' ? 'leivontakaavat' : 'baking-templates'))],
    );
    assert.match(templatesPDF, /\/Count 12\b/);
    assert.ok(templatesPDF.includes('50 mm'));
    const lines = [...templatesPDF.matchAll(/([\d.]+) ([\d.]+) m\s+([\d.]+) ([\d.]+) l/g)].map((m) =>
      m.slice(1).map(Number),
    );
    const mm = 25.4 / 72;
    assert.ok(lines.some(([x, y, xx, yy]) => Math.abs((xx - x) * mm - 50) < 0.001 && y === yy));
    assert.ok(
      lines.some(
        ([x, y, xx, yy]) =>
          Math.abs((xx - x) * mm - d.width / 2) < 0.002 && Math.abs((yy - y) * mm - d.rise) < 0.002,
      ),
    );
    const arch = decode(files[names.find((n) => n.endsWith('A3.pdf'))]);
    assert.match(arch, /\/Count 1\b/);
    assert.match(arch, /ARK 001/);
    assert.match(arch, /1:2/);
    const a3 = arch.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/);
    near(+a3[1] * mm, 420);
    near(+a3[2] * mm, 297);
    const assembly = decode(files[names.find((n) => n.includes(lang === 'fi' ? 'kokoaminen' : 'assembly'))]);
    assert.match(assembly, /\/Count 1\b/);
    for (const id of ids) assert.ok(assembly.includes(id));
    const setup = strFromU8(files[names.find((n) => n.startsWith('LightBurn'))]);
    assert.ok(setup.includes(t(lang, 'setupText')) && setup.includes(s.engrave));
  }
  const p = panels({ ...d, width: 440, wall: 160, rise: 90 })[0];
  const tiled = decode(templates([p], 'en', false));
  assert.match(tiled, /\/Count [2-9]\b/);
  assert.ok(tiled.includes('Match the crosses'));
});
test('every centralized string resolves in both workshop languages', () => {
  for (const k of keys) for (const lang of ['fi', 'en']) assert.ok(t(lang, k).length > 0);
  assert.equal(t('fi', 'choose'), 'Valitse kuva');
  assert.equal(t('fi', 'submit'), 'Luo 3D-malli');
  assert.equal(t('en', 'permit'), 'Issue baking permit');
});

test('experimental silhouettes keep mirrored gables, supported roofs and stable IDs across all thickness combinations', async () => {
  const { roofProfiles } = await import('../src/geometry.js');
  for (const [name, roofline] of Object.entries(roofProfiles)) {
    const design = { ...d, roofline, secret: 'comet' },
      ev = evaluate(design, s),
      n = ev.parts.length;
    assert.equal(n, 5 + roofline.length);
    assert.equal(ev.structure.food.sets, 2 ** n);
    assert.deepEqual(ev.parts, evaluate(design, { ...s, minT: 3, maxT: 10, mockT: 4 }).parts);
    assert.deepEqual(
      ev.parts.map((p) => p.id),
      [...ids, ...(n >= 7 ? ['R3'] : []), ...(n === 8 ? ['R4'] : [])],
    );
    const ts = Array(n).fill(7),
      [front, back] = ev.parts;
    const projected = (p) =>
      p.outline.map((pt) => world(design, p, pt, ts, false).slice(0, 2).map(round).join(',')).sort();
    assert.deepEqual(projected(front), projected(back));
    for (const p of ev.parts.filter((p) => p.facet)) {
      const f = p.facet,
        mid = (f.x0 + f.x1) / 2;
      const v = (mid - d.width / 2 - f.x) / f.vx;
      const [x, y, z] = world(design, p, [0, v], ts, false);
      const knots = [[0, 0], ...roofline.map((k) => [k.x * d.width, k.y * d.rise]), [d.width, 0]];
      const [a, b] = edges(knots, false).find(([a, b]) => mid > a[0] && mid < b[0]);
      near(x, mid - d.width / 2);
      near(y, d.wall + a[1] + ((mid - a[0]) * (b[1] - a[1])) / (b[0] - a[0]));
      near(Math.abs(z), d.length / 2 + d.endExtension);
    }
    const files = unzipSync(packet({ design, settings: ready, revision: 8, lang: 'en' }));
    for (const p of ev.parts) {
      assert.ok(strFromU8(files['parts.txt']).includes(p.id));
      assert.ok(decode(files['assembly.pdf']).includes(p.id));
    }
    assert.equal(ev.laser.flatMap((x) => x.items).length, n);
    if (name === 'classic') assert.equal(n, 6);
  }
  const legacy = { ...d };
  delete legacy.roofline;
  delete legacy.secret;
  assert.deepEqual(panels(legacy), panels(d));
  issue(
    () =>
      evaluate(
        {
          ...d,
          roofline: [
            { x: 0.25, y: 1 },
            { x: 0.5, y: 0.4 },
            { x: 0.75, y: 1 },
          ],
        },
        s,
      ),
    'profileError',
  );
  issue(
    () =>
      evaluate(
        {
          ...d,
          roofline: [
            { x: 0.48, y: 1 },
            { x: 0.52, y: 1 },
          ],
        },
        s,
      ),
    'profileError',
  );
});

test('a fragile fin reports the exact point and measured material in both languages', () => {
  const design = load('shark-fountain').design;
  const fin = design.silhouettes[0];
  for (const [code, points, knot, actual] of [
    ['crestValley', [[0, 0.6], [0.25, 0.1], [0.6, 1], [1, 0.5]], 2, 3.4],
    ['crestPeak', [[0, 0.3], [0.48, 0.7], [0.50, 1], [0.53, 0.7], [1, 0.5]], 3, 2.8],
  ]) {
    fin.crest = points.map(([x, y]) => ({ x, y }));
    assert.throws(() => evaluate(design, s), (error) => {
      assert.equal(error.code, code);
      assert.deepEqual(error.args, { id: fin.id, knot, actual, need: 10 });
      for (const lang of ['fi', 'en']) {
        const explanation = t(lang, code, error.args);
        assert.ok(explanation.includes(fin.id) && explanation.includes(actual + ' mm') && explanation.includes('10 mm'));
      }
      return true;
    });
  }
});

test('two separate shark fins, their braces and a three-piece fountain survive nesting and export', () => {
  const design = load('shark-fountain').design,
    ev = evaluate(design, s);
  const byId = (id) => ev.parts.find((p) => p.id === id);
  assert.deepEqual([ev.parts.length, ev.food.length, ev.laser.length], [13, 6, 2]);
  assert.equal(byId('F1-B').integral, 'P3');
  assert.equal(byId('F1-B').h, 54);
  assert.equal(byId('P1-A').w, 56);
  assert.equal(byId('P2-A').w, 50);
  assert.deepEqual(ev.parts, evaluate(design, { ...s, minT: 4, maxT: 10, mockT: 4 }).parts);
  assert.ok(ev.food.every((sh) => sh.width === 200 && sh.height === 150));
  for (const sheet of ev.laser)
    for (const mode of ['line', 'fill']) {
      const xml = fabrication(sheet, ev.parts, { ...s, mode });
      const cuts = paths(group(xml, 'CUT')),
        marks = paths(group(xml, 'ENGRAVE')).map(coords);
      assert.equal(cuts.length, sheet.items.length);
      assert.deepEqual([...new Set(xml.match(/#[\da-f]{6}/gi))].sort(), [s.cut, s.engrave].sort());
      for (const id of ['P1-A', 'P2-A', 'P1-B', 'P2-B', 'F1-B']) {
        if (!sheet.items.some((it) => it.id === id)) continue;
        const p = byId(id),
          item = sheet.items.find((it) => it.id === id),
          placed = (a) => placePoints(a, p, item, s.scale).map((pt) => pt.map(round));
        assert.ok(
          cuts.some(
            (c) => c.endsWith(' Z') && JSON.stringify(coords(c)) === JSON.stringify(placed(p.outline)),
          ),
        );
        for (const line of p.lines)
          assert.ok(
            marks.some(
              (m) => JSON.stringify(m) === JSON.stringify(placed(mode === 'fill' ? ribbon(line) : line)),
            ),
          );
      }
    }
  for (const t of [s.minT, s.maxT, s.mockT / s.scale]) {
    const ts = ev.parts.map((_, i) => (i % 2 ? t : s.maxT));
    const roof = byId('R2'),
      pt = world(design, roof, [0, 0], ts, true);
    const surface = (x) => pt[1] + roof.facet.slope * (x - pt[0]);
    for (const id of ['P1-A', 'P1-B', 'P2-A', 'P2-B']) {
      const p = byId(id);
      const points = p.outline.flatMap((v) => [
        world(design, p, v, ts, false),
        world(design, p, v, ts, true),
      ]);
      assert.ok(
        points.every(([x, y]) => y >= surface(x) - 1e-7),
        'part above roof ' + id,
      );
      assert.ok(points.filter(([x, y]) => Math.abs(y - surface(x)) < 1e-7).length >= 2, 'bearing edge ' + id);
    }
  }
  const es = ev.parts.flatMap((p) =>
    p.outline.map((q) =>
      world(
        design,
        p,
        q,
        ev.parts.map(() => 7),
      ),
    ),
  );
  assert.ok(es.every((v) => v.every(Number.isFinite)));
  const files = unzipSync(packet({ design, settings: ready, lang: 'fi', revision: 2 }));
  for (const id of ['P1-A', 'P1-B', 'P2-A', 'P2-B', 'F1-B']) {
    assert.ok(strFromU8(files['osaluettelo.txt']).includes(id));
    assert.ok(decode(files['leivontakaavat.pdf']).includes(id));
    assert.ok(decode(files['kokoaminen.pdf']).includes(id));
  }
  assert.ok(strFromU8(files['osaluettelo.txt']).includes('Suuri hainevä'));
  issue(() => evaluate(design, { ...s, food: { ...s.food, count: 1 } }), 'addSheet');
  const overlap = structuredClone(design);
  overlap.silhouettes[1].z = -40;
  issue(() => evaluate(overlap, s), 'formClash');
  const edge = structuredClone(design);
  edge.silhouettes[0].x = 100;
  issue(() => evaluate(edge, s), 'formEdge');
  const clashing = structuredClone(design);
  clashing.forms[0].x = 0;
  issue(() => evaluate(clashing, s), 'formClash');
});

test('open pavilions, stacked volumes and a hollow roof chimney have real stable parts', () => {
  const shell = {
    id: 'F1',
    on: 'ground',
    x: 0,
    z: 0,
    width: 116,
    depth: 90,
    height: 60,
    walls: 'openLeft',
    lid: true,
    detail: 'bricks',
  };
  const top = {
    id: 'F2',
    on: 'F1-C',
    x: 0,
    z: 0,
    width: 54,
    depth: 40,
    height: 30,
    walls: 'closed',
    lid: false,
    detail: 'vents',
  };
  const free = { ...d, base: 'free', forms: [shell, top] };
  const ev = evaluate(free, s);
  assert.equal(ev.parts.length, 8);
  assert.ok(ev.parts.every((p) => p.frame));
  assert.equal(ev.parts.find((p) => p.id === 'F2-F').frame.carry[0].idx, 3);
  assert.ok(
    unzipSync(packet({ design: free, settings: ready, lang: 'en', revision: 2 }))[
      'architectural-drawings-A3.pdf'
    ].length > 1000,
  );
  const chimney = { ...d, forms: [{ ...top, id: 'F1', on: 'R2', width: 38, height: 46 }] };
  const check = evaluate(chimney, s);
  assert.equal(check.parts.length, 10);
  const end = check.parts.find((p) => p.id === 'F1-F');
  assert.notEqual(end.outline[2][1], end.outline[3][1]);
  assert.deepEqual(check.parts, evaluate(chimney, { ...s, minT: 4, maxT: 10 }).parts);
});

test('fixed stock can prompt an explicit fitted compromise retaining each fin', async () => {
  const { fittingAlternative } = await import('../src/layout.js');
  const current = load('shark-fountain').design,
    stock = { ...s, food: { ...s.food, width: 315, height: 230, margin: 7, count: 1 } };
  const candidate = fittingAlternative(current, stock);
  assert.equal(candidate.foodSheets, 1);
  assert.equal(candidate.partCount, 13);
  assert.ok(candidate.design.width < current.width);
  assert.deepEqual(candidate.design.silhouettes, current.silhouettes);
  assert.deepEqual(candidate.design.forms, current.forms);
  assert.equal(current.width, 122);
  assert.equal(stock.food.count, 1);
});

test('a stack has hard individual bounds and a printable assignment for each physical board', async () => {
  const { fittingAlternative } = await import('../src/layout.js'),
    design = load('shark-fountain').design;
  const ev = evaluate(design, s),
    zip = unzipSync(packet({ design, settings: ready, lang: 'en', revision: 4 }));
  const map = decode(zip['dough-board-map.pdf']);
  assert.equal((map.match(/\/Type \/Page\b/g) || []).length, ev.food.length);
  for (const [i, sheet] of ev.food.entries()) {
    assert.ok(
      strFromU8(zip['parts.txt']).includes(
        'Sheet ' + (i + 1) + ' · 200 × 150 mm · ' + sheet.items.map((it) => it.id).join(', '),
      ),
    );
    assert.ok(
      sheet.items.every((it) =>
        it.poly.every(([x, y]) => x >= 5 && x <= 195.000001 && y >= 5 && y <= 145.000001),
      ),
    );
  }
  issue(() => evaluate(design, { ...s, food: { ...s.food, margin: 7, count: 24 } }), 'stockSmall');
  const limited = { ...s, food: { ...s.food, count: 5 } };
  issue(() => evaluate(design, limited), 'addSheet');
  const trial = fittingAlternative(design, limited);
  assert.equal(trial.foodSheets, 5);
  assert.equal(trial.partCount, 13);
  assert.deepEqual(trial.design.silhouettes, design.silhouettes);
});

test('a passage has two continuous arched perimeters, broad supporting feet, and an occupiable deck', () => {
  const lower = {
    id: 'F1',
    on: 'ground',
    x: 0,
    z: 0,
    width: 116,
    depth: 84,
    height: 76,
    walls: 'passage',
    lid: true,
    detail: 'vents',
  };
  const upper = {
    id: 'F2',
    on: 'F1-C',
    x: 0,
    z: 0,
    width: 56,
    depth: 32,
    height: 37,
    walls: 'openFront',
    lid: true,
    detail: 'bricks',
  };
  const design = { ...d, base: 'free', forms: [lower, upper] };
  const ev = evaluate(design, s),
    arches = ev.parts.filter((p) => p.passage);
  assert.deepEqual(
    arches.map((p) => p.id),
    ['F1-F', 'F1-B'],
  );
  assert.equal(ev.parts.length, 9);
  for (const p of arches) {
    const floor = p.outline
      .filter((v) => v[1] === p.h)
      .map((v) => v[0])
      .sort((a, b) => a - b);
    assert.deepEqual(floor, [0, p.passage.pier, p.w - p.passage.pier, p.w]);
    assert.ok(p.passage.pier >= s.maxT + s.foodWeb);
    assert.ok(p.passage.crown >= s.foodWeb);
    assert.deepEqual(p.holes, []);
    const sheet = ev.laser.find((sh) => sh.items.some((item) => item.id === p.id));
    const item = sheet.items.find((item) => item.id === p.id);
    const expected = placePoints(p.outline, p, item, s.scale).map((pt) => pt.map(round));
    const cuts = paths(group(fabrication(sheet, ev.parts, s), 'CUT'));
    assert.equal(cuts.filter((c) => JSON.stringify(coords(c)) === JSON.stringify(expected)).length, 1);
  }
  assert.deepEqual(evaluate(design, { ...s, minT: 4, maxT: 10, mockT: 4 }).parts, ev.parts);
  for (const mode of ['line', 'fill'])
    for (const lang of ['en', 'fi']) {
      const files = unzipSync(packet({ design, settings: { ...ready, mode }, revision: 1, lang }));
      const list = new TextDecoder().decode(files[lang === 'en' ? 'parts.txt' : 'osaluettelo.txt']);
      assert.ok(list.includes(t(lang, 'passageAssembly')));
      assert.ok(list.includes(t(lang, 'passageEnd')));
    }
  for (const size of [{ width: 69 }, { height: 20 }])
    issue(() => evaluate({ ...design, forms: [{ ...lower, ...size }] }, s), 'passageWeb');
  issue(() => evaluate({ ...d, forms: [{ ...lower, on: 'R2' }] }, s), 'passageLevel');
});

test('plain faces, engraved drawing marks and old houses keep their intended geometry', () => {
  const blank = { ...d, facade: 'plain', sides: 'plain', roof: 'plain', rear: 'plain' };
  const ev = evaluate(blank, s);
  assert.ok(ev.parts.every((p) => !p.lines.length));
  assert.deepEqual(
    ev.parts.map((p) => p.outline),
    panels(d).map((p) => p.outline),
  );
  assert.deepEqual(panels(d), panels({ ...d, rear: 'rearWindow' }));
  const porch = {
    id: 'F1',
    on: 'ground',
    width: 42,
    depth: 36,
    height: 38,
    z: 0,
    x: 61 + 21 + 42 * 0.18,
    walls: 'openFront',
    lid: true,
    detail: 'plain',
  };
  const withPorch = { ...blank, forms: [porch] };
  const model = evaluate(withPorch, s);
  const cap = model.parts.find((p) => p.id === 'F1-C');
  for (const t of [s.minT, s.maxT, s.mockT / s.scale]) {
    const ts = model.parts.map(() => t);
    const innerEdge = world(withPorch, cap, [0, 0], ts, true);
    near(innerEdge[0], blank.width / 2);
  }
  assert.ok(model.parts.every((p) => !p.lines.length));
  issue(() => evaluate({ ...blank, forms: [{ ...porch, x: porch.x - 4 }] }, s), 'formClash');
  issue(() => evaluate({ ...blank, forms: [{ ...porch, height: 80 }] }, s), 'formClash');
});

test('direct edits preserve other shapes and markings, including earlier design versions', async () => {
  const { applyDesignEdits } = await import('../src/design-edits.js');
  const current = load('shark-fountain').design,
    before = structuredClone(current);
  const [fin] = current.silhouettes,
    newZ = fin.z + 3;
  const edits = [
    { op: 'setPartMm', id: fin.id, field: 'z', value: newZ },
    { op: 'set', field: 'roof', value: 'snow' },
  ];
  const changed = applyDesignEdits(current, edits);
  assert.deepEqual(changed, {
    ...current,
    roof: 'snow',
    silhouettes: current.silhouettes.map((p) => (p.id === fin.id ? { ...p, z: newZ } : p)),
  });
  const form = {
    id: 'F7',
    on: 'ground',
    width: 44,
    depth: 36,
    height: 40,
    z: 180,
    x: 0,
    walls: 'openFront',
    lid: true,
    detail: 'plain',
  };
  const inserted = applyDesignEdits(d, [
    { op: 'putForm', part: form },
    { op: 'setPartMm', id: 'F7', field: 'height', value: 45 },
  ]);
  assert.equal(form.height, 40);
  assert.equal(inserted.forms[0].height, 45);
  const lines = [
    [
      { x: 0.2, y: 0.4 },
      { x: 0.5, y: 0.4 },
    ],
  ];
  const marked = applyDesignEdits(inserted, [
    { op: 'setMarks', target: 'F7-B', lines },
    { op: 'setMarks', target: 'S1', lines },
  ]);
  const removed = applyDesignEdits(marked, [{ op: 'removePart', id: 'F7' }]);
  assert.deepEqual(removed.forms, []);
  assert.deepEqual(removed.sketchMarks, [{ target: 'S1', points: lines[0] }]);
  issue(
    () => applyDesignEdits(current, [{ op: 'setPartMm', id: 'F99', field: 'x', value: 1 }]),
    'editMissingPart',
  );
  issue(() => applyDesignEdits(current, [{ op: 'set', field: 'settings', value: {} }]), 'badDesign');
  issue(
    () => applyDesignEdits(current, [...edits, { op: 'setPartMm', id: fin.id, field: 'depth', value: 4 }]),
    'badDesign',
  );
  assert.deepEqual(current, before);
});

test('pyramid faces share one apex and tub walls close around their level support', () => {
  const deck = { id: 'F1', on: 'ground', x: 0, z: 0, width: 140, depth: 60, height: 45,
    walls: 'closed', lid: true, detail: 'plain' };
  const roof = { ...deck, id: 'F2', on: 'F1-C', x: -30, width: 52, depth: 44, height: 27,
    walls: 'pyramid', lid: false };
  const tub = { ...roof, id: 'F3', x: 40, width: 38, depth: 38, height: 19, walls: 'octagon', detail: 'hoops' };
  const design = { ...d, base: 'free', forms: [deck, roof, tub] };
  const ev = evaluate(design, s);
  const faces = ev.parts.filter(p => p.frame.id === roof.id), walls = ev.parts.filter(p => p.frame.id === tub.id);
  assert.equal(faces.length, 4);
  assert.equal(walls.length, 8);
  const ts = ev.parts.map((_, i) => i % 2 ? s.minT : s.maxT);
  const point = (p, i) => world(design, p, p.outline[i], ts, false);
  const same = (a, b) => a.forEach((v, i) => near(v, b[i]));
  for (const [i, face] of faces.entries()) {
    assert.equal(face.outline.length, 3);
    same(point(face, 0), point(faces[0], 0));
    same(point(face, 1), point(faces[(i + 1) % 4], 2));
    near(point(face, 0)[1] - point(face, 1)[1], roof.height);
    near(point(face, 1)[1], deck.height + ts[ev.parts.findIndex(p => p.id === 'F1-C')]);
  }
  for (const [i, wall] of walls.entries()) {
    same(point(wall, 1), point(walls[(i + 1) % 8], 0));
    assert.equal(wall.lines.length, 2);
  }
  for (const f of [roof, tub]) {
    const moved = structuredClone(design);
    moved.forms.find(p => p.id === f.id).x = (deck.width / 2 + d.eave) - f.width / 2;
    issue(() => evaluate(moved, s), 'formEdge');
  }
});

test('a square pyramid bears directly on four walls across stock thicknesses', () => {
  const room = { id: 'F1', on: 'ground', x: -3, z: 7, width: 54, depth: 44, height: 29,
    walls: 'closed', lid: false, detail: 'plain' };
  const roof = { ...room, id: 'F2', on: 'F1', x: 0, z: 0, width: 50, depth: 50, height: 30, walls: 'pyramid' };
  const design = { ...d, base: 'free', forms: [room, roof] };
  const { parts } = evaluate(design, s);
  assert.equal(parts.length, 8);
  assert.ok(parts.every(p => p.frame.role !== 'cap'));
  for (const thickness of [s.minT, s.maxT, s.mockT / s.scale]) {
    const ts = parts.map(() => thickness);
    for (const [i, suffix] of ['F', 'R', 'B', 'L'].entries()) {
      const wall = parts.find(p => p.id === 'F1-' + suffix);
      const face = parts.find(p => p.id === 'F2-T' + (i + 1));
      const edge = world(design, face, [face.w / 2, face.h], ts, false);
      const axis = i % 2 ? 0 : 2;
      const limits = [false, true].map(outer => world(design, wall, [wall.w / 2, 0], ts, outer));
      near(edge[1], limits[0][1]);
      const bounds = limits.map(v => v[axis]);
      assert.ok(edge[axis] >= Math.min(...bounds) && edge[axis] <= Math.max(...bounds));
    }
  }
  for (const edit of [{ width: 60 }, { depth: 60 }, { x: 4 }])
    issue(() => evaluate({ ...design, forms: [room, { ...roof, ...edit }] }, s), 'roofRim');
  issue(() => evaluate({ ...design, forms: [{ ...room, lid: true }, roof] }, s), 'roofRim');
});

test('round engravings keep one physical radius in rotated sheets and front elevation', () => {
  const design = { ...d, facade: 'plain', circleMarks: [{ target: 'G1', x: .5, y: .65, diameter: 32 }] };
  const piece = panels(design).find(p => p.id === 'G1');
  const circle = piece.circles[0];
  assert.equal(circle.r, 16);
  for (const rot of [true, false]) {
    const item = { id: piece.id, x: 5, y: 8, rot };
    const sheet = { width: 200, height: 200, items: [item] };
    const [[x, y]] = placePoints([[circle.x, circle.y]], piece, item, s.scale);
    const xml = fabrication(sheet, [piece], s);
    assert.ok(group(xml, 'ENGRAVE').includes(`<circle cx="${round(x)}" cy="${round(y)}" r="${round(16 * s.scale)}"/>`));
    assert.ok(!group(xml, 'CUT').includes('<circle'));
    assert.match(group(fabrication(sheet, [piece], { ...s, mode: 'fill' }), 'ENGRAVE'), /fill-rule="evenodd"/);
  }
  const ev = evaluate(design, s);
  const front = projectFaces(design,ev.parts,ev.parts.map(() => 6),0,0).find(f => f.id === 'G1' && f.type === 'front');
  const loop = front.lines.at(-1);
  for (const axis of [0,1]) {
    const coords = loop.map(pt => pt[axis]);
    near(Math.max(...coords) - Math.min(...coords), 32);
  }
  issue(() => evaluate({ ...design, circleMarks: [{ ...design.circleMarks[0], x: 0 }] }, s), 'clearance');
});

test('a fir stands on its trunk with a rear brace entirely behind the face', () => {
  const floor = { id:'F1', on:'ground', x:0, z:0, width:110, depth:65, height:45, walls:'closed', lid:true, detail:'plain' };
  const fir = { ...floor, id:'F2', on:'F1-C', x:5, z:0, width:64, depth:20, height:60, walls:'fir', lid:false };
  const design = { ...d, base:'free', forms:[floor,fir] };
  const ev = evaluate(design, s);
  const tree = ev.parts.find(p => p.id === 'F2-TREE'), brace = ev.parts.find(p => p.id === 'F2-PROP');
  assert.equal(tree.h,60);
  for (const thickness of [s.minT,s.maxT,s.mockT/s.scale]) {
    const ts = ev.parts.map(() => thickness);
    const foot = world(design,tree,[tree.w/2,tree.h],ts,false);
    const joint = world(design,brace,[0,brace.h],ts,false);
    assert.deepEqual(foot,joint);
    const far = world(design,brace,[brace.w,brace.h],ts,false);
    near(foot[2]-far[2],20);
  }
  issue(() => evaluate({ ...design, forms:[floor,{ ...fir,z:-40 }] }, s), 'formEdge');
  issue(() => evaluate({ ...design, forms:[floor,{ ...fir,width:30 }] }, s), 'formNarrow');
});
