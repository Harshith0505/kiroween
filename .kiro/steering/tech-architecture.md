# Tech architecture

- Vite, React, TypeScript (strict). Papa Parse for CSV. Vitest and fast-check for tests. No backend.
- Logic modules are pure and independent of React: finance, pet, mutation, dialogue, render, interaction, events, ritual, parallel, grimoire, storage.
- UI in `src/ui` only wires modules together.
- Randomness is seeded and deterministic. No `Math.random` or `Date.now` inside logic modules; pass time and seed in.
- Storage sits behind the `DataStore` interface so a hosted backend could replace localStorage later.
- Browser-only APIs (speech, camera, WebAudio) live in `src/interaction` behind feature detection with text and button fallbacks.
