import { world, circlePoints } from './geometry.js';
import earcut from '../node_modules/three/src/extras/lib/earcut.js';

const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);

// Intersect the convex faces in drawing space. Comparing the depth of their
// centres alone can put a gable edge in front of an overhanging pitched roof.
function intersection(subject, clip) {
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i],
      b = clip[(i + 1) % clip.length],
      input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j],
        q = input[(j + 1) % input.length],
        dp = side(a, b, p),
        dq = side(a, b, q);
      if (dp >= 0) out.push(p);
      if (dp < 0 !== dq < 0) {
        const t = dp / (dp - dq);
        out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      }
    }
  }
  return out;
}
function depthAt(points, p) {
  const [a, b] = points,
    c = points
      .slice(2)
      .reduce((best, q) => (Math.abs(side(a, b, q)) > Math.abs(side(a, b, best)) ? q : best), points[2]);
  const area = side(a, b, c);
  return (a[2] * side(b, c, p) + b[2] * side(c, a, p) + c[2] * side(a, b, p)) / area;
}
function convexPieces(face) {
  const ring = face.points;
  if (
    !face.holes.length &&
    ring.every((p, i) => side(p, ring[(i + 1) % ring.length], ring[(i + 2) % ring.length]) >= -1e-8)
  )
    return [ring];
  const points = [...ring],
    holes = [];
  for (const loop of face.holes) {
    holes.push(points.length);
    points.push(...loop);
  }
  const ix = earcut(
    points.flatMap((p) => p.slice(0, 2)),
    holes,
  );
  const triangles = [];
  for (let i = 0; i < ix.length; i += 3) {
    const tri = ix.slice(i, i + 3).map((j) => points[j]);
    triangles.push(side(...tri) > 0 ? tri : tri.reverse());
  }
  return triangles;
}
function sharedInterior(a, b) {
  for (const subject of a)
    for (const clip of b) {
      const overlap = intersection(subject, clip);
      const area = overlap.reduce((acc, p, k) => acc + side([0, 0], p, overlap[(k + 1) % overlap.length]), 0);
      if (area > 1e-5) return [0, 1].map((k) => overlap.reduce((acc, p) => acc + p[k], 0) / overlap.length);
    }
  return null;
}
function paintOrder(faces) {
  faces.sort((a, b) => a.depth - b.depth);
  const behind = faces.map(() => new Set()),
    pieces = faces.map(convexPieces);
  for (let i = 0; i < faces.length; i++)
    for (let j = i + 1; j < faces.length; j++) {
      const a = faces[i].points,
        b = faces[j].points,
        center = sharedInterior(pieces[i], pieces[j]);
      if (!center) continue;
      const diff = depthAt(a, center) - depthAt(b, center);
      if (diff > 1e-6) behind[i].add(j);
      if (diff < -1e-6) behind[j].add(i);
    }
  const remaining = new Set(faces.keys()),
    result = [];
  while (remaining.size) {
    const i = [...remaining].find((i) => !behind[i].size) ?? remaining.values().next().value;
    result.push(faces[i]);
    remaining.delete(i);
    for (const set of behind) set.delete(i);
  }
  return result;
}
export function projectFaces(d, parts, ts, yaw, pitch, explode = 0) {
  const ca = Math.cos(yaw),
    sa = Math.sin(yaw),
    ce = Math.cos(pitch),
    se = Math.sin(pitch);
  const project = ([x, y, z]) => [
    x * ca - z * sa,
    -(y * ce - (z * ca + x * sa) * se),
    y * se + (z * ca + x * sa) * ce,
  ];
  const faces = [];
  for (const p of parts) {
    const map = (point, outer) => project(world(d, p, point, ts, outer, explode));
    const surface = p.outline.map((pt) => map(pt, true)),
      inside = p.outline.map((pt) => map(pt, false));
    const face = (points, type, holes = [], lines = []) => {
      const area = points.reduce((s, a, i) => {
        const b = points[(i + 1) % points.length];
        return s + a[0] * b[1] - b[0] * a[1];
      }, 0);
      if (area <= 0.00001) return;
      faces.push({
        id: p.id,
        type,
        points,
        holes,
        lines,
        depth: points.reduce((s, a) => s + a[2], 0) / points.length,
      });
    };
    face(
      surface,
      'front',
      p.holes.map((h) => h.map((pt) => map(pt, true))),
      [...p.lines, ...(p.circles ?? []).map(circlePoints)].map((l) => l.map((pt) => map(pt, true))),
    );
    face(
      [...inside].reverse(),
      'back',
      p.holes.map((h) => h.map((pt) => map(pt, false))),
    );
    for (const loop of [p.outline, ...p.holes.map((h) => [...h].reverse())]) {
      loop.forEach((v, i) => {
        const n = loop[(i + 1) % loop.length];
        face([map(v, false), map(n, false), map(n, true), map(v, true)], 'edge');
      });
    }
  }
  return paintOrder(faces);
}
