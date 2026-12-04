# Debt Goblin feature guide

Details moved out of the README. See [README.md](../README.md) for the overview and quick start, and [ARCHITECTURE.md](ARCHITECTURE.md) for the source-referenced design.

## Local-first architecture

- A static Vite + React + TypeScript single page app. There is no backend, account system, database or analytics.
- State lives in browser `localStorage` (versioned schema, three rotating backups of damaged payloads, generation-scoped storage keys and regression tests for stale-tab deletion, and Delete All coordinated across tabs with Web Locks, so it needs a browser that has them; a confirmed Delete All removes everything in every tab, including newer saves the tab has not synced, and the startup cleanup of old generations is skipped without Web Locks).
- Money is integer cents. Analysis, mutations, the pet simulation, the exorcism ritual and Parallel Universe are pure TypeScript modules under `src/` with colocated tests.
- The hypothetical Parallel Universe and the exorcism ritual never change real transactions. Parallel savings are net of refunds.

## Playing

1. The Summoning Ritual has five steps with a progress rail: name and personality (each personality card shows how it talks), a vessel (egg), your data (the fictional demo, a bank CSV dropped on the drop zone or chosen with the file picker, pasted CSV text with a live preview, or manual entries, plus a short note on where data goes), the monthly budget and optional category limits, and the hatching. The first screen also offers **Quick demo: fictional data, no upload**, which skips setup.
2. Watch the egg hatch: the creature appears as your ledger made it. It then lives on the console screen: it blinks, breathes, walks, sleeps, follows your cursor and talks.
3. Console buttons: **Interact** (feed, comfort, poke, tease, talk, and the daily Feed the Goblin receipt shredder), **Inspect** (mutation evidence), **Grimoire** (a cursed encyclopedia: mutations discovered and undiscovered, evidence, transactions, evolution timeline, rituals, pacts, artifacts, badges, the Haunting Report share card, dialogue and diary), **Ritual** (exorcism), **Sleep/Wake**, **Sound**.
4. Click a horn, eye, claw, wing or tentacle on the creature to inspect the mutation (for example SUBSCRIPTION PARASITE). The evidence card outlines the body part, explains why it grew, lists the transactions responsible and why each counts, and keeps the REAL RECOVERY suggestion separate from any what-if.
5. Section navigation at the top: Status, Add expense, Ledger, Parallel Universe, Haunted Atlas, Settings.
   - **Status** shows this month's discretionary spend in large type, a budget-used bar and what remains (or how far over you are), then a "goblin diagnosis" case note naming the mutation behind the mood with its newest cited receipt pinned as Exhibit A, and the four most recent transactions as receipt slips. Receipts a mutation cites are stamped EVIDENCE; refunds, money in and transfers are marked. Pace, the health and corruption bars, totals (including netted refunds), spending by category and the mutation chips sit in one Details section. Remaining is simply budget minus spend; no new calculations are added.
   - **Add expense** is a receipt-style form with hints for each field.
   - **Ledger** lists every transaction as a receipt slip (EVIDENCE stamps as on Status) with a category picker and Remove, category management (essential flags, new categories) and the same CSV importer: drag and drop, column mapping with examples, a preview, row-level errors ("Row N: ... Fix it in the file and import again."), and a tally of new rows, duplicates skipped and rows with problems.
   - **Haunted Atlas** is an optional globe of the places named in your recorded spending. Give a transaction a location (the optional field on Add expense, Set location on a Ledger slip, or a Location or City and Country column in a CSV) and it appears as a glowing hotspot. Drag or use the arrow keys to turn the globe, + and − to zoom; every hotspot is also a button in the list of places. Pick a period (this month, this year, earlier years, all time) to see total spending, the part on the map and the part without a location (they always add up), the place and country with the most recorded spending, category breakdowns and the receipts behind each place. The largest hotspot is revealed for each period; fog and small creature silhouettes appear above horror 0, and nothing moves under reduced motion or calm effects. Without WebGL, or with the Lite map toggle, a canvas 2D globe is used. **Goblin Wrapped**, a mode of the Atlas, is a seven-card year in review: annual spending, the cities and countries in your receipts, the top hotspots and categories, a monthly chart, a line from your creature and a summary card with a downloadable PNG. The Wrapped PNG includes the annual total and the top place and category, so check the preview before sharing it; the Grimoire's Haunting Report PNG is a different image and has no merchants, amounts or dates. A receipt names a place; it does not prove anyone was there.
   - **Parallel Universe** puts your REAL creature beside a HYPOTHETICAL one. Pull the timeline levers and the hypothetical creature, its stage and the projected savings per week, month and year change live. Your ledger never changes.
   Notices (badges, artifacts, evolutions, fictional scares) appear one at a time in a reserved slot next to a Notices bell; the bell opens a tray with older notices and Dismiss all, so nothing covers the console. If the creature is already possessed and you feed it, it becomes possessed, or a severe scare event fires, it may lunge out of the console (at most once every 90 seconds, never at horror 0, a still card under reduced motion or calm effects). Escape, a click or the Shoo it back button dismisses it, and it ends by itself after about 3 seconds.
6. If the creature is possessed, a dismissible banner offers an incident report and an exorcism. Settings and financial details stay reachable.

Exorcism: a seven-step indicator walks you through choose, evidence, pledge, words, palm, banish and pact. Type an incantation or use the microphone (browser Web Speech, after a consent checkbox). The palm gesture is optional: use the hold button (mouse, touch, Space or Enter), skip it, or opt in to the camera, which lazily loads MediaPipe Hands. No audio or video is recorded or stored.

Settings are grouped as Creature (personality, horror intensity, chatter), Audio (mute all, sound effects, speech, voice picker), Accessibility (reduced motion, calm visual effects, larger text), Financial (budget and category limits) and Data and privacy (import, export, and a danger zone with reset creature and delete all data). Speech uses your browser's built-in voices (speechSynthesis), not a custom or AI voice. Nothing flashes faster than once per second.

## Demo dataset

`src/finance/demoData.ts` builds three months of fictional transactions. All merchants are invented (Cafe Cobweb, Streamly, Greenleaf Grocers and so on). It is deterministic, with no randomness and no clock. A growing coffee habit, subscriptions, late night orders and delivery spending trigger the mutations. Choose "demo" in the Summoning Ritual to use it.

## Map data attribution

The Haunted Atlas uses [Natural Earth](https://www.naturalearthdata.com/) data, which is in the public domain: 1:50m populated places (trimmed copy in `src/atlas/data/places.json`) and 1:110m countries via the `world-atlas` package (ISC), decoded with `topojson-client` (ISC). The globe is drawn with `globe.gl` (MIT) and three.js (MIT). See `src/atlas/data/README.md`.

## Release and companion edition

See [release verification](RELEASE_VERIFICATION.md) for supported builds, the independent audit and this freeze's results. The [Kiro Crew Edition](https://github.com/Harshith0505/debt-goblin-crew) shares this game engine and adds native chat and local Markdown reports.
