import {
  panels,
  assembly,
  validateCarving,
  separated,
  Issue,
  fail,
  round,
  edges,
  world,
} from './geometry.js';
const numeric = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
export function validateSettings(s, final = false) {
  if (!s || !['food', 'laser'].every((k) => s[k])) fail('badSettings');
  for (const key of ['projectName', 'drawnBy']) {
    if (
      s[key] !== undefined &&
      (typeof s[key] !== 'string' || s[key].length > 32 || /[\x00-\x1f]/.test(s[key]))
    )
      fail('badSettings');
  }
  for (const key of ['food', 'laser']) {
    const a = s[key];
    if (a.extra !== undefined && (!Array.isArray(a.extra) || a.extra.length > 4)) fail('badSettings');
    for (const stock of [a, ...(a.extra || [])]) {
      if (
        !stock ||
        !numeric(stock.width, Number.EPSILON, 2000) ||
        !numeric(stock.height, Number.EPSILON, 2000) ||
        !Number.isInteger(stock.count) ||
        !numeric(stock.count, 1, 24)
      )
        fail('badSettings');
    }
    if (!numeric(a.margin, 0, 100) || !numeric(a.gap, 0.1, 100) || typeof a.rotate !== 'boolean')
      fail('badSettings');
  }
  for (const k of [
    'bedWidth',
    'bedHeight',
    'minT',
    'maxT',
    'mockT',
    'scale',
    'minDetail',
    'cutClearance',
    'minWeb',
    'foodWeb',
  ])
    if (
      !numeric(s[k], Number.EPSILON, ['bedWidth', 'bedHeight'].includes(k) ? 2000 : k === 'scale' ? 4 : 100)
    )
      fail('badSettings');
  if (s.maxT < s.minT) fail('badSettings');
  if (
    !/^#[\da-f]{6}$/i.test(s.cut) ||
    !/^#[\da-f]{6}$/i.test(s.engrave) ||
    s.cut.toLowerCase() === s.engrave.toLowerCase()
  )
    fail('colors');
  if (!['line', 'fill'].includes(s.mode)) fail('modeError');
  if (final && (s.confirmed !== true || s.layersConfirmed !== true)) fail('confirmError');
}
export function placePoints(points, p, item, scale) {
  return points.map(([x, y]) =>
    item.rot ? [item.x + (p.h - y) * scale, item.y + x * scale] : [item.x + x * scale, item.y + y * scale],
  );
}
function fit(p, sheet, stock, scale) {
  const m = stock.margin,
    g = stock.gap,
    W = sheet.width,
    H = sheet.height;
  const occupied = sheet.items;
  const options = [];
  for (const rot of stock.rotate ? [false, true] : [false]) {
    const w = (rot ? p.h : p.w) * scale,
      h = (rot ? p.w : p.h) * scale;
    const xs = new Set([m]),
      ys = new Set([m]);
    for (const it of occupied) {
      for (const [x, y] of it.poly) {
        xs.add(x + g);
        xs.add(x - w - g);
        ys.add(y + g);
        ys.add(y - h - g);
      }
    }
    const columns = [...xs].sort((a, b) => a - b);
    search: for (const y of [...ys].sort((a, b) => a - b))
      for (const x of columns) {
        if (x < m - 1e-8 || y < m - 1e-8 || x + w > W - m + 1e-8 || y + h > H - m + 1e-8) continue;
        const item = { id: p.id, x, y, w, h, rot };
        item.poly = placePoints(p.outline, p, item, scale);
        if (
          occupied.every(
            (other) =>
              x + w + g <= other.x ||
              other.x + other.w + g <= x ||
              y + h + g <= other.y ||
              other.y + other.h + g <= y ||
              separated(item.poly, other.poly, g),
          )
        ) {
          options.push(item);
          break search;
        }
      }
  }
  return options.sort((a, b) => a.y + a.h - (b.y + b.h) || a.x - b.x || a.w - b.w)[0];
}
function attempt(parts, stocks, stock, scale) {
  const sheets = [];
  for (const p of parts) {
    let placed = false;
    for (const [i, spec] of stocks.entries()) {
      sheets[i] ??= { ...spec, items: [] };
      const item = fit(p, sheets[i], stock, scale);
      if (item) {
        sheets[i].items.push(item);
        placed = true;
        break;
      }
    }
    if (!placed) return { missing: p, sheets };
  }
  return { sheets: sheets.filter((s) => s.items.length) };
}
export function nest(parts, s, key) {
  const stock = s[key],
    scale = key === 'food' ? 1 : s.scale;
  const stocks = [stock, ...(stock.extra || [])].flatMap((a) =>
    Array.from({ length: a.count }, () => ({
      width: key === 'food' ? a.width : Math.min(a.width, s.bedWidth),
      height: key === 'food' ? a.height : Math.min(a.height, s.bedHeight),
    })),
  );
  const orders = [
    parts,
    [...parts].sort((a, b) => b.w * b.h - a.w * a.h),
    [...parts].sort((a, b) => b.h - a.h),
    [...parts].reverse(),
  ];
  let best, missing;
  for (const order of orders) {
    const res = attempt(order, stocks, stock, scale);
    if (res.missing) missing = res.missing;
    else if (!best || best.length > res.sheets.length) best = res.sheets;
  }
  if (best) return best;
  const p = parts.find((p) => !stocks.some((a) => fit(p, { ...a, items: [] }, stock, scale))) || missing;
  if (stocks.some((a) => fit(p, { ...a, items: [] }, stock, scale)))
    fail('addSheet', { id: p.id, kind: key });
  const candidates = (
    stock.rotate
      ? [
          [p.w, p.h],
          [p.h, p.w],
        ]
      : [[p.w, p.h]]
  )
    .flatMap(([w, h]) =>
      stocks.map((a) => {
        const width = Math.ceil(w * scale + 2 * stock.margin),
          height = Math.ceil(h * scale + 2 * stock.margin);
        return { width, height, cost: Math.max(0, width - a.width) + Math.max(0, height - a.height) };
      }),
    )
    .sort((a, b) => a.cost - b.cost);
  fail('stockSmall', { id: p.id, kind: key, ...candidates[0] });
}
export function evaluate(design, settings, final = false) {
  validateSettings(settings, final);
  const parts = panels(design),
    structure = assembly(design, settings, parts);
  validateCarving(parts, settings);
  const food = nest(parts, settings, 'food'),
    laser = nest(parts, settings, 'laser');
  for (const [key, sheets] of Object.entries({ food, laser })) {
    for (const sheet of sheets) {
      const seen = new Set(),
        m = settings[key].margin;
      for (const [i, it] of sheet.items.entries()) {
        if (
          it.poly.some(
            ([x, y]) =>
              x < m - 1e-7 || x > sheet.width - m + 1e-7 || y < m - 1e-7 || y > sheet.height - m + 1e-7,
          ) ||
          sheet.items.slice(0, i).some((b) => !separated(it.poly, b.poly, settings[key].gap))
        )
          fail('overlap');
        const p = parts.find((p) => p.id === it.id);
        for (const cut of [p.outline, ...p.holes])
          for (const edge of edges(placePoints(cut, p, it, key === 'food' ? 1 : settings.scale))) {
            const signature = edge
              .map((q) => q.map(round).join(','))
              .sort()
              .join('/');
            if (seen.has(signature)) fail('overlap');
            seen.add(signature);
          }
      }
    }
  }
  return { parts, structure, food, laser };
}

