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

Keep the workshop local. Propose MIT for owner approval before adding a license grant or publishing.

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

The children can now ask Codex for an architectural surprise. It chooses the actual ridge and fold positions from the sketch, gives the building a name in both languages and adds a small discovery on the rear gable. Four walls and two to four flat roof facets give a six-to-eight-piece budget.

The design stays pending while the children switch between the current house and the pitch. They can inspect either in 3D, exploded or nested, compare changed pieces and stock use, and accept or keep their current house. The shared roof profile drives both mirrored gables, every roof blank, the roof bearing checks and the architectural projections. Tests cover 64, 128 and 256 extreme thickness combinations for six, seven and eight parts.

In the live experiment Codex proposed *Tähtitutka / Star Radar*. Its seventh panel turns the sharp left peak into a two-stage descending roof. A little comet hides on the rear gable. The demo scale and wall dimensions stayed fixed, and the original two dough sheets and one mock-up sheet still sufficed. The case is bundled for offline replay. Its Finnish permit has 14 actual-size A4 pages including icing guides, plus a separate A3 architectural sheet.
