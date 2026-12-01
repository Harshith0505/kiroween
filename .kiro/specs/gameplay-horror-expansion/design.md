# Gameplay and horror expansion: design

- Mutations: `src/mutation/registry.ts`, helpers `isWeekend` and `discretionarySpend` in `context.ts`. Sprites and click rects in `src/render/sprites.ts`, draw order in `painter.ts`.
- Events: `src/events/index.ts`. `EventInput.allTxs` is optional and only needed by Ledger Seance and Mirror Self (which reuses `whatIf`, labeled HYPOTHETICAL).
- Grimoire: `src/grimoire/index.ts` (streaks, badges, `normalizeGrimoire`) and `haunting.ts` (share model). `recompute` in `src/ui/state.ts` records the visit and awards badges.
- Storage: `STORAGE_VERSION` is 2. `migrate` adds `grimoire.badges`, `grimoire.visits` and `minigame` to a saved game and keeps everything else untouched.
- Dialogue: `corporate-lich` in `PersonalityId`, `personalities.ts`, `templates.ts` and the care tables in `src/ui/lines.ts`.
- Mini-game: pure scoring in `src/pet/index.ts` (`shredBonus`, `claimShred`), UI in `src/ui/MiniGame.tsx`.
- Visuals: `dayPhase`, `idleVariant`, `idleOffset` in `painter.ts`; `drawRoom` in `PetCanvas.tsx`; shake and glitch CSS in `styles.css`, gated by `.app:not(.reduced)` and horror level classes.
- Share card: `src/ui/HauntingCard.tsx` draws from the report model only.
