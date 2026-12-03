# Design system: haunted Tamagotchi

The app is a haunted virtual pet that lives inside your finances. The creature is the star; the numbers support it.
It must never look like a finance dashboard, a SaaS app or a CRUD form.

## Files
- `src/ui/haunt.css` + `src/ui/Haunt.tsx`: the cursed toy shop backdrop, the device sticker and charm, bezel slime, dripping logo, the logo peeker, button gulp.
- `src/ui/creatureMotion.ts` (pure, seeded behaviour layer), `src/ui/room.ts` (the nest inside the screen) and `src/ui/PetCanvas.tsx` (one rAF loop that draws them).
- `src/ui/styles.css`: tokens and primitives (buttons, chips, inputs, toggles, cards, tables, notices, dialogs, reduced motion).
  Keep the `.btn.tiny` rule on one line that starts with `.btn.tiny` and has `min-height` of at least 24px (`styles.test.ts`).
- `src/ui/console.css`: top bar and section nav, the device, screen, speech bubbles, device buttons, notice dock, panel shell,
  possession panel, escaping parts, the Possession Lunge, calm effects, breakpoints.
- `src/ui/screens.css`: every panel view and shared screen piece: dashboard, add expense, importer, ledger, interact and
  shredder, evidence card, grimoire book, Parallel timelines, ritual altar, Settings groups, onboarding, empty and error states.
- `src/ui/Icons.tsx`: pixel icons from 12x12 maps. Always decorative (`aria-hidden`, no `<title>`), always next to a visible label.

## Tokens (CSS custom properties on `:root`)
- Surfaces: `--c-void`, `--c-charcoal`, `--c-plum`, `--c-midnight`, `--c-panel`, `--c-panel-2`, `--c-panel-3`, `--c-line`, `--c-lcd`.
- Text: `--c-ink`, `--c-ink-dim`, `--c-ink-faint`.
- Accents: `--c-lime` (toxic lime, primary and "good"), `--c-ghost` (pale green), `--c-lavender`, `--c-yellow` (sickly yellow,
  warnings and hypothetical), `--c-crimson` (danger only), `--c-teal` (glitching stage).
- Spacing `--sp-1..7` (4 px base), radii `--r-xs..xl` and `--r-pill`, shadows `--sh-1..3`, glows `--glow-*`,
  layers `--z-dim|content|notice|modal|lunge`, motion `--t-fast|med|slow`, `--ease-out`, `--ease-snap`.

