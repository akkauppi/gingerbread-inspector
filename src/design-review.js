import { writeFile, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import sharp from 'sharp';
import { projectFaces } from './views.js';

function outline(points, closed) {
  return (
    points.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)).join(' ') +
    (closed ? ' Z' : '')
  );
}

// Use the same outward faces, engraving and painter's order as the reference
// drawings. The reviewer sees the generated house, including its hidden side.
export async function renderReview(design, ev, settings) {
  const thickness = ev.parts.map(() => (settings.minT + settings.maxT) / 2);
  const views = [0.48, Math.PI + 0.48].map((yaw, i) => {
    const faces = projectFaces(design, ev.parts, thickness, yaw, 0.3);
    const points = faces.flatMap((f) => f.points);
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    const left = Math.min(...xs),
      top = Math.min(...ys),
      width = Math.max(...xs) - left,
      height = Math.max(...ys) - top;
    const k = Math.min(546 / width, 378 / height);
    const shapes = faces
      .map((f) => {
        const fill = f.type === 'edge' ? '#96613b' : f.type === 'back' ? '#bd8959' : '#e3b17d';
        const face = [f.points, ...f.holes].map((p) => outline(p, true)).join(' ');
        const marks = f.lines.map((l) => outline(l, false)).join(' ');
        const panel = `<path d="${face}" fill="${fill}" fill-rule="evenodd" stroke="#573d2c" stroke-width=".55"/>`;
        const carving = marks
          ? `<path d="${marks}" fill="none" stroke="#71432b" stroke-width="1" stroke-linejoin="round"/>`
          : '';
        return panel + carving;
      })
      .join('');
    const x = i * 580 + (580 - width * k) / 2;
    const y = (408 - height * k) / 2;
    return `<g transform="translate(${x} ${y}) scale(${k}) translate(${-left} ${-top})">${shapes}</g>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1160" height="408"><rect width="100%" height="100%" fill="#fffaf0"/>${views.join('')}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

// A first draft has already passed fabrication and consent checks. The review
// can replace it only with a complete proposal that passes the same checks.
export async function reviewDesign({ context, draft, evaluation, inspector, validate }) {
  const proof = path.join(context.dir, 'review-' + randomUUID() + '.png');
  try {
    await writeFile(proof, await renderReview(draft.design, evaluation, context.settings), { mode: 0o600 });
    const { refinement } = await inspector({
      ...context,
      review: {
        image: proof,
        draft,
        parts: evaluation.parts.map(({ id, w, h }) => ({ id, w, h })),
        stockUse: {
          food: evaluation.food.map((board) => board.items.map((i) => i.id)),
          laser: evaluation.laser.map((board) => board.items.map((i) => i.id)),
        },
      },
    });
    if (refinement) {
      validate(refinement);
      return refinement;
    }
  } catch (err) {
    console.warn('Using first validated design after review:', err.code || err.name);
  } finally {
    await rm(proof, { force: true });
  }
  return draft;
}
