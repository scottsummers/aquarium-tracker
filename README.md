# 🐠 Aquarium Tracker — Demo App + AI Build Guide

**Live demo:** https://scottsummers.github.io/aquarium-tracker/

Aquarium Tracker is a small, self-contained web app for tracking aquarium chemicals, calculating doses, converting units, and logging water-quality metrics. It then turns those logs into prioritized, data-driven recommendations. It was built as a demo to show how AI coding tools can take an idea from spec to a working app on the web, and how the same core logic can be carried over to iOS, Android, cross-platform mobile, and desktop.

> ⚠️ **Safety:** Dosing rates in this demo were transcribed from manufacturer pages (linked on every chemical card). Formulations and labels change. **Always verify against your bottle label** before dosing livestock.

---

## What's in the demo

| Tab | What it does |
| --- | --- |
| **Dashboard & Insights** | Tank health score (0–100) and status, prioritized recommendations, trend chart with target band, latest readings with weekly trend arrows, and a recent-activity timeline. |
| **Chemicals & Dosing** | Search a catalog of 31 real aquarium products and get the label rate, frequency, notes and source link. It calculates the dose for the **full tank** and for a **water-change volume** (25%, 50% or custom %), shown in mL, drops, Seachem capfuls, tsp, fl oz, µL, grams, etc. Includes **Log dose now**, a "My chemicals" list per tank, and a **Pull / Parse custom dosing** flow for products that aren't in the catalog. |
| **Unit Converter** | Volume, liquid dosing, dry/mass, hardness & water chemistry, conductivity ↔ TDS, salinity, and temperature, plus a **dosing ratio calculator**. |
| **Water Metrics & Logs** | Log water tests (parameters depend on tank type) and maintenance (water change %, filter, dose, equipment, livestock/plant notes). Includes trend charts with hover/tap tooltips, editable target ranges, and a combined history table with edit/delete. |

**Tank profiles:** Freshwater Community, Planted Freshwater, Reef / Saltwater and Brackish. Each has a volume in US gal, UK gal or L, dimensions, notes and customizable target ranges. Two demo tanks come preloaded: a **40 gal Planted Community** and a **20 gal Nano Reef**, each with about 4 weeks of test and maintenance logs. Data is saved in your browser's \`localStorage\`. **Tanks & data** has Export JSON, Import JSON, Start fresh (empty tank) and Reset demo data.

### Feature tour

1. Open the **Dashboard**. The planted demo tank shows *"KH declining toward 3 °dKH"* and *"Nitrate rising ~6 ppm/week"*, with a suggested water-change percentage.
2. Switch to **Nano Reef 20**. You'll see alkalinity declining, salinity slightly high and phosphate creeping up.
3. Go to **Chemicals & Dosing**, search "Prime", and compare the full-tank dose with the water-change dose. Switch the output unit to drops or capfuls.
4. Click **Pull / Parse custom dosing** and paste \`1 tsp per 20 gal\`. The app extracts the rule and computes your tank's dose.
5. In **Unit Converter**, try Salinity (1.0264 SG = 35 ppt) or Hardness (1 °dKH = 17.848 ppm).
6. In **Water Metrics & Logs**, add a test with ammonia 0.25 and watch the dashboard raise a critical alert.

### Run locally

No build step and no dependencies. ES modules need to be served over HTTP, so opening \`index.html\` directly from disk won't load the catalog.

\`\`\`bash
git clone https://github.com/scottsummers/aquarium-tracker.git
cd aquarium-tracker
python3 -m http.server 8080      # or: npm start
# open http://localhost:8080
\`\`\`

### Run the tests

\`\`\`bash
node --test tests/*.test.js      # or: npm test   (Node 18+)
\`\`\`

The tests cover unit conversions and round-trips, dosing math, the label parser, the decision engine, demo data and the integrity of \`data/chemicals.json\`.

---

## Project structure

\`\`\`
aquarium-tracker/
├── index.html            # markup for the four tabs and dialogs
├── styles.css            # oceanic theme, responsive layout
├── data/
│   └── chemicals.json    # 31 chemicals: rates, label text, frequency, source URL
├── src/
│   ├── units.js          # pure conversion math (volume, dosing, mass, hardness, TDS, salinity, temp)
│   ├── dosing.js         # dose calculations, ratio calculator, label-text parser, search
│   ├── insights.js       # decision engine: health score, trends, recommendations, default targets
│   ├── charts.js         # tiny dependency-free SVG trend chart
│   ├── demo.js           # demo tanks, empty-tank factory, backup validation
│   └── app.js            # UI layer: DOM rendering, events, localStorage
├── tests/                # node --test suites for the pure modules
└── README.md
\`\`\`

The key design choice is that **data and math are kept apart from the UI**. \`units.js\`, \`dosing.js\`, \`insights.js\` and \`chemicals.json\` never touch the DOM, so they can be unit-tested in Node and translated almost line by line into Swift, Kotlin, Dart or TypeScript.

---

## Copy-paste starter prompts for a coding agent

If you want to spin up an AI coding agent (Cursor, Claude Code, Codex, GitHub Copilot, etc.) to customize this repo or build your own version from scratch, start with one of the prompts below and fill in the `[bracketed]` spots.

### Option A: Customize this repo for your own tanks

Clone this repo, open the folder in your coding agent, and paste:

```text
Inspect this repository first (`README.md`, `data/chemicals.json`, `src/`, and `tests/`).
I want to customize this aquarium tracker for my own setup:

