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

## Privacy

Transactions stay in your browser's localStorage. The storage module can export your data and fully delete or reset it.

## Using with Kiro

Project guidance lives in `.kiro/` and is tracked in git:

- `.kiro/steering/` holds product, architecture, financial integrity, game design, accessibility and testing rules.
- `.kiro/specs/` holds requirements, design and tasks for seven areas, plus `CHECKLIST.md`.
- `.kiro/hooks/` holds agent hooks: ledger-guardian, monster-inspector, secret-exorcist, grimoire-keeper.

Example prompts:

- "Implement the next unchecked task in `.kiro/specs/procedural-mutation/tasks.md`."
- "Add a new mutation to the registry and a property test that it is deterministic."
- "Edit a file in `src/finance` and let ledger-guardian run the finance tests."

## License

MIT
