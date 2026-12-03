# Debt Goblin

A haunted retro handheld virtual pet. Its look, personality and mutations come from your real financial transactions. Everything runs locally in your browser. No backend, no accounts, no uploads.

Not financial advice. The demo data is fictional.

## Install

```bash
npm install
npm run dev        # start the dev server
npm run typecheck  # tsc --noEmit
npm test -- --run  # vitest + fast-check
npm run build      # production build into dist/ (VITE_BASE sets the base path)
```

Requires Node 20 or newer.

## Local-first architecture

- A static Vite + React + TypeScript single page app. There is no backend, account system, database or analytics.
- State lives in browser `localStorage` (versioned schema, three rotating backups of damaged payloads, a cross-tab generation guard so a deleted ledger is never resurrected by a stale tab, and Delete All coordinated across tabs with Web Locks, so it needs a browser that has them; a confirmed Delete All removes everything in every tab, including newer saves the tab has not synced, and the startup cleanup of old generations is skipped without Web Locks).
- Money is integer cents. Analysis, mutations, the pet simulation, the exorcism ritual and Parallel Universe are pure TypeScript modules under `src/` with colocated tests.
- The hypothetical Parallel Universe and the exorcism ritual never change real transactions. Parallel savings are net of refunds.

## Privacy boundaries

| Stays on the device | May leave the device (optional, after consent) | Never collected |
| --- | --- | --- |
| Transactions (including optional location text), budgets, categories, creature state, CSV files, JSON export, share card image, the Haunted Atlas map data (bundled with the app) | Browser speech recognition (your browser vendor decides), the MediaPipe hand model download from storage.googleapis.com (no ledger data in the request) | Audio or video recordings, accounts, bank credentials |

The share card contains only the creature name, stage, health, budget percent, rounded category shares and mutation names. It excludes merchants, dollar amounts and dates. The JSON export is your full ledger and is for you, not for sharing.

## Playing

1. The Summoning Ritual has five steps with a progress rail: name and personality (each personality card shows how it talks), a vessel (egg), your data (the fictional demo, a bank CSV dropped on the drop zone or chosen with the file picker, pasted CSV text with a live preview, or manual entries, plus a short note on where data goes), the monthly budget and optional category limits, and the hatching. The first screen also offers **Quick demo: fictional data, no upload**, which skips setup.
2. Watch the egg hatch: the creature appears as your ledger made it. It then lives on the console screen: it blinks, breathes, walks, sleeps, follows your cursor and talks.
3. Console buttons: **Interact** (feed, comfort, poke, tease, talk, and the daily Feed the Goblin receipt shredder), **Inspect** (mutation evidence), **Grimoire** (a cursed encyclopedia: mutations discovered and undiscovered, evidence, transactions, evolution timeline, rituals, pacts, artifacts, badges, the Haunting Report share card, dialogue and diary), **Ritual** (exorcism), **Sleep/Wake**, **Sound**.
4. Click a horn, eye, claw, wing or tentacle on the creature to inspect the mutation (for example SUBSCRIPTION PARASITE). The evidence card outlines the body part, explains why it grew, lists the transactions responsible and why each counts, and keeps the REAL RECOVERY suggestion separate from any what-if.
5. Section navigation at the top: Status, Add expense, Ledger, Parallel Universe, Haunted Atlas, Settings.
   - **Status** shows this month's discretionary spend in large type, a budget-used bar and what remains (or how far over you are), then a "goblin diagnosis" case note naming the mutation behind the mood with its newest cited receipt pinned as Exhibit A, and the four most recent transactions as receipt slips. Receipts a mutation cites are stamped EVIDENCE; refunds, money in and transfers are marked. Pace, the health and corruption bars, totals (including netted refunds), spending by category and the mutation chips sit in one Details section. Remaining is simply budget minus spend; no new calculations are added.
   - **Add expense** is a receipt-style form with hints for each field.
   - **Ledger** lists every transaction as a receipt slip (EVIDENCE stamps as on Status) with a category picker and Remove, category management (essential flags, new categories) and the same CSV importer: drag and drop, column mapping with examples, a preview, row-level errors ("Row N: ... Fix it in the file and import again."), and a tally of new rows, duplicates skipped and rows with problems.
   - **Haunted Atlas** is an optional globe of the places named in your recorded spending. Give a transaction a location (the optional field on Add expense, Set location on a Ledger slip, or a Location or City and Country column in a CSV) and it appears as a glowing hotspot. Drag or use the arrow keys to turn the globe, + and − to zoom; every hotspot is also a button in the list of places. Pick a period (this month, this year, earlier years, all time) to see total spending, the part on the map and the part without a location (they always add up), the place and country with the most recorded spending, category breakdowns and the receipts behind each place. The largest hotspot is revealed for each period; fog and small creature silhouettes appear above horror 0, and nothing moves under reduced motion or calm effects. Without WebGL, or with the Lite map toggle, a canvas 2D globe is used. **Goblin Wrapped**, a mode of the Atlas, is a six-card year in review: annual spending, the cities and countries in your receipts, the top hotspots and categories, a monthly chart and a line from your creature. A receipt names a place; it does not prove anyone was there.
   - **Parallel Universe** puts your REAL creature beside a HYPOTHETICAL one. Pull the timeline levers and the hypothetical creature, its stage and the projected savings per week, month and year change live. Your ledger never changes.
   Notices (badges, artifacts, evolutions, fictional scares) appear one at a time in a reserved slot next to a Notices bell; the bell opens a tray with older notices and Dismiss all, so nothing covers the console. If the creature is already possessed and you feed it, it becomes possessed, or a severe scare event fires, it may lunge out of the console (at most once every 90 seconds, never at horror 0, a still card under reduced motion or calm effects). Escape, a click or the Shoo it back button dismisses it, and it ends by itself after about 3 seconds.