- My tank(s): [e.g., 75 US gal planted freshwater, 10 US gal betta tank]
- Chemicals I actually use: [e.g., Seachem Prime, Easy Green, Seachem Equilibrium, API Root Tabs]
- Preferred units: [e.g., US gallons, mL and drops for dosing, °F, ppm]
- Extra metrics or features I want: [e.g., CO2 bubble count, light schedule, reminder checklist, livestock log]

Please:
1. Propose a short plan before editing files.
2. Keep all conversion math, dosing calculations, and insight rules in pure modules outside the UI.
3. For any chemical you add to `data/chemicals.json`, look up the manufacturer's dosing instructions and include the exact label wording and source URL — never guess a dose.
4. Update or add unit tests in `tests/` for every new calculation or rule, and run `node --test tests/*.test.js` until all tests pass.
5. Verify the app loads with zero console errors on both desktop and phone widths, then summarize what changed.
```

### Option B: Build your own version from scratch

Open an empty folder in your coding agent and paste:

```text
Build an aquarium tracking app for [platform: static web app for GitHub Pages / SwiftUI iOS / Kotlin Android / React Native / desktop].

Core requirements:
1. Tank profiles: support [freshwater / planted / reef / brackish] tanks with volume in US gal, UK gal, or liters, plus customizable target water parameter ranges. Preload one realistic demo tank with 4 weeks of sample logs so charts and insights work immediately, plus a "Start fresh" reset option.
2. Chemicals & dosing: let me enter the chemicals I use and look up recommended dosing rates. Include a structured `chemicals.json` catalog of [20+] common aquarium products with verified manufacturer dosing rates, label text, frequency, and source URLs (never invent a dose; flag anything unverified and remind the user to check their bottle label). Calculate doses for both full-tank volume and water-change volume, and include a label-text parser so I can paste instructions from any bottle not in the catalog.
3. Measurement converter: convert between common and uncommon aquarium units — volume (US/UK gal, L, mL, fl oz, cu in), liquid dosing (mL, drops, capfuls, tsp, tbsp, µL), dry mass (g, mg, oz), hardness/chemistry (ppm, mg/L, dKH, dGH, meq/L, gpg, µS/cm ↔ TDS), salinity (SG, ppt, PSU), temperature (°F/°C/K), plus a "X per Y volume" dosing ratio calculator.
4. Water metrics & recommendations: log water parameters and maintenance events over time, plot trend charts with shaded target bands, and build a rules engine that analyzes both latest values and multi-week trends to recommend concrete actions (e.g., ammonia/nitrite emergency alerts, rising nitrate with suggested water-change %, dropping KH/alkalinity warnings, temperature swings, and overdue maintenance).

