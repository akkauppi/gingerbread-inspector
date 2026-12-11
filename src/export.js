import { jsPDF } from 'jspdf';
import { zipSync, strToU8 } from 'fflate';
import { evaluate, placePoints } from './layout.js';
import { round, ribbon, world, profileOf } from './geometry.js';
import { projectFaces } from './views.js';
import { t } from './strings.js';

const pathD = (points, closed) =>
  points.map(([x, y], i) => (i ? 'L' : 'M') + round(x) + ' ' + round(y)).join(' ') + (closed ? ' Z' : '');
export function fabrication(sheet, parts, s) {
  const cuts = [],
    marks = [],
    perimeters = [];
  for (const item of sheet.items) {
    const p = parts.find((p) => p.id === item.id),
      map = (pts) => placePoints(pts, p, item, s.scale);
    for (const h of p.holes) cuts.push(pathD(map(h), true));
    perimeters.push(pathD(map(p.outline), true));
    for (const l of p.lines) marks.push(pathD(map(s.mode === 'fill' ? ribbon(l) : l), s.mode === 'fill'));
  }
  const paths = (arr) => arr.map((d) => '    <path d="' + d + '"/>').join('\n');
  const paint =
    s.mode === 'fill'
      ? 'fill="' + s.engrave + '" stroke="none"'
      : 'fill="none" stroke="' + s.engrave + '" stroke-width="0.1"';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sheet.width}mm" height="${sheet.height}mm" viewBox="0 0 ${sheet.width} ${sheet.height}">\n  <g id="ENGRAVE" ${paint}>\n${paths(marks)}\n  </g>\n  <g id="CUT" fill="none" stroke="${s.cut}" stroke-width="0.1">\n${paths([...cuts, ...perimeters])}\n  </g>\n</svg>\n`;
}
const dark = '#253e32',
  red = '#a44537',
  pale = '#e9e4d7';
const pdf = (format = 'a4', orientation = 'portrait') =>
  new jsPDF({ unit: 'mm', format, orientation, floatPrecision: 8, compress: false });
