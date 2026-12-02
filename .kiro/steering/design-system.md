# Design system: haunted Tamagotchi

The app is a haunted virtual pet that lives inside your finances. The creature is the star; the numbers support it.
It must never look like a finance dashboard, a SaaS app or a CRUD form.

## Files
- `src/ui/styles.css`: tokens and primitives (buttons, chips, inputs, toggles, cards, tables, notices, dialogs, reduced motion).
  Keep the `.btn.tiny` rule on one line that starts with `.btn.tiny` and has `min-height` of at least 24px (`styles.test.ts`).
- `src/ui/console.css`: top bar and section nav, the device, screen, speech bubbles, vitals strip, device buttons, panel shell,
  possession panel, escaping parts, the Possession Lunge, calm effects, breakpoints.
- `src/ui/screens.css`: panel views, Settings groups, onboarding, Parallel Universe, mini-game, share card.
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
