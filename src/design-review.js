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
export async function renderReview(design, ev, settings, cameras = [[0.48, 0.3], [Math.PI + 0.48, 0.3]]) {
  const thickness = ev.parts.map(() => (settings.minT + settings.maxT) / 2);
  const views = cameras.map(([yaw, pitch], i) => {
    const faces = projectFaces(design, ev.parts, thickness, yaw, pitch);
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

function briefForReview(draft, evaluation) {
  return {
    draft,
    outside: evaluation.structure.outside,
    parts: evaluation.parts.map(({ id, w, h }) => ({ id, w, h })),
    stockUse: {
      food: evaluation.food.map((board) => board.items.map((i) => i.id)),
      laser: evaluation.laser.map((board) => board.items.map((i) => i.id)),
    },
  };
}
// Both readings passed the same fabrication and consent checks. If a final
// refinement fails, keep the selected reading available to the family.
export async function reviewDesign({ context, draft, evaluation, alternative, inspector, validate }) {
  const proofs = [];
  let chosen = draft;
  let other = alternative?.draft;
  async function draw(model, ev) {
    const file = path.join(context.dir, 'review-' + randomUUID() + '.png');
    proofs.push(file);
    await writeFile(file, await renderReview(model.design, ev, context.settings), { mode: 0o600 });
    return file;
  }
  try {
    const image = await draw(draft, evaluation);
    const alternativeImage = alternative ? await draw(alternative.draft, alternative.evaluation) : null;
    const result = await inspector({
      ...context,
      review: {
        ...briefForReview(draft, evaluation),
        image,
        alternativeImage,
        alternative: alternative ? briefForReview(alternative.draft, alternative.evaluation) : null,
      },
    });
    if (alternative && result.selection === 'alternative') {
      chosen = alternative.draft;
      other = draft;
    }
    if (result.refinement) {
      validate(result.refinement);
      chosen = result.refinement;
    }
  } catch (err) {
    context.signal?.throwIfAborted();
    console.warn('Using validated design after review:', err.code || err.name);
  } finally {
    await Promise.all(proofs.map((file) => rm(file, { force: true })));
  }
  return { chosen, other };
}