const bytes = (doc) => new Uint8Array(doc.output('arraybuffer'));
function txt(doc, text, x, y, size = 9, color = dark, font = 'helvetica', style = 'normal') {
  doc.setFont(font, style).setFontSize(size).setTextColor(color).text(String(text), x, y);
}
function poly(doc, points, close = true, style = 'S') {
  const rel = points.slice(1).map(([x, y], i) => [x - points[i][0], y - points[i][1]]);
  doc.lines(rel, points[0][0], points[0][1], [1, 1], style, close);
}
const cross = (doc, x, y) => {
  doc.line(x - 2, y, x + 2, y);
  doc.line(x, y - 2, x, y + 2);
};
export function templates(parts, lang, guide) {
  const doc = pdf(),
    tr = (k) => t(lang, k);
  let page = 0;
  const grid = (w, h) => ({
    nx: Math.max(1, Math.ceil((w + 4 - 10) / (184 - 10))),
    ny: Math.max(1, Math.ceil((h + 4 - 10) / (222 - 10))),
  });
  for (const icing of guide ? [false, true] : [false])
    for (const p of parts) {
      const portrait = grid(p.w, p.h);
      const wide = {
        nx: Math.max(1, Math.ceil((p.w + 4 - 10) / 261)),
        ny: Math.max(1, Math.ceil((p.h + 4 - 10) / 125)),
      };
      const landscape = wide.nx * wide.ny < portrait.nx * portrait.ny;
      const { nx, ny } = landscape ? wide : portrait,
        tileW = landscape ? 271 : 184,
        tileH = landscape ? 135 : 222;
      const stepX = tileW - 10,
        stepY = tileH - 10,
        foot = landscape ? -87 : 0;
      const left = (tileW + (nx - 1) * stepX - p.w) / 2,
        top = (tileH + (ny - 1) * stepY - p.h) / 2;
      for (let row = 0; row < ny; row++)
        for (let col = 0; col < nx; col++) {
          if (page++) doc.addPage('a4', landscape ? 'landscape' : 'portrait');
          else if (landscape) {
            doc.addPage('a4', 'landscape');
            doc.deletePage(1);
          }
          txt(doc, tr('office'), 13, 14, 9, red, 'courier');
          txt(doc, tr(icing ? 'icing' : 'templates'), 13, 25, 22, dark, 'times', 'bold');
          txt(doc, p.id + '  ' + tr(p.id), 13, 34, 13);
          txt(doc, tr('tile') + ' ' + (col + 1) + '/' + nx + ' × ' + (row + 1) + '/' + ny, 140, 34);
          const ox = 13,
            oy = 44;
          doc.saveGraphicsState();
          doc.rect(ox, oy, tileW, tileH, null);
          doc.clip();
          doc.discardPath();
          const map = (arr) => arr.map(([x, y]) => [ox + left + x - col * stepX, oy + top + y - row * stepY]);
          doc.setDrawColor(dark).setLineWidth(0.3);
          for (const path of [p.outline, ...p.holes]) poly(doc, map(path));
          if (icing) {
            doc.setDrawColor(red);
            for (const l of p.lines) poly(doc, map(l), false);
          }
          const idpos = map([[p.w * 0.35, p.h * 0.78]])[0];
          txt(doc, p.id, ...idpos, 12);
          doc.restoreGraphicsState();
          doc.setLineWidth(0.16).setDrawColor(110);
          if (nx > 1 || ny > 1)
            for (const x of [ox + 5, ox + tileW - 5])
              for (const y of [oy + 5, oy + tileH - 5]) cross(doc, x, y);
          doc.setDrawColor(dark).setLineWidth(0.3);
          doc.line(13, 274 + foot, 63, 274 + foot);
          doc.line(13, 272 + foot, 13, 276 + foot);
          doc.line(63, 272 + foot, 63, 276 + foot);
          txt(doc, tr('check'), 15, 271 + foot, 8);
          txt(doc, tr('print'), 88, 275 + foot, 11);
          txt(doc, tr('trace'), 13, 283 + foot, 8);
          txt(doc, tr('align'), 13, 289 + foot, 8);
        }
    }
  return bytes(doc);
}
const bounds = (pts) => ({
  x0: Math.min(...pts.map((p) => p[0])),
  x1: Math.max(...pts.map((p) => p[0])),
  y0: Math.min(...pts.map((p) => p[1])),
  y1: Math.max(...pts.map((p) => p[1])),
});
function plateView(doc, faces, cx, cy, scale, label = false) {
  const b = bounds(faces.flatMap((f) => f.points)),
    map = (pts) =>
      pts.map(([x, y]) => [cx + (x - (b.x0 + b.x1) / 2) * scale, cy + (y - (b.y0 + b.y1) / 2) * scale]);
  for (const f of faces) {
    doc
      .setLineWidth(0.27)
      .setDrawColor(dark)
      .setFillColor(f.type === 'edge' ? '#d8cbb5' : '#fffdf7');
    poly(doc, map(f.points), true, 'FD');
    for (const hole of f.holes) {
      doc.setFillColor('#ece9df');
      poly(doc, map(hole), true, 'FD');
    }
    doc.setDrawColor('#988068').setLineWidth(0.17);
    for (const l of f.lines) poly(doc, map(l), false);
    if (label && f.type === 'front') {
      const bb = bounds(map(f.points));
      txt(doc, f.id, (bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2, 8, red, 'courier', 'bold');
    }
  }
}
function dim(doc, x1, y1, x2, y2, value) {
  doc.setDrawColor(80).setLineWidth(0.17);
  doc.line(x1, y1, x2, y2);
  for (const [x, y] of [
    [x1, y1],
    [x2, y2],
  ])
    doc.line(x - 1, y + 1, x + 1, y - 1);
  txt(doc, String(Math.round(value * 10) / 10), (x1 + x2) / 2 + 1, (y1 + y2) / 2 - 1, 7);
}
export function architectural(d, s, ev, lang, rev, date) {
  const doc = pdf('a3', 'landscape'),
    tr = (k) => t(lang, k),
    th = (s.minT + s.maxT) / 2,
    ts = Array(ev.parts.length).fill(th);
  const w = d.width,
    l = d.length + 2 * th,
    h = ev.structure.outside[2],
    roofW = ev.structure.outside[0],
    roofL = ev.structure.outside[1];
  const ratio =
      [1, 2, 5, 10, 20].find((r) => Math.max(roofW, roofL) / r <= 106 && roofL / r <= 98 && h / r <= 76) ||
      20,
    k = 1 / ratio;
  doc.setDrawColor(dark).setLineWidth(0.4).rect(7, 7, 406, 283);
  const heading = (name, x, y) => {
    txt(doc, tr(name), x, y, 13, dark, 'times', 'bold');
  };
  heading('plan', 15, 22);
  heading('section', 150, 22);
  heading('front', 284, 22);
  heading('back', 15, 139);
  heading('left', 150, 139);
  heading('right', 284, 139);
  const cx = 74,
    cy = 72;
  doc.setFillColor(pale).setDrawColor(dark).setLineWidth(0.35);
  for (const [x, y, ww, hh] of [
    [-w / 2, -l / 2, w, th],
    [-w / 2, l / 2 - th, w, th],
    [-w / 2, -l / 2 + th, th, d.length],
    [w / 2 - th, -l / 2 + th, th, d.length],
  ])
    doc.rect(cx + x * k, cy + y * k, ww * k, hh * k, 'FD');
  doc.setLineDashPattern([1.5, 1.2], 0).setLineWidth(0.18);
  const roofLeft = Math.min(
    ...ev.parts.filter((p) => p.facet).flatMap((p) => [0, p.h].map((v) => world(d, p, [0, v], ts, true)[0])),
  );
  doc.rect(cx + roofLeft * k, cy - (roofL * k) / 2, roofW * k, roofL * k);
  for (const knot of profileOf(d)) {
    const x = cx + (knot.x - 0.5) * w * k;
    doc.line(x, cy - (roofL * k) / 2, x, cy + (roofL * k) / 2);
  }
  doc.setDrawColor(red);
  doc.line(cx - (roofW * k) / 2 - 5, cy, cx + (roofW * k) / 2 + 5, cy);
  doc.setLineDashPattern([], 0);
  txt(doc, 'A', cx - (roofW * k) / 2 - 8, cy, 8, red);
  txt(doc, 'A', cx + (roofW * k) / 2 + 6, cy, 8, red);
  dim(doc, cx - (w * k) / 2, cy + (roofL * k) / 2 + 5, cx + (w * k) / 2, cy + (roofL * k) / 2 + 5, w);
  dim(doc, cx + (roofW * k) / 2 + 13, cy - (l * k) / 2, cx + (roofW * k) / 2 + 13, cy + (l * k) / 2, l);
  txt(doc, 'G1', cx - 2, cy + (l * k) / 2 - 5, 7, red, 'courier');
  txt(doc, 'G2', cx - 2, cy - (l * k) / 2 + 7, 7, red, 'courier');
  const scx = 208,
    base = 102,
    section = (pts) => pts.map(([x, y]) => [scx + x * k, base - y * k]);
  doc.setFillColor(pale).setDrawColor(dark).setLineWidth(0.45);
  for (const side of [-1, 1])
    poly(
      doc,
      section([
        [(side * w) / 2, 0],
        [side * (w / 2 - th), 0],
        [side * (w / 2 - th), d.wall],
        [(side * w) / 2, d.wall],
      ]),
      true,
      'FD',
    );
  for (const p of ev.parts.filter((p) => p.id[0] === 'R')) {
    const corners = [
      [0, 0, false],
      [0, p.h, false],
      [0, p.h, true],
      [0, 0, true],
    ];
    poly(doc, section(corners.map(([u, v, o]) => world(d, p, [u, v], ts, o))), true, 'FD');
  }
  dim(doc, scx + (roofW * k) / 2 + 5, base, scx + (roofW * k) / 2 + 5, base - h * k, h);
  dim(doc, scx - (w * k) / 2 - 7, base, scx - (w * k) / 2 - 7, base - d.wall * k, d.wall);
  doc.setDrawColor(85).setLineWidth(0.3);
  doc.line(scx - (roofW * k) / 2 - 9, base, scx + (roofW * k) / 2 + 9, base);
  txt(doc, tr('ridgeNote'), 152, 112, 8);
  txt(doc, tr('bearingNote'), 152, 118, 8);
  for (const [yaw, x, y] of [
    [0, 342, 74],
    [Math.PI, 74, 191],
    [-Math.PI / 2, 208, 191],
    [Math.PI / 2, 342, 191],
  ]) {
    const faces = projectFaces(d, ev.parts, ts, yaw, 0);
    plateView(doc, faces, x, y, k);
    const b = bounds(faces.flatMap((f) => f.points)),
      half = ((b.x1 - b.x0) * k) / 2,
      ground = y + ((b.y1 - b.y0) * k) / 2;
    doc.setDrawColor(75).setLineWidth(0.28);
    doc.line(x - half - 4, ground, x + half + 4, ground);
    dim(doc, x - half, ground + 6, x + half, ground + 6, b.x1 - b.x0);
  }
  const bar = 100 / ratio;
  doc
    .setDrawColor(dark)
    .setFillColor(dark)
    .rect(17, 238, bar / 2, 1.3, 'FD');
  doc.rect(17 + bar / 2, 238, bar / 2, 1.3, 'S');
  txt(doc, '0', 17, 236, 7);
  txt(doc, '100 mm', 17 + bar - 3, 236, 7);
  doc.setDrawColor(dark);
  doc.line(7, 248, 413, 248);
  doc.line(233, 248, 233, 290);
  doc.line(330, 248, 330, 290);
  doc.line(233, 269, 413, 269);
  txt(doc, tr('office'), 14, 257, 10, red, 'courier');
  txt(doc, tr('drawings'), 14, 272, 24, dark, 'times', 'bold');
  txt(doc, tr('planNote'), 14, 281, 9);
  doc.line(144, 248, 144, 290);
  txt(doc, tr('designer'), 148, 254, 7);
  txt(doc, s.drawnBy || tr('workgroup'), 148, 263, 10);
  txt(doc, tr('checkedBy'), 148, 276, 7);
  txt(doc, tr('inspectorName'), 148, 285, 10);
  txt(doc, tr('project'), 237, 254, 7);
  const title = (s.projectName || tr('workshop')) + ' / PP-007';
  doc.setFont('helvetica', 'normal').setFontSize(12);
  txt(doc, title, 237, 263, Math.min(12, (12 * 89) / doc.getTextWidth(title)));
  txt(doc, tr('sheetNo'), 334, 254, 7);
  txt(doc, 'ARK 001  /  ' + tr('revision') + ' ' + rev, 334, 263, 11);
  txt(doc, tr('date') + '   ' + date, 237, 277);
  txt(doc, tr('nominal') + '   ' + round(th) + ' mm', 237, 285);
  txt(doc, tr('drawingScale') + '   1:' + ratio, 334, 277);
  txt(doc, tr('scaleNote'), 334, 285);
  return bytes(doc);
}
function assemblyPage(d, s, ev, lang, rev) {
  const doc = pdf(),
    tr = (k) => t(lang, k);
  txt(doc, tr('office') + '    PP-007 / ' + rev, 14, 17, 10, red, 'courier');
  txt(doc, tr('assembly'), 14, 31, 24, dark, 'times', 'bold');
  const ts = Array(ev.parts.length).fill((s.minT + s.maxT) / 2);
  const views = [ev.parts.filter((p) => p.id[0] !== 'R'), ev.parts.filter((p) => p.id[0] !== 'R'), ev.parts];
  for (const [i, group] of views.entries()) {
    const y = 54 + i * 75,
      faces = projectFaces(d, group, ts, 0.62, 0.44, i === 0 ? 36 : i === 2 ? 18 : 0),
      b = bounds(faces.flatMap((f) => f.points));
    plateView(doc, faces, 56, y + 20, Math.min(83 / (b.x1 - b.x0), 61 / (b.y1 - b.y0)), true);
    txt(doc, '0' + (i + 1), 109, y + 8, 18, red, 'courier');
    doc.setFont('helvetica', 'normal').setTextColor(dark).setFontSize(11);
    doc.text(doc.splitTextToSize(tr(['dryFit', 'ice', 'roofStep'][i]), 82), 109, y + 20);
    txt(
      doc,
      i === 2
        ? ev.parts
            .filter((p) => p.facet)
            .map((p) => p.id)
            .join(' + ')
        : 'G1 + G2  /  S1 + S2',
      109,
      y + 45,
      10,
      red,
      'courier',
    );
  }
  txt(doc, tr('fitNote'), 14, 283);
  return bytes(doc);
}
export function packet({
  design: d,
  settings: s,
  lang,
  revision,
  guide = true,
  concept = null,
  date = new Date().toISOString().slice(0, 10),
}) {
  const ev = evaluate(d, s, true),
    tr = (k) => t(lang, k);
  const files = {},
    fi = lang === 'fi';
  files['design.json'] = strToU8(
    JSON.stringify({ version: 1, revision, design: d, settings: s, language: lang, date, concept }, null, 2),
  );
  files[fi ? 'leivontakaavat.pdf' : 'baking-templates.pdf'] = templates(ev.parts, lang, guide);
  files[fi ? 'paapiirustukset-A3.pdf' : 'architectural-drawings-A3.pdf'] = architectural(
    d,
    { ...s, projectName: s.projectName || concept?.title?.[lang] },
    ev,
    lang,
    revision,
    date,
  );
  files[fi ? 'kokoaminen.pdf' : 'assembly.pdf'] = assemblyPage(d, s, ev, lang, revision);
  const dims = (values) => values.map(round).join(' × ') + ' mm';
  files[fi ? 'osaluettelo.txt' : 'parts.txt'] = strToU8(
    [
      tr('parts') + ' · PP-007 / ' + revision,
      tr('flatDims'),
      ...ev.parts.map((p) => p.id + '  ' + tr(p.id) + '  ' + dims([p.w, p.h])),
      tr('outside') + '  ' + dims(ev.structure.outside),
      tr('body') + '  ' + dims(ev.structure.body),
      tr('fitNote'),
    ].join('\n'),
  );
  const note = [
    tr('setup'),
    tr('cutColor') + ' ' + s.cut,
    tr('engraveColor') + ' ' + s.engrave + ' · ' + tr(s.mode),
    tr('scale') + ' ' + s.scale,
    tr('mockT') + ' ' + s.mockT + ' mm',
    tr('setupText'),
    '',
  ];
  for (const [i, sheet] of ev.laser.entries()) {
    const name = 'mock-' + String(i + 1).padStart(2, '0') + '.svg';
    files[name] = strToU8(fabrication(sheet, ev.parts, s));
    const b = bounds(sheet.items.flatMap((it) => it.poly));
    note.push(
      name +
        ' · ' +
        tr('bounds') +
        ' ' +
        dims([sheet.width, sheet.height]) +
        ' · ' +
        tr('cut') +
        ' ' +
        dims([b.x1 - b.x0, b.y1 - b.y0]),
    );
    for (const it of sheet.items)
      note.push('  ' + it.id + ' ' + tr(it.id) + '  ' + dims([it.w, it.h]) + ' @ ' + dims([it.x, it.y]));
  }
  files[fi ? 'LightBurn-asetukset.txt' : 'LightBurn-setup.txt'] = strToU8(note.join('\n'));
  return zipSync(files, { level: 6 });
}
