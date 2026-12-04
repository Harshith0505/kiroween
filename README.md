<h1 align="center">Debt Goblin</h1>

<p align="center"><strong>Your spending habits have come back to haunt you.</strong></p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white">
  <img alt="React" src="https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white">
  <a href="https://kiroween-lime.vercel.app"><img alt="Live demo" src="https://img.shields.io/badge/live%20demo-kiroween--lime.vercel.app-brightgreen"></a>
</p>

![Debt Goblin console with the Status screen and goblin diagnosis](docs/screenshots/readme/05-console-status-1440x900.png)

Debt Goblin is a retro handheld virtual pet whose body is a function of your transactions. A coffee habit grows a mutation. Click it and the evidence card lists the exact receipts that grew it. The creature never dies, and it never shames essential spending such as rent or groceries.

Ledger processing and storage run in your browser without an account or ledger upload. Optional media integrations are described under [Privacy and financial integrity](#privacy-and-financial-integrity). There is no backend. The demo data is fictional. This is a game about awareness, not financial advice.

**Try it:** [kiroween-lime.vercel.app](https://kiroween-lime.vercel.app), then click **Quick demo: fictional data, no upload**.

## Contents

[The idea](#the-idea) · [Judge quick start](#judge-quick-start-under-3-minutes) · [Features](#features) · [Gallery](#gallery) · [How it works](#how-it-works) · [Built with Kiro](#built-with-kiro) · [Kiro Crew Edition](#kiro-crew-edition) · [Privacy and financial integrity](#privacy-and-financial-integrity) · [Run locally](#run-locally) · [Testing and verification](#testing-and-verification) · [Known limitations](#known-limitations) · [License](#license-and-acknowledgments)

## The idea

**Problem.** Budget apps show charts that are easy to ignore. A subscription you forgot or a delivery habit that grew over three months is a number in a table, not something you feel.

**Audience.** People who want a lighter, more honest look at their own spending, and who do not want to hand a bank export to a server to get it.

**Solution.** The ledger drives a pixel creature. Spending patterns grow visible mutations (horns, eyes, claws, wings, tentacles). Every mutation is deterministic and cites the transactions behind it, so the joke is always backed by arithmetic you can check. You can then try a what-if timeline, banish a habit with a ritual, see where your money went on a globe, and get a year in review.

## Judge quick start (under 3 minutes)

1. Open [kiroween-lime.vercel.app](https://kiroween-lime.vercel.app) and click **Quick demo: fictional data, no upload**. Then **Begin the hatching** and **Meet** your goblin.
2. Click a horn, eye, claw, wing or tentacle on the goblin, or press **Inspect**, to see a mutation and its evidence receipts. The **Status** screen shows the Goblin diagnosis.
3. Open **Ledger**. Try the **All**, **Expenses**, **Money in** and **Transfers** filters. **Use your own CSV** opens the importer (drop a file or paste text, with a preview and row-level errors). Use fictional data if you try it.
4. Open **Parallel Universe** and pull the timeline sliders. The hypothetical creature and the weekly, monthly and yearly savings change. Your ledger does not.
5. Press **Ritual** and run the exorcism: choose a mutation, read the evidence, pledge, type an incantation of two or more words, hold or skip the palm gesture, seal the pact. Microphone and camera are optional.
6. Open **Haunted Atlas**. Spin the globe, change **Period**, open a hotspot to see its receipts.
7. Switch to **Goblin Wrapped** for the year in review.
8. Open **Settings** for voice, horror intensity, **Reduced motion** and **Calm** effects. **Export my data (JSON)** and **Delete all data** are at the bottom.

## Features

- **Mutations with evidence.** Spending patterns grow mutations. Each one lists the transactions that count and why. A Grimoire records discovered and undiscovered mutations, badges and artifacts.
- **A living pet.** Personality-driven dialogue (five personalities), scare events and a Possession Lunge that respects horror level 0, reduced motion and Calm. The pet cannot die.
- **A deterministic finance engine in integer cents.** Strict CSV parsing, debit and credit mapping, duplicate detection, time-aware refund matching, transfers excluded.
- **Parallel Universe.** What-if timelines computed on a copy of the ledger, net of refunds.
- **Exorcism ritual.** Typed, spoken or palm-gesture steps. Voice and camera are opt-in.
- **Haunted Atlas.** A WebGL globe (with a canvas 2D Lite map fallback) built on bundled Natural Earth data and no geocoding service.
- **Goblin Wrapped.** A seven-card year in review, plus a downloadable PNG. That PNG includes an annual total and the top place and category, so review the preview before sharing it.
- **Haunting Report card.** A separate shareable PNG in the Grimoire (`src/ui/HauntingCard.tsx`) with aggregate percentages and mutation names only. It contains no merchants, amounts or dates.
- **Accessibility.** Reduced motion, Calm visual effects, larger text, and nothing flashes faster than once per second.

A full walkthrough is in [docs/GUIDE.md](docs/GUIDE.md).

## Gallery

All screenshots use the fictional demo ledger. They were captured from a local build on 2026-12-04, at 1440x900 for desktop and 390x844 for mobile (an emulated viewport, not a physical phone).

| | |
| --- | --- |
| ![Onboarding: name](docs/screenshots/readme/01-onboarding-name-1440x900.png)<br>Onboarding: name | ![Onboarding: personality](docs/screenshots/readme/02-onboarding-personality-1440x900.png)<br>Onboarding: personality |
| ![Onboarding: vessel](docs/screenshots/readme/03-onboarding-vessel-1440x900.png)<br>Onboarding: vessel | ![Onboarding: your data](docs/screenshots/readme/04-onboarding-ledger-1440x900.png)<br>Onboarding: your data |
| ![Mutation evidence](docs/screenshots/readme/06-inspect-evidence-1440x900.png)<br>Inspect a mutation and its evidence | ![Ledger](docs/screenshots/readme/07-ledger-receipts-1440x900.png)<br>Ledger receipts and filters |
| ![Grimoire](docs/screenshots/readme/08-grimoire-1440x900.png)<br>Grimoire | ![Exorcism pledge](docs/screenshots/readme/09-exorcism-pledge-1440x900.png)<br>Exorcism: pledge |
| ![Exorcism incantation](docs/screenshots/readme/10-exorcism-incantation-1440x900.png)<br>Exorcism: typed incantation | ![Parallel Universe](docs/screenshots/readme/11-parallel-universe-1440x900.png)<br>Parallel Universe |
| ![Haunted Atlas globe](docs/screenshots/readme/12-haunted-atlas-globe-1440x900.png)<br>Haunted Atlas | ![Atlas detail](docs/screenshots/readme/13-haunted-atlas-detail-1440x900.png)<br>Atlas place detail and receipts |
| ![Wrapped total](docs/screenshots/readme/14-wrapped-total-1440x900.png)<br>Wrapped: total | ![Wrapped places](docs/screenshots/readme/15-wrapped-places-1440x900.png)<br>Wrapped: places |
| ![Wrapped months](docs/screenshots/readme/16-wrapped-months-1440x900.png)<br>Wrapped: month by month | ![Wrapped summary](docs/screenshots/readme/17-wrapped-summary-1440x900.png)<br>Wrapped: summary |
| ![Settings](docs/screenshots/readme/18-settings-privacy-1440x900.png)<br>Settings: data and privacy | |

<details>
<summary>Mobile (390x844)</summary>

| | | |
| --- | --- | --- |
| ![Mobile console](docs/screenshots/readme/19-mobile-console-390x844.png) | ![Mobile inspect](docs/screenshots/readme/20-mobile-inspect-390x844.png) | ![Mobile ledger](docs/screenshots/readme/21-mobile-ledger-390x844.png) |
| Console | Inspect | Ledger |
| ![Mobile atlas](docs/screenshots/readme/22-mobile-atlas-390x844.png) | ![Mobile wrapped](docs/screenshots/readme/23-mobile-wrapped-390x844.png) | ![Mobile settings](docs/screenshots/readme/24-mobile-settings-390x844.png) |
| Atlas | Wrapped | Settings |

</details>

## How it works

```mermaid
flowchart LR
  A[Transactions: form, CSV, demo] --> B[Finance engine: parse, categorize, dedupe]
  B --> C[Analysis: summarize, health, pace]
  C --> D[Mutation engine: detectMutations]
  D --> E[Creature: stageFor, syncPet]
  E --> F[Interactive app: React and canvas]
  C --> G[Parallel Universe, Atlas, Wrapped]
```

The finance engine (`src/finance`) produces one `AnalysisContext`. The mutation engine reads it and nothing else, so the same ledger always gives the same mutations. The creature's stage comes from budget utilization and pace, never from the calendar. Parallel Universe, the Atlas and Wrapped all call back into the same finance functions rather than re-implementing them: Parallel Universe runs `summarize` on a copy of the ledger, the Atlas reuses the refund and transfer rules and is tested so that mapped plus unmapped spend equals `summarize`'s net spend, and Wrapped is built from `summarize` and the Atlas aggregate.

Source-referenced detail, with diagrams: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

<details>
<summary>Technology stack</summary>

| Area | Choice |
| --- | --- |
| Language and UI | TypeScript, React 19 |
| Build | Vite, `tsc --noEmit` |
| Creature | Canvas 2D sprite painter (`src/render`) |
| Atlas | globe.gl and three.js (lazy chunk), canvas 2D Lite fallback, Natural Earth data |
| CSV | Papa Parse |
| Hand gesture (optional) | MediaPipe Tasks Vision |
| Tests | Vitest, React Testing Library, fast-check, Playwright for browser checks |
| Hosting | Static site on Vercel, security headers in `vercel.json` |

Versions are in [package.json](package.json).
</details>

## Built with Kiro

Debt Goblin was developed with Kiro. This section lists what the repository can show. It does not claim more.

- **Autonomous development.** 112 of the 118 commits in this repository's history are authored by `Kiro Agent` (`git log --format='%an' | sort | uniq -c` on 2026-12-04 at commit `de8f572` of the `docs/final-presentation` branch; the counts change as commits are added). The other 6 are the owner's initial commit and 5 pull request merge commits. The author field shows who made the commits. It does not show how much a human steered them. Review documents from the development process are not tracked in this repository.
- **Spec-driven development.** [.kiro/specs/](.kiro/specs/) has 10 specs, each with `requirements.md`, `design.md` and `tasks.md`, plus a shared [CHECKLIST.md](.kiro/specs/CHECKLIST.md): [financial-ingestion-audit](.kiro/specs/financial-ingestion-audit/), [living-pet-simulation](.kiro/specs/living-pet-simulation/), [procedural-mutation](.kiro/specs/procedural-mutation/), [personality-horror-events](.kiro/specs/personality-horror-events/), [financial-exorcism](.kiro/specs/financial-exorcism/), [parallel-universe](.kiro/specs/parallel-universe/), [retro-console-renderer](.kiro/specs/retro-console-renderer/), [gameplay-horror-expansion](.kiro/specs/gameplay-horror-expansion/), [haunted-tamagotchi-ui](.kiro/specs/haunted-tamagotchi-ui/) and [haunted-atlas](.kiro/specs/haunted-atlas/).
- **Steering files.** [.kiro/steering/](.kiro/steering/) has 8 files: [financial-integrity](.kiro/steering/financial-integrity.md), [accessibility-privacy](.kiro/steering/accessibility-privacy.md), [testing-standards](.kiro/steering/testing-standards.md), [design-system](.kiro/steering/design-system.md), [game-design-creative-direction](.kiro/steering/game-design-creative-direction.md), [tech-architecture](.kiro/steering/tech-architecture.md), [product-vision](.kiro/steering/product-vision.md) and [project-structure](.kiro/steering/project-structure.md). For example, the financial-integrity file states that money is integer cents, refunds net against the original purchase's category, and transfers are excluded. The repository does not record how Kiro loaded them in each session.
- **Agent hooks (configured, no execution evidence).** [.kiro/hooks/](.kiro/hooks/) holds four hooks: [ledger-guardian](.kiro/hooks/ledger-guardian.kiro.hook) (on edits to `src/finance`, run the finance tests and confirm integer cents), [monster-inspector](.kiro/hooks/monster-inspector.kiro.hook) (on edits to `src/pet` or `src/mutation`, check determinism and that the pet cannot die), [secret-exorcist](.kiro/hooks/secret-exorcist.kiro.hook) (on edits to source and docs, scan for secrets or real financial data) and [grimoire-keeper](.kiro/hooks/grimoire-keeper.kiro.hook) (on edits to `src`, keep docs and specs in sync). This repository contains no log or other record showing that any hook ran, so none is claimed to have run.
- **Property-based testing.** fast-check is a dev dependency. A search for `fc.assert` finds 26 calls across 10 test files (`grep -rho "fc\.assert" src | wc -l`). They cover invariants such as: totals do not depend on input order, refunds never increase net spend and importing the same data twice is idempotent (`src/finance/finance.test.ts`); well-formed amounts round trip, malformed ones never become amounts, and refund matching does not depend on input order (`src/finance/integrity.test.ts`); Parallel Universe never modifies its input and never raises spend (`src/parallel/parallel.test.ts`); Atlas mapped plus unmapped equals `summarize` net spend, with each transaction in one bucket (`src/atlas/aggregate.test.ts`); the Wrapped monthly sum minus the annual net equals the refund (`src/atlas/wrappedRefund.test.ts`). Mutation determinism has its own tests in `src/mutation/mutation.test.ts`.
- **Regression tests and release verification.** `npm run verify:release` ([scripts/verify-release.mjs](scripts/verify-release.mjs)) drives headless Chromium against the build. See [docs/RELEASE_VERIFICATION.md](docs/RELEASE_VERIFICATION.md).

<details>
<summary>Engineering challenges, with commits and tests</summary>

| Challenge | What changed | Evidence |
| --- | --- | --- |
| Financial calculation consistency | CSV amounts are parsed strictly in integer cents, with debit and credit direction and time-aware refund matching. Parallel savings are net of refunds. | Commit `31912a3`; `src/finance/csv.test.ts`, `finance.test.ts`, `integrity.test.ts`, `src/parallel/parallel.test.ts` |
| Refund handling | Refund target selection was made independent of input order after a flaky property test. A refund nets against the category of its matched purchase. | Commit `d404743` (its message cites the flaky property test); `src/finance/analysis.ts` (`refundCategory`), `finance.test.ts` |
| Cross-tab storage safety | Storage keys are scoped by generation so a stale tab cannot overwrite newer data. Delete All runs under a Web Lock. Saves merge three ways by transaction id. | Commits `0db4e81`, `22cefbc`, `1d0066e`, `ac798dc`, `458990c`; `src/storage/storage.test.ts`. The commit messages do not say who found each issue. |
| Deterministic mutation logic | Mutations are detected from the context alone, in registry order, with essential categories never roasted. | `src/mutation/mutation.test.ts` (determinism and order-independence tests) |
| Reconciliation across the Atlas | The Atlas allocates refunds so every bucket is at least zero and the totals still reconcile to `summarize`. | Commit `12e8aec` (message: fast-check proof that mapped plus unmapped reconciles); `src/atlas/aggregate.test.ts` |
| Wrapped refunds | Monthly bars count a refund in the month it is received. A note and regression test document that the bars can sum to more than the annual net. | Commits `93843c3`, `8e9427b`; `src/atlas/wrappedRefund.test.ts` |

Where a row cites a commit message, the claim rests on that message plus the named test or file, not on a separate review record.
</details>

## Kiro Crew Edition

The same core product is also available as a Kiro Crew app: [Harshith0505/debt-goblin-crew](https://github.com/Harshith0505/debt-goblin-crew).

**Disclosure.** The Crew Edition extends this repository's code, which was created during the same Kiroween 2026 submission period. The Crew repository states it was derived from this repository at commit `3ca0730` (the merge of pull request 5), and that everything outside its `src/crew/` folder is reused from here apart from two optional props, the extra tabs in `App.tsx` and its Crew scripts. It was released as a separate repository.

| | Original website (this repository) | Kiro Crew Edition |
| --- | --- | --- |
| What it is | Static web app: financial virtual pet, finance engine, mutations, Parallel Universe, Haunted Atlas, Goblin Wrapped, Grimoire, ritual | The same app packaged as a Kiro Crew app, plus two Crew-only tabs |
| Install | Open the live URL or run locally | `kirocrew app install` (needs Kiro Crew 0.14.1 or newer) |
| Conversation | None | **Goblin Confessional** ("Talk to Goblin"): a consent-gated chat with an app agent that has no tools, in an iMessage-style layout, with five personalities that change how the goblin talks |
| Haunting Report | A shareable PNG card in the Grimoire (`HauntingCard`) with aggregate numbers and mutation names only | A dedicated **Haunting Report** tab, written in the creature's voice, generated on the device, with Markdown copy and download |
| Agent skill | None | A native agent and finance skill (`agents/debt-goblin.json`, `skills/debt-goblin-finance/SKILL.md`) |

Host limitations stated by the Crew repository (its `README.md` and `docs/PARITY-AUDIT.md`), so parity is not claimed to be perfect:

- Camera hand tracking cannot start inside Crew. The ritual falls back to the hold button.
- The host forces reduced-motion animation durations, and pinch zoom is off on touch devices.
- The Crew Edition adds two tabs, and eight tabs wrap onto their own row at a 1280px pane.
- The final pass of its chat and report UI is described there as not verified in a real Crew host. Earlier installs and agent replies on Kiro Crew 0.14.1 are user-reported.

The Crew repository reports its own historical results: on its `main` branch, 564 unit and property tests, 261 release checks and 42 browser checks, all in a simulated host rather than native Crew (see its `docs/TEST-RESULTS.md`). Its open documentation pull requests report 582 tests and 185 chat-layout checks. These are that repository's numbers and were not rerun for this README.

## Privacy and financial integrity

- Transactions, budgets, locations, creature state and imported CSV text stay in your browser's `localStorage`. There is no backend, account or analytics code.
- Optional and after consent: browser speech recognition (your browser vendor's service may process audio) and the MediaPipe hand model, downloaded from `storage.googleapis.com` with no ledger data in the request. The MediaPipe WASM runtime is served from this app. No audio or video is recorded or stored.
- The Atlas draws a bundled map and looks places up locally. No merchant, location or money data goes to a map or geocoding service.
- Export and Delete all data are in Settings. The JSON export is your full ledger, for you and not for sharing.
- Money is integer cents. Refunds are matched to purchases by time and netted per category. Transfers are excluded. Essential categories are never roasted. Parallel Universe and the ritual never change real transactions.
- Production serves the headers configured in [vercel.json](vercel.json): Content-Security-Policy, HSTS, permissions, referrer, MIME and framing headers. Deployment notes: [deploy/README.md](deploy/README.md). An independent audit by Codex (December 3, 2026) found the 14 built assets of `main` at `3ca0730` identical to production by SHA-256. This freeze PR is not deployed by itself: production keeps serving that build until the owner redeploys.

## Run locally

Use Node 22 and npm. Node 22 is the version the tests and release checks were run on. Other Node versions were not verified, and on Node 26 one unit test that assumes Node has no Web Locks fails (a known test assumption, not an app bug). The browser scripts (`verify:release`, `smoke`) need a Chromium that Playwright can launch: run `npx playwright install chromium` once after `npm ci`.

The module `src/atlas/Wrapped.tsx` and the calculation module `src/atlas/wrappedCalculations.ts` have different names on purpose. An earlier layout (`wrapped.ts` next to `Wrapped.tsx`) collided on case-insensitive file systems such as the macOS default, and failed typecheck there with TS1149. This pass renamed the calculation module and added a test that fails if two tracked files differ only by case. A checkout on a case-insensitive macOS volume has not been run in this pass, and Codex or the owner must verify it independently.

```bash
git clone https://github.com/Harshith0505/kiroween.git
cd kiroween
npm ci
npm run dev
```

Other commands:

```bash
npm run build          # typecheck and production build into dist/
npm test -- --run      # Vitest and fast-check
npm run verify:release # Playwright Chromium checklist against dist/ (run build first)
npm run smoke          # Playwright smoke test
```

`npm run smoke` writes PNG files to the top level of `docs/screenshots/` (untracked). Discard them afterwards with `git clean -f docs/screenshots`. The curated README screenshots live in `docs/screenshots/readme/`. `RELEASE_SHOTS_DIR=docs/screenshots npm run verify:release` also writes there, so do not set it unless you mean to.

## Testing and verification

Results are labelled by who produced them and when. Full detail: [docs/RELEASE_VERIFICATION.md](docs/RELEASE_VERIFICATION.md).

| Category | Result | Source |
| --- | --- | --- |
| **Automated, run in this freeze (2026-12-04)** | Node 22.23.4, Linux. `npm ci`, `npm run typecheck`, `npm run build` and `npm run smoke` passed. `npm test -- --run`: 54 files, 474 tests passed. `npm run verify:release`: 240 PASS, 8 FAIL, 0 SKIP, exit 1. The 8 failures (Possession Lunge triggers and the skip-link focus check) also fail on an unmodified build of `main` at `3ca0730` in the same sandbox, and the independent audit passed them, so they are treated as specific to this sandbox. They still need independent confirmation. | This freeze |
| **Independent audit, historical (2026-12-03)** | An independent audit by Codex of `main` at `3ca0730`, Node 22.23.5 on case-sensitive APFS: typecheck, build and smoke passed, 471 tests in 52 files passed, `verify:release` 242 PASS and 2 FAIL (both fixed in this freeze). All 14 built assets matched production by SHA-256. Not rerun here. | [Release verification](docs/RELEASE_VERIFICATION.md) |
| **Simulated** | Chromium's fake camera and a detector that throws (shows consent, cleanup and fallback, not hand recognition). Mocked `speechSynthesis` and missing `SpeechRecognition`. A synthetic drag-and-drop for CSV. WebGL on Chromium's software renderer. | `scripts/verify-release.mjs` |
| **Owner-reported, physical hardware** | Real microphone speech recognition, real camera palm recognition and a completed exorcism on the owner's own device. Reported by the owner, not reproducible from this repository. | Owner statement |
| **Untested** | A default case-insensitive macOS checkout after the rename. Audible text-to-speech and sound quality. Safari, Firefox, WebKit and real phones (390x844 runs are an emulated viewport). Real GPUs for the globe. Real OS file-manager drag and drop. Node 26 (one unit test assumes Node has no Web Locks; left unfixed). | |

Fast-check property tests are part of the Vitest run (26 `fc.assert` calls in 10 files).

## Known limitations

- Status analysis uses the calendar month of the newest transaction. There is no general period picker.
- There is no step-by-step audit trail per total.
- The Atlas gazetteer has about 1250 cities, so small towns map to their country or stay unmapped. Re-importing a CSV does not add locations to existing rows. The globe chunk is about 2 MB and loads only when the Atlas opens with WebGL.
- Delete All needs a browser with Web Locks. `localStorage` has no compare-and-set, so cross-tab safety rests on generation-scoped keys and locks.
- The Wrapped monthly bars count refunds in the month received, so they can add up to more than the year's net. The chart says so.
- The screenshots show 1440x900 and 390x844. No tablet size is captured.

## License and acknowledgments

[MIT](LICENSE). Third-party notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Full license texts for production dependencies are in [public/licenses/THIRD-PARTY-LICENSES.txt](public/licenses/THIRD-PARTY-LICENSES.txt).

- Map data: [Natural Earth](https://www.naturalearthdata.com/) (public domain), through the `world-atlas` and `topojson-client` packages (ISC).
- Globe: [globe.gl](https://globe.gl) and [three.js](https://threejs.org) (MIT).
- Font: Silkscreen, via `@fontsource/silkscreen` (SIL Open Font License 1.1).
- Hand tracking: Google MediaPipe Tasks Vision (Apache-2.0). The model is downloaded at runtime and is not stored in this repository.
- Debt Goblin is not affiliated with Bandai or any owner of the Tamagotchi trademarks.

More documentation: [feature guide](docs/GUIDE.md), [architecture](docs/ARCHITECTURE.md), [release verification](docs/RELEASE_VERIFICATION.md), [optional AWS add-ons](docs/aws-optional.md).
