import { fail } from './issue.js';

// A form stands on the table, one pitched roof face, or the lid of another form.
// Its x and z are millimetres from the middle of that support in the building axes.
// Width and clear depth are cutting datums. End walls cap the sidewalls.
// Thickness moves the assembly in space without changing any flat pattern.
export const formSides = ['closed', 'openFront', 'openBack', 'openLeft', 'openRight', 'passage', 'pyramid', 'octagon', 'fir'];
export const formDetails = ['plain', 'bricks', 'vents', 'diamond', 'hoops'];
function validName(name) {
  return (
    name === undefined ||
    (name && ['fi', 'en'].every((l) => typeof name[l] === 'string' && name[l].trim() && name[l].length <= 50))
  );
}
export function validateForms(d) {
  if (!['cottage', 'free'].includes(d.base ?? 'cottage')) fail('badDesign');
  validateProfiles(d);
  const forms = d.forms ?? [];
  if (!Array.isArray(forms) || forms.length > 16 || (d.base === 'free' && !forms.length)) fail('formSpec');
  const ids = new Set();
  for (const f of forms) {
    if (
      !f ||
      !validName(f.name) ||
      !/^F[1-9][0-9]?$/.test(f.id) ||
      ids.has(f.id) ||
      ![f.x, f.z, f.width, f.depth, f.height].every(Number.isFinite) ||
      Math.max(Math.abs(f.x), Math.abs(f.z)) > 700 ||
      ![f.width, f.depth, f.height].every((v) => v >= 10 && v <= 600) ||
      !formSides.includes(f.walls) ||
      !formDetails.includes(f.detail) ||
      (['pyramid', 'octagon', 'fir'].includes(f.walls) && f.lid) ||
      (f.walls === 'pyramid' && f.on === 'ground') ||
      typeof f.lid !== 'boolean' ||
      typeof f.on !== 'string'
    )
      fail('formSpec');
    ids.add(f.id);
  }
}
const add = (a, b, k = 1) => a.map((v, i) => v + k * b[i]);
const rectangle = (w, h) => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
];
// Two broad piers and a continuous band of biscuit over a faceted arch.
// The same opening in both ends leaves a route all the way through the room.
function passageEnd(width, height) {
  const pier = width * 0.24,
    crown = height * 0.42;
  return {
    pier,
    crown,
    outline: [
      [0, 0],
      [width, 0],
      [width, height],
      [width - pier, height],
      [width - pier, height * 0.7],
      [width * 0.64, height * 0.5],
      [width * 0.5, crown],
      [width * 0.36, height * 0.5],
      [pier, height * 0.7],
      [pier, height],
      [0, height],
    ],
  };
}
const cfg = (d) => d.forms ?? [];
function validateProfiles(d) {
  const profiles = d.silhouettes ?? [],
    ids = new Set();
  if (!Array.isArray(profiles) || profiles.length > 16) fail('formSpec');
  for (const p of profiles) {
    if (
      !p ||
      !validName(p.name) ||
      !/^P[1-9][0-9]?$/.test(p.id) ||
      ids.has(p.id) ||
      typeof p.on !== 'string' ||
      !['along', 'across'].includes(p.direction) ||
      ![p.width, p.height, p.x, p.z].every(Number.isFinite) ||
      p.width < 10 ||
      p.height < 5 ||
      p.width > 600 ||
      p.height > 400 ||
      Math.max(Math.abs(p.x), Math.abs(p.z)) > 700 ||
      !Array.isArray(p.crest) ||
      p.crest.length < 2 ||
      p.crest.length > 32 ||
      p.crest.some(
        (v, i) =>
          !v ||
          ![v.x, v.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1) ||
          (i && v.x <= p.crest[i - 1].x),
      ) ||
      p.crest[0].x !== 0 ||
      p.crest.at(-1).x !== 1 ||
      !p.crest.some((v) => v.y === 1)
    )
      fail('profileSpec');
    ids.add(p.id);
  }
}
function marks(w, h, style) {
  if (style === 'plain') return [];
  if (style === 'hoops') return [0.27, 0.73].map((y) => [[0.19 * w, y * h], [0.81 * w, y * h]]);
  const u = w / 2,
    v = h / 2,
    a = Math.min(w * 0.31, 10),
    b = Math.min(h * 0.18, 5);
  if (style === 'vents')
    return [-1, 0, 1].map((n) => [
      [u - a, v + b * n],
      [u + a, v + b * n],
    ]);
  if (style === 'diamond')
    return [
      [
        [u - a, v],
        [u, v - b],
        [u + a, v],
        [u, v + b],
      ],
    ];
  return [
    [
      [u - a, v - b],
      [u + a, v - b],
    ],
    [
      [u - a, v + b],
      [u + a, v + b],
    ],
    [
      [u, v - b * 0.45],
      [u, v + b * 0.45],
    ],
  ];
}
function supportFor(f, parts) {
  if (f.on === 'ground') return { x: 0, y: 0, z: 0, slope: 0, carry: [] };
  if (f.walls === 'pyramid' && /^F[1-9]\d?$/.test(f.on)) {
    const walls = ['F', 'B', 'L', 'R'].map((side) => parts.find((p) => p.id === f.on + '-' + side));
    if (walls.some((p) => !p || p.integral) || parts.some((p) => p.id === f.on + '-C'))
      fail('roofRim', { id: f.id, on: f.on });
    const [front, back, left, right] = walls.map((p) => p.frame);
    if (left.shift !== -1 || right.shift !== -1) fail('roofRim', { id: f.id, on: f.on });
    return {
      x: (left.origin[0] + right.origin[0]) / 2,
      y: front.origin[1],
      z: (front.origin[2] + back.origin[2]) / 2,
      slope: 0,
      carry: front.carry,
      rim: { width: walls[0].w, depth: walls[2].w },
    };
  }
  const parent = parts.find((p) => p.id === f.on);
  if (parent?.facet) {
    const g = parent.facet;
    return {
      x: g.x + (g.vx * g.height) / 2,
      y: g.y + (g.vy * g.height) / 2,
      z: 0,
      slope: g.slope,
      carry: [{ idx: parts.indexOf(parent), v: [g.nx, g.ny, 0] }],
      halfX: Math.abs((g.vx * g.height) / 2),
      halfZ: parent.w / 2,
    };
  }
  if (parent?.frame?.role === 'cap') {
    const a = parent.frame;
    return {
      x: a.origin[0] + parent.w / 2,
      y: a.origin[1],
      z: a.origin[2] + parent.h / 2,
      slope: 0,
      carry: [...a.carry, { idx: a.idx, v: [0, 1, 0] }],
      halfX: parent.w / 2,
      halfZ: parent.h / 2,
    };
  }
  fail('formSupport', { id: f.id, on: f.on });
}
export function addForms(d, base) {
  const parts = [...base];
  for (const f of cfg(d)) {
    const seat = supportFor(f, parts),
      cx = seat.x + f.x,
      cz = seat.z + f.z;
    if (f.walls === 'passage' && seat.slope !== 0) fail('passageLevel', { id: f.id });
    const floor = seat.y + seat.slope * f.x,
      top = floor + f.height;
    const half = f.width / 2,
      depth = f.depth / 2,
      at = (x) => floor + seat.slope * x;
    // At the downhill side, leave a cheek at the end so thickness can expand
    // downhill. The sidewall then bears along its uphill lower edge at every thickness.
    const inset = seat.slope === 0 ? 0 : Math.min(f.width * 0.31, 16);
    const roofLip = Math.min(d.eave, f.width * 0.18),
      endLip = d.endExtension;
    const panel = (suffix, role, w, h, outline, origin, u, v, n, shift, localLines) => {
      const idx = parts.length,
        id = f.id + '-' + suffix;
      if (h <= 0 || Math.min(...outline.slice(2).map((p) => p[1])) <= 0) fail('formLow', { id: f.id });
      parts.push({
        id,
        name: f.name,
        w,
        h,
        outline,
        holes: [],
        lines: localLines,
        rimDepth: Math.min(...outline.slice(2).map((p) => p[1])),
        frame: { id: f.id, role, idx, origin, u, v, n, shift, carry: seat.carry },
      });
    };
    if (f.walls === 'fir') {
      if (seat.slope !== 0) fail('levelForm', { id: f.id });
      const w = f.width, h = f.height;
      const outline = [[.50,0],[.73,.30],[.63,.28],[.86,.55],[.73,.52],[1,.79],
        [.65,.76],[.65,1],[.35,1],[.35,.76],[0,.79],[.27,.52],[.14,.55],[.37,.28],[.27,.30]]
        .map(([x,y]) => [x*w,y*h]);
      panel('TREE', 'tree', w, h, outline, [cx-half,top,cz], [1,0,0], [0,-1,0], [0,0,1], 0, []);
      // The brace butts against the rear face and the terrace, with its thickness inside the trunk.
      panel('PROP', 'brace', f.depth, h*.52, [[0,0],[f.depth,h*.52],[0,h*.52]],
        [cx, floor+h*.52, cz], [0,0,-1], [0,-1,0], [1,0,0], 0, []);
      continue;
    }
    if (f.walls === 'pyramid' || f.walls === 'octagon') {
      if (seat.slope !== 0) fail('levelForm', { id: f.id });
      if (f.walls === 'pyramid') {
        // Each inner face shares its two hips with its neighbours. Thickness
        // grows outward, leaving icing channels along the four seams.
        for (const [i, nx, nz] of [[1, 0, 1], [2, 1, 0], [3, 0, -1], [4, -1, 0]]) {
          const w = nz ? f.width : f.depth, run = nz ? depth : half;
          const h = Math.hypot(run, f.height), slope = f.height / h;
          const u = [nz, 0, -nx], v = [nx * run / h, -slope, nz * run / h];
          panel('T' + i, 'pyramid', w, h, [[w / 2, 0], [w, h], [0, h]],
            [cx - u[0] * w / 2, top, cz - u[2] * w / 2], u, v,
            [nx * slope, run / h, nz * slope], 0, []);
        }
      } else {
        // Walking clockwise around the inner rim keeps all eight outer
        // surfaces facing away from the water. A square plan is regular.
        const k = Math.SQRT2 - 1;
        const rim = [[-k, 1], [k, 1], [1, k], [1, -k], [k, -1], [-k, -1], [-1, -k], [-1, k]];
        for (const [i, [x, z]] of rim.entries()) {
          const next = rim[(i + 1) % rim.length];
          const dx = (next[0] - x) * half, dz = (next[1] - z) * depth;
          const w = Math.hypot(dx, dz), u = [dx / w, 0, dz / w];
          panel('W' + (i + 1), 'side', w, f.height, rectangle(w, f.height),
            [cx + x * half, top, cz + z * depth], u, [0, -1, 0], [-u[2], 0, u[0]], 0,
            marks(w, f.height, f.detail));
        }
      }
      continue;
    }
    for (const [suffix, dir, open] of [
      ['F', 1, 'openFront'],
      ['B', -1, 'openBack'],
    ]) {
      if (f.walls === open) continue;
      const hLeft = top - at(-dir * half),
        hRight = top - at(dir * half),
        h = Math.max(hLeft, hRight);
      const arch = f.walls === 'passage' ? passageEnd(f.width, h) : null;
      panel(
        suffix,
        'end',
        f.width,
        h,
        arch?.outline ?? [
          [0, 0],
          [f.width, 0],
          [f.width, hRight],
          [0, hLeft],
        ],
        [cx - dir * half, top, cz + dir * depth],
        [dir, 0, 0],
        [0, -1, 0],
        [0, 0, dir],
        0,
        marks(f.width, arch?.crown ?? Math.min(hLeft, hRight), f.detail),
      );
      if (arch) parts.at(-1).passage = { pier: arch.pier, crown: arch.crown };
    }
    for (const [suffix, dir, open] of [
      ['L', -1, 'openLeft'],
      ['R', 1, 'openRight'],
    ]) {
      if (f.walls === open) continue;
      const downhill = dir * seat.slope < 0,
        x = dir * (half - (downhill ? inset : 0)),
        h = top - at(x);
      panel(
        suffix,
        'side',
        f.depth,
        h,
        rectangle(f.depth, h),
        [cx + x, top, cz + dir * depth],
        [0, 0, -dir],
        [0, -1, 0],
        [dir, 0, 0],
        downhill ? 0 : -1,
        marks(f.depth, h, f.detail),
      );
    }
    if (f.lid) {
      const w = f.width + 2 * roofLip,
        h = f.depth + 2 * endLip;
      panel(
        'C',
        'cap',
        w,
        h,
        rectangle(w, h),
        [cx - w / 2, top, cz - h / 2],
        [1, 0, 0],
        [0, 0, 1],
        [0, 1, 0],
        0,
        marks(w, h, f.detail),
      );
    }
  }
  return parts;
}
function cleanLoop(points) {
  return points.filter((p, i) => {
    const prev = points[(i + points.length - 1) % points.length];
    return Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 1e-7;
  });
}
function integrateCrest(d, p, wall) {
  if (
    wall.integral ||
    cfg(d).find((f) => f.id === wall.frame.id)?.lid ||
    p.z !== 0 ||
    Math.abs(p.x) + p.width / 2 > wall.w / 2 + 1e-7
  )
    fail('crestEdge', { id: p.id, on: p.on });
  const left = (wall.w - p.width) / 2 + p.x,
    h = p.height;
  const up = ([x, y]) => [x, y + h];
  wall.outline = cleanLoop([
    [0, h],
    [left, h],
    ...p.crest.map((v) => [left + v.x * p.width, h * (1 - v.y)]),
    [left + p.width, h],
    [wall.w, h],
    ...wall.outline.slice(2).map(up),
  ]);
  wall.h += h;
  wall.frame.origin = add(wall.frame.origin, [0, 1, 0], h);
  wall.lines = wall.lines.map((line) => line.map(up));
  wall.holes = wall.holes.map((hole) => hole.map(up));
  wall.integral = p.id;
  wall.integralName = p.name;
}
function upright(parts, profile, role, seat, start, u, width, heights, carry) {
  const n = [-u[2], 0, u[0]],
    base = (t) => seat.y + seat.slope * (start[0] + u[0] * t - seat.x);
  const top = Math.max(...heights.map(([t, h]) => base(t) + h));
  const outline = cleanLoop([
    ...heights.map(([t, h]) => [t, top - base(t) - h]),
    [width, top - base(width)],
    [0, top - base(0)],
  ]);
  const h = Math.max(...outline.map((a) => a[1]));
  const idx = parts.length,
    w = width;
  // A single short mark in the broadest interior strip stays on this outward face.
  const intervals = heights.slice(1).map(([b, hb], i) => {
    const [a, ha] = heights[i];
    return { a, b, ha, hb, score: (b - a) * (ha + hb) };
  });
  const best = intervals.sort((a, b) => b.score - a.score)[0];
  const mark = [0.38, 0.62].map((f) => {
    const t = best.a + f * (best.b - best.a);
    return [t, top - base(t) - 0.44 * (best.ha + (best.hb - best.ha) * f)];
  });
  parts.push({
    id: profile.id + (role === 'profile' ? '-A' : '-B'),
    name: profile.name,
    w,
    h,
    outline,
    holes: [],
    lines: [mark],
    frame: {
      id: profile.id,
      role,
      idx,
      origin: [start[0], top, start[2]],
      u,
      v: [0, -1, 0],
      n,
      shift: 0,
      carry,
    },
  });
  return parts[idx];
}
export function addSilhouettes(d, parts) {
  for (const p of d.silhouettes ?? []) {
    const wall = parts.find((part) => part.id === p.on);
    if (wall?.frame && ['end', 'side'].includes(wall.frame.role)) {
      integrateCrest(d, p, wall);
      continue;
    }
    const seat = supportFor(p, parts),
      cx = seat.x + p.x,
      cz = seat.z + p.z,
      sgn = seat.slope >= 0 ? 1 : -1;
    const u = p.direction === 'along' ? [0, 0, sgn] : [1, 0, 0];
    const start = [cx - (u[0] * p.width) / 2, 0, cz - (u[2] * p.width) / 2];
    const main = upright(
      parts,
      p,
      'profile',
      seat,
      start,
      u,
      p.width,
      p.crest.map((v) => [v.x * p.width, v.y * p.height]),
      seat.carry,
    );
    const n = main.frame.n,
      run = Math.min(p.width * 0.44, Math.max(14, p.height * 0.6));
    // Brace at the middle of the broadest high portion, away from a free edge.
    const candidates = p.crest.slice(1).map((b, i) => {
      const a = p.crest[i];
      return { t: (a.x + b.x) / 2, h: ((a.y + b.y) * p.height) / 2 };
    });
    const feasible = candidates.filter(
      (v) => v.t * p.width >= p.width * 0.16 && (1 - v.t) * p.width >= p.width * 0.16,
    );
    const contact = (feasible.length ? feasible : candidates).sort((a, b) => b.h - a.h)[0];
    const joint = add(start, u, contact.t * p.width);
    // Brace starts against the outer skin. When the main panel thickens its
    // foot tracks the roof slope. Pick the brace normal to expand downhill.
    const reverse = -n[2] * seat.slope > 0,
      axis = reverse ? n.map((v) => -v) : n;
    const begin = reverse ? add(joint, n, run) : joint;
    const tall = contact.h * 0.7,
      short = Math.min(5, tall * 0.24);
    const ys = reverse
      ? [
          [0, short],
          [run, tall],
        ]
      : [
          [0, tall],
          [run, short],
        ];
    const carry = [...seat.carry, { idx: main.frame.idx, v: [n[0], n[0] * seat.slope, n[2]] }];
    const brace = upright(parts, p, 'brace', seat, begin, axis, run, ys, carry);
    brace.joint = {
      distance: contact.t * p.width,
      width: p.width,
      height: tall,
      delta: axis[2] * u[0] * -1 + axis[0] * u[2],
    };
  }
  return parts;
}
export function formPoint(p, [u, v], ts, outer = true, explode = 0) {
  const a = p.frame;
  let pt = add(add(a.origin, a.u, u), a.v, v);
  for (const dep of a.carry) pt = add(pt, dep.v, ts[dep.idx] + explode);
  return add(pt, a.n, ((outer ? 1 : 0) + a.shift) * ts[a.idx] + explode);
}
function box(points) {
  const lo = [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i]))),
    hi = [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i])));
  return { lo, hi, size: [0, 2, 1].map((i) => hi[i] - lo[i]) };
}
function vertices(d, p, ts, world) {
  return p.outline.flatMap((v) => [false, true].map((o) => world(d, p, v, ts, o)));
}
// Each coordinate is affine in independent thicknesses. Taking the two ends of
// each coefficient gives exact per-vertex interval bounds, even for stacked parts.
function sweptVertices(p, lo, hi) {
  const a = p.frame;
  return p.outline.flatMap(([u, v]) =>
    [0, 1].flatMap((outer) => {
      const nominal = add(add(a.origin, a.u, u), a.v, v);
      let low = [...nominal],
        high = [...nominal];
      for (const { v: axis } of [...a.carry, { v: a.n.map((k) => k * (a.shift + outer)) }]) {
        low = low.map((n, i) => n + Math.min(axis[i] * lo, axis[i] * hi));
        high = high.map((n, i) => n + Math.max(axis[i] * lo, axis[i] * hi));
      }
      return [low, high];
    }),
  );
}
const overlaps = (a, b) => a.lo.every((v, i) => Math.min(a.hi[i], b.hi[i]) - Math.max(v, b.lo[i]) > 1e-6);
// Give the designer exact placement limits in the support's local coordinates.
function checkFootprint(part, seat, minX, maxX, minZ, maxZ) {
  if (seat.halfX === undefined) return;
  const x = [-seat.halfX - minX, seat.halfX - maxX];
  const z = [-seat.halfZ - minZ, seat.halfZ - maxZ];
  if (part.x < x[0] - 1e-7 || part.x > x[1] + 1e-7 || part.z < z[0] - 1e-7 || part.z > z[1] + 1e-7)
    fail('formEdge', { id: part.id, on: part.on, allowedX: x, allowedZ: z });
}
function checkClash(id, bounds, other) {
  if (!overlaps(bounds, other.box)) return;
  // A move along either axis clears this pair. Other neighbours still matter.
  const shifts = (axis) => [
    other.box.lo[axis] - bounds.hi[axis],
    other.box.hi[axis] - bounds.lo[axis],
  ];
  fail('formClash', { id, other: other.id, shiftX: shifts(0), shiftZ: shifts(2) });
}
export function checkForms(d, s, parts, classic, world) {
  const forms = cfg(d);
  const check = (lo, hi, scale) => {
    const groups = [];
    const roofLimit = classic
      ? box(parts.filter((p) => !p.frame).flatMap((p) => vertices(d, p, Array(parts.length).fill(hi), world)))
      : null;
    // A ground wing can sit against a wall beneath its eaves. Reserve the
    // enclosed body and each roof facet across the measured thickness range.
    const groundObstacles = [];
    if (classic) {
      const ends = [lo, hi].map((t) => Array(parts.length).fill(t));
      const envelope = (panels) =>
        box(panels.flatMap((p) => ends.flatMap((ts) => vertices(d, p, ts, world))));
      groundObstacles.push(envelope(parts.filter((p) => !p.frame && !p.facet)));
      for (const roof of parts.filter((p) => p.facet)) groundObstacles.push(envelope([roof]));
    }
    let bearing = Infinity,
      overhang = Infinity;
    for (const f of forms) {
      const seat = supportFor(f, parts);
      const pieces = parts.filter((p) => p.frame?.id === f.id);
      const vertical = pieces.filter((p) => ['side', 'end'].includes(p.frame.role));
      const inset = seat.slope === 0 ? 0 : Math.min(f.width * 0.31, 16);
      const special = ['pyramid', 'octagon', 'fir'].includes(f.walls);
      const inner = special ? Math.min(f.depth, f.width) : seat.slope === 0 ? f.width - 2 * hi : f.width - inset - hi;
      const minWeb = Math.max(s.foodWeb, s.minWeb / s.scale);
      if (f.walls === 'fir' && (f.width * .15 < hi || f.width * .30 < minWeb || f.depth < minWeb))
        fail('formNarrow', { id: f.id });
      for (const end of vertical.filter((p) => p.passage)) {
        const { pier, crown } = end.passage;
        // The piers must carry each full sidewall plus a clear web inboard.
        if (pier - hi < minWeb || crown < minWeb || f.width - 2 * pier < minWeb)
          fail('passageWeb', {
            id: f.id,
            width: Math.ceil((hi + minWeb) / 0.24),
            height: Math.ceil(minWeb / 0.42),
          });
      }
      if (
        (inset && inset + 1e-7 < hi) ||
        inner < minWeb ||
        vertical.some((p) => Math.min(p.rimDepth, p.w) < minWeb)
      )
        fail('formNarrow', { id: f.id });
      let halfX = f.width / 2, halfZ = f.depth / 2;
      if (seat.rim) {
        // The sidewalls thicken inward, and the two ends thicken outward.
        // Each lower roof edge must land on its wall even for the thinnest sheet.
        const sideInset = (seat.rim.width - f.width) / 2;
        const endInset = (f.depth - seat.rim.depth) / 2;
        if (sideInset < Math.abs(f.x) || sideInset + Math.abs(f.x) > lo ||
            endInset < Math.abs(f.z) || endInset + Math.abs(f.z) > lo)
          fail('roofRim', { id: f.id, on: f.on });
      }
      if (f.walls === 'fir') {
        checkFootprint(f, seat, -halfX, halfX, -f.depth, hi);
      } else if (f.walls === 'pyramid') {
        // At an eave, thickness moves its outer edge along the face normal.
        halfX += hi * f.height / Math.hypot(halfX, f.height);
        halfZ += hi * f.height / Math.hypot(halfZ, f.height);
      } else {
        halfX += f.lid ? Math.min(d.eave, f.width * 0.18) : f.walls === 'octagon' ? hi : 0;
        halfZ += f.lid ? d.endExtension : hi;
      }
      if (f.walls !== 'fir') checkFootprint(f, seat, -halfX, halfX, -halfZ, halfZ);
      if (f.lid && d.endExtension - hi < lo) fail('formLip', { id: f.id });
      bearing = Math.min(bearing, lo * scale);
      if (f.lid)
        overhang = Math.min(
          overhang,
          (d.endExtension - hi) * scale,
          Math.min(d.eave, f.width * 0.18) * scale,
        );
      const b = box(pieces.flatMap((p) => sweptVertices(p, lo, hi)));
      // Children may sit on the designated lid. Conservative occupied envelopes
      // keep other volumes clear, including the full eaves and ledges.
      if (f.on === 'ground' && groundObstacles.some((obstacle) => overlaps(b, obstacle)))
        fail('formClash', { id: f.id, other: 'G1' });
      for (const other of groups) {
        if (f.on === other.id + '-C' || (seat.rim && f.on === other.id)) continue;
        checkClash(f.id, b, other);
      }
      groups.push({ id: f.id, box: b });
    }
    for (const p of d.silhouettes ?? []) {
      const web = Math.max(s.foodWeb, s.minWeb / s.scale);
      for (let i = 1; i < p.crest.length - 1; i++) {
        const a = p.crest[i - 1],
          v = p.crest[i],
          b = p.crest[i + 1];
        if (v.y < a.y && v.y < b.y && !parts.some((q) => q.integral === p.id) && v.y * p.height < web)
          fail('crestValley', {
            id: p.id, knot: i + 1, actual: +(v.y * p.height).toFixed(2), need: +web.toFixed(2),
          });
        const span = (b.x - a.x) * p.width;
        if (v.y > a.y && v.y > b.y && span < web)
          fail('crestPeak', { id: p.id, knot: i + 1, actual: +span.toFixed(2), need: +web.toFixed(2) });
      }
      if (parts.some((q) => q.integral === p.id)) continue;
      const seat = supportFor(p, parts),
        pieces = parts.filter((q) => q.frame?.id === p.id),
        j = pieces[1].joint;
      const contactEnd = j.distance + j.delta * hi,
        lowU = Math.min(j.distance, contactEnd),
        highU = Math.max(j.distance, contactEnd);
      if (lowU < 0 || highU > j.width)
        fail('braceEdge', { id: p.id, excess: +Math.max(-lowU, highU - j.width).toFixed(2) });
      const stations = [
        lowU,
        highU,
        ...p.crest.map((v) => v.x * p.width).filter((t) => t > lowU && t < highU),
      ];
      for (const u of stations) {
        const index = p.crest.findIndex((v, i) => i > 0 && v.x * p.width >= u - 1e-8);
        const a = p.crest[index - 1],
          b = p.crest[index],
          mix = (u / p.width - a.x) / (b.x - a.x);
        const height = (a.y + mix * (b.y - a.y)) * p.height;
        for (const t of [lo, hi]) {
          const frame = pieces[0].frame,
            shift = seat.slope * (frame.n[0] * t - frame.u[0] * (u - j.distance));
          const contact = Math.min(height, shift + j.height) - Math.max(0, shift);
          const need = Math.min(web, lo);
          if (contact < need - 1e-6)
            fail('braceContact', {
              id: p.id,
              at: +u.toFixed(2),
              actual: +Math.max(0, contact).toFixed(2),
              need: +need.toFixed(2),
            });
        }
      }
      const b = box(pieces.flatMap((q) => sweptVertices(q, lo, hi)));
      if (seat.halfX !== undefined) {
        const relative = pieces.map((q) => ({
          ...q,
          frame: { ...q.frame, carry: q.frame.carry.slice(seat.carry.length) },
        }));
        const foot = box(relative.flatMap((q) => sweptVertices(q, lo, hi)));
        checkFootprint(p, seat,
          foot.lo[0] - seat.x - p.x, foot.hi[0] - seat.x - p.x,
          foot.lo[2] - seat.z - p.z, foot.hi[2] - seat.z - p.z);
      }
      if (p.on === 'ground' && roofLimit && overlaps(b, roofLimit))
        fail('formClash', { id: p.id, other: 'G1' });
      for (const other of groups)
        if (p.on !== other.id + '-C') checkClash(p.id, b, other);
      groups.push({ id: p.id, box: b });
      bearing = Math.min(bearing, lo * scale);
    }
    return { bearing, overhang: Number.isFinite(overhang) ? overhang : null };
  };
  const food = check(s.minT, s.maxT, 1),
    mock = check(s.mockT / s.scale, s.mockT / s.scale, s.scale);
  const at = (t) => {
    const ts = Array(parts.length).fill(t),
      points = parts.flatMap((p) => vertices(d, p, ts, world));
    return box(points);
  };
  const nominal = at((s.minT + s.maxT) / 2);
  const combinedOverhang = (a, b) => (a == null ? b : b == null ? a : Math.min(a, b));
  return {
    ...classic,
    outside: nominal.size,
    low: at(s.minT).size,
    high: at(s.maxT).size,
    mockOutside: at(s.mockT / s.scale).size.map((v) => v * s.scale),
    body: box(
      parts
        .filter((p) => !p.facet && (!p.frame || ['side', 'end', 'tree'].includes(p.frame.role)))
        .flatMap((p) => vertices(d, p, Array(parts.length).fill((s.minT + s.maxT) / 2), world)),
    ).size,
    center: nominal.lo.map((v, i) => (v + nominal.hi[i]) / 2),
    food: { ...classic?.food, ...food, overhang: combinedOverhang(classic?.food.overhang, food.overhang) },
    mock: { ...classic?.mock, ...mock, overhang: combinedOverhang(classic?.mock.overhang, mock.overhang) },
  };
}
