# Haunted Tamagotchi UI: requirements

Frontend-only redesign. Financial calculations, CSV parsing, categorization, storage, recovery, Delete All and privacy are unchanged.

## R1 Design system
1. The app SHALL use one token set (colour, spacing, radii, shadow, glow, z-index, motion) defined in `src/ui/styles.css`.
2. The app SHALL use the pixel display font only for headings and game labels, and a system sans with tabular numbers for body text and money.
3. WHEN reduced motion is set in Settings OR requested by the OS, the app SHALL stop decorative motion.

## R2 Console
1. The console SHALL show the creature large in the centre of a virtual-pet device.
2. The console SHALL show, without navigation, the stage and mood, the personality, the month's spend against budget with the amount left or over, and the most severe harmful mutation or "All calm".
3. WHEN the creature speaks, the mouth SHALL flap, and WHEN voice is on, a visible speaking indicator SHALL show.
4. WHEN an artifact, badge or non-possession evolution is awarded, the device SHALL celebrate briefly.

## R3 Navigation
1. Pet actions SHALL be device buttons; sections SHALL be a labelled nav with icons, visible labels, tooltips and an active indicator.
2. WHILE a view other than Status is open, a "Back to console" control SHALL be visible.
3. At 390x844 the nav SHALL fit without horizontal overflow and every target SHALL be at least 24 px tall.

## R4 Possession Lunge
1. WHEN the stage moves into possession during the session, OR a transaction is added while possessed, OR a fake-system-error or escape-attempt event fires, the app SHALL request a lunge.
2. The app SHALL NOT lunge for the first stage seen after boot, reload or hatching.
3. The app SHALL NOT lunge more than once per 90 s (in memory), and SHALL NOT lunge at horror 0.
4. WHILE reduced motion or calm effects are on, the lunge SHALL be a still card with no scaling or movement.
5. The lunge SHALL end by itself within 3 s and SHALL close on Escape, a click anywhere or its button, returning focus.
6. The lunge SHALL NOT change pet or ledger state.

## R5 Voice
1. The app SHALL use browser speechSynthesis only, and SHALL say so in Settings.
2. The app SHALL pick a voice deterministically per personality (saved choice, else local English, else English, else local, else any) and SHALL update when `voiceschanged` fires.
3. The app SHALL speak sentence by sentence with a per-personality pause, and SHALL cancel the current line when a new one starts, voice is turned off, or sound is muted.

## R6 Settings
1. Settings SHALL be grouped as Creature, Audio, Accessibility, Financial, Data and privacy, with destructive actions in a separate danger zone.
2. Every control SHALL have a label and helper text, and the app SHALL show save feedback.
3. New preferences (voiceURI, sfx, effects, largeText, chatter) SHALL be optional; saves without them SHALL load unchanged.
