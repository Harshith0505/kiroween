# Haunted Tamagotchi UI: design

## Tokens and components
See `.kiro/steering/design-system.md`. Component inventory:
- Shell (`App.tsx`): top bar (logo, `nav.tabs`), layout grid (notice dock, console, panel), footer, lunge overlay.
- `Notices.tsx`: `NoticeDock` (bar with one toast slot, bell with unread count, tray of pinned notices with Dismiss all) and `NoticeSlip`.
- Device: `.console` > `.console-top` (brand, personality, LED eye) > `.bezel` (model mark) > `.screen` (PetCanvas with the nest room, HUD, scanlines, sparkles) + `.bubble` > `.buttons` (six in a row on desktop). The possession plate is its own grid cell (`plate`) beside the device on desktop and under it on narrow screens.
- `Vitals.tsx`: helpers only (`STAGE_LABEL`, `moodWord`, `topCause`). The vitals strip under the device was removed in refinement pass A because it repeated the Status hero.
- `Receipts.tsx`: `ReceiptSlip`, `slipKind`, `evidenceIndex`, `overLimitIds`. Presentation only.
- `Icons.tsx`: pixel icons. `PossessionLunge.tsx`, `lunge.ts`: the lunge. Settings: `SettingsView` with `Group` and `Toggle` helpers.
- Renderer hooks (`painter.ts`): optional `talking` (mouth flap) and `charge` (glowing eyes). `PetCanvas.tsx`: `speaking`, `paused`, `reactKey` (hop).

## Phase 2 screens
- Onboarding (`Onboarding.tsx`): the five steps and their titles are unchanged (tests depend on "SUMMONING RITUAL n/5"). Added a progress rail
  (`ol.ob-rail`, `aria-current=step`), a fill meter, an intro per step, focus moved to the step heading on change, directional slide
  transitions. Step 1 holds the concept intro, the quick demo card, name validation and personality cards (flavour line plus a real
  POKE line from `lines.ts`). Step 3 holds the importer, manual add and an accurate privacy card. Step 5 shows a summary, the
  hatching circle, then the creature as `derive` + `stageFor` say it will be (display only; the real sync still runs on finish).
- Status (`StatusView`): hero with spend, remaining or over (budget minus spend), a budget-used progressbar (utilization), alerts from
  `health.overBudgetCategories` and pace, a pace card with plain wording, the vitals bars, the unchanged `dl.facts`, category rows from
  `summary.byCategory` (discretionary first, limits and over tags), five recent transactions with a Ledger link, mutation chips.
- Importer (`DataImporter`): the drop zone reads the dropped `File` with `file.text()` and calls the same `run()` as the file input
  (`importCsv` then `mergeImport`). Non-CSV files are refused before reading. Pasted text gets a live preview from `importCsv`
  before anything is merged. Mapping shows a hint and the first-row value per field (read with papaparse `preview: 1`, display only).
  After import: a tally (new, duplicates skipped, rows with problems), the first parsed rows, the row errors and a success burst.
- Parallel: REAL and HYPOTHETICAL figures (portal frame re-keyed by hypothetical stage so it re-animates), divergence chips, savings
  tiles in `dl.hypo-box`, levers styled as yellow-filling tracks with 24 px knobs.
- Grimoire: a book with bookmark tabs (roving tabindex, arrow keys, Home and End, `aria-controls`), entries for the whole
  `MUTATION_REGISTRY` (discovered or undiscovered with its rule), journal pages, an evolution timeline, relic grids for artifacts and
  badges, empty states with real actions. The share card canvas uses the token palette and the pixel font, same text content.
- Inspect: the `MutationCard` header shows a still `PetCanvas` with `highlight` on the mutation's layers, severity pips and the
  body-part tag; the rest of the card contract is unchanged. The count says "showing 8 of N" when more rows exist.
- Interact: icon care tiles with described hints; the mini-game gains a decorative shredder whose bin fills with the count.
- Ritual: `RitualSteps` (seven list items), a candlelit `.altar` per phase, consent boxes for microphone and camera (same texts,
  one checkbox in the gesture step), a banishing sigil whose name fades with the existing progress value, a pact seal.
- Errors: ErrorBoundary card with ordered next steps; recovery and deleted-elsewhere notices restyled; the save-failed alert offers
  Export now (the existing export handler).

## Lunge state machine
```
idle --signal--> gate: horror 0 -> idle
                       cooldown (<90 s since last, module memory) -> idle
                       reduced motion or calm effects -> still card
                       else -> full sequence
full: darken 0-12% | eyes glow (charge) | glitch 34-43% | grow toward centre 45-60% | lunge scale 2.6 at 70% | line 56-92% | return to console 88-100%
both -> closed after 2.8 s (full) or 2.4 s (still), or on Escape, click, button. Focus returns to the previous element.
```
Signals: stage effect in App (baseline = first stage after boot or hatch), `addTx` (already possessed), `runEvents` (fake-system-error, escape-attempt).
Sound: `playSfx('glitch')` then `'bad'` at the lunge, both silent when muted or sound effects are off.

## Voice
`src/interaction/speech.ts`: `listVoices`, `onVoicesChanged`, `pickVoice`, `chunkLine`, `voiceParams` (PERSONALITIES rate/pitch times a small per-personality style, plus a pause), `speak(text, personality, { voiceURI })`, `stopSpeaking`, `onSpeakingChange`. A token cancels queued chunks. `VoiceProvider.speak` gained an optional options argument.

## Persistence
`Settings` gained optional fields. Storage validation (`pickValid`) passes unknown keys through, so no change in `src/storage`. `normalizeSettings` in `src/ui/state.ts` drops malformed values. Readers use defaults for missing fields, so older saves round-trip unchanged. Personality changes write the existing `pet.personality` field.

## Boundaries
No changes to finance, storage, mutation, parallel, ritual, events, grimoire or pet logic.

## Refinement pass A (declutter, notices, receipts)
- Status (`StatusView`): status head; hero (stage and mood line, spent, of budget, remaining or over, budget-used bar); goblin
  diagnosis case note (`topCause` title, `evidence.summary`, over-limit and pace scraps, Exhibit A = newest transaction in the top
  mutation's `evidence.txIds`, actions Inspect the evidence and Add expense); four recent receipts; `details.status-more` with pace,
  Financial health and Corruption bars, `dl.facts`, categories and mutation chips.
- Ledger: `ol.ledger-slips` of receipt slips with the category select (`Category for {desc}`) and Remove (`Delete {desc}`).
- Mutation card: `table.tx.evidence-tx` styled as stapled receipt tape, stacked rows under 460 px (container query).
