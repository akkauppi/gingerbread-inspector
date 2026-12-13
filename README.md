# Piparkakkutarkastamo · Gingerbread Planning Office

Draw a gingerbread house on paper. Inspector Crumb turns the drawing into panels you can rotate, measure and print. Ask for a chimney or move a window, check the change on the model, then issue the baking permit. The workshop runs on localhost in Finnish and English. Sketch interpretation and chat use Codex. The examples, hand editing, 3D views and exports work offline after installation.

**Try it without an account.** Open the example permit to see how the shark fins stand up and how the fountain fits on the boards. The packets use synthetic artwork and 200 × 150 mm demo boards. [Example permit ZIP](https://github.com/akkauppi/gingerbread-inspector/releases/download/v0.2.0-rc.1/shark-fin-cottage-en.zip) · [Suomenkielinen lupapaketti](https://github.com/akkauppi/gingerbread-inspector/releases/download/v0.2.0-rc.1/haievamokki-fi.zip) · [Workshop in pictures](#workshop-in-pictures)

## Open the counter

Use Node.js 22.12+ on Linux, macOS or WSL2.

```sh
git clone --branch v0.2.0-rc.1 https://github.com/akkauppi/gingerbread-inspector.git
cd gingerbread-inspector
npm ci
npm start
```

To keep a drawing and its revisions on a separate desk, run `WORKSHOP_DATA=.workshop/v2 npm start`. Use the same command to reopen that desk.

Open **[http://127.0.0.1:4377](http://127.0.0.1:4377)**. For the live inspector, sign in with `npx codex login` on this machine. Only the server invokes the [official Codex TypeScript SDK](https://developers.openai.com/codex/sdk/). The sketch, request and model views go to the Codex service. A submission produces one house based on the drawing. A chat edit changes the named dimensions, parts or engraving on that house. The desk checks the result against the measured stock and shows structural changes for approval. *Surprise me* asks for alternative designs. The UI starts in Finnish and remembers FI / EN locally.

Choose **Choose image** or drop a sketch on the first screen. The preview stays in your browser. Check the image, add optional notes, then press **Create 3D model** to send it to Codex. **Cancel processing** stops an active request and keeps your drawing and text ready to try again. Use **Resume your model** to return to the current desk. To explore without Codex, open a ready-made example or use **Edit by hand** under the preview.

**Suomeksi.** Aja `npm ci` ja `npm start`. Avaa yllä oleva osoite ja paina **Valitse kuva**. Tarkista piirros esikatselussa ja kirjoita halutessasi toive. Kuva lähtee Codexille vasta, kun painat **Luo 3D-malli**. Jos painat **Keskeytä**, kuva ja toive säilyvät esikatselussa. Voit myös avata valmiin esimerkkitalon tai valita **Muokkaa käsin** esikatselun alta.

Kirjoita mallin vieressä olevaan kenttään esimerkiksi **Lisää katolle yksi 45 mm korkea savupiippu** ja paina **Lähetä muutospyyntö**. Tarkista malli, vertaa mittoja ja hyväksy ehdotus. Seuraavaksi voit pyytää siirtämään piippua 10 mm eteenpäin. Valitse **Siirry kaavoihin** ja tarkista **Levyt ja mitat** aikuisen kanssa. **Myönnä paistolupa** lataa ZIP-paketin ja tallentaa sen myös kansioon `output/`.

## Ensimmäinen työpaja · First workshop

**Suunnittelijoille.** Piirtäkää talo, jollaisen itse haluatte rakentaa. Valitkaa kumpikin kuvasta yksi asia, jonka pitää näkyä myös mallissa. Katsokaa Murun mallia joka puolelta. Jos Muru arvasi väärin, sanokaa suoraan mikä muuttuu. ”Evät ovat hyvät. Siirrä pienempi evä katon etureunaan.” Kun malli on teistä valmis, toinen osoittaa siitä yhden osan ja toinen etsii saman palan levyltä. Vaihtakaa vuoroa.

**For the designers.** Draw a house you’d actually like to build. Each pick one thing Crumb has to get right. Turn the model around. If Crumb guessed wrong, say exactly what to change. “Keep both fins. Move the little one toward the front of the roof.” Trade places and see if you can find the same piece on the model and on a sheet.

**Aikuiselle / For the adult.** Mittaa käytettävissä olevat levyt ennen aloitusta. Tarkista tulosteesta 50 mm:n viiva ja sovita osat kuivina ennen pikeerausta. Measure the available boards before opening the counter. Check the printed 50 mm bar with a ruler and dry-fit the pieces. For a laser mock-up, use the layer and scale checks below. [At the workbench](#at-the-workbench)

**Miten kävi? / How did it go?** Mitä pyysitte, mitä Muru teki ja mikä pala sopi tai jäi sopimatta? What did you ask for, what did Crumb build, and which piece fit or missed? A short description and a part ID are enough. Feedback on GitHub is public. [Send workshop feedback](https://github.com/akkauppi/gingerbread-inspector/issues/new)

## Workshop in pictures

**1. Upload the drawing.** We submitted the [gable-house sketch](examples/plain-gable.png) with the text box empty. Crumb made two gables, two sidewalls and two roof panels. The model has 54 mm walls and a steep 72 mm roof rise. The round window and front door are engraved on the front gable. The roof and sidewalls are plain.

**2. Ask for a change.** “Lisää katolle yksi 45 mm korkea savupiippu.” Crumb added four walls for an open-topped chimney on roof panel R2. We switched to English and said “Move the chimney 10 mm toward the front of the house.” Its four cutting patterns stayed the same. The ten pieces fit on five 200 × 150 mm dough boards and three mock-up boards.

![The paper sketch, the two requests and the assembled gable house with its repositioned chimney at the English counter](docs/screenshots/09-chimney.png)

**3. Count the boards.** All four chimney walls fit beside the gables on the existing dough boards. The first mock-up board below also holds a sidewall. The demo supplies six 200 × 150 mm dough boards and three mock-up boards of the same size, each with a 5 mm margin. The longest edible roof blank is 190 mm, so it just fits. Open *Sheets and dimensions* to enter the available rectangles, layer colours and proven detail limits. Toggle *Cut* and *Engrave* to check the paths. The little part IDs belong to the reference view.

![First 200 × 150 mm mock-up board with both gables, one sidewall and four chimney walls. The window and door rotate with the front gable.](docs/screenshots/10-chimney-sheet.png)

**4. Stamp the paperwork.** *Issue baking permit* produced the A3 drawing below. The chimney appears in plan, section and elevation. The same ZIP contains full-size A4 food templates with a 50 mm scale check, a dough-board map, an optional icing guide, assembly and parts references, a JSON design snapshot and one SVG per occupied mock-up sheet.

![The approved chimney house on drawing ARK 001, revision 4, with a plan, section A–A, four elevations, dimensions and a title block](docs/screenshots/11-chimney-drawings.png)

All three screenshots come from the same workshop run with a synthetic drawing and demo measurements. After exporting, we asked to lower the walls by 4 mm. The new proposal showed 50 mm walls and the same 72 mm roof rise. Accepting it updated the house.

### Other examples

- **Two shark fins and a fountain.** Each fin is a separate cut piece with a brace. The fountain jets share the basin’s back wall. [Workshop screenshot](docs/screenshots/06-haievamokki.png) · [Design](examples/shark-fountain.json)
- **A house that catches stars.** The archived case has two designs to compare offline. [Seven-piece launch deck](docs/screenshots/07-star-works.png) · [Ten-piece sloping roof](docs/screenshots/08-other-reading.png)
- **Exploded assembly.** The roof panels lift off the gables and keep their engraving. [Exploded view](docs/screenshots/02-exploded.png)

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
npm run test:live               # Real drawing, 45 mm chimney, 10 mm move and permit
node scripts/chimney.mjs --fins  # Real independent fins and yard fountain
node scripts/chimney.mjs --one-sheet # Negotiate a single fixed dough sheet
npm run test:browser -- --live  # Actual upload, resumed chat, recovery and download
```

The versioned [example house](examples/house.json), [stock settings](examples/stock.json) and [synthetic sketch](examples/sketch.png) are the starting case. The [archived Star Radar case](examples/star-radar.json) preserves the live inspector’s design and bilingual pitch. Open the [shark and fountain case](examples/shark-fountain.json) to see independent braced panels and a crest cut integrally into an existing wall. Designs can use ground wings, open pavilions, stacked rooms, hollow chimneys or a walk-through hall. The hall gets a faceted arch in each end panel, with a solid band over the opening and broad piers on either side. Its deck can carry another room. Forms and profiles share fixed butt joints, the calibrated detail checks and the measured stock. Nesting tries several deterministic orders and allowed rotations. A failed search reports the affected piece and a stock adjustment. Local checks cover the files and browser flow. Real LightBurn import, actual-size printer output and physical mock-up fit still need a workshop check.

## License and citation

Released under the MIT License. You can use, adapt and redistribute the project, including commercially, with the copyright and permission notice. [License](LICENSE) · [Cite this software](CITATION.cff) · [Implementation plan and design iterations](PLAN.md)
