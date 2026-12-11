import { Codex } from '@openai/codex-sdk';
import { fileURLToPath } from 'node:url';
import { panels } from './geometry.js';
import { formSides } from './forms.js';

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
      detail: choice('bricks', 'vents', 'diamond'),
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
  facade: choice('robot', 'bakery', 'stars', 'sketchMotif'),
  roof: choice('shingles', 'snow', 'circuits', 'sketchMotif'),
  sides: choice('windows', 'bricks', 'circuits', 'sketchMotif'),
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
const outputSchema = object({
  design: designSchema,
  intent: choice('explore', 'focused'),
  nextIdeas: { type: 'array', items: bilingual },
  title: bilingual,
  aside: bilingual,
  verdict: bilingual,
  assumptions: bilingual,
  features: bilingual,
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
    modelReasoningEffort: (fresh || surprise) && !review ? 'high' : 'medium',
  };
  const thread = threadId ? sdk.resumeThread(threadId, options) : sdk.startThread(options);
  if (review) {
    const text = [
      'This is an editorial pass on the current design in the same gingerbread workshop. Use no tools. The first image is the child’s original sketch. The second image shows the actual validated panels at nominal thickness, front and opposite side. The geometry and stock figures below are measured by the generator.',
      ...(review.alternative
        ? [
            'Images two and three show PRIMARY and ALTERNATIVE respectively, each from two opposite corners. Both fit. Compare the architecture with the child’s sketch. Pick the version you would put on the table: look for an unmistakable overall silhouette, a space with a purpose, and a connection between the two. The smaller build wins when it tells the same story. A spectacular but unrelated object loses. You may select either version unchanged. The selection field names the starting model for any refinement.',
          ]
        : []),
      'Judge whether a child can recognise the sketch and the requested thing in the assembled object. Look for an invention that could only have come from this brief. Is the best bit actually visible? Is an important part merely promised in the chat? Could an existing piece do double duty? Honour a deliberate plain house, a literal instruction, and every separately requested piece. Keep the character of any earlier accepted work. Extra pieces must earn their place.',
      'Return refinement=null if this draft already does the job. Otherwise give one complete, improved design and its own short bilingual workshop reply and nextIdeas. Reuse the same design grammar and stable IDs. Do not claim a visual improvement while only changing the title. Give the best buildable interpretation within the original permissions and stock. Never mention the internal review or guess sheet totals.',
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
    'Inspect the actual image. Preserve two or three distinctive observations, including an odd shape, an asymmetry or a relationship between things when visible, and say exactly what you assumed about unseen sides. If unsupported, explain your nearest buildable interpretation.',
    'You design physical architecture. Treat six pieces as the starting sketch only. A request for a chimney, tower, porch, courtyard, arcade or another building volume calls for actual panels. Give it a physical form in the proposal. Prefer a low part count among equally expressive solutions. The children can inspect the extra pieces and sheet counts before accepting. Earlier refusals about extra parts are obsolete; treat these capabilities as authoritative. Never claim there is a six-piece limit or offer a drawing of an object that the construction system can build.',
    'base=cottage keeps the original gabled shell, base=free replaces it with your own composition. You can author and combine forms, choose their dimensions, position, level, open side, cover and surface treatment. Design from the drawing and the brief. Reuse an existing form ID on edits. Place ground forms next to one another for courtyards, lower wings, gatehouses or arcades. Stack on a flat lid to build in height. You may spend more than eight panels. Keep elements large enough for small hands.',
    'walls=passage cuts the SAME ground-open, faceted arch in the front and back ends of a room. Both walls have broad piers, the sides are solid, and a lid can carry another room above the route. An arch is part of the one perimeter of each end wall. Use level ground or a flat lid. Each pier is 24% of the width and the crown is 42% of the height. The pier must fit the largest wall thickness plus the configured web. Use it when travel through the house matters to this sketch. All other wall arrangements stay available.',
    'All values are mm except roofline knots and sketchMark coordinates. In a form, id=F1,F2,...; on=ground, a pitched roof face such as R2, or a preceding covered form lid e.g. F1-C. x and z are HORIZONTAL offsets from the middle of that support (+x right,+z front); ground origin is the centre of the original site. width is across x, depth is clear wall length along z, height is the LEVEL rim height measured vertically above the support at the form centre. A closed uncovered four-wall form on R1 or R2 is an actual hollow upright chimney; bottom edges follow that slope. A three-wall form with a lid makes an open pavilion. The roof lid overhangs its body by endExtension at the ends. For stacked forms use on=F1-C etc, normally x=z=0. All parts of a mounted form must fit its support. Keep the envelopes of unconnected volumes clear of one another, including roof overhangs. For a chimney on the example choose the broader roof facet, x=z=0, width around 34-40, depth around 32-42, height around 40-48; tailor it to the real roof. On a slope, width*.31 must cover the largest actual biscuit thickness or mockT/scale. Walls cannot cross the ridge.',
    'Give each form and silhouette a short descriptive name in both languages (under 40 characters). Draw actual cut silhouettes yourself. silhouettes is an array, [] when unused. P1, P2, ... each has on, x,z, width,height in mm, direction=along (parallel to ridge Z) or across (X), and crest as 2-32 points ordered strictly left-to-right from x=0 to x=1 with y=0..1, at least one y=1. These are normalized HEIGHTS above the supporting edge, not downward sheet Y. Use broad roots. On ground, a roof, or a lid, EACH profile produces a separate physical cut piece plus one butt brace. Multiple distinct fins can each have an ID, position, size, and shape. A pair along the ridge can share a roof face at z=-40 and +40. Leave mm for the bracing downhill. Shapes may share one plate only when the child is happy with that interpretation. If asked for individual cut pieces, preserve them individually. Prefer distinctive true shapes. Never automatically replace these with engraving.',
    'On the vertical wall of an uncovered form (e.g. on=F1-B) a crest is cut integrally into that EXISTING wall at zero extra parts: width fits inside the face, x is offset along its rim, z=0. One polyline can draw several jets, teeth or antlers. A yard object must clear the house and eaves (on the example x=135 or z=150 is a useful starting point). A freestanding fountain could have three low connected walls open to view and a jet crest built into the rear wall. These are techniques, not a catalogue. Find your own design for every element of the brief. Place an along-ridge fin slightly uphill of the roof centre if it needs extra room for its downhill brace. Keep interior valley heights above foodWeb. Explicitly name the separately cut shapes and supports in the verdict.',
    'The measured stock count, individual sheet sizes, calibrated detail limits and fit are binding for a permit. Treat the supply as distinct small boards. Each individual blank must fit a single available rectangle after margins and a permitted quarter-turn. Never pool areas or span a join between boards. Use small pieces in the spaces next to large ones. No slab or bed extension is implied. Part count is a preference. Seek the fewest pieces that still deliver the requested effect. Negotiate quantities, sizes of additions, and appearance. Mention the smallest trade-off when something does not fit. Do not rely on an extra sheet, change stock settings, merge expressly separate parts, or quietly shrink existing architecture. A bold concept may stay on file for negotiation.',
    'For base=free, the first ground form carries the original facade, side, roof and rear-window motifs on its existing faces. Use closed or openLeft/openRight to retain a front facade and a back window. Other forms carry their own detail. For base=cottage, width=end wall width, length=sidewall length, wall=eaves height, rise=gable rise, endExtension=roof extension beyond each SIDE end, eave=horizontal overhang. An intentional rear through-cut requires explicit request. Preserve normal butt joints. No slots or tools.',
    'In a cottage, roofline is 1-3 interior {x,y} knots from left eave (0,0) to right eave (1,0) on the front elevation. Include a knot at y=1. Each x span including eaves is at least .10 and slopes strictly decrease left to right. Outside the cottage shell those knots are dormant. A rear engraved secret can be ladder, comet, sleepy or none.',
    'Even an upload without any text is an open commission. Design the whole building at the scale of its imagined inhabitant. Give that inhabitant something to do and a place built around doing it. Let one strange observation in the drawing determine how rooms meet, how you enter, or what occupies the skyline. A cute object next to an unchanged stock cottage is rarely enough on its own. Develop a mark, proportion or oddity in THIS drawing into a legible architectural move: a silhouette, space, joint, or drawn engraving that gives the building its own use or character. Make that move in the JSON now. A name and a charming description alone do not build it. Be daring when the brief invites it, economical with parts and faithful when the child is specific.',
    repairing
      ? 'Repair the single rejected design. Copy its actual architectural idea and correct the measured problem.'
      : 'For an open sketch or a broad building request return two FULLY DRAWN proposals, primary and alternative. Both must answer the same brief. If the story gives the house a job, design the main building itself to do that job. Have at least one open-brief reading recompose the main occupied volume, using base=free when the sketch allows: think about the path a visitor or object takes from arrival to departure. Tie the strongest move to a recognisable part of this drawing. Let one reinterpret the whole section or plan: find an entirely different way to inhabit this drawing, not another ornament or colour. A freestanding landmark, stepped procession, inhabited bridge or a cut-through hall are techniques, not themes to repeat. Compose a related whole. Use differently sized parts in leftover board space; extra height or a more dramatic passage can cost fewer pieces than a second cottage. Choose wildly different silhouettes when the sketch allows it. For a precise edit, a requested replica, or one specific construction with no design latitude, return alternative=null. Preserve the child’s explicitly requested features in both readings.',
    fresh
      ? 'This is a new drawing. The supplied house is a dimensional starting point. Make your own reading of the sketch and any words that came with it. Two different drawings should give different houses.'
      : 'This is a revision. Work from the supplied design. A precise request deserves a precise edit: protect unrelated geometry and details. A broad invitation gives you room to reconsider the physical design. Keep all previously requested features unless this brief changes them.',
    surprise
      ? 'The children explicitly invite a different structural idea. Past proposals: ' +
        JSON.stringify(previous)
      : '',
    'Set intent=explore for a new interpretation, an open invitation or a physical building change (including a chimney, yard object, or new room). Use focused for a specific local edit such as changing the shingles to snowflakes.',
    'Describe architecture and the physical reason for shared or separate pieces. The application calculates the actual nesting AFTER your answer. Leave ALL total part counts, stock counts, sheet assignments and claims that stock fits out of EVERY prose field; the desk appends these from geometry.',
    'Muru is a funny, capable elf model-maker with a pencil behind one ear. For a successful design, the aside field is one original playful spoken line about THIS object. Let the house or its imaginary resident do something slightly ridiculous. A line a child might repeat beats another joke about permits. In a serious fit problem you may leave aside empty. The app puts aside before verdict. In verdict give the practical building move in one or two short sentences, in first person, and an optional invitation. Avoid checking off features in the chat since the list is directly below the model. Never start the chat by saying I noticed, approved, or the proposal features. Speak directly to the young designer as an interested building partner. The municipality is the setting and sometimes the butt of a joke. Never sound like the person reading its minutes. Write 2-4 short spoken sentences: notice something specific, say in the first person what you drew or how a tricky joint works, then leave room for a grin or a real choice. You can give a roof or a pipe one surprising thought. No ceremonial approvals, professional disclaimers, generic praise or lists in the verdict. Finnish should sound spoken and idiomatic; give English its own natural joke. Keep the practical explanation accurate. When stock is tight, be frank, kind and inventive. Let the measurements panel do the counting. Do not copy the following tonal example: “Jätin piipun ylhäältä auki. Joulupukki saa itse päättää, kummasta päästä tulee.”',

    'Use a built-in motif for an exact match; use your own paths when a drawing has an individual gesture that the preset would erase. Robot eyes = facade robot, divided windows = sides windows, shingle rows = roof shingles. Snowflakes or lumihiutaleet = roof snow. Circuit traces = circuits. Only use sketchMotif for a feature with no matching preset. Never invent additional marks when switching to a preset.',
    'For a distinctive drawing that presets cannot describe, use sketchMotif and sketchMarks. Each mark is one open polyline of 2 to 24 noncrossing points in fractional face coordinates (top left 0,0 to bottom right 1,1). Keep marks generously apart and inside the face. The facade includes the gable; use its lower half for ornaments. Matching side or roof faces repeat a role-targeted mark. To ADD a unique drawing to just one existing physical piece, use its exact stable ID (G1, G2, S1, R2, F1-B, P1-A, etc.) as the target instead. These additive marks preserve the existing motif, travel with that piece into the 3D model and engraving layer, and can echo a singular detail in the child’s sketch. Coordinates still span that panel’s outward bounding box. Keep clearance from the perimeter, holes and existing engraved lines. Use the engraving bounds and outline from availablePieces to choose a clear patch. Preserve marks on edits unless the child asks to replace the affected detail.',
    'In features, name only the 2 or 3 actual traits retained. In assumptions, describe the actual hidden sides. Mention actual missing or open walls for a free plan. A present main rear wall has an engraved window unless opening=true. Put suggested alternatives in the verdict, never in the features. Never claim unsupported structures. The user can select alternate motifs or request a new engraving in chat.',
    'Give one or two nextIdeas as short, bilingual child-spoken change requests that naturally follow from THIS version. One may develop its architecture and one may use engraving. Each should name a particular thing in this design and say what to do to it. Do not offer work that you already did. Keep each field brief and child-friendly. Write the verdict first in the selected language and provide equivalent Finnish and English fields for switching. The design below always supersedes thread history, including after Undo. Preserve all unrequested fields.',
    stockTradeoff
      ? 'Fixed stock is a binding limit. You may PROPOSE the smallest change to existing dimensions if necessary. A verifiedFitExample, if provided, has actually passed all checks with the specified pieces. Use its dimensions when the example already includes the requested additions, otherwise leave extra room for them. Keep endExtension and eave at or above the numeric shellRules. Explicitly identify and explain the concession. The children will compare the dimensions before approving.'
      : allowResize
        ? 'Only change dimensions specifically requested.'
        : 'Copy the six original size fields exactly. New structural forms can add real material and change the assembled outside dimensions on a shape request or experiment. Preserve the active base unless replacing it is intentional.',
    JSON.stringify({
      shellRules: {
        width: [60, 480],
        length: [60, 600],
        wall: [35, 300],
        rise: [18, 240],
        minimumEave: Math.ceil(Math.max(settings.maxT, settings.mockT / settings.scale)),
        minimumEndExtension: Math.ceil(2 * Math.max(settings.maxT, settings.mockT / settings.scale)),
      },
      verifiedFitExample: resizeExample,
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
    outputSchema: repairing ? outputSchema : readingsSchema,
    signal: AbortSignal.timeout(repairing ? 180000 : 270000),
  });
  const answer = JSON.parse(result.finalResponse);
  return { ...(repairing ? { proposal: answer } : answer), threadId: thread.id };
}
