import { dimensions, motifs } from './geometry.js';
import { fail } from './issue.js';

export const editableFields = [
  ...dimensions,
  ...Object.keys(motifs),
  'base',
  'opening',
  'roofline',
  'secret',
  'circleMarks',
];
export const partDimensions = ['x', 'z', 'width', 'depth', 'height'];

// Apply the requested edits to a copy. Final fit, clearance and permission checks
// run on this assembled proposal before the desk can commit it.
export function applyDesignEdits(current, edits) {
  if (!Array.isArray(edits) || edits.length > 128) fail('badDesign');
  const design = structuredClone(current);
  for (const edit of structuredClone(edits)) {
    switch (edit?.op) {
      case 'set':
        if (!editableFields.includes(edit.field)) fail('badDesign');
        design[edit.field] = edit.value;
        break;
      case 'putForm':
      case 'putSilhouette': {
        const key = edit.op === 'putForm' ? 'forms' : 'silhouettes';
        if (!(key === 'forms' ? /^F[1-9]\d?$/ : /^P[1-9]\d?$/).test(edit.part?.id)) fail('badDesign');
        const list = (design[key] ??= []);
        const index = list.findIndex((p) => p.id === edit.part.id);
        if (index < 0) list.push(edit.part);
        else list[index] = edit.part;
        break;
      }
      case 'setPartMm':
      case 'removePart': {
        const list = /^F[1-9]\d?$/.test(edit.id) ? design.forms : design.silhouettes;
        const index = list?.findIndex((part) => part.id === edit.id) ?? -1;
        if (index < 0) fail('editMissingPart', { id: edit.id });
        if (edit.op === 'removePart') {
          list.splice(index, 1);
          if (design.circleMarks)
            design.circleMarks = design.circleMarks.filter(m => !m.target.startsWith(edit.id + '-'));
          if (design.sketchMarks)
            design.sketchMarks = design.sketchMarks.filter((m) => !m.target.startsWith(edit.id + '-'));
        } else {
          if (
            !partDimensions.includes(edit.field) ||
            !Object.hasOwn(list[index], edit.field) ||
            !Number.isFinite(edit.value)
          )
            fail('badDesign');
          list[index][edit.field] = edit.value;
        }
        break;
      }
      case 'setMarks':
        if (typeof edit.target !== 'string' || !Array.isArray(edit.lines)) fail('badDesign');
        design.sketchMarks = [
          ...(design.sketchMarks ?? []).filter((m) => m.target !== edit.target),
          ...edit.lines.map((points) => ({ target: edit.target, points })),
        ];
        break;
      default:
        fail('badDesign');
    }
  }
  return design;
}
