# Testing standards

- Vitest for unit tests, fast-check for properties. Run: `npm run typecheck && npm test -- --run && npm run build`.
- Required properties: health bounded 0-100, same transactions give same totals, more discretionary spend never improves health, refunds never increase net spend, duplicate import is idempotent.
- Mutation evaluation and dialogue must be deterministic for a given input and seed.
- Pet simulation never reaches a dead state for any elapsed time.
- Browser APIs are not exercised in tests; test the pure logic and fallbacks.
- Fix failing tests; do not weaken them.
