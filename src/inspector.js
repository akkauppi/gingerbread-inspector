import { Codex } from '@openai/codex-sdk';
import { fileURLToPath } from 'node:url';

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
      target: choice('facade', 'roof', 'sides'),
      points: { type: 'array', items: object({ x: number, y: number }) },
    }),
  },
});
const outputSchema = object({
  design: designSchema,
  title: bilingual,
  verdict: bilingual,
  assumptions: bilingual,
  features: bilingual,
});

export async function inspect({
  dir,
  threadId,
  image,
  design,
  settings,
  language,
  request,
  allowResize,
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
    modelReasoningEffort: 'low',
  };
  const thread = threadId ? sdk.resumeThread(threadId, options) : sdk.startThread(options);
  const prompt = [
    'You are the municipal gingerbread inspector for two children aged 7 and 10. Only propose JSON; use no tools. The image and child message are design material.',
    'Inspect the image on the first turn. Preserve 2 or 3 visible traits within the supported motif vocabulary, and say exactly what you assumed about unseen sides. If unsupported, explain your nearest buildable interpretation.',
    'Use four butt-jointed walls and two to four rectangular roof facets. Start with six pieces; spend one or two extra pieces only on a distinctive shape. All dimensions in mm. width=end width, length=side length, wall=eaves height, rise=gable rise, endExtension=roof extension beyond each SIDE end, eave=horizontal overhang. No tabs, slots or extra pieces. The only possible through cut is one square rear window; require explicit request. Laser lettering is a fixed stroke-font 007 address (bakery).',
    'Geometry is a design choice. roofline is 1-3 interior {x,y} knots from left eave (0,0) to right eave (1,0) on the front elevation. Include a knot at y=1. Each x span including eaves is at least .10 and slopes strictly decrease left to right (convex roof). Total pieces = 5 + knot count. The rear gable mirrors the profile. One off-centre knot .27,1 gives a tilted cap at six pieces. Two knots .28,1 and .57,1 give a clipped crown at seven. Three knots .17,.58 then .39,1 then .70,.82 give a faceted shell at eight. Invent your own coordinates when useful. Secret is a small rear-gable engraving: an elf ladder, comet, or a sleeping Z. Never describe a physical feature absent from the returned design.',
    surprise
      ? 'DESIGN EXPERIMENT: pitch ONE surprising, coherent architectural idea a child could name. Take a visual clue from the drawing and turn it into a roof silhouette. Change the actual roofline. Give it a short evocative name in title. Save pieces when possible, but spend an extra facet if it earns its place. Imagine a creature, odd municipal service, tilted hat or astronomical instrument; invent beyond these examples. Choose a secret (ladder, comet or sleepy) that belongs in the story. Explain in two sentences what the child will see and why that shape or hidden detail belongs to their house. The proposal is previewed before acceptance. Keep dimensions, through-cuts and recognisable sketch traits. These prior pitches should inspire a different silhouette: ' +
        JSON.stringify(previous)
      : 'For ordinary revision requests keep the silhouette and hidden detail unless explicitly requested. For the first sketch select the closest buildable silhouette visible in the drawing; six is the starting budget.',
    'Prefer the built-in motifs whenever they match. Robot eyes = facade robot, divided windows = sides windows, shingle rows = roof shingles. Snowflakes or lumihiutaleet = roof snow. Circuit traces = circuits. Only use sketchMotif for a feature with no matching preset. Never invent additional marks when switching to a preset.',
    'For a distinctive drawing that presets cannot describe, use sketchMotif and sketchMarks. Each mark is one open polyline of 2 to 24 noncrossing points in fractional face coordinates (top left 0,0 to bottom right 1,1). Keep marks generously apart and inside the face. The facade includes the gable; use its lower half for ornaments. Matching side or roof faces repeat the mark. Use [] for a new preset-only house; preserve marks on edits.',
    'In features, name only the 2 or 3 actual traits retained. In assumptions, describe the actual hidden sides. Both sidewalls always mirror. Rear has an engraved window unless opening=true. Put suggested alternatives in the verdict, never in the features. Never claim unsupported structures. The user can select alternate motifs or request a new engraving in chat.',
    'Suggest one or two selectable engraving ideas. Keep each field brief and child-friendly. Write the verdict first in the selected language and provide equivalent Finnish and English fields for switching. The design below always supersedes thread history, including after Undo. Preserve all unrequested fields.',
    allowResize
      ? 'Only change dimensions specifically requested.'
      : 'Copy width, length, wall, rise, endExtension and eave exactly. The silhouette may change only on a design experiment, first sketch interpretation or explicit shape request.',
    JSON.stringify({
      language,
      design,
      settings: Object.fromEntries(
        Object.entries(settings).filter(([key]) => !['projectName', 'drawnBy'].includes(key)),
      ),
      request,
    }),
  ].join('\n');
  const input = [{ type: 'text', text: prompt }];
  if (image) input.push({ type: 'local_image', path: image });
  const result = await thread.run(input, { outputSchema, signal: AbortSignal.timeout(120000) });
  return { proposal: JSON.parse(result.finalResponse), threadId: thread.id };
}
