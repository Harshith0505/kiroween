# Spec progress checklist
Tick items as they are completed.

## financial-ingestion-audit
- [x] Money parsing and CSV import
- [x] Categorizer and editable config
- [x] Dedupe and merge
- [x] Refunds, transfers, budgets, pace, health
- [x] Audit trail UI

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
- [x] Persistence and offline catch-up on load
- [x] Testing Library flows: summon from demo, add expense, reload restores
- [ ] Manual check of speech recognition and webcam palm in a real browser (not runnable in the sandbox)

## gameplay-horror-expansion (FEAT-002)
- [x] Mutations: Impulse Imp, Weekend Wraith, Gaming Gremlin, Restaurant Revenant
- [x] Events: Ledger Seance, Budget Ghost Knock, Mirror Self
- [x] Streaks and Badges of the Grimoire, storage schema v2 with migration test
- [x] Corporate Lich personality
- [x] Feed the Goblin mini-game (keyboard accessible, reduced-motion button alternative)
- [x] Day/night room, idle animation variants, screen shake and CRT glitch (reduced-motion gated)
- [x] Haunting Report PNG card (aggregate percentages only)
- [ ] Manual look at the new visuals in a real browser

## submission-readiness (FEAT-003)
- [x] Amplify config, CloudFormation template, deploy README, VITE_BASE support
- [x] VoiceProvider adapter with network-free default test
- [x] README sections and optional AWS docs

## Next steps
- Manual check of speech recognition, webcam palm and the new visuals in a real browser.
- Bundle the hand model locally to remove the last third-party download.
- More mutations and personalities, and localized dialogue.
- Optional Polly and Bedrock adapters in a fork, following docs/aws-optional.md.