6. If the creature is possessed, a dismissible banner offers an incident report and an exorcism. Settings and financial details stay reachable.

Exorcism: a seven-step indicator walks you through choose, evidence, pledge, words, palm, banish and pact. Type an incantation or use the microphone (browser Web Speech, after a consent checkbox). The palm gesture is optional: use the hold button (mouse, touch, Space or Enter), skip it, or opt in to the camera, which lazily loads MediaPipe Hands. No audio or video is recorded or stored.

Settings are grouped as Creature (personality, horror intensity, chatter), Audio (mute all, sound effects, speech, voice picker), Accessibility (reduced motion, calm visual effects, larger text), Financial (budget and category limits) and Data and privacy (import, export, and a danger zone with reset creature and delete all data). Speech uses your browser's built-in voices (speechSynthesis), not a custom or AI voice. Nothing flashes faster than once per second.

## Privacy

Your financial ledger stays in your browser's localStorage and is never sent to a server. Locations are optional text you type or import: there is no GPS or tracking, location text stays in this browser, and the Haunted Atlas draws its globe and looks up places from Natural Earth data bundled with the app, so no merchant, location or money data goes to a map or geocoding service. Settings can export your data and fully delete or reset it. The app is not free of external requests: browser speech recognition may process your voice with your browser vendor's speech service, and the optional camera gesture serves the MediaPipe WASM runtime from this app (copied from node_modules by `scripts/copy-mediapipe.mjs`) and downloads only the hand model from storage.googleapis.com on first use, after consent (that request carries no ledger data). Camera and microphone need your deliberate permission. Without it, the ritual falls back to a hold button.

## How Kiro built this

- **Steering** (`.kiro/steering/`): financial integrity (integer cents, no advice), accessibility and privacy, testing standards, game design and architecture rules shaped every change.
- **Specs** (`.kiro/specs/`): requirements, design and tasks per area, with `CHECKLIST.md` tracking progress.
- **Hooks** (`.kiro/hooks/`): ledger-guardian, monster-inspector, secret-exorcist and grimoire-keeper are configured to ask the agent to run checks when matching files are edited. They are configured, and this repository holds no execution log showing they have fired.
- **Property tests** (fast-check): mutation determinism, parallel scenarios never mutate input, the pet is never dead, refund matching is order independent, storage migration keeps data.

## Demo workflow (under three minutes)

1. Open the app and choose **Quick demo** (or step through the Summoning Ritual with "Load demo data"), then hatch the goblin. All data is fictional.
2. On the console, see the spending-driven mutation on the creature (for example a coffee or subscription mutation).
3. Press **Inspect** (or click the body part) to open the mutation card and read the specific transactions responsible.
4. Open **Ritual**, pick the mutation, read the evidence, pledge a recovery action, type an incantation (two words or more), hold or skip the palm gesture, and seal the pact.
5. Open the Ledger tab. The real transactions are unchanged by the ritual.
6. Open **Parallel Universe** and pull a timeline lever, for example "Skip the coffee shop". The HYPOTHETICAL creature reshapes and the labeled savings per week, month and year update, while your real creature and ledger stay as they were.
7. Optional: open the Ledger and drop a CSV from your bank on the drop zone to see the preview, mapping and row-level errors.

## Known gaps
- **Haunted Atlas limits.** The WebGL globe was only checked in headless Chromium, where WebGL is software rendered; real GPUs and phones are untested. The bundled gazetteer has about 1250 cities, so smaller towns map to their country or stay unmapped. A refund nets at its own location, because the finance module's refund matching exposes only the matched category. Re-importing a CSV with a location column does not add locations to rows already in the ledger (location is not part of the duplicate check); set those in the Ledger. The globe chunk (globe.gl and three.js) is about 2 MB minified, loaded only when the Atlas opens with WebGL.

- There is **no general period picker**. Analysis always uses the calendar month of the newest transaction.
- There is **no full transaction audit-trail interface**. The Ledger tab lists rows and the Status view shows totals, netted refunds and excluded transfers, but it does not show a step by step calculation for each total.
- Camera, microphone and audio playback have never been verified on physical hardware. See [docs/RELEASE_VERIFICATION.md](docs/RELEASE_VERIFICATION.md).
- Production release is not claimed. The logged-out smoke test of the public production revision is pending the owner publishing.

