# Piparkakkutarkastamo · Gingerbread Planning Office

A Finnish elf permit desk for a paper sketch, two young architects and one adult with a ruler. Start with six pieces, ask the inspector to bend the silhouette, then issue a baking permit. An off-centre peak costs no extra piece. A second or third fold can spend one or two more. The workshop runs on localhost. The example, hand editing, 3D views and exports work offline after installation. Sketch interpretation and free-form chat use Codex.

## File PP–007 · The robot bakery

**1. Submit the sketch.** Inspector Crumb picks out the robot eyes, shingle rows and side windows. The minutes record what came from the drawing and what the inspector assumed about the back.

![Finnish permit desk showing the uploaded synthetic bakery drawing, the inspector’s reply and the assembled six-panel house](docs/screenshots/01-lupatiski.png)

**2. Ask for a revision.** During the rehearsal we switched to English and asked for snowflakes on the roof. The same house stayed on the counter. Explode it to see where the roof rests, or drag to look under the eaves. Undo reopens the previous revision.

![English workshop after the snowflake request, with the six panels separated and the engraving attached to their outward faces](docs/screenshots/02-exploded.png)

**Ask for a surprise.** In a real follow-up, Codex picked a star point from the sketch and turned it into *Tähtitutka / Star Radar*. It moved the peak left, folded the long roof into two slopes and engraved the robot’s first discovery, a comet, on the back. Seven pieces still fit the same two dough sheets and one mock-up sheet. Compare the silhouettes, orbit either house, then keep one or ask for another idea. **Open Star Radar example** at the bottom of the desk loads this actual experiment offline.

![The live Star Radar pitch in Finnish, showing both silhouettes, the additional roof facet, resulting sheet counts and the candidate 3D model](docs/screenshots/05-surprise.png)

**3. Count the sheets.** Dough and mock-up stock have separate layouts. Inspect either layer, open *Sheets and dimensions* and enter the measured stock, real layer colours and proven detail limits. The little grey part IDs belong to the reference view.

![Mock-up sheet preview in millimetres with separate cut and engraving controls and six identifiable pieces](docs/screenshots/03-laser-sheets.png)

**4. Stamp the paperwork.** Approve the model with *Issue baking permit*. The ZIP includes the architectural sheet shown below, full-size A4 food templates with a 50 mm scale check, an optional icing guide, assembly and parts references, a JSON design snapshot, and a two-colour SVG for each occupied mock-up sheet.

![Rendered A3 permit drawing with floor plan, section A–A, four elevations, dimensions, graphic scale and architectural title block](docs/screenshots/04-drawings.png)

The four browser images come from a live SDK rehearsal with the bundled synthetic sketch and example measurements. The architectural sheet is the exported PDF rendered at screen resolution. Use the PDF for printing.

## Open the counter

Use Node.js 22.12+ on Linux, macOS or WSL2. From the project directory:

```sh
npm ci
npm start
```

Open **[http://127.0.0.1:4377](http://127.0.0.1:4377)**. For the live inspector, sign in with `npx codex login` on this machine. Only the server invokes the [official Codex TypeScript SDK](https://developers.openai.com/codex/sdk/). A submitted sketch and the design request go to the Codex service. The UI starts in Finnish and remembers FI / EN locally.

**Suomeksi.** Aja `npm ci` ja `npm start`. Avaa yllä oleva osoite, valitse luonnos ja paina **Lähetä luonnos**. Kirjoita muutostoive tai valitse kattokuvio. **Yllätä minut** pyytää tarkastajalta uuden rakennusidean, jota voi verrata nykyiseen taloon. Ilman Codexia voit avata **Tähtitutka**-esimerkin sivun alareunasta, aloittaa esimerkkitalosta tai valita oman kuvan, avata **Muokkaa käsin** ja hyväksyä oman tulkintasi. Aikuinen täyttää kohdan **Levyt ja mitat**. **Myönnä paistolupa** lataa ZIP-paketin ja tallentaa sen myös kansioon `output/`.

## At the workbench

- **Food.** Print at actual size, measure the 50 mm bar, align crosses on tiled pages, trace onto clean baking parchment and cut dough by hand. The two gables cap the sidewalls. Dry-fit, ice and brace the walls, let them set, then rest the roof on the gables and ice the ridge.
- **Mock-up.** Match the exact calibrated RGB colours and engraving mode. In LightBurn, compare the imported vector bounds with the setup note, verify both layer assignments and preview the job. Engrave first, then cut openings, then perimeters. Machine settings and execution order belong to the adult’s LightBurn setup. [Line mode](https://docs.lightburnsoftware.com/latest/Reference/CutSettingsEditor/LineMode/) · [Fill mode](https://docs.lightburnsoftware.com/latest/Reference/CutSettingsEditor/FillMode/)
- **Privacy.** Sketches and revisions live in `.workshop/`, permits in `output/`, and resumable Codex sessions in the CLI’s local account storage. The server serves an allowlist of public assets and the active sketch. Downloads, session data and credentials are excluded from Git. The screenshots use fictional workshop material.

## Rehearse or develop

```sh
npm test                        # Geometry, thickness, fit, both SVG modes and PDF scale
npx playwright install chromium
npm run test:browser            # Browser workflow with a repeatable inspector fixture
npm run test:live               # Account-backed image turn and resumed edit
npm run test:browser -- --live  # Actual upload, resumed chat, recovery and download
```

The versioned [example house](examples/house.json), [stock settings](examples/stock.json) and [synthetic sketch](examples/sketch.png) are the starting case. The [archived Star Radar case](examples/star-radar.json) preserves the live inspector’s design and bilingual pitch. The generator supports one to three roof folds, preset motifs, validated sketch-specific strokes and an optional rear through-window. Nesting tries several deterministic orders and allowed rotations. A failed search reports the affected piece and a stock adjustment. Local checks cover the files and browser flow. Real LightBurn import, actual-size printer output and physical mock-up fit still need a workshop check.

[Implementation plan and design iterations](PLAN.md) · **Proposed license:** [MIT](https://opensource.org/license/mit), pending the owner's approval.
