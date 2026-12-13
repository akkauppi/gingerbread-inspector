import * as THREE from './three.module.js';
import { world, ribbon, inkWidth } from './geometry.js';
import { projectFaces } from './views.js';
import { placePoints } from './layout.js';
const svgPath = (pts, close = true) =>
  pts.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(' ') + (close ? ' Z' : '');
function canvasTexture(p, mode) {
  const c = document.createElement('canvas'),
    k = Math.min(5, 1000 / Math.max(p.w, p.h));
  c.width = Math.ceil(p.w * k);
  c.height = Math.ceil(p.h * k);
  const ctx = c.getContext('2d');
  ctx.scale(c.width / p.w, c.height / p.h);
  ctx.fillStyle = p.id[0] === 'R' ? '#bc7948' : '#d19157';
  ctx.fillRect(0, 0, p.w, p.h);
  let seed = p.id.charCodeAt(0) * 133 + p.id.charCodeAt(1);
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < Math.min(20000, p.w * p.h * 0.38); i++) {
    ctx.fillStyle = i % 3 ? 'rgba(75,35,13,.16)' : 'rgba(255,230,173,.38)';
    const radius = 0.07 + rand() * 0.28;
    ctx.beginPath();
    ctx.arc(rand() * p.w, rand() * p.h, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const l of p.lines) {
    const path = new Path2D(svgPath(mode === 'fill' ? ribbon(l) : l, mode === 'fill'));
    ctx.strokeStyle = '#754627';
    ctx.fillStyle = '#774629';
    ctx.lineWidth = 1.05;
    if (mode === 'fill') ctx.fill(path);
    else ctx.stroke(path);
  }
  for (const c of p.circles ?? []) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, 2 * Math.PI);
    ctx.strokeStyle = '#754627';
    ctx.lineWidth = inkWidth;
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
function createMesh(p, d, ts, explode, mode) {
  const positions = [],
    uvs = [],
    indices = [],
    groups = [];
  const surface = (points, outer) => {
    for (const point of points) {
      positions.push(...world(d, p, point, ts, outer, explode));
      uvs.push(point[0] / p.w, 1 - point[1] / p.h);
    }
  };
  const all = [p.outline, ...p.holes].flat(),
    vec = (a) => a.map(([x, y]) => new THREE.Vector2(x, y));
  const triangles = THREE.ShapeUtils.triangulateShape(vec(p.outline), p.holes.map(vec));
  // Local u,v turn clockwise as seen from outside. Wind normals outwards.
  function cap(outer, material) {
    const start = indices.length,
      base = positions.length / 3;
    surface(all, outer);
    for (const tri of triangles) {
      const [a, b, c] = tri.map((i) => all[i]),
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const order = area > 0 === outer ? [tri[2], tri[1], tri[0]] : tri;
      indices.push(...order.map((i) => base + i));
    }
    groups.push([start, indices.length - start, material]);
  }
  cap(true, 0);
  cap(false, 1);
  const start = indices.length;
  for (const loop of [p.outline, ...p.holes.map((h) => [...h].reverse())]) {
    loop.forEach((v, i) => {
      const n = loop[(i + 1) % loop.length],
        b = positions.length / 3;
      surface([v, n], false);
      surface([n, v], true);
      indices.push(b, b + 2, b + 1, b, b + 3, b + 2);
    });
  }
  groups.push([start, indices.length - start, 2]);
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  for (const args of groups) geo.addGroup(...args);
  const material = (options) =>
    new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, ...options });
  return new THREE.Mesh(geo, [
    material({ map: canvasTexture(p, mode) }),
    material({ color: 0xc38d5e }),
    material({ color: 0xa5673e }),
  ]);
}
export function modelView(host, d, ev, s, mode, thickness, angles, orbitLabel) {
  const ts = ev.parts.map((_, i) =>
    thickness === 'mock'
      ? s.mockT / s.scale
      : thickness === 'thin'
        ? s.minT
        : thickness === 'thick'
          ? s.maxT
          : thickness === 'mixed'
            ? i % 2
              ? s.minT
              : s.maxT
            : (s.minT + s.maxT) / 2,
  );
  const explode = mode === 'exploded' ? Math.max(d.width, d.length) * 0.22 : 0;
  let renderer, scene, camera, observer, drag;
  const radius = Math.max(...ev.structure.outside) + explode * 2.4;
  function fallback() {
    const faces = projectFaces(d, ev.parts, ts, angles.yaw, angles.pitch, explode);
    const points = faces.flatMap((f) => f.points),
      xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]),
      x = Math.min(...xs),
      y = Math.min(...ys),
      w = Math.max(...xs) - x,
      h = Math.max(...ys) - y;
    host.innerHTML =
      '<svg class="ortho" data-renderer="vector" viewBox="' +
      [x - 20, y - 16, w + 40, h + 32].join(' ') +
      '">' +
      faces
        .map(
          (f) =>
            '<path d="' +
            [f.points, ...f.holes].map((a) => svgPath(a)).join(' ') +
            '" fill-rule="evenodd" fill="' +
            (f.type === 'edge' ? '#ad7046' : f.id[0] === 'R' ? '#c78756' : '#d99e66') +
            '" stroke="#814c31" stroke-width=".8"/>' +
            f.lines
              .map(
                (l) =>
                  '<path d="' +
                  svgPath(s.mode === 'fill' ? ribbon(l) : l, s.mode === 'fill') +
                  '" fill="' +
                  (s.mode === 'fill' ? '#754629' : 'none') +
                  '" stroke="#754629" stroke-width=".9"/>',
              )
              .join(''),
        )
        .join('') +
      '</svg>';
  }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setClearColor(0, 0);
    scene = new THREE.Scene();
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, radius * 20);
    const ambient = new THREE.HemisphereLight(0xfff6df, 0xe6d6c3, 2.1),
      sun = new THREE.DirectionalLight(0xffeed9, 2.4);
    sun.position.set(-180, 360, 260);
    scene.add(ambient, sun);
    for (const p of ev.parts) scene.add(createMesh(p, d, ts, explode, s.mode));
    renderer.domElement.dataset.renderer = 'webgl';
    host.replaceChildren(renderer.domElement);
  } catch {
    renderer?.dispose();
    renderer = null;
  }
  const draw = () => {
    if (!renderer) {
      fallback();
      return;
    }
    const { width: w, height: h } = host.getBoundingClientRect();
    if (!w || !h) return;
    const span = radius * 1.41,
      aspect = w / h;
    camera.top = (span / 2) * Math.max(1, 1.3 / aspect);
    camera.bottom = -camera.top;
    camera.right = camera.top * aspect;
    camera.left = -camera.right;
    const target = new THREE.Vector3(...(ev.structure.center ?? [0, (d.wall + d.rise) / 2, 0])).add(
        new THREE.Vector3(0, explode * 0.25, 0),
      ),
      dist = radius * 4;
    camera.position
      .set(
        Math.sin(angles.yaw) * Math.cos(angles.pitch) * dist,
        Math.sin(angles.pitch) * dist,
        Math.cos(angles.yaw) * Math.cos(angles.pitch) * dist,
      )
      .add(target);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    renderer.render(scene, camera);
  };
  const turn = (dx, dy) => {
    angles.yaw += dx;
    angles.pitch = Math.max(-0.35, Math.min(1.38, angles.pitch + dy));
    draw();
  };
  host.tabIndex = 0;
  host.setAttribute('role', 'img');
  host.setAttribute('aria-label', orbitLabel);
  host.onpointerdown = (e) => {
    drag = [e.clientX, e.clientY];
    host.setPointerCapture(e.pointerId);
  };
  host.onpointermove = (e) => {
    if (!drag) return;
    turn((drag[0] - e.clientX) * 0.013, (e.clientY - drag[1]) * 0.012);
    drag = [e.clientX, e.clientY];
  };
  host.onpointerup = host.onpointercancel = () => {
    drag = null;
  };
  host.onkeydown = (e) => {
    const a = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[
      e.key
    ];
    if (a) {
      e.preventDefault();
      turn(...a);
    }
  };
  observer = new ResizeObserver(draw);
  observer.observe(host);
  draw();
  return () => {
    observer.disconnect();
    scene?.traverse((o) => {
      o.geometry?.dispose();
      if (Array.isArray(o.material))
        for (const m of o.material) {
          m.map?.dispose();
          m.dispose();
        }
    });
    renderer?.dispose();
    renderer?.forceContextLoss();
  };
}
export function flatView(ev, s, kind, index, showCut, showMark) {
  const sheet = ev[kind][index],
    scale = kind === 'food' ? 1 : s.scale;
  return (
    '<svg class="flatSvg" viewBox="-4 -4 ' +
    (sheet.width + 8) +
    ' ' +
    (sheet.height + 8) +
    '"><rect width="' +
    sheet.width +
    '" height="' +
    sheet.height +
    '" fill="#fffdf3" stroke="#adad9f" stroke-width=".7"/>' +
    sheet.items
      .map((it) => {
        const p = ev.parts.find((p) => p.id === it.id),
          map = (a) => placePoints(a, p, it, scale),
          closed = s.mode === 'fill';
        return (
          '<g data-part="' +
          p.id +
          '">' +
          (showCut
            ? [p.outline, ...p.holes]
                .map(
                  (a) =>
                    '<path d="' +
                    svgPath(map(a)) +
                    '" fill="none" stroke="' +
                    s.cut +
                    '" stroke-width=".65"/>',
                )
                .join('')
            : '') +
          (showMark
            ? p.lines
                .map(
                  (a) =>
                    '<path d="' +
                    svgPath(map(closed ? ribbon(a) : a), closed) +
                    '" fill="' +
                    (closed ? s.engrave : 'none') +
                    '" stroke="' +
                    s.engrave +
                    '" stroke-width="' +
                    (closed ? 0.1 : 0.5) +
                    '"/>',
                )
                .join('')
            : '') +
          (showMark ? (p.circles ?? []).map(c => {
            const [[x, y]] = map([[c.x, c.y]]);
            return `<circle cx="${x}" cy="${y}" r="${c.r * scale}" fill="none" stroke="${s.engrave}" stroke-width="${closed ? inkWidth * scale : 0.5}"/>`;
          }).join('') : '') +
          '<text x="' +
          (it.x + it.w * 0.12) +
          '" y="' +
          (it.y + it.h * 0.92) +
          '" font-size="5" fill="#454b42">' +
          p.id +
          '</text></g>'
        );
      })
      .join('') +
    '</svg>'
  );
}
