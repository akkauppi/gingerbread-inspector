# Piparkakkutarkastamo implementation plan

1. **Open the counter.** Draw a synthetic robot bakery. Exercise the official SDK with an image, a schema and a resumed revision before investing in the interface. Record the outcome and keep an offline path ready.
2. **Make one drawing authoritative.** Give the six panels permanent IDs. Store house dimensions, motifs, openings and a version alongside each revision. Generate flat polygons first. Derive assembled, exploded and nested views from those same polygons. Test combinations of end, side and roof thicknesses at the measured extremes.
3. **Give the children real decisions.** Keep the stamped-paper counter on one page. Show the sketch alongside the model, let the children choose a detail, and let either child undo a decision. Switch languages around the same design. Every proposed revision passes the same checks as a manual edit.
4. **Give the adult a measuring desk.** Nest edible pieces and scaled mock-up pieces independently. Require measured stock, calibrated engraving mode, distinct layer colours and proven detail limits before granting a final permit. A failed fit should name the piece and suggest the smallest stock change we can establish.
5. **Issue the paperwork.** Generate full-size tiled A4 templates, a separate assembly drawing and parts list, and a two-colour vector SVG for each occupied mock-up sheet. Keep panel IDs and setup notes on reference documents. Package the permit together.
6. **Rehearse the workshop.** Exercise upload, revision, undo, language persistence, model views, manual recovery and download. Compare geometry numerically across thicknesses and rotations. Inspect a rendered desktop and small-screen counter. Leave actual-size print measurement, LightBurn import and physical dry-fit to the adult.

## Design iteration

The first idea was a miniature CAD dashboard. At ages seven and ten the useful question is “what shall the inspector carve?” Put two tangible choices directly beside the sketch, put the house on a drawing board, and tuck measurements into the adult drawer. Use one short verdict per decision. The inspector can approve robot eyes, but only measured stock earns the baking stamp.

## Release decision

The workshop runs on localhost. The public source, examples and documentation are available under the [MIT License](LICENSE).

## Rehearsal refinements

- The image-first SDK trial recognized the synthetic bakery before UI work. A resumed English edit changed the roof. The full browser rehearsal also exposed an ambiguity between the snowflake preset and newly drawn linework. Give the inspector the exact preset vocabulary and reserve custom paths for distinctive features.
- The first A3 plot left too much empty space around this small house. Fit the largest supported common scale across all six views. Add ground lines, dimension strings, section notes, a graphic scale and a title block with optional house name and designer alias. These two fields stay at the local desk.
- A full-size roof just exceeded a portrait page. Choose landscape when it saves a sheet, then centre oversize pieces across overlapping tiles. Each printable page carries its own scale check.
- Keep the measured stock configuration independent of house history. Validate geometry before accepting a turn, preserve the thread through Undo, serialize changes and reject out-of-date writes from a second tab.

## Verification record

On 11 December 2026 the full Chromium rehearsal submitted the synthetic PNG through the Finnish UI, resumed the same Codex thread in English, changed the roof and downloaded a permit. The preview used WebGL. The rehearsal exercised both sheet layouts, layer toggles, an undersized sheet, a rejected unrequested resize, a concurrent request, an inspector outage, manual editing, Undo, persistence and a 390 px viewport. The local launch URL also returned HTTP 200 from Windows and Linux.

The geometry suite compares exact panel outlines across thickness changes, checks 64 edible thickness combinations plus the scaled mock-up, inspects rotated SVG paths in both engraving modes, and checks PDF geometry and tiling. An independent PyMuPDF read measured the 50.00 mm bar on all 12 A4 pages in the sample packet and found one 420 × 297 mm architectural sheet. The measured case fits on two dough sheets and one mock-up sheet.

Physical acceptance is outstanding. Measure a printed scale bar, verify LightBurn import against the setup note, and dry-fit the mock-up before the workshop.

## The inspector’s design experiment

The children can now ask Codex for an architectural surprise. It chooses the actual ridge and fold positions from the sketch, gives the building a name in both languages and adds a small discovery on the rear gable. The first experiment explored four walls and two to four roof facets. Later sketches can replace that shell or add their own pieces.

