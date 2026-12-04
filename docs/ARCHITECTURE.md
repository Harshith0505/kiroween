# Architecture

Debt Goblin is a static Vite, React and TypeScript single page app. There is no backend. Every claim below names the source file it comes from, so you can check it. Back to the [README](../README.md).

## Data flow

```mermaid
flowchart LR
  subgraph Input
    M[Add expense form]
    C[CSV import]
    D[Quick demo data]
  end
  subgraph Finance["src/finance"]
    P[parse and categorize]
    DD[dedupe: assignIds, mergeImport]
    S[summarize, financialHealth, spendPace]
  end
  M --> P
  C --> P
  D --> DD
  P --> DD
  DD --> L[(Ledger of transactions, integer cents)]
  L --> S
  S --> AC[AnalysisContext]
  AC --> MU["src/mutation: detectMutations"]
  AC --> PET["src/pet: stageFor, syncPet"]
  MU --> PET
  PET --> UI["src/ui and src/render: canvas creature and screens"]
  MU --> UI
  AC --> UI
```

1. **Input.** Transactions arrive from the Add expense form, from `importCsv` in `src/finance/csv.ts` (Papa Parse, with strict amount and date parsing in `src/finance/parse.ts`), or from the fictional demo ledger built by `src/finance/demoData.ts`. Money is integer cents (`parseAmountToCents`). Categories come from `categorize` in `src/finance/categorize.ts`.
2. **Dedupe.** `assignIds` and `mergeImport` in `src/finance/dedupe.ts` give each row an id and skip rows already in the ledger.
3. **Financial engine.** `src/finance/analysis.ts` holds `summarize` (net spend per period, refunds netted by `refundCategory`), `financialHealth`, `spendPace`, `detectRecurring` and `lateNightCount`. Transfers are excluded through `isTransfer`.
4. **AnalysisContext.** `buildContext` in `src/mutation/context.ts` calls `summarize`, `financialHealth` and `detectRecurring` and packs the results with the period's transactions into one `AnalysisContext`. `derive` in `src/ui/state.ts` builds it for the newest transaction's calendar month and then runs `detectMutations`.
5. **Mutation engine.** `detectMutations` in `src/mutation/registry.ts` loops over `MUTATION_REGISTRY` in registry order and calls each definition's `detect(ctx)`. It reads the context only, so the same ledger gives the same mutations. Each result carries the evidence transactions and a `reason`.
6. **Creature simulation.** `stageFor` in `src/pet/index.ts` maps corruption, pace and budget utilization to one of four stages (`ghost`, `glitching`, `mutated`, `possession`). `syncPet` copies health, corruption, stage and mutation ids onto the pet and does not read or change transactions. `catchUp` drifts mood and energy by elapsed time, capped at 72 hours, and never kills the pet.
7. **Interactive application.** `src/ui` renders the screens. `PetCanvas.tsx` draws the creature with `src/render` (`drawPet`, `hitTest` and related functions in `painter.ts` and `sprites.ts`), and a click on a body part opens the mutation's evidence card.

## Where the other features get their numbers

```mermaid
flowchart TB
  L[(Ledger)] --> FIN["src/finance: summarize, isRefund, isTransfer, refundCategory"]
  FIN --> CTX["buildContext, detectMutations"]
  L --> WIM["src/parallel: whatIfMany on a copy"]
  FIN --> WIM
  WIM --> CTX2["buildContext, detectMutations on the copy"]
  CTX2 --> PU[Parallel Universe view]
  L --> AGG["src/atlas/aggregate.ts: aggregateAtlas"]
  FIN --> AGG
  GAZ["src/atlas/gazetteer.ts: bundled Natural Earth lookup"] --> AGG
  AGG --> ATLAS[Haunted Atlas view]
  AGG --> WR["src/atlas/wrappedCalculations.ts: buildWrapped"]
  FIN --> WR
  WR --> WV[Goblin Wrapped view]
```

### Parallel Universe

`whatIfMany` in `src/parallel/index.ts` takes the ledger and a list of scenarios, builds a new transaction list in which matching purchases are reduced by a fraction, and returns that list with the savings. Rows that are not touched are copied (`{ ...t }`), so the input is never modified. Savings are the drop in net discretionary spend from `summarize` between the real and hypothetical ledgers, so a fully refunded purchase saves nothing. `src/ui/ParallelView.tsx` runs `buildContext`, `detectMutations` and `stageFor` on the copy to draw the hypothetical creature. The result is labelled with `HYPOTHETICAL_LABEL`. The real ledger is not written by this view.