## Verification

`npm run build`, then `npm run verify:release` runs a Playwright Chromium checklist against `dist/` and writes screenshots. Results, with real versus simulated labels, are in [docs/RELEASE_VERIFICATION.md](docs/RELEASE_VERIFICATION.md).

## Demo dataset

`src/finance/demoData.ts` builds three months of fictional transactions. All merchants are invented (Cafe Cobweb, Streamly, Greenleaf Grocers and so on). It is deterministic, with no randomness and no clock. A growing coffee habit, subscriptions, late night orders and delivery spending trigger the mutations. Choose "demo" in the Summoning Ritual to use it.

Screenshots from the automated Chromium runs (`npm run verify:release` at desktop 1440x900 and 1280x800 and mobile 390x844, and `npm run smoke` at 1100x800):

![Summoning Ritual, first step](docs/screenshots/onboarding.png)
![The hatching](docs/screenshots/hatching.png)
![Console and Status, desktop](docs/screenshots/console-1440x900.png)
![Console, mobile](docs/screenshots/console-390x844.png)
![Interact and Feed the Goblin](docs/screenshots/interact.png)
![Add expense](docs/screenshots/add-expense.png)
![Ledger and CSV import](docs/screenshots/ledger.png)
![Mutation inspection](docs/screenshots/inspect-1280x800.png)
![Exorcism ritual](docs/screenshots/exorcism-1280x800.png)
![Grimoire](docs/screenshots/grimoire-1280x800.png)
![Parallel Universe, desktop](docs/screenshots/parallel-1440x900.png)
![Parallel Universe, mobile](docs/screenshots/parallel-390x844.png)
![Share card preview](docs/screenshots/share-card-1280x800.png)
![Saved data recovery](docs/screenshots/recovery-1280x800.png)
![Settings](docs/screenshots/settings-1280x800.png)
![Haunted Atlas, desktop](docs/screenshots/atlas-1440x900.png)
![Haunted Atlas, mobile](docs/screenshots/atlas-390x844.png)
![Goblin Wrapped](docs/screenshots/wrapped-1440x900.png)

## Privacy model

- Transactions are stored only in browser localStorage. There is no backend, account or upload of your ledger. The only external requests are the optional hand model download and, if you use voice input, your browser's own speech service.
- Export and delete are in Settings.
- Optional camera and microphone features ask for consent. Browser speech recognition may reach your browser vendor. The MediaPipe hand model is the only third-party download, after a consent click.
- Voice output uses the browser by default. See Optional AWS for opt-in alternatives that never receive raw data.

## Map data attribution

The Haunted Atlas uses [Natural Earth](https://www.naturalearthdata.com/) data, which is in the public domain: 1:50m populated places (trimmed copy in `src/atlas/data/places.json`) and 1:110m countries via the `world-atlas` package (ISC), decoded with `topojson-client` (ISC). The globe is drawn with `globe.gl` (MIT) and three.js (MIT). See `src/atlas/data/README.md`.

## Deploy

Static site: `npm run build`, then publish `dist/`. Optional AWS hosting configs are provided (the app runs on any static host): Amplify (`amplify.yml`) and an S3 + CloudFront CloudFormation template (`deploy/aws/template.yaml`). Set `VITE_BASE` for sub-path hosting. Details and the CSP are in [deploy/README.md](deploy/README.md).

## Optional AWS

Amazon Polly voice and Bedrock flavor text are documented in [docs/aws-optional.md](docs/aws-optional.md). They are optional, off by default, need no SDK in this repo, and may only receive generated text or aggregate percentages, never raw financial data.

## Frankenstein category mapping

| Criterion | How Debt Goblin answers it |
| --- | --- |
| Stitched from unlike parts | A finance engine, a Tamagotchi simulation, procedural mutations, a retro canvas renderer, speech and camera rituals |
| Kiro usage | Steering, specs, hooks and property tests drive the build |
| Creativity | Your spending literally grows horns, wings and tentacles |
| Polish | Accessibility settings, reduced motion, dismissible horror, offline and local first |
| Responsible | No advice, roasts behavior not people, financial ledger stays on the device |

## Using with Kiro

Project guidance lives in `.kiro/` and is tracked in git:

- `.kiro/steering/` holds product, architecture, financial integrity, game design, accessibility and testing rules.
- `.kiro/specs/` holds requirements, design and tasks for ten areas (financial-ingestion-audit, living-pet-simulation, procedural-mutation, personality-horror-events, financial-exorcism, parallel-universe, retro-console-renderer, gameplay-horror-expansion, haunted-tamagotchi-ui, haunted-atlas), plus `CHECKLIST.md` (the single canonical checklist).
- `.kiro/hooks/` holds agent hooks: ledger-guardian, monster-inspector, secret-exorcist, grimoire-keeper.

Example prompts:

- "Implement the next unchecked task in `.kiro/specs/procedural-mutation/tasks.md`."
- "Add a new mutation to the registry and a property test that it is deterministic."
- "Edit a file in `src/finance` and let ledger-guardian run the finance tests."

## License

MIT
