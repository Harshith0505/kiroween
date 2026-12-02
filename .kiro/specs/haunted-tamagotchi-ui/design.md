# Haunted Tamagotchi UI: design

## Tokens and components
See `.kiro/steering/design-system.md`. Component inventory:
- Shell (`App.tsx`): top bar (logo, `nav.tabs`), notices, possession panel, layout (console + panel), footer, lunge overlay.
- Device: `.console` > `.console-top` (brand, personality, LED) > `.bezel` > `.screen` (PetCanvas, HUD, scanlines, sparkles) + `.bubble` > `Vitals` > `.buttons`.
- `Vitals.tsx`: state, this month, why it feels this way, hint. Derived only from existing values: left = budget minus discretionary, percent = utilization, pace = health.pace.
- `Icons.tsx`: pixel icons. `PossessionLunge.tsx`, `lunge.ts`: the lunge. Settings: `SettingsView` with `Group` and `Toggle` helpers.
- Renderer hooks (`painter.ts`): optional `talking` (mouth flap) and `charge` (glowing eyes). `PetCanvas.tsx`: `speaking`, `paused`, `reactKey` (hop).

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
