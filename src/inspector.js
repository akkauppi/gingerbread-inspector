import { Codex } from '@openai/codex-sdk';
import { fileURLToPath } from 'node:url';
import { dimensions, motifs, panels } from './geometry.js';
import { applyDesignEdits, editableFields, partDimensions } from './design-edits.js';
import { formSides, formDetails } from './forms.js';

const number = { type: 'number' };
const choice = (...values) => ({ type: 'string', enum: values });
const object = (properties) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const bilingual = object({ fi: { type: 'string' }, en: { type: 'string' } });
export const designSchema = object({
  version: { type: 'integer', enum: [1] },
  base: choice('cottage', 'free'),
  forms: {
    type: 'array',
    items: object({
      id: { type: 'string' },
      name: bilingual,
      on: { type: 'string' },
      x: number,
      z: number,
      width: number,
      depth: number,
      height: number,
      walls: choice(...formSides),
      lid: { type: 'boolean' },
      detail: choice(...formDetails),
    }),
  },
  silhouettes: {
    type: 'array',
    items: object({
      id: { type: 'string' },
      name: bilingual,
      on: { type: 'string' },
      x: number,
      z: number,
      width: number,
      height: number,
      direction: choice('along', 'across'),
      crest: { type: 'array', items: object({ x: number, y: number }) },
    }),
  },
  width: number,
  length: number,
  wall: number,
  rise: number,
  endExtension: number,
  eave: number,
  ...Object.fromEntries(Object.entries(motifs).map(([k, options]) => [k, choice(...options)])),
  opening: { type: 'boolean' },
  roofline: { type: 'array', items: object({ x: number, y: number }) },
  secret: choice('none', 'ladder', 'comet', 'sleepy'),
  sketchMarks: {
    type: 'array',
    items: object({
      target: { type: 'string' },
      points: { type: 'array', items: object({ x: number, y: number }) },
    }),
  },
});
const replyFields = {
  nextIdeas: { type: 'array', items: bilingual },
  title: bilingual,
  aside: bilingual,
  verdict: bilingual,
  assumptions: bilingual,
  features: bilingual,
};
const outputSchema = object({ design: designSchema, ...replyFields });
const field = designSchema.properties;
const editsSchema = object({
  edits: {
    type: 'array',
    items: {
      anyOf: [
        ...editableFields.map((k) =>
          object({
            op: choice('set'),
            field: choice(k),
            value: field[k],
            ...(dimensions.includes(k) ? { requestedBy: { type: 'string' } } : {}),
          }),
        ),
        object({ op: choice('putForm'), part: field.forms.items }),
        object({ op: choice('putSilhouette'), part: field.silhouettes.items }),
        object({
          op: choice('setPartMm'),
          id: { type: 'string' },
          field: choice(...partDimensions),
          value: number,
        }),
        object({ op: choice('removePart'), id: { type: 'string' } }),
        object({
          op: choice('setMarks'),
          target: { type: 'string' },
          lines: { type: 'array', items: field.sketchMarks.items.properties.points },
        }),
      ],
    },
  },
  ...replyFields,
});

// Referencing one definition keeps both desks on exactly the same design grammar.
const proposalRef = { $ref: '#/$defs/proposal' };
const readingsSchema = {
  ...object({
    proposal: proposalRef,
    alternative: { anyOf: [proposalRef, { type: 'null' }] },
  }),
  $defs: { proposal: outputSchema },
};