Engineering rules:
- Separate pure data/math/rules modules from the UI so the logic is easy to test and port to other platforms.
- Persist data locally with JSON export/import.
- Write automated unit tests covering unit conversions (including round-trips), dosing math, label parsing, and recommendation rules, and run them before finishing.
- Verify the UI at desktop and mobile sizes with zero console errors, and include a clear README with setup instructions.
```

---

## Step-by-step AI-assisted development playbook

This is the workflow used to build this demo. It works with any capable AI coding assistant.

### 1. Write a spec before asking for code
Describe the users, the must-have features, constraints and how you'll know it's done. Example:

> Build a static, offline-capable aquarium tracker. It needs tank profiles (freshwater, planted, reef, brackish), a chemical catalog with manufacturer dosing rates, dose calculations for the full tank and for the water-change volume, a unit converter, water-test logging with SVG charts, and a rules engine that recommends actions from trends. No external CDNs. Persist to localStorage. Include Node tests.

### 2. Ask for an architecture that separates logic from UI
> Propose a file structure where all unit conversion, dosing math, label parsing and recommendation rules live in pure modules with no DOM access, and the UI is a thin layer on top. Explain why.

### 3. Build the pure core first, with tests
> Implement \`units.js\` with these conversion factors: [list]. Write \`node --test\` tests that check known equivalences and round-trip every unit pair.

> Implement \`calculateDose(rate, tankVolume, tankUnit)\` and \`doseForTankAndChange(...)\`. Add tests for Seachem Prime (5 mL per 50 US gal) on a 40 gal tank with a 25% water change.

### 4. Curate data with sources, never from memory
> Create \`data/chemicals.json\` with 25+ aquarium chemicals. For each one, record the dosing rate exactly as the manufacturer states it, the label sentence, and the manufacturer URL. If you are not sure of a rate, say so instead of guessing.

Then check the rates against the linked manufacturer pages. This demo's rates were checked against Seachem, API, Fritz, Aquarium Co-Op, Brightwell, Red Sea and Hikari pages.

### 5. Build the UI in thin slices
Add one tab at a time, look at it in a browser at desktop and phone widths, and commit after each slice:

\`\`\`bash
git add -A && git commit -m "Add dosing calculator tab"
\`\`\`

### 6. Verify like a user
> Run the app in headless Chromium at 1280×800 and 390×844. Click every tab, fail on any console error, check for horizontal overflow, and save screenshots.

### 7. Ship
Push to GitHub, enable Pages, and check the live URL.

### Prompting tips that helped
- Give the AI **exact expected values** ("40 gal → 4.0 mL") so tests can catch mistakes.
- Ask it to **explain assumptions** (drop size, dry-teaspoon density, TDS factor) and show them in the UI.
- Ask for **small diffs**: "Only change \`insights.js\` and its tests."
- Have it **review its own work**: "List edge cases this parser mishandles, then add tests for them."

---

## Platform-by-platform build guide

### 1. Web / GitHub Pages (this app) → React / Next.js

**Tools:** Cursor, Claude Code, GitHub Copilot, Grok, or any chat assistant plus a local editor.

**Extend this static app:**
> Add a "Reminders" feature to the existing vanilla JS app. Let users set a dosing or water-change interval per tank chemical, show what's due on the dashboard, and persist it in the existing localStorage state. Keep \`insights.js\` pure and add tests.

**Move to React + Vite:**
> Port this vanilla ES-module app to React with Vite. Keep \`src/units.js\`, \`src/dosing.js\`, \`src/insights.js\` and \`data/chemicals.json\` unchanged and import them. Create components \`Dashboard\`, \`ChemicalsDosing\`, \`UnitConverter\`, \`MetricsLogs\` and \`TrendChart\` (SVG). Store state in a \`useTankStore\` hook backed by localStorage. Configure \`base: '/aquarium-tracker/'\` for GitHub Pages and add a GitHub Actions workflow that runs \`npm test\` and deploys \`dist/\`.

**Next.js:**
> Create a Next.js (App Router) version with static export (\`output: 'export'\`) so it still works on GitHub Pages. Keep all calculations client-side.

### 2. iOS: SwiftUI + SwiftData

**Tools:** Xcode (with its built-in coding assistant), Cursor or Claude Code editing the Xcode project folder.

**Port the data and math:**
> Here is \`data/chemicals.json\`. Generate Swift \`Codable\` structs \`Chemical\` and \`DoseRate\` and a \`ChemicalCatalog.load()\` that reads the bundled JSON. Keep the JSON file unchanged so web and iOS share one source of truth.

> Translate \`src/units.js\` into a Swift \`Units\` enum with exact conversion factors (US gallon = 3.785411784 L, UK gallon = 4.54609 L, drop = 0.05 mL, Seachem capful = 5 mL, 1 °dKH = 17.848 ppm CaCO₃…). Write XCTest cases mirroring \`tests/units.test.js\`, including round-trip tests.

> Translate \`src/insights.js\` \`analyzeTank(tank)\` into Swift. Return \`Insight\` values with severity, title, detail and actions. Port the tests for ammonia/nitrite alerts, rising nitrate, KH decline and reef Ca/Alk imbalance.

**UI and storage:**
> Build SwiftUI screens: a tank picker, Dashboard (health gauge + insights + Swift Charts line chart with a target band), Chemicals (searchable list + dose cards + "Log dose now"), Converter, and Logs. Persist \`Tank\`, \`WaterTest\` and \`MaintenanceEntry\` with SwiftData. Support JSON export/import compatible with the web app's backup format.

**Nice native extras:** a camera label scanner (VisionKit \`DataScannerViewController\` or Vision text recognition) that feeds the recognized text into a Swift port of \`parseLabel()\`, plus local notifications for dosing reminders.

### 3. Android: Kotlin + Jetpack Compose + Room

**Tools:** Android Studio (Gemini in Android Studio), Cursor or Claude Code.

> Convert \`chemicals.json\` into Kotlin \`@Serializable\` data classes and load it from \`assets/\`.

> Port \`units.js\` and \`dosing.js\` to Kotlin objects with JUnit tests copied from the JS tests.

> Port \`insights.js\` to Kotlin. Keep it free of Android dependencies so it can be unit-tested on the JVM.

> Build Compose screens with a bottom navigation bar for Dashboard, Chemicals, Converter and Logs. Use Room entities for tanks, tests and maintenance, and a ViewModel exposing \`StateFlow\`. Draw trend charts with Compose \`Canvas\`, including the shaded target band and tap tooltips.

### 4. Cross-platform mobile: React Native / Expo or Flutter

**Tools:** Expo + Cursor/Claude Code/Copilot, or Flutter + Gemini/Cursor.

**React Native / Expo** (the JS core is reused directly):
> Create an Expo app that imports \`src/units.js\`, \`src/dosing.js\` and \`src/insights.js\` unchanged from this repo. Build screens with React Navigation tabs. Use \`AsyncStorage\` (or \`expo-sqlite\`) for persistence. Add \`expo-camera\` plus an on-device text recognition library to scan a bottle label, then pass the text to \`parseLabel()\` and show the parsed rule for confirmation before saving.

**Flutter:**
> Port the pure JS modules to Dart classes (\`Units\`, \`Dosing\`, \`Insights\`) with \`package:test\` tests. Load \`chemicals.json\` from assets. Use \`fl_chart\` or \`CustomPainter\` for trend charts, \`sqflite\` or \`drift\` for storage, and \`google_mlkit_text_recognition\` for label scanning.

### 5. Desktop: Tauri / Electron / Python

**Tools:** Cursor, Claude Code, Copilot.

**Tauri (small binaries, uses the system webview):**
> Wrap this static web app in Tauri. Replace localStorage with a SQLite database through the Tauri SQL plugin, keeping the same JSON export/import format. Add a menu item to export logs as CSV.

**Electron:**
> Package the app with Electron and store data in SQLite (\`better-sqlite3\`) in the user data folder. Keep the renderer free of Node APIs (\`contextIsolation: true\`) and expose only export/import through a preload script.

**Python:**
> Build a Python desktop version with PySide6 (or a Streamlit local app). Port the conversion and dosing functions to Python with pytest tests, store data in SQLite, and plot trends with matplotlib.

*Optional manufacturer lookup on desktop:* a desktop app can fetch public manufacturer pages. Respect each site's terms and robots.txt, cache results, show the source URL, and always ask the user to confirm the parsed rate against the bottle.

### 6. Adding live AI / cloud chemical lookup

The static demo deliberately makes no network calls. To look up products that aren't in the catalog automatically, add a tiny backend. **Never put an LLM API key in front-end code.**

**Architecture**
\`\`\`
App ──POST /api/lookup { product }──▶  Serverless function (Cloudflare Worker / Node / FastAPI)
                                         │  1. search or fetch the manufacturer page (or use a search API)
                                         │  2. ask an LLM to extract the dosing rule as strict JSON
                                         │  3. validate the JSON (units, positive numbers, source URL)
                                         ◀── { amount, unit, perVolume, perVolumeUnit, labelText, sourceUrl, confidence }
App ── runs parseLabel()/calculateDose locally ── shows result + "verify against your bottle label"
\`\`\`

**Cloudflare Worker prompt:**
> Write a Cloudflare Worker with a POST \`/api/lookup\` endpoint. It takes \`{ "product": string }\`, fetches the manufacturer's product page when a known URL is supplied, and calls an LLM API with instructions to return ONLY JSON matching \`{ amount:number, unit:string, perVolume:number, perVolumeUnit:string, labelText:string, sourceUrl:string, confidence:number }\`. Validate the response with a schema, reject unknown units, add CORS headers for my GitHub Pages origin, and read the API key from a Worker secret.

**FastAPI prompt:**
> Create a FastAPI service with \`POST /lookup\`. Use httpx to fetch a manufacturer page, extract the directions text, send it to an LLM with structured JSON output, and validate it with Pydantic. Return the verbatim label sentence and source URL so the client can show them for verification. Add rate limiting.

**Structured-output system prompt for the LLM:**
> Extract the aquarium dosing rule from the text. Return JSON only: amount (number), unit (one of mL, drops, tsp, tbsp, fl oz, g, cap), perVolume (number), perVolumeUnit (gal_us, gal_uk, L), labelText (verbatim sentence), sourceUrl, confidence (0–1). If no explicit dosing rule is present, return {"error":"no dosing rule found"}. Never estimate or invent a dose.

**Client side:** reuse the existing label parser as a cross-check. If the AI's JSON and \`parseLabel(labelText)\` disagree, flag it for the user instead of showing a dose.

---

## Tips for beginners using AI coding tools

1. **Start from a written spec.** A clear list of features, constraints and acceptance checks beats a one-line request.
2. **Keep math and dosing logic in pure, unit-tested modules.** UI bugs are annoying, but wrong dose math can harm animals.
3. **Work in small steps and commit often.** Small commits are easy to review and easy to undo.
4. **Ask for tests with every feature,** and run them before accepting a change.
5. **Look at the result.** Open the app on desktop and phone sizes. Screenshots catch layout problems that tests miss.
6. **Never blindly trust AI-generated dosing numbers.** Check them against the manufacturer's page and **your bottle label**. Ask the AI to cite its source, and treat any unsourced number as unverified.
7. **Keep secrets out of the browser.** API keys belong in a serverless function or backend.
8. **Share data, not code, across platforms.** A single \`chemicals.json\` and the same backup JSON format keep web, mobile and desktop versions consistent.

---

## Data sources & credits

Dosing rates were transcribed from manufacturer and product pages linked in \`data/chemicals.json\`: Seachem, API Fishcare, Fritz Aquatics, Aquarium Co-Op, Brightwell Aquatics, Red Sea (via retailer listings of Red Sea specifications) and Hikari. Salinity conversion is anchored to the oceanographic reference 35 ppt = SG 1.0264 at 25 °C.

Product names and trademarks belong to their respective owners and are used only to identify products.

## License

MIT. See [LICENSE](LICENSE). Demo project for educational purposes.
