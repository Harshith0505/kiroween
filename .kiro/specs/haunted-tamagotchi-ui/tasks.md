# Haunted Tamagotchi UI: tasks

## Phase 1
- [x] Design tokens, primitives and split stylesheet (styles.css, console.css, screens.css)
- [x] Self-hosted pixel display font (@fontsource/silkscreen)
- [x] Pixel icon set
- [x] Console device, vitals strip, personality bubbles, speaking indicator, mouth flap, poke hop, celebration
- [x] Hit-testing test at CSS-scaled canvas sizes
- [x] Section nav with icons, tooltips, active indicator, back control, mobile grid
- [x] Possession Lunge component, gating, cooldown, tests
- [x] Possession panel and EscapeFx restyled
- [x] Goblin Voice 2.0 (voice list, pick, chunking, pauses, cancellation, speaking state) with tests
- [x] Separate sound effects switch
- [x] Settings grouped with helper text, save feedback, voice picker, test voice, personality, visual effects, larger text, chatter, danger zone, modal confirm
- [x] Optional settings fields with old-save test
- [x] Steering doc design-system.md

## Phase 2
- [x] Onboarding (Summoning Ritual) redesign with progress indicator and all steps
- [x] Status dashboard redesign
- [x] Add expense redesign
- [x] Ledger and CSV import (drag and drop, mapping, preview, errors, duplicates, success)
- [x] Parallel Universe as an alternate timeline
- [x] Grimoire as a cursed encyclopedia
- [x] Inspect / mutation card, Interact and mini-game
- [x] Ritual / exorcism screens
- [x] Share card
- [x] Error, recovery and empty states
- [x] Responsive and accessibility pass (1440x900, 1280x800, 390x844: no overflow, 24 px targets, focus, labels, AA text contrast)
- [x] Tests for drag-and-drop import, non-CSV refusal, pre-import preview, dashboard derivations, ledger empty state
- [x] Regenerate docs/screenshots and update README screenshots

## Polish pass (fun and creepy)
- [x] Haunted arcade backdrop reacting to stage and horror, static under reduced motion and Calm
- [x] Tombstone section tabs and stitched Grimoire bookmarks
- [x] Device character (stickers, bite, scratches, charm, LED eye, slime drips), dripping logo, peeking goblins, button gulp
- [x] Moon and cabinet Easter eggs (sfx and a bubble line only)
- [x] Tests for backdrop gating and Easter eggs; regenerate docs/screenshots

## Refinement pass A (declutter, notices, receipts)
- [x] Console: remove the vitals strip under the device, one row of console buttons on desktop, shorter possession plate
- [x] Status: one hero, goblin diagnosis case note with Exhibit A, four receipts, everything else in one Details disclosure
- [x] Notice dock: fixed-height bar with one toast slot, bell with unread count, tray with Dismiss all; persistent alerts in the dock cell
- [x] Receipt slips with EVIDENCE stamps, over-limit notes and refund, money-in and transfer kinds; Ledger as slips; receipt-tape mutation table
- [x] Shorter copy on Interact, Inspect, Settings, Parallel Universe and the ritual
- [x] Tests for the dock, evidence marking, slip kinds and the diagnosis; verify-release opens the tray and the Details disclosure
- [x] Regenerate docs/screenshots

## Refinement pass B (creature, habitat, device, backdrop)
- [x] Creature motion layer (`creatureMotion.ts`, seeded, pure): weighted idle behaviours by mood, energy, stage and sleep; pointer lean, poke recoil, care hop, mood reactions, smooth speaking mouth; still under reduced motion, no locomotion when Calm or asleep
- [x] PetCanvas: one 30 fps rAF loop paused when hidden, squash and stretch around the feet, whole-cell lean bands, floor shadow, stage crossfade, floating receipts and coins; clicks hit the drawn pose
- [x] Nest habitat inside the screen (`room.ts`) with cached set dressing and layered light; props react to mutations, corruption, possession and health
- [x] Device as a collectible toy; possession plate in its own grid cell so the canvas and all six buttons fit the desktop first viewport (verify-release asserts the button row)
- [x] Backdrop as one cursed toy shop scene framing the device; old scattered clutter removed; static under reduced motion and Calm
- [x] Tests for motion, hit testing after motion and backdrop composition and gating; regenerate docs/screenshots
