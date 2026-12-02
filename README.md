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

Your financial ledger stays in your browser's localStorage and is never sent to a server. Settings can export your data and fully delete or reset it. The app is not free of external requests: browser speech recognition may process your voice with your browser vendor's speech service, and the optional camera gesture serves the MediaPipe WASM runtime from this app (copied from node_modules by `scripts/copy-mediapipe.mjs`) and downloads only the hand model from storage.googleapis.com on first use, after consent (that request carries no ledger data). Camera and microphone need your deliberate permission. Without it, the ritual falls back to a hold button.

## How Kiro built this

- **Steering** (`.kiro/steering/`): financial integrity (integer cents, no advice), accessibility and privacy, testing standards, game design and architecture rules shaped every change.
- **Specs** (`.kiro/specs/`): requirements, design and tasks per area, with `CHECKLIST.md` tracking progress.
- **Hooks** (`.kiro/hooks/`): ledger-guardian runs finance tests on edits, monster-inspector, secret-exorcist and grimoire-keeper guard other areas.
- **Property tests** (fast-check): mutation determinism, parallel scenarios never mutate input, the pet is never dead, refund matching is order independent, storage migration keeps data.

## Demo dataset

`src/finance/demoData.ts` builds three months of fictional transactions. All merchants are invented (Cafe Cobweb, Streamly, Greenleaf Grocers and so on). It is deterministic, with no randomness and no clock. A growing coffee habit, subscriptions, late night orders and delivery spending trigger the mutations. Choose "demo" in the Summoning Ritual to use it.

![Ritual](docs/screenshots/ritual.png)
![Console](docs/screenshots/console.png)
![Grimoire](docs/screenshots/grimoire.png)
![Parallel Universe](docs/screenshots/parallel.png)
![Settings](docs/screenshots/settings.png)

## Privacy model

- Transactions are stored only in browser localStorage. There is no backend, account or upload of your ledger. The only external requests are the optional hand model download and, if you use voice input, your browser's own speech service.
- Export and delete are in Settings.
- Optional camera and microphone features ask for consent. Browser speech recognition may reach your browser vendor. The MediaPipe hand model is the only third-party download, after a consent click.
- Voice output uses the browser by default. See Optional AWS for opt-in alternatives that never receive raw data.

## Deploy

Static site: `npm run build`, then publish `dist/`. Amplify (`amplify.yml`) and an S3 + CloudFront CloudFormation template (`deploy/aws/template.yaml`) are provided. Set `VITE_BASE` for sub-path hosting. Details and the CSP are in [deploy/README.md](deploy/README.md).

## Optional AWS

Amazon Polly voice and Bedrock flavor text are documented in [docs/aws-optional.md](docs/aws-optional.md). They are off by default, need no SDK in this repo, and may only receive generated text or aggregate percentages, never raw financial data.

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
- `.kiro/specs/` holds requirements, design and tasks for seven areas, plus `CHECKLIST.md` (the single canonical checklist).
- `.kiro/hooks/` holds agent hooks: ledger-guardian, monster-inspector, secret-exorcist, grimoire-keeper.

Example prompts:

- "Implement the next unchecked task in `.kiro/specs/procedural-mutation/tasks.md`."
- "Add a new mutation to the registry and a property test that it is deterministic."
- "Edit a file in `src/finance` and let ledger-guardian run the finance tests."

## License

MIT
