# Debt Goblin

A haunted retro handheld virtual pet. Its look, personality and mutations come from your real financial transactions. Everything runs locally in your browser. No backend, no accounts, no uploads.

Not financial advice. The demo data is fictional.

## Install

```bash
npm install
npm run dev        # start the dev server
npm run typecheck  # tsc --noEmit
npm test -- --run  # vitest + fast-check
npm run build      # production build into dist/
```

Requires Node 20 or newer.

## Playing

1. The Summoning Ritual asks for a name and personality, a vessel (egg), your data (CSV, the fictional demo, or manual entries), and budgets.
2. Watch the egg hatch. The creature lives on the console screen: it blinks, breathes, walks, sleeps, follows your cursor and talks.
3. Console buttons: **Interact** (feed, comfort, poke, tease, talk), **Inspect** (mutation evidence), **Grimoire** (mutations, evidence, transactions, evolution, rituals, pacts, artifacts, dialogue), **Ritual** (exorcism), **Sleep/Wake**, **Sound**.
4. Click a horn, eye, claw, wing or tentacle on the creature to inspect the mutation (for example SUBSCRIPTION PARASITE).
5. Tabs under the console: Status, Add expense, Ledger (recategorize, essential flags), Parallel Universe, Settings.
6. If the creature is possessed, a dismissible banner offers an incident report and an exorcism. Settings and financial details stay reachable.

Exorcism: type an incantation or use the microphone (browser Web Speech, after a consent checkbox). The palm gesture is optional: use the hold button (mouse, touch, Space or Enter), skip it, or opt in to the camera, which lazily loads MediaPipe Hands. No audio or video is recorded or stored.

Settings include mute, reduced motion, horror intensity (0 turns scares and events off), export, reset creature and delete all data. Nothing flashes faster than once per second.

## Privacy

Transactions stay in your browser's localStorage. Settings can export your data and fully delete or reset it. Browser speech recognition may send audio to your browser vendor's speech service. The optional camera gesture serves the MediaPipe WASM runtime from this app (copied from node_modules by `scripts/copy-mediapipe.mjs`) and downloads only the hand model from a public host on first use, after consent. Without it, the ritual falls back to a hold button.

## Using with Kiro

Project guidance lives in `.kiro/` and is tracked in git:

- `.kiro/steering/` holds product, architecture, financial integrity, game design, accessibility and testing rules.
- `.kiro/specs/` holds requirements, design and tasks for seven areas, plus `CHECKLIST.md` (the single canonical checklist).
- `.kiro/hooks/` holds agent hooks: ledger-guardian, monster-inspector, secret-exorcist, grimoire-keeper.

Example prompts:

- "Implement the next unchecked task in `.kiro/specs/procedural-mutation/tasks.md`."
- "Add a new mutation to the registry and a property test that it is deterministic."
- "Edit a file in `src/finance` and let ledger-guardian run the finance tests."

## License

MIT