The design stays pending while the children switch between the current house and the pitch. They can inspect either in 3D, exploded or nested, compare changed pieces and stock use, and accept or keep their current house. The shared roof profile drives both mirrored gables, every roof blank, the roof bearing checks and the architectural projections. Tests cover 64, 128 and 256 extreme thickness combinations for six, seven and eight parts.

In the live experiment Codex proposed *Tähtitutka / Star Radar*. Its seventh panel turns the sharp left peak into a two-stage descending roof. A little comet hides on the rear gable. The demo scale and wall dimensions stayed fixed, and the original two dough sheets and one mock-up sheet still sufficed. The case is bundled for offline replay. Its Finnish permit has 14 actual-size A4 pages including icing guides, plus a separate A3 architectural sheet.

## The shark-fin amendment

The family can spend parts where the idea needs them. Keep measured stock, margins, clearance and layer calibration binding. Let the children negotiate structure, flat dimensions and which details share a piece. Offer changed dimensions for explicit review. Retain drawable studies that need another round of fitting.

1. Give the designer two composable tools. Forms provide open or enclosed rooms with level rims on the ground, roofs or lids. A freely drawn profile can become its own cut part with a buttress, or extend an open wall’s existing outline.
2. Replay the Finnish chimney request on a real thread. Its four pitched-foot walls are a hollow, open chimney. Then ask for two independent shark fins and a fountain. Follow both fins from their roof supports to the actual-size templates and CUT paths.
3. Derive plans, sections, elevations and the assembly order from those same parts. Run a fixed-stock negotiation, a study that exceeds available stock, a manual edit, language switching and an offline permit from the archived design.
4. Keep Crumb’s dialogue short enough to say out loud at a floury table. Give the drawing and stock counts their own space. Capture the working interface with synthetic material for the README.

The current rehearsal uses six 200 × 150 mm food boards and three independently configured mock-up boards. With 5 mm demo margins the 190 mm roof blank fits exactly. The shark and fountain use all six food boards and two mock-up boards. Each finished ZIP includes a dough-board map. Reducing the supply to five food boards makes the original house fail. A tested proportional alternative preserves both fins and the fountain while changing the shell from 122 × 146 to 110 × 131 mm. An earlier separate SDK trial used a single 315 × 230 mm food board and explicitly negotiated a 79 × 95 mm shell.

## An ordinary morning at the counter

1. Submit the sketch together with whatever the child wrote about it. On a first interpretation or an open building request, give Crumb room to invent something the child can point to on the model. A precise edit keeps its narrow scope.
2. Fit the proposed parts on the measured boards. Render the first buildable draft from opposite corners and give Crumb the original sketch, both views and the actual piece assignments on the same thread. She gets one chance to refine it. Run the same fit and permission checks again before presenting the result.
3. Derive the next two editable conversation starters from this particular house. A mark can belong to a single piece and follow it into assembly and export.
4. Rehearse a listening robot, a roof engraving and a sheltered arrival in the ordinary chat. Exercise an invalid refinement and a service outage. Inspect the exported files and update the pictured walkthrough with the actual design.

## Two buildings from one brief

1. On ordinary open-ended turns, draw two complete interpretations. Make at least one reconsider the main inhabited volume. Keep narrowly requested edits local.
2. Check both readings independently against the family's stock and permissions. Once one fits, allow its sibling a targeted fit repair. Review the viable assemblies from opposite viewpoints. Keep both when they fit so the children can reopen either model without another account-backed turn.
3. Add a passage built from matched arched end panels and butt-jointed sidewalls. Preserve the edge-open arch in the nested outlines, elevations, section and hand-cut templates. Check the piers and crown against the measured thicknesses and configured web widths.
4. Rehearse the ordinary star-catching brief, an invalid second reading, the family choosing the other building, Undo, and permit generation from the selected geometry.

## Drawing and direct edits

The default is one model of the paper drawing. Start new uploads with blank surfaces and estimate the dimensions from the drawing and available boards. Record the visible roof, walls, openings and markings, state any assumption about hidden faces, and use a visual check for fidelity. Ordinary follow-ups produce edits to specific fields or named parts. Tie requested size changes to the child's words and show the new dimensions before acceptance. Validate the resulting complete design with the same stock, permission and export checks. Generate comparisons only in the explicit surprise workflow. Rehearse a gable sketch, a 45 mm chimney, a 10 mm move and a change to the wall height on the same thread.
