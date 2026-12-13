import { fail } from './issue.js';
export { Issue, fail } from './issue.js';
import { addForms, addSilhouettes, checkForms, formPoint, validateForms } from './forms.js';
// Panel coordinates start at the upper left of each outward face, in edible mm.
export const ids = ['G1', 'G2', 'S1', 'S2', 'R1', 'R2'];
// The interior vertices are measured from the left eave (x) and wall top (y).
// A shared convex profile keeps the two end walls integral and every roof facet rectangular.
export const roofProfiles = {
  classic: [{ x: 0.5, y: 1 }],
  windward: [{ x: 0.28, y: 1 }],
  lantern: [
    { x: 0.26, y: 1 },
    { x: 0.62, y: 1 },
  ],
  carapace: [
    { x: 0.18, y: 0.67 },
    { x: 0.43, y: 1 },
    { x: 0.76, y: 0.78 },
  ],
};
export const profileOf = (d) => d.roofline ?? roofProfiles.classic;
export const profileName = (d) =>
  Object.keys(roofProfiles).find((k) => {
    const a = roofProfiles[k],
      b = profileOf(d);
    return a.length === b.length && a.every((v, i) => v.x === b[i].x && v.y === b[i].y);
  }) ?? 'drawnRoof';
export const secrets = ['none', 'ladder', 'comet', 'sleepy'];
export const dimensions = ['width', 'length', 'wall', 'rise', 'endExtension', 'eave'];
export const motifs = {
  facade: ['plain', 'robot', 'bakery', 'stars', 'sketchMotif'],
  roof: ['plain', 'shingles', 'snow', 'circuits', 'sketchMotif'],
  rear: ['plain', 'rearWindow', 'sketchMotif'],
  sides: ['plain', 'windows', 'bricks', 'circuits', 'sketchMotif'],
};
export const round = (n) => Math.round(n * 1000) / 1000;
const pieceId = /^(?:G[12]|S[12]|R[1-4]|F[1-9]\d?-(?:[FBLRC]|T[1-4]|W[1-8]|TREE|PROP)|P[1-9]\d?-[AB])$/;
const rect = (w, h) => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
];
export const edges = (p, closed = true) =>
  p.slice(closed ? 0 : 1).map((_, i) => [p[i], p[(i + 1) % p.length]]);
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const pointDist = (p, a, b) => {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1)));
  return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y);
};
function segmentDist([a, b], [c, d]) {
  if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return 0;
  return Math.min(pointDist(a, c, d), pointDist(b, c, d), pointDist(c, a, b), pointDist(d, a, b));
}
export function pathDistance(a, b, closedA = true, closedB = true) {
  let distance = Infinity;
  for (const first of edges(a, closedA))
    for (const second of edges(b, closedB)) distance = Math.min(distance, segmentDist(first, second));
  return distance;
}
const inside = (p, poly) => {
  let odd = false;
  for (const [a, b] of edges(poly)) {
    if (pointDist(p, a, b) < 1e-7) return true;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0])
      odd = !odd;
  }
  return odd;
};
function rectangle(points) {
  if (points.length !== 4) return false;
  const [a, b, c, d] = points;
  return (a[0] === b[0] && b[1] === c[1] && c[0] === d[0] && d[1] === a[1]) ||
    (a[1] === b[1] && b[0] === c[0] && c[1] === d[1] && d[0] === a[0]);
}
export function separated(a, b, gap) {
  if (rectangle(a) && rectangle(b)) {
    // Opposite corners suffice for axis-aligned blanks, including quarter-turns.
    const distance = (axis) => Math.max(0,
      Math.min(a[0][axis], a[2][axis]) - Math.max(b[0][axis], b[2][axis]),
      Math.min(b[0][axis], b[2][axis]) - Math.max(a[0][axis], a[2][axis]));
    return Math.hypot(distance(0), distance(1)) >= gap - 1e-7;
  }
  if (inside(a[0], b) || inside(b[0], a)) return false;
  // Nesting tries many placements on crowded sheets. Reject at the first
  // close pair of edges instead of computing the full minimum distance.
  const second = edges(b);
  for (const edge of edges(a))
    for (const other of second)
      if (segmentDist(edge, other) < gap - 1e-7) return false;
  return true;
}
export function validateDesign(d) {
  if (!d || d.version !== 1 || typeof d.opening !== 'boolean') fail('badDesign');
  for (const [key, lo, hi] of [
    ['width', 60, 480],
    ['length', 60, 600],
    ['wall', 35, 300],
    ['rise', 18, 240],
    ['endExtension', 4, 90],
    ['eave', 4, 65],
  ]) {
    if (!Number.isFinite(d[key]) || d[key] < lo || d[key] > hi)
      fail('dimensionRange', { field: key, lo, hi });
  }
  for (const [key, values] of Object.entries(motifs))
    if (!values.includes(key === 'rear' ? (d.rear ?? 'rearWindow') : d[key])) fail('badDesign');
  if (!secrets.includes(d.secret ?? 'none')) fail('badDesign');
  validateForms(d);
  const ridges = profileOf(d);
  if (
    !Array.isArray(ridges) ||
    !ridges.length ||
    ridges.length > 3 ||
    ridges.some((p) => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.y <= 0 || p.y > 1) ||
    !ridges.some((p) => p.y === 1)
  )
    fail('profileError');
  const knots = [{ x: 0, y: 0 }, ...ridges, { x: 1, y: 0 }];
  let prevSlope = Infinity;
  for (let i = 1; i < knots.length; i++) {
    const dx = knots[i].x - knots[i - 1].x,
      slope = (knots[i].y - knots[i - 1].y) / dx;
    if (dx < 0.1 - 1e-8 || slope >= prevSlope - 1e-6) fail('profileError');
    prevSlope = slope;
  }
  const marks = d.sketchMarks ?? [];
  if (!Array.isArray(marks) || marks.length > 36) fail('badDesign', { field: 'sketchMarks', limit: 36 });
  for (const mark of marks) {
    if (typeof mark?.target === 'string' && !Object.hasOwn(motifs, mark.target) && !pieceId.test(mark.target))
      fail('missingMarkOwner', { id: mark.target });
    if (
      !mark ||
      typeof mark.target !== 'string' ||
      !Array.isArray(mark.points) ||
      mark.points.length < 2 ||
      mark.points.length > 24
    )
      fail('badDesign', { field: 'sketchMarks', target: mark?.target, points: [2, 24] });
    for (const pt of mark.points)
      if (!pt || ![pt.x, pt.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1))
        fail('badDesign', { field: 'sketchMarks', target: mark.target, coordinates: [0, 1] });
  }
  for (const k of Object.keys(motifs))
    if (d[k] === 'sketchMotif' && !marks.some((m) => m.target === k)) fail('missingSketchMark', { target: k });
  const circles = d.circleMarks ?? [];
  if (!Array.isArray(circles) || circles.length > 36) fail('badDesign', { field: 'circleMarks', limit: 36 });
  for (const c of circles) {
    if (typeof c?.target !== 'string') fail('badDesign', { field: 'circleMarks' });
    if (!pieceId.test(c.target)) fail('missingMarkOwner', { id: c.target });
    if (![c.x, c.y].every(v => Number.isFinite(v) && v >= 0 && v <= 1) ||
        !Number.isFinite(c.diameter) || c.diameter <= 0)
      fail('badDesign', { field: 'circleMarks', target: c.target });
  }
  if (
    Object.keys(d).some(
      (k) =>
        ![
          'version',
          'opening',
          'sketchMarks',
          'circleMarks',
          'roofline',
          'secret',
          'base',
          'forms',
          'silhouettes',
          ...dimensions,
          ...Object.keys(motifs),
        ].includes(k),
    )
  )
    fail('badDesign');
}
function carving(p, d) {
  const paths = [],
    w = p.w,
    h = p.h;
  const target =
    p.id === 'G1'
      ? 'facade'
      : p.id === 'G2'
        ? 'rear'
        : p.id[0] === 'R'
          ? 'roof'
          : p.id[0] === 'S'
            ? 'sides'
            : null;
  if (target && d[target] === 'sketchMotif')
    return d.sketchMarks
      .filter((m) => m.target === target)
      .map((m) => m.points.map((pt) => [p.w * pt.x, p.h * pt.y]));
  if (target !== 'rear' && d[target] === 'plain') return [];
  const draw = (pts) => paths.push(pts);
  const mark = (cx, cy, s, coords) => draw(coords.map(([x, y]) => [cx + x * s, cy + y * s]));
  // A break in each outline makes a deliberate open vector for Line mode.
  const window = (x, y, s) => {
    mark(x, y, s, [
      [-0.55, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
      [-1, -1],
    ]);
    mark(x, y, s, [
      [0, -0.55],
      [0, 0.55],
    ]);
  };
  const flake = (x, y, s) =>
    mark(x, y, s, [
      [0, -1],
      [0.22, -0.25],
      [0.85, -0.45],
      [0.47, 0.08],
      [0.9, 0.53],
      [0.2, 0.39],
      [0, 1],
      [-0.2, 0.39],
      [-0.9, 0.53],
      [-0.47, 0.08],
      [-0.85, -0.45],
      [-0.22, -0.25],
    ]);
  const circuit = (x, y, s) =>
    mark(x, y, s, [
      [-1, 0.6],
      [-0.4, 0.6],
      [0.1, -0.2],
      [1, -0.2],
    ]);
  if (p.id === 'G1') {
    const y = d.rise + d.wall * 0.39,
      s = Math.min(w * 0.085, d.wall * 0.14);
    if (d.facade === 'robot') {
      for (const x of [0.28, 0.72]) window(w * x, y, s);
      mark(w * 0.5, d.rise + d.wall * 0.76, s, [
        [-1.5, -0.4],
        [1.5, -0.4],
        [1.5, 0.4],
        [-1.5, 0.4],
      ]);
    } else if (d.facade === 'stars') {
      for (const x of [0.27, 0.5, 0.73]) flake(w * x, y, s);
    } else {
      // The bakery's address, 007, drawn from three stroke-font glyphs.
      for (const x of [0.32, 0.5])
        mark(w * x, y, s, [
          [-0.15, -1],
          [0.6, -1],
          [0.6, 1],
          [-0.6, 1],
          [-0.6, -1],
        ]);
      mark(w * 0.68, y, s, [
        [-0.7, -1],
        [0.7, -1],
        [-0.3, 1],
      ]);
    }
    if (d.rise > 0) flake(w * 0.5, d.rise * 0.67, Math.min(w * 0.04, d.rise * 0.11));
  } else if (p.id === 'G2') {
    if (d.rear !== 'plain' && d.rise > 0) flake(w * 0.5, d.rise * 0.68, Math.min(w * 0.07, d.rise * 0.16));
    if (d.rear !== 'plain' && !d.opening)
      window(w * 0.5, d.rise + d.wall * 0.5, Math.min(w * 0.13, d.wall * 0.23));
  } else if (p.id[0] === 'S') {
    for (const x of [0.27, 0.73]) {
      const s = Math.min(w * 0.1, h * 0.21);
      if (d.sides === 'windows') window(w * x, h * 0.5, s);
      if (d.sides === 'circuits') for (const y of [0.35, 0.58]) circuit(w * x, h * y, s);
      if (d.sides === 'bricks')
        for (const y of [0.3, 0.52, 0.74])
          mark(w * x, h * y, s, [
            [-1, 0],
            [0.8, 0],
            [0.8, 0.34],
          ]);
    }
  } else if (d.roof === 'shingles') {
    const rows = Math.max(1, Math.min(4, Math.round(h / 20)));
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < 6; i++) {
        const x = w * (0.105 + i * 0.155 + (j % 2) * 0.02),
          y = h * (0.1 + ((j + 0.5) * 0.8) / rows);
        draw([
          [x - w * 0.064, y - h * 0.045],
          [x - w * 0.06, y + h * 0.016],
          [x - w * 0.03, y + h * 0.052],
          [x + w * 0.03, y + h * 0.052],
          [x + w * 0.06, y + h * 0.016],
          [x + w * 0.064, y - h * 0.045],
        ]);
      }
  } else {
    const rows = Math.max(1, Math.min(3, Math.round(h / 24)));
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < 5; i++) {
        const x = w * (0.12 + i * 0.185),
          y = h * (0.08 + ((j + 0.5) * 0.84) / rows),
          s = Math.min(w * 0.047, (h * 0.225) / rows);
        if (d.roof === 'snow') flake(x, y, s);
        else circuit(x, y, s * 1.5);
      }
  }
  if (p.id === 'G2' && d.secret && d.secret !== 'none') {
    const cx = w * 0.18,
      cy = d.rise + d.wall * 0.74,
      s = Math.min(w * 0.06, d.wall * 0.12);
    if (d.secret === 'ladder') {
      for (const x of [-0.7, 0.7])
        mark(cx, cy, s, [
          [x, -1.15],
          [x, 1.15],
        ]);
      for (const y of [-0.65, 0, 0.65])
        mark(cx, cy, s, [
          [-0.38, y],
          [0.38, y],
        ]);
    } else if (d.secret === 'comet') {
      mark(cx, cy, s, [
        [0.5, -0.55],
        [1.0, 0],
        [0.5, 0.55],
        [0.05, 0],
      ]);
      for (const y of [-0.42, 0.42])
        mark(cx, cy, s, [
          [-1.2, y],
          [-0.38, y * 0.7],
        ]);
    } else {
      mark(cx, cy, s, [
        [-1, -0.8],
        [0.8, -0.8],
        [-0.8, 0.8],
        [1, 0.8],
      ]);
    }
  }
  return paths;
}
function roofGeometry(d) {
  const knots = [[0, 0], ...profileOf(d).map(({ x, y }) => [x * d.width, y * d.rise]), [d.width, 0]];
  return knots.slice(1).map(([x1, y1], i) => {
    const [x0, y0] = knots[i],
      slope = (y1 - y0) / (x1 - x0),
      hyp = Math.hypot(1, slope),
      dir = slope > 0 ? -1 : 1;
    const left = x0 + (i === 0 ? -d.eave : 1),
      right = x1 + (i === knots.length - 2 ? d.eave : -1);
    const start = dir === 1 ? left : right;
    const id = i === 0 ? 'R1' : i === knots.length - 2 ? 'R2' : 'R' + (i + 2);
    return {
      id,
      x0,
      x1,
      slope,
      left,
      right,
      dir,
      x: start - d.width / 2,
      y: d.wall + y0 + (start - x0) * slope,
      vx: dir / hyp,
      vy: (dir * slope) / hyp,
      nx: -slope / hyp,
      ny: 1 / hyp,
      height: (right - left) * hyp,
    };
  });
}
export function panels(d) {
  validateDesign(d);
  const roofs = roofGeometry(d);
  const cottage =
    d.base === 'free'
      ? []
      : [...ids, ...roofs.filter((f) => !ids.includes(f.id)).map((f) => f.id)].map((id) => {
          const g = id[0] === 'G',
            facet = roofs.find((f) => f.id === id);
          const w = g ? d.width : facet ? d.length + 2 * d.endExtension : d.length;
          const h = g ? d.rise + d.wall : facet ? facet.height : d.wall;
          let top = [[0, d.rise], ...profileOf(d).map(({ x, y }) => [w * x, d.rise * (1 - y)]), [w, d.rise]];
          if (id === 'G2') top = top.reverse().map(([x, y]) => [w - x, y]);
          const outline = g ? [...top, [w, h], [0, h]] : rect(w, h);
          const holes = [];
          if (id === 'G2' && d.opening) {
            const size = Math.min(d.width * 0.23, d.wall * 0.4);
            holes.push(
              rect(size, size).map(([x, y]) => [x + (w - size) / 2, y + d.rise + (d.wall - size) / 2]),
            );
          }
          const p = { id, w, h, outline, holes, ...(facet ? { facet } : {}) };
          return { ...p, lines: carving(p, d) };
        });
  const all = addForms(d, cottage);
  if (d.base === 'free') {
    const first = d.forms[0];
    const roleIds = { F: 'G1', B: 'G2', L: 'S1', R: 'S2', C: 'R1' };
    if (d.opening && !all.some((p) => p.id === first.id + '-B')) fail('formWindow');
    for (const p of all.filter((p) => p.frame.id === first.id)) {
      const role = roleIds[p.id.split('-')[1]];
      if (!role) continue;
      const height = p.passage?.crown ?? Math.min(p.outline[2][1], p.outline[3][1]);
      p.lines = carving({ ...p, id: role, h: height }, { ...d, wall: height, rise: 0, width: p.w });
      if (role === 'G2' && d.opening) {
        const size = Math.min(p.w * 0.23, height * 0.4);
        p.holes = [rect(size, size).map(([x, y]) => [x + (p.w - size) / 2, y + (height - size) / 2])];
      }
    }
  }
  const finished = addSilhouettes(d, all);
  for (const mark of d.sketchMarks ?? []) {
    if (Object.hasOwn(motifs, mark.target)) continue;
    const owner = finished.find((p) => p.id === mark.target);
    if (!owner) fail('missingMarkOwner', { id: mark.target });
    // Per-piece strokes are additive. Existing face motifs stay on their panels.
    owner.lines.push(mark.points.map(({ x, y }) => [owner.w * x, owner.h * y]));
  }
  for (const mark of d.circleMarks ?? []) {
    const owner = finished.find(p => p.id === mark.target);
    if (!owner) fail('missingMarkOwner', { id: mark.target });
    (owner.circles ??= []).push({ x: owner.w * mark.x, y: owner.h * mark.y, r: mark.diameter / 2 });
  }
  return finished;
}
// Offset both sides of each open stroke. The intersection of consecutive offsets
// gives a continuous, closed engraving ribbon with square ends in Fill mode.
export const inkWidth = 1.0;
// Curves stay analytic in fabrication files. Only projected views sample them.
export function circlePoints({ x, y, r }) {
  return Array.from({ length: 97 }, (_, i) => {
    const angle = (i % 96) * Math.PI / 48;
    return [x + r * Math.cos(angle), y + r * Math.sin(angle)];
  });
}
export function ribbon(path, width = inkWidth) {
  const normals = edges(path, false).map(([a, b]) => {
    const l = length(a, b);
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  });
  const side = (sign) =>
    path.map(([x, y], i) => {
      const a = normals[Math.max(0, i - 1)],
        b = normals[Math.min(i, normals.length - 1)];
      const k = (sign * width) / 2 / (1 + a[0] * b[0] + a[1] * b[1]);
      return [x + k * (a[0] + b[0]), y + k * (a[1] + b[1])];
    });
  return [...side(1), ...side(-1).reverse()];
}
export function validateCarving(parts, s) {
  for (const p of parts) {
    const cuts = [p.outline, ...p.holes];
    for (const hole of p.holes) {
      if (
        !hole.every((pt) => inside(pt, p.outline)) ||
        pathDistance(hole, p.outline) < Math.max(s.foodWeb, s.minWeb / s.scale) ||
        length(hole[0], hole[1]) * s.scale < s.minDetail
      )
        fail('fragile', { id: p.id });
    }
    const fill = s.mode === 'fill';
    if (fill && p.lines.length && inkWidth * s.scale < s.minDetail) fail('detail', { id: p.id });
    const shortStrokes = [];
    for (const [index, line] of p.lines.entries()) {
      if (length(line[0], line.at(-1)) * s.scale < s.minDetail ||
          edges(line, false).some(([a, b]) => length(a, b) * s.scale < s.minDetail))
        shortStrokes.push(index);
    }
    if (shortStrokes.length) fail('detail', { id: p.id, shortOrClosedStrokes: shortStrokes });
    const marks = p.lines.map((l) => (fill ? ribbon(l) : l));
    for (const [i, c] of (p.circles ?? []).entries()) {
      const center = [c.x, c.y], sample = [c.x + c.r, c.y], ink = fill ? inkWidth / 2 : 0;
      const gap = (path, closed) => Math.min(...edges(path, closed).map(([a,b]) =>
        Math.max(0, pointDist(center, a, b) - c.r, c.r - Math.max(length(center,a), length(center,b)))));
      if ((2 * (c.r - ink)) * s.scale < s.minDetail || (fill && inkWidth * s.scale < s.minDetail))
        fail('detail', { id: p.id, circle: i });
      if (!inside(sample,p.outline) || p.holes.some(h => inside(sample,h)) ||
          cuts.some(path => (gap(path,true) - ink) * s.scale < s.cutClearance)) fail('clearance', { id: p.id, circle: i });
      if (marks.some(path => (fill && inside(sample,path)) || (gap(path,fill) - ink) * s.scale < s.minDetail) ||
          p.circles.slice(0,i).some(other => {
            const distance = length(center,[other.x,other.y]);
            return (Math.max(0, distance - c.r - other.r, Math.abs(c.r - other.r) - distance) - 2*ink) * s.scale < s.minDetail;
          })) fail('detail', { id: p.id, circle: i });
    }
    for (const [i, m] of marks.entries()) {
      if (
        !m.every((pt) => pt.every(Number.isFinite) && inside(pt, p.outline)) ||
        cuts.some((c) => pathDistance(m, c, fill, true) * s.scale < s.cutClearance)
      )
        fail('clearance', { id: p.id, stroke: i });
      if (fill) {
        const border = edges(m);
        for (let a = 0; a < border.length; a++)
          for (let b = a + 2; b < border.length; b++) {
            if (a === 0 && b === border.length - 1) continue;
            if (segmentDist(border[a], border[b]) < 1e-8) fail('detail', { id: p.id, stroke: i });
          }
      }
      const neighbour = marks.slice(0, i).findIndex((other) =>
        pathDistance(m, other, fill, fill) * s.scale < s.minDetail);
      if (neighbour >= 0) fail('detail', { id: p.id, touchingStrokes: [neighbour, i] });
      // Non-neighbouring limbs of a stroke also need a resolvable gap.
      const segments = edges(p.lines[i], false);
      for (let a = 0; a < segments.length; a++)
        for (let b = a + 2; b < segments.length; b++) {
          if (segmentDist(segments[a], segments[b]) * s.scale < (fill ? inkWidth * s.scale : 0) + s.minDetail)
            fail('detail', { id: p.id, stroke: i, segments: [a, b] });
        }
    }
  }
}
// 3D axes are across the gable, up, and toward the front. z=0 is the middle.
// The outer faces carry the engraving. The two gables cap the side ends.
export function world(d, p, [u, v], ts, outer = true, explode = 0) {
  if (p.frame) return formPoint(p, [u, v], ts, outer, explode);
  const [front, back, left, right] = ts,
    w = d.width,
    l = d.length,
    h = d.wall,
    r = d.rise;
  const offset = (t) => (outer ? t : 0);
  switch (p.id) {
    case 'G1':
      return [u - w / 2, h + r - v, l / 2 + offset(front) + explode];
    case 'G2':
      return [w / 2 - u, h + r - v, -l / 2 - offset(back) - explode];
    case 'S1':
      return [-w / 2 + left - offset(left) - explode, h - v, u - l / 2];
    case 'S2':
      return [w / 2 - right + offset(right) + explode, h - v, l / 2 - u];
    default: {
      const f = p.facet,
        n = Number(p.id.slice(1)),
        t = offset(ts[n + 3] ?? ts[4]);
      return [
        f.x + v * f.vx + t * f.nx + explode * f.nx,
        f.y + v * f.vy + t * f.ny + explode,
        f.dir * (p.w / 2 - u),
      ];
    }
  }
}
function cottageAssembly(d, s) {
  const facets = roofGeometry(d),
    n = facets.length + 4,
    nom = (s.minT + s.maxT) / 2;
  for (const f of facets) {
    const support = Math.min(f.right, f.x1) - Math.max(f.left, f.x0);
    if (support < Math.max(s.foodWeb, s.minWeb / s.scale)) fail('narrowFacet', { id: f.id });
    if (Math.min(f.y, f.y + f.height * f.vy) <= 0) fail('lowEave');
  }
  const empty = () => ({
    overhang: Infinity,
    bearing: Infinity,
    corner: Infinity,
    interior: Infinity,
    ridgeMin: Infinity,
    ridgeMax: 0,
    sets: 0,
  });
  const food = empty(),
    mock = empty();
  const inspectSet = (ts, scale, report) => {
    const [front, back, left, right] = ts;
    // All these intervals share the same datums as world(). The roofs straddle
    // both gable bands and the wall corners overlap the gables' inner faces.
    const overlap = (a, b, c, e) => Math.max(0, Math.min(b, e) - Math.max(a, c));
    const z = d.length / 2,
      rz = z + d.endExtension,
      wx = d.width / 2;
    const bearing = Math.min(overlap(-rz, rz, z, z + front), overlap(-rz, rz, -z - back, -z));
    const corner = Math.min(overlap(-wx, wx, -wx, -wx + left), overlap(-wx, wx, wx - right, wx));
    const overhang = Math.min(rz - z - front, rz - z - back);
    const interior = d.width - left - right;
    const ridgeTop = Math.max(
      ...facets.slice(1).map((f, i) => {
        const left = facets[i];
        return 2 + f.nx * ts[Number(f.id.slice(1)) + 3] - left.nx * ts[Number(left.id.slice(1)) + 3];
      }),
    );
    for (const [key, value] of Object.entries({ overhang, bearing, corner, interior }))
      report[key] = Math.min(report[key], value * scale);
    report.ridgeMin = Math.min(report.ridgeMin, 2 * scale);
    report.ridgeMax = Math.max(report.ridgeMax, ridgeTop * scale);
    report.sets++;
    if (
      overhang < Math.max(front, back) ||
      bearing + 1e-8 < Math.min(front, back) ||
      interior <= 0 ||
      corner + 1e-8 < Math.min(left, right) ||
      d.eave < Math.max(left, right)
    )
      fail('bearing', {
        extension: Math.ceil(2 * Math.max(s.maxT, s.mockT / s.scale)),
        eave: Math.ceil(Math.max(s.maxT, s.mockT / s.scale)),
      });
  };
  for (let mask = 0; mask < 2 ** n; mask++)
    inspectSet(
      Array.from({ length: n }, (_, i) => (mask & (1 << i) ? s.maxT : s.minT)),
      1,
      food,
    );
  inspectSet(Array(n).fill(s.mockT / s.scale), s.scale, mock);
  const outside = (t) => {
    const corners = facets.flatMap((f) =>
      [0, f.height].flatMap((v) =>
        [0, t].map((depth) => [f.x + v * f.vx + depth * f.nx, f.y + v * f.vy + depth * f.ny]),
      ),
    );
    return [
      Math.max(...corners.map((p) => p[0])) - Math.min(...corners.map((p) => p[0])),
      d.length + 2 * d.endExtension,
      Math.max(d.wall + d.rise, ...corners.map((p) => p[1])),
    ];
  };
  return {
    outside: outside(nom),
    low: outside(s.minT),
    high: outside(s.maxT),
    body: [d.width, d.length + 2 * nom, d.wall + d.rise],
    mockOutside: outside(s.mockT / s.scale).map((n) => n * s.scale),
    food,
    mock,
  };
}

export function assembly(d, s, parts = panels(d)) {
  const classic = d.base === 'free' ? null : cottageAssembly(d, s);
  if (!d.forms?.length && !d.silhouettes?.length) return classic;
  return checkForms(d, s, parts, classic, world);
}
