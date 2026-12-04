# Spec progress checklist
Tick items as they are completed.

## financial-ingestion-audit
- [x] Money parsing and CSV import
- [x] Categorizer and editable config
- [x] Dedupe and merge
- [x] Refunds, transfers, budgets, pace, health
- [ ] Audit trail UI (not implemented: no per-total calculation trail or full transaction audit interface; the Ledger tab and Status totals are the only partial coverage)

## living-pet-simulation
- [x] State machine
- [x] Timestamp catch-up
- [x] Care actions
- [x] Property test: never dead

## procedural-mutation
- [x] Registry and types
- [x] Criteria for coffee, delivery, subscriptions, shopping, late night
- [x] Evidence builder
- [x] Determinism property tests

## personality-horror-events
- [x] Template engine
- [x] Personality effects from mutations
- [x] Event triggers and cooldowns
- [x] Skip and reduced-motion handling

## financial-exorcism
- [x] Action definitions
- [x] Progress tracking
- [x] Ritual UI
- [x] Tests

## parallel-universe
- [x] Scenario transforms
- [x] Side by side view
- [x] Tests: scenario never mutates input

## retro-console-renderer
- [x] Sprite data and palette
- [x] Layer compositor
- [x] Canvas painter and LCD effect
- [x] Console shell and accessibility

## app-integration (FEAT-003)
- [x] Summoning Ritual onboarding (name, vessel, CSV with manual mapping, demo, manual entry, budgets, hatch)
- [x] Console buttons: Interact, Inspect, Grimoire, Ritual, Sleep, Sound
- [x] Click body parts to inspect mutations
- [x] Possession sequence (cracked screen, escape effect, incident report, dismissible)
- [x] Exorcism with typed or voice incantation and optional palm gesture (button and keyboard fallback)
- [x] Parallel Universe with real-time sliders, labeled hypothetical
- [x] Settings: mute, reduced motion, horror intensity, export, reset, delete, privacy, not financial advice
- [x] Delete All is coordinated across tabs with Web Locks (idempotent for concurrent requests, a confirmed click from a stale tab deletes newer data too, clear error without Web Locks, unbounded old-generation sweep) and states its global scope before confirming
- [x] Persistence and offline catch-up on load
- [x] Testing Library flows: summon from demo, add expense, reload restores
- [ ] Manual check of speech recognition and webcam palm on physical hardware (only simulated browser runs exist, see docs/RELEASE_VERIFICATION.md)

## gameplay-horror-expansion (FEAT-002)
- [x] Mutations: Impulse Imp, Weekend Wraith, Gaming Gremlin, Restaurant Revenant
- [x] Events: Ledger Seance, Budget Ghost Knock, Mirror Self
- [x] Streaks and Badges of the Grimoire, storage schema v2 with migration test
- [x] Corporate Lich personality
- [x] Feed the Goblin mini-game (keyboard accessible, reduced-motion button alternative)
- [x] Day/night room, idle animation variants, screen shake and CRT glitch (reduced-motion gated)
- [x] Haunting Report PNG card (aggregate percentages only)
- [x] Visual look at the new visuals in automated Chromium screenshots (see docs/RELEASE_VERIFICATION.md; the curated set is now in docs/screenshots/readme/). Not a human review on physical devices

## submission-readiness (FEAT-003)
- [x] Amplify config, CloudFormation template, deploy README, VITE_BASE support
- [x] VoiceProvider adapter with network-free default test
- [x] README sections and optional AWS docs

## release-verification
- [x] Playwright Chromium run of the release checklist (scripts/verify-release.mjs), results in docs/RELEASE_VERIFICATION.md
- [x] Monthly budget clearing restores the $400 default (regression test in src/ui/forms.test.tsx)
- [ ] Physical camera, microphone and audible playback checks (never run, all simulated)
- [ ] Post-publication logged-out smoke test of the public production revision (the site is live on Vercel and only a header check on 2026-12-04 was run; no logged-out browser smoke test is recorded)

## haunted-tamagotchi-ui
- [x] Phase 1: design system, console, navigation, Possession Lunge, Goblin Voice 2.0, Settings (see .kiro/specs/haunted-tamagotchi-ui/tasks.md)
- [x] Phase 2: onboarding, dashboard, add expense, ledger and import (drag and drop, preview), parallel, grimoire, inspect, interact, ritual, share card, error and empty states (see .kiro/specs/haunted-tamagotchi-ui/tasks.md)
- [x] Phase 2 screenshots regenerated at the time (verify:release and smoke; the old top-level files were replaced by docs/screenshots/readme/ on 2026-12-04, automated Chromium only, not a human device review)
- [ ] Audible check of voice selection and sound effects on real speakers (never run, the sandbox has no audio output)

## Known gaps (documented, not implemented)
- No general period picker. Analysis uses the calendar month of the newest transaction.
- No full transaction audit-trail interface (see financial-ingestion-audit above).

## Hooks
The four hooks in `.kiro/hooks/` are configured and tracked. No execution log from Kiro running them is stored in this repository, so this checklist does not claim they have fired.

## Next steps
- Manual check of speech recognition and webcam palm on physical hardware.
- Bundle the hand model locally to remove the last third-party download.
- More mutations and personalities, and localized dialogue.
- Optional Polly and Bedrock adapters in a fork, following docs/aws-optional.md.

## haunted-atlas
- [x] Optional `location` text on transactions, storage strip rule, CSV location/city/country mapping, demo locations
- [x] Bundled Natural Earth gazetteer and offline lookup (ambiguous or contradictory text stays unmapped)
- [x] Aggregation with the mapped + unmapped = total invariant (fast-check)
- [x] Location field on the claim form and Set/Edit location on Ledger slips
- [x] Haunted Atlas tab: globe.gl globe, Lite map fallback, place list, keyboard, receipts, reveal, fog and critters with gating
- [x] Goblin Wrapped year in review
- [x] verify:release Atlas scenarios (deployed CSP, zero other-origin requests, fallback, reopen without leaks, four viewports)
- [ ] WebGL globe checked on real GPUs and phones (only software-rendered headless Chromium)
- [ ] Refunds netted at their matched purchase's location (the finance matching exposes only the category)

## Independent freeze verification · December 3, 2026

- [x] Exact `main` revision tested independently by Codex under Node 22 on case-sensitive APFS; results in [release verification](../../docs/RELEASE_VERIFICATION.md).
- [x] The logged-out public build matches the audited main JS/CSS (independent audit).
- [ ] Independent physical media and device checks.

## Final freeze · December 4, 2026

- [x] Renamed `src/atlas/wrapped.ts` to `src/atlas/wrappedCalculations.ts` (and its test), with a test that fails on case-insensitive filename collisions.
- [x] Atlas "Hide the reveal" stays at least 28x28 during the reveal animation (reproduced, fixed, checked in `verify:release` and `src/atlas/revealCss.test.ts`).
- [x] Wrapped Previous, Play and Next fully visible on all seven cards at 1440x900 (reproduced, fixed, checked in `verify:release`).
- [x] Console button row at 1280x800 checked: not reproduced, no change.
- [ ] Default macOS case-insensitive checkout rerun by Codex.
- [ ] Independent rerun of the lunge and skip-link `verify:release` checks that fail in the freeze sandbox (they fail on the unmodified base there too).