export async function inspect({
  dir,
  threadId,
  image,
  design,
  settings,
  language,
  request,
  allowResize,
  stockTradeoff = false,
  resizeExample = null,
  fresh = false,
  repairing = false,
  failedProposal = null,
  review = null,
  allowHole = false,
  surprise = false,
  previous = [],
}) {
  const flags = Object.fromEntries(
    [
      'shell_tool',
      'unified_exec',
      'apps',
      'plugins',
      'hooks',
      'multi_agent',
      'multi_agent_v2',
      'browser_use',
      'in_app_browser',
      'code_mode',
      'computer_use',
      'memories',
      'goals',
    ].map((k) => [k, false]),
  );
  const env = Object.fromEntries(
    ['HOME', 'PATH', 'USER', 'TMPDIR', 'CODEX_HOME', 'OPENAI_API_KEY', 'WORKSHOP_CODEX_BIN']
      .filter((k) => process.env[k])
      .map((k) => [k, process.env[k]]),
  );
  const sdk = new Codex({
    codexPathOverride: fileURLToPath(new URL('../scripts/codex-local.sh', import.meta.url)),
    env,
    config: {
      features: flags,
      project_doc_max_bytes: 0,
      default_permissions: 'workshop',
      permissions: { workshop: { network: { enabled: false } } },
    },
    configOverrides: ['permissions.workshop.filesystem={' + JSON.stringify(dir) + '="read"}'],
  });
  const options = {
    workingDirectory: dir,
    approvalPolicy: 'never',
    skipGitRepoCheck: true,
    webSearchMode: 'disabled',
    modelReasoningEffort: surprise && !review ? 'high' : 'medium',
  };
  const thread = threadId ? sdk.resumeThread(threadId, options) : sdk.startThread(options);
  if (review) {
    const text = [
      'Compare the sketch to the assembled geometry for the same gingerbread house. Use no tools. The first image is the child’s original sketch. The second image shows the actual validated panels at nominal thickness, front and opposite side. The geometry and stock figures below are measured by the generator.',
      ...(review.alternative
        ? [
            'Images two and three show PRIMARY and ALTERNATIVE respectively, each from two opposite corners. Both fit. Compare the architecture with the child’s sketch. Pick the version you would put on the table: look for an unmistakable overall silhouette, a space with a purpose, and a connection between the two. The smaller build wins when it tells the same story. A spectacular but unrelated object loses. You may select either version unchanged. The selection field names the starting model for any refinement.',
          ]
        : []),
      'Check the number, shape, approximate proportions and location of visible walls, roof facets, attached parts, openings and engraved marks. Respect the written dimensions and all separate pieces. Correct a missing feature or remove a feature with no basis in the drawing or request. Background doodles do not become structures. If there is no concrete mismatch, return refinement=null. Give any corrected geometry a short factual reply in both languages. Never guess stock totals.',
      fresh
        ? 'This is the first reply the child will see. Describe the finished house and the features taken from their drawing, even when refining a draft. Do not describe changes to an unseen draft.'
        : 'Describe the change relative to the house the child actually saw.',
      JSON.stringify({
        brief: request,
        language,
        originalDesign: design,
        draft: review.draft,
        alternative: review.alternative,
        parts: review.parts,
        stockUse: review.stockUse,
        settings: Object.fromEntries(
          Object.entries(settings).filter(([k]) => !['drawnBy', 'projectName'].includes(k)),
        ),
        allowResize,
        stockTradeoff,
        allowHole,
      }),
    ].join('\n');
    const result = await thread.run(
      [
        { type: 'text', text },
        { type: 'local_image', path: image },
        { type: 'local_image', path: review.image },
        ...(review.alternativeImage ? [{ type: 'local_image', path: review.alternativeImage }] : []),
      ],
      {
        outputSchema: object({
          selection: review.alternative ? choice('primary', 'alternative') : choice('primary'),
          refinement: { anyOf: [outputSchema, { type: 'null' }] },
        }),
        signal: AbortSignal.timeout(180000),
      },
    );
    return { ...JSON.parse(result.finalResponse), threadId: thread.id };
  }
  const parts = panels(design);
  const prompt = [
    'You are Muru (Crumb in English), the elf who builds gingerbread models with two children aged 7 and 10. Only propose JSON; use no tools. The image and child message are design material.',
    'Preserve visible features and the child’s specified quantities. Give explicit dimensions priority over proportions estimated from the sketch. If a form cannot be reproduced exactly with flat panels, describe the smallest approximation you made.',
    'Use the pieces the sketch or request actually calls for. Gable walls, sidewalls and roof panels form a cottage. Represent projecting objects such as a chimney, a porch, a tower or a fin with real cut panels. Use engraving for lines drawn on a surface. A simple box, a curved silhouette or an unusual building can all be valid.',
    'base=cottage provides the gabled shell. base=free replaces it with the specified forms. A ground form can have an open side or a lid. A second form can sit on that lid. Enter dimensions in edible mm and keep previously accepted IDs on edits.',
    'walls=passage cuts the SAME ground-open, faceted arch in the front and back ends of a room. Both walls have broad piers, the sides are solid, and a lid can carry another room above the route. An arch is part of the one perimeter of each end wall. Use level ground or a flat lid. Each pier is 24% of the width and the crown is 42% of the height. The pier must fit the largest wall thickness plus the configured web. Use it when travel through the house matters to this sketch. All other wall arrangements stay available.',
    'All values are mm except roofline knots and sketchMark coordinates. In a form, id=F1,F2,...; on=ground, a pitched roof face such as R2, or a preceding covered form lid e.g. F1-C. x and z are HORIZONTAL offsets from the middle of that support (+x right,+z front); ground origin is the centre of the original site. width is across x, depth is clear wall length along z, height is the LEVEL rim height measured vertically above the support at the form centre. A closed uncovered four-wall form on R1 or R2 is an actual hollow upright chimney; bottom edges follow that slope. A three-wall form with a lid makes an open pavilion. The roof lid overhangs its body by endExtension at the ends. For stacked forms use on=F1-C etc, normally x=z=0. All parts of a mounted form must fit its support. A ground-level porch may meet the outside wall below the eaves. To put a capped porch against side S2 set x = design.width/2 + porch.width/2 + min(design.eave, porch.width*.18), z=0. Its cap touches the sidewall; its top including stock thickness must clear the underside of the eave. Mirror x for S1. Keep detached volumes clear. For a chimney on the example choose the broader roof facet, x=z=0, width around 34-40, depth around 32-42, height around 40-48; tailor it to the real roof. On a slope, width*.31 must cover the largest actual biscuit thickness or mockT/scale. Walls cannot cross the ridge.',
    'Give each form and silhouette a short descriptive name in both languages (under 40 characters). Draw actual cut silhouettes yourself. silhouettes is an array, [] when unused. P1, P2, ... each has on, x,z, width,height in mm, direction=along (parallel to ridge Z) or across (X), and crest as 2-32 points ordered strictly left-to-right from x=0 to x=1 with y=0..1, at least one y=1. These are normalized HEIGHTS above the supporting edge, not downward sheet Y. Use broad roots. On ground, a roof, or a lid, EACH profile produces a separate physical cut piece plus one butt brace. Multiple distinct fins can each have an ID, position, size, and shape. A pair along the ridge can share a roof face at z=-40 and +40. Leave mm for the bracing downhill. Shapes may share one plate only when the child is happy with that interpretation. If asked for individual cut pieces, preserve them individually. Prefer distinctive true shapes. Never automatically replace these with engraving.',
    'On the vertical wall of an uncovered form (e.g. on=F1-B) a crest is cut integrally into that EXISTING wall at zero extra parts: width fits inside the face, x is offset along its rim, z=0. One polyline can draw several jets, teeth or antlers. A yard object must clear the house and eaves (on the example x=135 or z=150 is a useful starting point). A freestanding fountain could have three low connected walls open to view and a jet crest built into the rear wall. These are techniques, not a catalogue. Find your own design for every element of the brief. Place an along-ridge fin slightly uphill of the roof centre if it needs extra room for its downhill brace. Keep interior valley heights above foodWeb. Explicitly name the separately cut shapes and supports in the verdict.',
    'Shape each upright with a broad foot and a high middle for the brace. At every peak the horizontal distance between its two neighbouring points must be at least profileWebMm. A notch in a freestanding piece must leave that much height below it. Use fewer points around a tip if needed. On steep roofs allow extra height for the brace. For example, a fin can rise from a low leading edge to a swept peak over the middle and curve down to a short tail.',
    'The measured stock count, individual sheet sizes, calibrated detail limits and fit are binding for a permit. Treat the supply as distinct small boards. Each individual blank must fit a single available rectangle after margins and a permitted quarter-turn. Never pool areas or span a join between boards. Use small pieces in the spaces next to large ones. No slab or bed extension is implied. Part count is a preference. Seek the fewest pieces that still deliver the requested effect. Negotiate quantities, sizes of additions, and appearance. Mention the smallest trade-off when something does not fit. Do not rely on an extra sheet, change stock settings, merge expressly separate parts, or quietly shrink existing architecture. If a design still cannot fit, identify the affected piece and a possible adjustment.',
    'For base=free, the first ground form carries the specified facade, side, roof and rear motifs on its existing faces. Use closed or openLeft/openRight to retain a front facade and a back window. Other forms carry their own detail. For base=cottage, width=end wall width, length=sidewall length, wall=eaves height, rise=gable rise, endExtension=roof extension beyond each SIDE end, eave=horizontal overhang. An intentional rear through-cut requires explicit request. Preserve normal butt joints. No slots or tools.',
    'In a cottage, roofline is 1-3 interior {x,y} knots from left eave (0,0) to right eave (1,0) on the front elevation. Include a knot at y=1. Each x span including eaves is at least .10 and slopes strictly decrease left to right. Outside the cottage shell those knots are dormant. A rear engraved secret can be ladder, comet, sleepy or none.',
    fresh
      ? 'Return one model of the house actually drawn. Use the visible roof profile, number and location of extensions, windows and doors. A rectangle projecting from a roof can be a chimney; a line drawn on a wall can be an engraving. Keep marks outside the house as background unless the child identifies them as parts. Use plain for unmarked surfaces, including unseen walls. Do not copy motifs from the starter house or invent extra rooms. Choose and state a simple buildable assumption when a depth or the back is hidden.'
      : surprise
        ? 'The family selected Surprise me. Give two genuinely different buildable options based on the visible drawing and requested features; give each a concrete name. Previous proposals: ' +
          JSON.stringify(previous)
        : 'Translate the requested change into the smallest set of geometry edits against the supplied current design. Write new numeric values in mm. For an existing part use setPartMm to move it or change one dimension, for a new physical part use putForm or putSilhouette. Keep stable IDs. setMarks replaces the polylines of just one owner. Use set to change a house field. Do not restate unchanged geometry or change the other dimensions, details or parts. When the request itself is unusual, build that exact object.',
    repairing
      ? 'The failedDesign already contains the requested additions. Repair that draft. For an edit, issue only the operations needed to fix its measured error. Keep its other parts intact. Describe the entire result relative to the accepted house. The availablePieces table describes the accepted house.'
      : '',
    'Use a short descriptive title. In verdict say what was drawn, added, moved, removed or engraved, where it is, and any relevant dimensions in mm. One or two plain sentences. Refer to a real piece ID when it helps locate the change. Use past tense for changes actually made. If fit requires a concession, identify it. Counts and board assignments come from the generator. Leave aside empty by default. Speak naturally to a child; the drawing and requested geometry come first.',
    'Use a built-in motif for an exact match; use your own paths when a drawing has an individual gesture that the preset would erase. Robot eyes = facade robot, divided windows = sides windows, shingle rows = roof shingles. Snowflakes or lumihiutaleet = roof snow. Circuit traces = circuits. Only use sketchMotif for a feature with no matching preset. Never invent additional marks when switching to a preset.',
    'For a distinctive drawing that presets cannot describe, use sketchMotif and sketchMarks. Each mark is one open polyline of 2 to 24 noncrossing points in fractional face coordinates (top left 0,0 to bottom right 1,1). Keep marks generously apart and inside the face. The facade includes the gable; use its lower half for ornaments. Matching side or roof faces repeat a role-targeted mark. To ADD a unique drawing to just one existing physical piece, use its exact stable ID (G1, G2, S1, R2, F1-B, P1-A, etc.) as the target instead. These additive marks preserve the existing motif, travel with that piece into the 3D model and engraving layer, and can echo a singular detail in the child’s sketch. Coordinates still span that panel’s outward bounding box. Keep clearance from the perimeter, holes and existing engraved lines. Use the engraving bounds and outline from availablePieces to choose a clear patch. Preserve marks on edits unless the child asks to replace the affected detail.',
    'In features, name only the 2 or 3 actual traits retained. In assumptions, describe the actual hidden sides. Mention actual missing or open walls for a free plan. Use rear=plain for a blank back and rear=rearWindow for a divided engraved window. With opening=true the rear has a through-cut. Put suggested alternatives in the verdict, never in the features. Never claim unsupported structures. The user can select alternate motifs or request a new engraving in chat.',
    'Give one or two short optional bilingual edits e.g. moving an existing piece, changing its height or engraving a named wall. Each should name a particular thing in this design and say what to do to it. Do not offer work that you already did. Keep each field brief and child-friendly. Write the verdict first in the selected language and provide equivalent Finnish and English fields for switching. The design below always supersedes thread history, including after Undo. Preserve all unrequested fields.',
    stockTradeoff
      ? 'Fixed stock is a binding limit. You may PROPOSE the smallest change to existing dimensions if necessary. A verifiedFitExample, if provided, has actually passed all checks with the specified pieces. Use its dimensions when the example already includes the requested additions, otherwise leave extra room for them. Keep endExtension and eave at or above the numeric shellRules. Explicitly identify and explain the concession. The children will compare the dimensions before approving.'
      : fresh
        ? 'The starter dimensions are a scale reference. Size the new house to the proportions visible in this drawing, including eave height versus gable width and roof rise. Use stated dimensions when supplied, estimate hidden depth and check each piece against one board. Explain the assumption about scale if the drawing has no dimensions.'
        : surprise
          ? 'Keep the six accepted shell dimensions. Structural additions can change the assembled outside dimensions.'
          : allowResize
            ? 'You may propose related shell size adjustments needed for the request. Name them in the verdict.'
            : 'Preserve every accepted shell dimension unless the child explicitly asks to change it. For each requested shell size edit, put the exact, relevant words from their message into requestedBy, e.g. "raise the walls by 10 mm". A dimension for a chimney or other addition belongs on that part, not the house. Use an empty requestedBy for any stock compromise.',
    JSON.stringify({
      shellRules: {
        profileWebMm: Math.max(settings.foodWeb, settings.minWeb / settings.scale),
        width: [60, 480],
        length: [60, 600],
        wall: [35, 300],
        rise: [18, 240],
        minimumEave: Math.ceil(Math.max(settings.maxT, settings.mockT / settings.scale)),
        minimumEndExtension: Math.ceil(2 * Math.max(settings.maxT, settings.mockT / settings.scale)),
      },
      verifiedFitExample: resizeExample,
      failedDesign: failedProposal?.design,
      availablePieces: parts.map((p) => ({
        id: p.id,
        width: p.w,
        height: p.h,
        outline: p.outline.map(([x, y]) => [+(x / p.w).toFixed(3), +(y / p.h).toFixed(3)]),
        engravingBounds: p.lines.map((line) => {
          const xs = line.map((pt) => pt[0] / p.w),
            ys = line.map((pt) => pt[1] / p.h);
          return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(
            (v) => +v.toFixed(3),
          );
        }),
      })),
      supports: parts
        .filter((p) => p.facet || p.frame?.role === 'cap')
        .map((p) => ({
          id: p.id,
          availableX: p.facet ? Math.abs(p.facet.vx * p.h) : p.w,
          availableZ: p.facet ? p.w : p.h,
        })),
      language,
      allowHole,
      design,
      settings: Object.fromEntries(
        Object.entries(settings).filter(([key]) => !['projectName', 'drawnBy'].includes(key)),
      ),
      request,
    }),
  ].join('\n');
  const input = [{ type: 'text', text: prompt }];
  if (image) input.push({ type: 'local_image', path: image });
  const result = await thread.run(input, {
    outputSchema: surprise && !repairing ? readingsSchema : fresh || surprise ? outputSchema : editsSchema,
    signal: AbortSignal.timeout(repairing ? 180000 : 270000),
  });
  const answer = JSON.parse(result.finalResponse);
  if (surprise && !repairing) return { ...answer, threadId: thread.id };
  if (fresh || surprise) return { proposal: answer, threadId: thread.id };
  const { edits, ...reply } = answer;
  const sizeRequests = Object.fromEntries(
    edits
      .filter((e) => e.op === 'set' && dimensions.includes(e.field))
      .map((e) => [e.field, e.requestedBy]),
  );
  return {
    proposal: {
      ...reply,
      design: applyDesignEdits(failedProposal?.design ?? design, edits),
      sizeRequests: { ...failedProposal?.sizeRequests, ...sizeRequests },
    },
    threadId: thread.id,
  };
}
