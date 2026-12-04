# Haunted Atlas and Goblin Wrapped: design

## Data
- `Transaction.location?: string` (`src/finance/types.ts`). Text only. Coordinates are resolved at view time.
- `src/storage/validate.ts` strips a malformed `location` (non-string, or over 120 characters), keeps the row and adds the issue "N invalid transaction location(s) removed (the transaction(s) were kept)".
- `src/finance/csv.ts`: `ColumnMapping.location`, `.city`, `.country`. `locationFromRow` prefers the location column, else joins "City, Country". Detection runs after the existing fields and only over headers they did not take. A verbatim copy of the previous `detectColumns` is the oracle in a fast-check test.
- `src/finance/demoData.ts`: `demoLocation(date, description)` adds a location to some rows. A sha256 of the demo rows without `location` equals the hash from before the change.
- Dedupe is unchanged. Side effect: re-importing a file with locations does not add them to existing rows; the user sets them in the Ledger.

## Gazetteer (`src/atlas/gazetteer.ts`, `src/atlas/data/`)
- `places.json`: 1251 Natural Earth 50m populated places, trimmed by `trim-places.mjs`.
- Countries: `world-atlas/countries-110m.json` decoded with `topojson-client`. A country's point is the planar centroid of its largest polygon, or its most populous bundled place when the 110m map has no polygon.
- `buildGazetteer` and `lookupPlace` are pure. `loadAtlasData` dynamically imports the data (cached). Keys: `city:<country>|<city>` and `region:<country>` for places, `country:<country>` for country totals.

## Aggregation (`src/atlas/aggregate.ts`)
- Reuses `filterByPeriod`, `isTransfer`, `isIncome`, `isRefund` and `refundCategory`. It does not touch `summarize`.
- Per category and bucket: purchases minus refunds. Negative buckets go to zero, and their excess is split over the positive buckets of that category in proportion (largest remainder, BigInt, ties by key). So each category total equals `summarize`'s clamped `byCategory`, and the sum equals `netSpendCents`.
- `ownNetCents` keeps a bucket's own purchases minus refunds, so the UI can say when a spill moved money between buckets.

## Rendering
- `AtlasView` is `React.lazy` in `App.tsx`. While it is open, `.layout.atlas-open` hides the device and the possession plate, and the panel takes the full width at a fixed height on desktop.
- `GlobeGL`: dynamically imports `globe.gl`. It sets a dark globe material, polygons, an atmosphere, points and rings, or static path circles when still. Cleanup: `_destructor()`, `renderer.forceContextLoss()`, canvas removal, `window.scene` cleared, ResizeObserver and `visibilitychange` removed.
- `LiteGlobe`: canvas 2D with its own orthographic projection (`projection.ts`). Far-side vertices are clamped to the rim, it hit-tests hotspots and countries, and runs its loop at about 30 fps only when motion is allowed.
- `scene.ts`: share of the largest place gives the tier (green below 1/3, orange below 2/3, red above), ring radius and dot radius.
- Effects: CSS fog layers and critters (count = min(3, hotspots)), and a reveal card. Under `.still` and `.app.reduced`/`.fx-calm` nothing animates. Sound goes through `playSfx`, which respects mute and the sound-effects switch.

## Wrapped (`src/atlas/wrappedCalculations.ts`, `Wrapped.tsx`)
- `buildWrapped(all, config, year, resolve)`: `summarize` for the year and each month, plus `aggregateAtlas` for places.
- Seven cards: year, total, places, categories, monthly SVG bar chart, verdict, summary. Lines are tested against a list of judging or visit words.

## Verification
- Unit and property tests: `src/atlas/*.test.ts(x)`, the storage, csv, state, forms, Views and App tests.
- `scripts/verify-release.mjs` `atlasScenarios()` runs under the deployed CSP. `VERIFY_ONLY=atlas` runs just these scenarios.
