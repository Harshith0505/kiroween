# Debt Goblin

**A haunted pocket pet that grows horns, wings and tentacles from what you actually spend.**

**Live demo: [kiroween-lime.vercel.app](https://kiroween-lime.vercel.app)** (click "Quick demo: fictional data, no upload")

Debt Goblin is a retro handheld virtual pet whose body is a function of your transactions. A coffee habit becomes a mutation you can click, and the evidence card lists the exact receipts that grew it. Ledger processing and storage run in your browser without an account or ledger upload. Optional media integrations are described below. The demo data is fictional. Not financial advice.

| The console | The Haunted Atlas |
| --- | --- |
| ![Console and Status](docs/screenshots/console-1440x900.png) | ![Haunted Atlas globe with receipts](docs/screenshots/atlas-1440x900.png) |
| **Parallel Universe** | **Goblin Wrapped** |
| ![Parallel Universe, real and hypothetical creature](docs/screenshots/parallel-1440x900.png) | ![Goblin Wrapped year in review](docs/screenshots/wrapped-1440x900.png) |

## Judge quick start (under 3 minutes)

1. Open [kiroween-lime.vercel.app](https://kiroween-lime.vercel.app), click **Quick demo: fictional data, no upload**, then **Begin the hatching** and **Meet** your goblin.
2. Click a horn, eye, claw, wing or tentacle on the goblin (or press **Inspect**) to see the evidence receipt, and read the **Goblin diagnosis** case note on Status.
3. **Add expense**: enter a purchase and watch the console react.
4. **Ledger**: filter by All, Expenses, Money in or Transfers, and categorize receipts. **Use your own CSV** opens the importer (drop a file or paste text, with preview and row-level errors).
5. **Parallel Universe**: pull the timeline sliders. The hypothetical creature and weekly, monthly and yearly savings change. Your ledger does not.
6. **Ritual** (exorcism): choose a mutation, read the evidence, pledge, type an incantation of two or more words, hold or skip the palm gesture, seal the pact. Microphone and camera are optional.
7. **Haunted Atlas**: spin the globe, change **Period**, open a hotspot for its receipts, try **Lite map**. Switch to **Goblin Wrapped** for the year in review. Refunds count in the month they are received, so the monthly bars can add up to more than the year's net; the chart has a note saying so.
8. **Settings**: voice, horror intensity, **Reduced motion**, and the **Calm** effects option. **Export my data (JSON)** and **Delete all data** are at the bottom.

## Kiro Crew Edition

The [Crew Edition](https://github.com/Harshith0505/debt-goblin-crew) packages the same game for Kiro Crew and adds native conversational AI with consent-gated financial context and on-device Markdown Haunting Reports. The website has its own aggregate PNG share card.

## Features

- Spending-driven mutations with transaction-level evidence and a shareable Grimoire Haunting Report PNG. Goblin Wrapped has a separate PNG that includes an annual total and top place/category; review the preview before sharing.
- A living pet simulation (it never dies), personality-driven dialogue, scare events and a Possession Lunge that respects horror 0, reduced motion and Calm.
- Finance engine in integer cents: strict CSV parsing, debit/credit mapping, duplicate detection, time-aware refund matching, transfers excluded.
- Parallel Universe what-if timelines, net of refunds, never touching the real ledger.
- Exorcism ritual with typed, spoken or palm-gesture steps (voice and camera opt-in).
- Haunted Atlas (WebGL globe with a canvas 2D Lite map fallback) and Goblin Wrapped, built on bundled Natural Earth data, with no geocoding service.
- Accessibility: reduced motion, Calm visual effects, larger text, nothing flashes faster than once per second.

Full walkthrough, architecture and data attribution: [docs/GUIDE.md](docs/GUIDE.md). Optional AWS voice and flavor text: [docs/aws-optional.md](docs/aws-optional.md).

## Run locally

Use Node 22 and npm. Install Chromium once with `npx playwright install chromium` after `npm ci`.

**macOS checkout caveat:** Extensionless imports cannot reliably distinguish `src/atlas/Wrapped.tsx` from `src/atlas/wrapped.ts` on a case-insensitive volume. Build in a case-sensitive APFS workspace or on Linux. The hosted demo and the committed Crew bundle do not require judges to build from source.

```bash
npm ci
npm run dev            # dev server
npm run build          # typecheck and production build into dist/
npm test -- --run      # vitest + fast-check
npm run verify:release # Playwright Chromium checklist against dist/ (run build first)
npm run smoke          # Playwright smoke test, writes screenshots to docs/screenshots (git checkout -- docs/screenshots afterwards)
```

`RELEASE_SHOTS_DIR=docs/screenshots npm run verify:release` regenerates the committed screenshots on purpose.

## Privacy model

- Transactions, budgets, locations, creature state and CSVs stay in your browser's localStorage. There is no backend, account or analytics.
- Optional and after consent: browser speech recognition (your browser vendor's service may process audio) and the MediaPipe hand model download from storage.googleapis.com (no ledger data in the request). The MediaPipe WASM runtime is served from this app. No audio or video is recorded or stored.
- The Atlas draws a bundled map and looks places up locally. No merchant, location or money data goes to a map or geocoding service.
- Export and Delete all data are in Settings. The JSON export is your full ledger and is for you, not for sharing.
- Production serves CSP, HSTS, permissions, referrer, MIME and framing headers configured in `vercel.json`. See [deploy/README.md](deploy/README.md).

Licenses: [LICENSE](LICENSE) (MIT) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Full license texts for production dependencies are in [public/licenses/THIRD-PARTY-LICENSES.txt](public/licenses/THIRD-PARTY-LICENSES.txt) (generated by `scripts/gen-licenses.mjs`, shipped at `dist/licenses/`).

## Verification matrix

Details and per-check evidence: [docs/RELEASE_VERIFICATION.md](docs/RELEASE_VERIFICATION.md).

**Independent audit, December 3, 2026.** At `3ca073069bd63a24878d1d59c46112f609180be4`, the supported case-sensitive setup passed install, typecheck, 471 tests (52 files), and the build. `npm run verify:release`: 242 PASS, 2 FAIL, 0 SKIP; exit 1; FAIL viewport 1280x800: all six device buttons are in the first viewport with the canvas / FAIL atlas 360x800 touch. `npm run smoke`: PASS (standalone Chromium). Full evidence and limitations are in [the release verification record](docs/RELEASE_VERIFICATION.md).

The public site was opened logged out. Its main JS and CSS matched the local build byte for byte. Fictional onboarding, mutation inspection, and hypothetical savings were exercised. Simulated media and owner-reported hardware results are listed separately.

## Limitations

- No general period picker for Status: analysis uses the calendar month of the newest transaction.
- No step-by-step audit trail per total.
- Atlas gazetteer has about 1250 cities, so small towns map to their country or stay unmapped. Re-importing a CSV does not add locations to existing rows. The globe chunk is about 2 MB, loaded only when the Atlas opens with WebGL.
- Delete All needs a browser with Web Locks. localStorage has no compare-and-set, so cross-tab safety rests on generation-scoped keys and locks.
- Independent production checks are recorded in [release verification](docs/RELEASE_VERIFICATION.md). Hardware and physical mobile checks were outside that run.

## How Kiro built this

- **Steering** (`.kiro/steering/`, 8 files): financial integrity, accessibility and privacy, testing standards, design system, game design, architecture, product vision and project structure. They are tracked guidance files; this repository does not record how they were used during development.
- **Specs** (`.kiro/specs/`, 10 specs, each with requirements, design and tasks, plus `CHECKLIST.md`): financial-ingestion-audit, living-pet-simulation, procedural-mutation, personality-horror-events, financial-exorcism, parallel-universe, retro-console-renderer, gameplay-horror-expansion, haunted-tamagotchi-ui, haunted-atlas. Each spec's `tasks.md` is a tracked task list.
- **Hooks** (`.kiro/hooks/`) are configured, and this repository holds no execution evidence that any of them ran:
  - `ledger-guardian`: on edits to `src/finance/**/*.ts`, asks the agent to run the finance tests and confirm integer cents.
  - `monster-inspector`: on edits to `src/pet` or `src/mutation`, asks the agent to run those tests and check the pet cannot die and mutations stay deterministic.
  - `secret-exorcist`: on edits to ts, tsx, json or md files, asks the agent to scan for keys, tokens or real financial data.
  - `grimoire-keeper`: on edits to `src/**/*.ts(x)`, asks the agent to keep the README, tasks and checklist in sync.
- **Property-based tests** (fast-check) run in the suite: see the counts above.
- **Stale-tab data-loss fix**: a stale tab's write could wipe a newer generation's data. Commit `22cefbc` fixes it (its message does not name a review; no review document is tracked, so the origin of the finding is owner-reported) by namespacing every storage key by generation, with regression tests in `src/storage/storage.test.ts` (see the remediation table in [docs/RELEASE_VERIFICATION.md](docs/RELEASE_VERIFICATION.md)).
- **Flaky property test fix**: according to its commit message, commit `d404743` makes refund target selection independent of input order ("flaky property test"). The message does not say which tool surfaced it (`src/finance/analysis.ts`, regression test in `src/finance/finance.test.ts`).

Project guidance is tracked in git under `.kiro/`.
