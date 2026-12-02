# Design system: haunted Tamagotchi

The app is a haunted virtual pet that lives inside your finances. The creature is the star; the numbers support it.
It must never look like a finance dashboard, a SaaS app or a CRUD form.

## Files
- `src/ui/haunt.css` + `src/ui/Haunt.tsx`: the haunted arcade backdrop, device stickers and charm, bezel slime, dripping logo, peeking goblins, button gulp.
- `src/ui/styles.css`: tokens and primitives (buttons, chips, inputs, toggles, cards, tables, notices, dialogs, reduced motion).
  Keep the `.btn.tiny` rule on one line that starts with `.btn.tiny` and has `min-height` of at least 24px (`styles.test.ts`).
- `src/ui/console.css`: top bar and section nav, the device, screen, speech bubbles, vitals strip, device buttons, panel shell,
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
  device brand and buttons, settings group titles, tags, vitals labels, the lunge line. Never paragraphs, money or settings text.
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
- Breakpoints: 960 px (one column), 640 px (mobile nav grid, compact device), 380 px (single-column vitals).
- No horizontal overflow at 1280x800, 1440x900 and 390x844. Every visible button, tab, input and select is at least 24 px tall.
- The creature comes first: nothing transient sits in the page flow above the device. Game notices are a fixed toast stack
  (`.notices.toasts`: top-right below the tabs on desktop, a collapsed bottom stack on mobile). The possession panel is a slim
  plate inside the device under the bezel. verify:release asserts the whole `.screen .pet-canvas` is in the first viewport
  at 1440x900 and 1280x800 and that its top is in the first viewport at 390x844. Persistent alerts (recovery,
  deleted-elsewhere, save failed) stay in flow but compact.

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

## Haunted scenery (polish pass)
- The backdrop (`Backdrop` in `src/ui/Haunt.tsx`) is the only page background. It is `position: fixed`, `z-index: 0`, `aria-hidden`, `pointer-events: none` (only the moon and the DEBT-MAN cabinet take clicks, as harmless Easter eggs) and never takes focus. Content stays at `--z-content`.
- Gating: horror 0 renders only calm scenery (sky, moon without a face, skyline, cabinets, fog, garland). Eyes, cobwebs, spider, falling coins and receipts, the crossing ghost, the moon's face, peekers, bezel drips and cracks need horror 1+. Eye count grows with stage (`eyeCount`). Possession adds cracks and a blood moon.
- Motion: CSS keyframes on transform and opacity only. Nothing flickers faster than once per 3 s and flickers dim, never flash to white. `.app.reduced`, `.app.fx-calm` and `prefers-reduced-motion` make it static; give every new animated decoration the `hx` class so those rules catch it. The pointer-following eyes use one passive listener and at most one rAF per frame, and are off when static.
- Section tabs are tombstones on a strip of ground (`nav.tabs`); the active one rises, glows and carries a pixel ghost (`::after`). Grimoire chapters are stitched bookmarks; the open one is a crimson ribbon with a candle. Keep `.tab` text, `aria-current`, and the tablist semantics.
- New decorations must not change layout height around the console (the first-viewport canvas assertion) and must not add horizontal overflow (the backdrop clips itself).