// A study can be discussed even when it cannot earn a permit. The strict
// path above remains the only source for manufacturing files.
export function preview(design, settings) {
  try {
    return evaluate(design, settings);
  } catch (e) {
    if (!(e instanceof Issue)) throw e;
    validateSettings(settings);
    const parts = panels(design);
    const envelope = (t) => {
      const ts = parts.map(() => t);
      const points = parts.flatMap((p) =>
        p.outline.flatMap((v) => [world(design, p, v, ts, true), world(design, p, v, ts, false)]),
      );
      const lo = [0, 1, 2].map((i) => Math.min(...points.map((v) => v[i]))),
        hi = [0, 1, 2].map((i) => Math.max(...points.map((v) => v[i])));
      return { size: [0, 2, 1].map((i) => hi[i] - lo[i]), center: lo.map((x, i) => (x + hi[i]) / 2) };
    };
    const middle = envelope((settings.minT + settings.maxT) / 2);
    const structure = {
      outside: middle.size,
      center: middle.center,
      low: envelope(settings.minT).size,
      high: envelope(settings.maxT).size,
      mockOutside: envelope(settings.mockT / settings.scale).size.map((v) => v * settings.scale),
      food: { overhang: null },
    };
    const layout = (k) => {
      try {
        return nest(parts, settings, k);
      } catch (err) {
        if (!(err instanceof Issue)) throw err;
        return [];
      }
    };
    return {
      parts,
      structure,
      food: layout('food'),
      laser: layout('laser'),
      issue: { code: e.code, args: e.args },
    };
  }
}

// Search a short ladder of proportional shell sizes on the actual stock.
// This is a counterproposal for the designer. It never writes a revision.
export function fittingAlternative(design, s) {
  if (design.base === 'free') return null;
  const maxT = Math.max(s.maxT, s.mockT / s.scale);
  for (const percent of [100, 95, 90, 85, 80, 75, 70, 65, 60, 55, 50]) {
    const ratio = percent / 100,
      trial = {
        ...design,
        eave: Math.max(design.eave, Math.ceil(maxT)),
        endExtension: Math.max(design.endExtension, Math.ceil(2 * maxT)),
      };
    for (const [key, min] of [
      ['width', 60],
      ['length', 60],
      ['wall', 35],
      ['rise', 18],
    ])
      trial[key] = Math.max(min, Math.round(design[key] * ratio));
    try {
      const ev = evaluate(trial, s);
      return {
        design: trial,
        partCount: ev.parts.length,
        foodSheets: ev.food.length,
        mockSheets: ev.laser.length,
      };
    } catch (error) {
      if (!(error instanceof Issue)) throw error;
    }
  }
  return null;
}