### Haunted Atlas

`aggregateAtlas` in `src/atlas/aggregate.ts` reuses `isTransfer`, `isIncome`, `isRefund` and `refundCategory` from the finance module. Each counted transaction goes into exactly one bucket: a place resolved by the gazetteer, or the unmapped bucket. When a place's refunds exceed its purchases in a category, the excess is taken from that category's other buckets in whole cents (`proportional`, largest remainder, ties by key). The returned `totalCents` is `mappedCents + unmappedCents`, and `src/atlas/aggregate.test.ts` checks with fast-check that this equals `summarize(...).netSpendCents` for every period it generates, that each transaction lands in one bucket and that no bucket is negative.

Place lookup (`lookupPlace` in `src/atlas/gazetteer.ts`) works on a bundled copy of Natural Earth populated places (`src/atlas/data/places.json`) and country shapes from `world-atlas`. It makes no network request. Text it cannot match uniquely stays unmapped.

### Goblin Wrapped

`buildWrapped` in `src/atlas/wrappedCalculations.ts` takes the year's `summarize` result for the total and categories, `aggregateAtlas` for places, and one `summarize` call per calendar month for the monthly bars. `wrappedStory` only reshapes those outputs for display. A refund counts in the month it is received, so a refund in a later month than its purchase makes the twelve monthly bars add up to more than the annual net. `src/atlas/wrappedRefund.test.ts` pins this, including a property test, and the Wrapped footer says so.

## Storage

`src/storage/index.ts` persists one `AppData` object in `localStorage` (`createStore`, `browserStore`).

- **Generation-scoped keys.** `generationBase` gives generation 0 the plain key `debt-goblin:v1` and later generations `debt-goblin:v1:g<n>`. A tab still on an old generation can only write keys the newer generation never reads.
- **Reset.** Delete All runs under a Web Lock (`webLock`, `lockName`) and moves everyone to a new generation. Without `navigator.locks` it raises `LockUnavailableError`, so Delete All needs a browser with Web Locks.
- **Stale writes.** `save` and `refresh` throw `StaleGenerationError` after all data was deleted from another tab, and `save` then writes nothing.
- **Cross-tab merge.** `mergeData(base, ours, theirs)` merges transactions by id so two tabs editing at once keep each other's rows. `src/ui/App.tsx` listens for the browser `storage` event and adopts the merged data.
- **Damaged data.** Invalid payloads are salvaged by `src/storage/validate.ts`. The raw original is kept in up to three rotating `:corrupt.N` backups (`BACKUP_SLOTS`), and the UI offers it for download.

Tests: `src/storage/storage.test.ts`, with deterministic interleavings on an injected store.

## Privacy boundary

- Transactions, budgets, locations, creature state and imported CSV text stay in the browser's `localStorage`. The app has no backend, account system or analytics code.
- The Atlas draws a bundled map and looks places up locally.
- Optional, after consent: the MediaPipe hand model `hand_landmarker.task` is downloaded from `storage.googleapis.com` when the camera gesture is used (`MODEL_URL` in `src/interaction/gesture.ts`). The MediaPipe WASM runtime is copied into the build by `scripts/copy-mediapipe.mjs` and served by the app itself. Browser speech recognition, if you use the microphone, may be processed by your browser vendor.
- `vercel.json` sets a Content-Security-Policy whose `connect-src` is `'self'` and `https://storage.googleapis.com`. The deployed site was observed returning that policy on 2026-12-04.
- [docs/aws-optional.md](aws-optional.md) describes optional AWS add-ons as documentation only. The app has no AWS SDK dependency.

## Directory map

| Path | Role |
| --- | --- |
| `src/finance` | Parsing, categories, CSV import, dedupe, analysis, demo data |
| `src/mutation` | `AnalysisContext`, mutation registry, `detectMutations`, evidence |
| `src/pet` | Pet state, stages, care actions, catch-up, mini-game |
| `src/parallel` | `whatIfMany` hypothetical ledgers |
| `src/atlas` | Gazetteer, aggregation, Wrapped, globe and Lite map views |
| `src/grimoire` | Badges, artifacts, `buildHauntingReport` for the share card |
| `src/ritual`, `src/interaction` | Exorcism steps, speech, audio, camera gesture |
| `src/storage` | Versioned store, generations, locks, merge, backups |
| `src/render` | Canvas sprite painter |
| `src/ui` | React screens and the app shell |
