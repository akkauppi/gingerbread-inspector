# Piparkakkutarkastamo · Gingerbread Planning Office

A Finnish elf permit desk for a paper sketch, two young architects and one adult with a ruler. Give Crumb a peculiar brief and a real limit, such as two fins on the roof and a stack of small dough boards on the table. She can draw individual pieces, combine several details in one outline, or replace the cottage with a different building. The desk checks her sums. The workshop runs on localhost. The example, hand editing, 3D views and exports work offline after installation. Sketch interpretation and free-form chat use Codex.

**Try it without an account.** Download the shark-fin cottage’s example permit and open the PDFs, or browse the illustrated workshop below. The example uses synthetic artwork and 200 × 150 mm demo boards. [Example permit ZIP](https://github.com/akkauppi/gingerbread-inspector/releases/download/v0.1.0/shark-fin-cottage-en.zip) · [Suomenkielinen lupapaketti](https://github.com/akkauppi/gingerbread-inspector/releases/download/v0.1.0/haievamokki-fi.zip) · [Workshop in pictures](#workshop-in-pictures)

## Open the counter

Use Node.js 22.12+ on Linux, macOS or WSL2.

```sh
git clone https://github.com/akkauppi/gingerbread-inspector.git
cd gingerbread-inspector
npm ci
npm start
```

Open **[http://127.0.0.1:4377](http://127.0.0.1:4377)**. For the live inspector, sign in with `npx codex login` on this machine. Only the server invokes the [official Codex TypeScript SDK](https://developers.openai.com/codex/sdk/). A submitted sketch and its written brief go to the Codex service together. An open brief gets two architectural readings. The desk generates both sets of panels and nests them on the measured boards. Crumb compares the viable models with the sketch from two opposite viewpoints. When two distinct designs fit, **Compare the other design** lets the children inspect either and choose which one to bake, even after reloading the page. A reading that misses a fit check may take an extra repair turn. A precise engraving edit usually needs one turn. The UI starts in Finnish and remembers FI / EN locally.

**Suomeksi.** Aja `npm ci` ja `npm start`. Avaa yllä oleva osoite, valitse luonnos, kirjoita halutessasi toive ja paina **Lähetä luonnos**. Avoimesta toiveesta Muru piirtää kaksi erilaista taloa. Jos molemmat mahtuvat levyille, **Vertaa toiseen luonnokseen** tuo toisenkin tiskille. Jatka omin sanoin tai muokkaa Murun ehdottamaa toivetta. **Pyydä muutos** tuo uuden rakennusidean vanhan rinnalle. Ilman Codexia voit avata sivun alareunasta **Tähtien palautusaseman**, **Haievämökin ja suihkulähteen** tai **Tähtitutkan**, aloittaa esimerkkitalosta tai valita oman kuvan, avata **Muokkaa käsin** ja hyväksyä oman tulkintasi. Aikuinen täyttää kohdan **Levyt ja mitat**. **Myönnä paistolupa** lataa ZIP-paketin ja tallentaa sen myös kansioon `output/`.

## Workshop in pictures

**Who puts the stars back?** We gave Crumb the robot drawing and one ordinary brief. “This house catches falling stars at night and sends them back into the sky in the morning. What kind of place would that take?”

Her **Star Launch Deck** has a sorting room downstairs and a three-sided catcher upstairs. The two uneven stars in the drawing became points cut into its back wall. Move the catcher to the back of the roof and the shingles in front become a runway. Seven pieces fit on **three dough boards and two mock-up boards**.

![The robot sorting room and its open-sided rooftop catcher, with the original sketch, runway and board counts at the Finnish desk](docs/screenshots/07-star-works.png)

Crumb drew a second answer to the same brief. On the **Star Launch Roof**, a sloping work surface carries a Night Scoop and a Dawn Comb. Each has a separate cut profile and brace. This version uses **ten pieces, six dough boards and two mock-up boards**. Both use the same 200 × 150 mm stock. Open *Fallen-star workshop* at the foot of the desk, choose *Compare the other design* and orbit both before spending the dough. Switching between these saved readings works offline. [Both designs and their workshop dialogue](examples/star-works.json)

![The competing sloped-roof workshop in English, with its scoop and comb, measured board comparison and choice of house](docs/screenshots/08-other-reading.png)

**1. Submit the sketch.** We uploaded the robot bakery and told Crumb it listens to stars. She picked up a wonky star in the drawing and cut the robot a rooftop ear. On her second look she moved the ear toward the robot’s face and engraved a whisper on it. The ear and its brace bring the house to eight pieces on six dough boards and two mock-up boards. We also sent the drawing with the text box empty. That time, Crumb picked out the two uneven stars and stood them in the yard, each on its own brace.

![Finnish permit desk showing the uploaded synthetic bakery drawing, the inspector’s reply and the assembled robot house with a listening ear on its roof](docs/screenshots/01-lupatiski.png)

**2. Ask for a revision.** During the rehearsal we switched to English and asked for snowflakes on the roof. The same house stayed on the counter. Explode it to see where the roof rests, or drag to look under the eaves. Undo reopens the previous revision.

![English workshop after the snowflake request, with the robot house, roof ear and brace separated and the engraving attached to their outward faces](docs/screenshots/02-exploded.png)

**Ask for shark fins and a fountain.** We asked Codex for two fins, each cut separately. It drew a swept-back pair with different outlines. Each gets its own downhill prop. In the yard, two water jets rise out of the basin’s back wall. Crumb has excused the plumber. The six cottage pieces, four fin pieces and three fountain walls fit on **six 200 × 150 mm dough boards and two 200 × 150 mm mock-up boards** at the example measurements. Open **Shark-fin cottage and fountain** at the foot of the desk to orbit this live design, inspect the cut paths or edit either fin without signing in.

![The shark-fin cottage at the Finnish counter, with two upright roof fins and the three-wall fountain beside it](docs/screenshots/06-haievamokki.png)

**Give a visitor somewhere to land.** In ordinary chat we asked for a separate, sheltered landing place beside the robot. Crumb kept its listening ear and built an open-sided shelter. She put the sketch’s crooked star on the flat lid so an approaching visitor could spot it. The four new pieces fit into the same six dough boards and two mock-up boards. Compare the houses on the counter, orbit either, then choose which to bake.

![The Finnish comparison view showing the robot cottage and its proposed four-piece landing shelter](docs/screenshots/05-landing-shelter.png)

**3. Count the boards.** The demo supplies six 200 × 150 mm dough boards and three mock-up boards of the same size, each with a 5 mm margin. Dough and mock-up layouts run independently. Every piece must fit on one board. Add another size row if the stack contains different rectangles. The longest roof blank is 190 mm. It just fits a 200 mm board with 5 mm of margin on each side. At 7 mm it needs 204 mm, however many boards are on the table. Inspect either layer, open *Sheets and dimensions* and enter the measured stock, real layer colours and proven detail limits. The little grey part IDs belong to the reference view.

![Mock-up sheet preview in millimetres with its board number, dimensions, and separate cut and engraving controls](docs/screenshots/03-laser-sheets.png)

**4. Stamp the paperwork.** Approve the model with *Issue baking permit*. The sheet below comes from the approved twelve-piece cottage and landing shelter. Its ZIP includes full-size A4 food templates with a 50 mm scale check, a numbered dough-board map for arranging the pieces, an optional icing guide, assembly and parts references, a JSON design snapshot, and a two-colour SVG for each occupied mock-up sheet.

![A3 permit drawing of the cottage and landing shelter, including a plan, section, four elevations and Finnish architectural title block](docs/screenshots/04-drawings.png)

The workshop screenshots use the synthetic sketch and example measurements. The shark and fountain geometry comes from an account-backed Codex turn. Star Radar and the shark cottage have edited bilingual dialogue. The fallen-star workshop preserves both live design proposals and their dialogue. The architectural image is a rendered permit PDF.

## At the workbench

- **Stock and compromises.** The measured sheet count is binding. When the current house exceeds it, save the measurements with *Keep these measurements and revise the design*. Ask Crumb what can change. A different house size comes back for your approval. With only five small dough boards, a tested alternative takes the shark cottage from 122 × 146 mm to 110 × 131 mm in plan and keeps the fins and fountain at their original sizes. A drawable idea that still fails a fit check stays on the desk as a study.
- **Food.** Print at actual size, measure the 50 mm bar, align crosses on tiled pages, trace onto clean baking parchment and cut dough by hand. The two gables cap the sidewalls. Dry-fit, ice and brace the walls, let them set, then rest the roof on the gables and ice the ridge.
- **Mock-up.** Match the exact calibrated RGB colours and engraving mode. In LightBurn, compare the imported vector bounds with the setup note, verify both layer assignments and preview the job. Engrave first, then cut openings, then perimeters. Machine settings and execution order belong to the adult’s LightBurn setup. [Line mode](https://docs.lightburnsoftware.com/latest/Reference/CutSettingsEditor/LineMode/) · [Fill mode](https://docs.lightburnsoftware.com/latest/Reference/CutSettingsEditor/FillMode/)
- **Privacy.** Sketches and revisions live in `.workshop/`, permits in `output/`, and resumable Codex sessions in the CLI’s local account storage. The server serves an allowlist of public assets and the active sketch. Downloads, session data and credentials are excluded from Git. The screenshots use fictional workshop material.

## Rehearse or develop

```sh
npm test                        # Geometry, thickness, fit, both SVG modes and PDF scale
npx playwright install chromium
npm run test:browser            # Browser workflow with a repeatable inspector fixture
npm run test:live               # Account-backed image turn and resumed edit
node scripts/chimney.mjs --fins  # Real independent fins and yard fountain
node scripts/chimney.mjs --one-sheet # Negotiate a single fixed dough sheet
npm run test:browser -- --live  # Actual upload, resumed chat, recovery and download
```

The versioned [example house](examples/house.json), [stock settings](examples/stock.json) and [synthetic sketch](examples/sketch.png) are the starting case. The [archived Star Radar case](examples/star-radar.json) preserves the live inspector’s design and bilingual pitch. Open the [shark and fountain case](examples/shark-fountain.json) to see independent braced panels and a crest cut integrally into an existing wall. Designs can use ground wings, open pavilions, stacked rooms, hollow chimneys or a walk-through hall. The hall gets a faceted arch in each end panel, with a solid band over the opening and broad piers on either side. Its deck can carry another room. Forms and profiles share fixed butt joints, the calibrated detail checks and the measured stock. Nesting tries several deterministic orders and allowed rotations. A failed search reports the affected piece and a stock adjustment. Local checks cover the files and browser flow. Real LightBurn import, actual-size printer output and physical mock-up fit still need a workshop check.

## License and citation

Released under the MIT License. You can use, adapt and redistribute the project, including commercially, with the copyright and permission notice. [License](LICENSE) · [Cite this software](CITATION.cff) · [Implementation plan and design iterations](PLAN.md)