## Type
- `--font-pixel` (self-hosted Silkscreen, OFL, from `@fontsource/silkscreen`, bundled under the CSP's 'self'): logo, panel h3,
  device brand and buttons, settings group titles, tags, the notice tray title, the diagnosis title, the lunge line. Never paragraphs, money or settings text.
- `--font-body` (system sans) for everything else. Money uses `font-variant-numeric: tabular-nums` (`.money`, `.num`, `.facts dd`).
- No CDN fonts. The CSP has no `font-src`.

## Components and contracts
- Device buttons are `button.cbtn` with exact text Interact, Inspect, Grimoire, Ritual, Sleep/Wake, "Sound: on/off". The text must
  stay a direct text node (icon first, then the label), and no `aria-label` on them.
- Section nav is `nav.tabs[aria-label=Sections]` with `button.tab` labelled Status, Add expense, Ledger, Parallel Universe, Settings.
- Do not reuse `.chip`, `.tab`, `.facts`, `.card` or `.notice` for new decoration: tests and `scripts/verify-release.mjs` query them.
- Dialogs: `role=alertdialog` for confirmations (focus to Cancel, Escape closes, focus returns); the lunge is `role=dialog`.
- Personality presentation: `.bubble.voice-{personalityId}` with its own colour, border and label for all five personalities.

## Motion
- Short and intentional: 120 to 480 ms for UI, 2.8 s for the lunge. No constant shake, no flashing faster than once per second.
- Every animation is covered by `.app.reduced` and `@media (prefers-reduced-motion: reduce)`. `.app.fx-calm` removes scanlines,
  CRT flicker, glitch and lunge motion. `.app.horror-0` removes scares.
- View transitions animate opacity only, so fixed-position dialogs inside the panel are never re-anchored by a transform.

## Responsive
- Breakpoints: 960 px (one column), 640 px (mobile nav grid, compact device, three-column console buttons, icon-only bell label).
- No horizontal overflow at 1280x800, 1440x900 and 390x844. Every visible button, tab, input and select is at least 24 px tall.
- The creature comes first: nothing floats over the device. Notices live in the notice dock (`Notices.tsx`, `.dock`), its own grid
  cell: above the panel on desktop, above the device on narrow screens. The dock bar has a fixed height and one toast slot (the
  newest notice, one line, retires to the tray after 9 s). The bell (`.dock-bell`, `aria-expanded`, unread count) opens the tray
  (`role=region` "Haunted notices") with every notice and Dismiss all. Every notice keeps `.notice[role=status] > strong` and a
  `.btn.tiny` Dismiss. Persistent alerts (recovery, deleted-elsewhere, save failed) render at the top of the dock cell, so on
  desktop they never push the device. The possession panel is a slim plate in its own grid cell (`plate`): above the panel on desktop,
  under the device on narrow screens. verify:release asserts the whole `.screen .pet-canvas` and all six `.buttons .cbtn` are in the
  first viewport at 1440x900 and 1280x800, and that the canvas top is in the first viewport at 390x844; its mobile notice check
  opens the tray with the bell first. Do not add height inside the device: the button row has about 70 px to spare at 1280x800.

## Screen patterns (Phase 2)
- Empty states use `Empty` from `Views.tsx` (`.empty`): an icon, what is missing, why, and a real next action. No placeholder buttons.
- Money hierarchy: `.big-money` for the one headline figure per screen, `.mid-money` for secondary figures, both tabular.
- Derived numbers on screen are display only (remaining = budget minus spend, percent = utilization, pace = health.pace).
- The CSV importer keeps exactly one `[role=status]` element (the release script reads it with a strict locator). Live
  regions for previews use `aria-live` without a role. Row errors keep the `Row N: {reason} Fix it in the file and import again.`
  wording; previews say "Row N will be skipped" so they never duplicate it.
- Text contracts that must stay unique on their screen: "Next", "Meet {name}", "SUMMONING RITUAL", "Load demo data",
  "Ledger status", "REAL RECOVERY" inside `.mutation-card`. Progress rails and step indicators are list items, never buttons,
  and never reuse those words.
- Never put `text-transform` on `dl.facts` or `.hypo-box` labels: the release script compares their `innerText`.
- In the ritual action phase the first `.panel-body button.btn` must be the recovery action, and a gesture step has one checkbox.
- Tables sit in `.table-wrap` (scrolls inside, never the page). The ledger table stacks into cards under 640 px.

## Haunted scenery (refinement pass B)
- The backdrop (`Backdrop` in `src/ui/Haunt.tsx`) is the only page background: one composed scene, a cursed toy shop at night.
  Layers far to near: the interior wall, toy shelves in the dark (left mirrored, right with the turning plush and the eyes), the arched
  shop window (sky, moon glow, dead-carnival skyline, mist) centred on the device (`--fx`), the pixel moon, the light pool, the hanging
  lamp with a moth, the DEBT-MAN cabinet, the counter the device stands on (`--counter`) with a reflection, one fog layer, a vignette.
  It is `position: fixed`, `z-index: 0`, `aria-hidden`, `pointer-events: none` (only the moon and the DEBT-MAN cabinet take clicks,
  as harmless Easter eggs) and never takes focus.
- Fewer, better details. Do not bring back scattered clutter (garlands, motes, falling debris, corner cobwebs, spiders, many eyes).
  Stage changes the light through `--hx-*` variables (ghost cool moonlight, glitching sickly green, mutated amber, possession crimson),
  not the amount of stuff. Eyes: at most three pairs (`eyeCount`).
- Gating: horror 0 has no eyes, turning toy, window ghost, moon face, logo peeker, bezel drips or cracks. Possession cracks the window glass.
- Motion is slow: fog drift (80 to 110 s), light breathing (11 to 14 s), lamp swing (12 s); rare events every 37 to 52 s (lamp dip,
  toy head turn, window ghost). CSS keyframes on transform and opacity only, never a flash. `.app.reduced`, `.app.fx-calm` and
  `prefers-reduced-motion` show the same scene static; give every new animated decoration the `hx` class.
- Narrow screens (960 px and below) keep only the window, moon, pool and counter around the device.
- The device is a collectible toy: domed egg shell with an inner lip, sheen and grain, a key ring, embossed `GOBLINTCHI` and the
  `DG-13` model mark, domed buttons with engraved icons. One sticker only. It is at most 652 px wide and centred in its column.
- Inside the screen (`room.ts`): wall, shelf with jars and a skull (a dead plant at horror 0), cracked mirror (eyes at possession,
  horror 1+), cobweb, window with the day, dusk and night logic, rug nest (straw when mutated), candle on a ledger stool, receipts and
  coins that pile up with mutation layers. Props stay small, low contrast and behind the creature. The static part is cached and
  repainted only when `roomKey` changes.
- Creature motion (`creatureMotion.ts`): seeded weighted behaviours (rest, bob, weight shift, shuffle, scoot, hop, peek, look) by
  mood, energy, stage and sleep, plus pointer lean, poke recoil, care hop, mood reactions and a smooth speaking mouth. Positions are
  floats in logic and snapped at draw time; squash and stretch scale the sprite buffer around the feet with nearest-neighbour, lean
  shifts whole-cell bands. Sleep and Calm: no locomotion, a slow breath only. Reduced motion, still views and the lunge: one still
  frame, no loop. Clicks hit the drawn pose (`canvas.__pose`). One rAF loop per canvas, 30 fps (10 fps when Calm or asleep), stopped
  while the tab is hidden.
- Section tabs are tombstones on a strip of ground (`nav.tabs`); the active one rises, glows and carries a pixel ghost (`::after`). Grimoire chapters are stitched bookmarks; the open one is a crimson ribbon with a candle. Keep `.tab` text, `aria-current`, and the tablist semantics.
- New decorations must not add horizontal overflow (the backdrop clips itself).

## Paper and evidence (refinement pass A)
- Paper surfaces are reserved for finance evidence: receipt slips (`.slip`, `Receipts.tsx`), the goblin diagnosis case note
  (`.case-note`), pinned notices (`.notice.slip-notice`) and the mutation card's receipt tape. Ink on paper stays AA (ink about 13:1,
  secondary ink about 6.5:1, red ink about 6.4:1).
- A slip always shows merchant, amount (large, tabular), date and category. Marks come only from existing data: EVIDENCE when an
  active non-benign mutation lists the id in `evidence.txIds`; "Over the X limit" for this period's money out in
  `health.overBudgetCategories`; refund (`isRefund`), money in and transfer by kind. Never invent a mark or a number.
- Status shows one hero, one diagnosis with Exhibit A (the newest receipt the top mutation cites), two actions and four receipts.
  Everything else sits in the single `details.status-more` disclosure, closed by default. `dl.facts` lives there: scripts that read
  its `innerText` must open the summary first.
- Long explanations go behind a disclosure (`details.more`), not in repeated helper paragraphs. Keep helper text to one short line.
