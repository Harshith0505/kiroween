# Release verification

All data in these runs is fictional. Results are labelled as automated (run in this freeze), simulated (fake devices or mocks), independent audit (historical, not rerun here), owner-reported hardware, or untested. The detailed scenario sections further down are historical reports from 2026-12-02 and 2026-12-03 on the `chore/submission-readiness` branch. Their counts (47 files and 410 tests, 216 PASS lines) are not results of the current code.

## Final freeze (run on 2026-12-04, branch `release/final-freeze`)

Environment: Linux sandbox, Node 22.23.4, Playwright's bundled headless Chromium. Each command ran once with a timeout.

| Command | Result |
| --- | --- |
| `npm ci` | PASS |
| `npm run typecheck` | PASS |
| `npm test -- --run` | 54 files, 474 tests, all PASS (471 from the audited `main`, plus the case-collision test and the reveal animation CSS test) |
| `npm run build` | PASS (existing large-chunk warning for the globe bundle) |
| `npm run verify:release` | 240 PASS, 8 FAIL, 0 SKIP; exit 1 (about 10 minutes, no timeout) |
| `npm run smoke` | PASS |

The first `verify:release` run crashed after about one minute, before printing any results. A still-mode Possession Lunge card closes after 2.4 s, and the script read it in a second round trip after it had already closed (`getComputedStyle` on a missing element, `scripts/verify-release.mjs` lunge settings loop). This probably explains the documentation pass's run that ended without a summary. The script now reads the class and the animation in one step, so a missing card is reported as a FAIL instead of crashing the run. The table above shows the second run.

The 8 FAIL lines were:

- `a11y: the "Skip to main content" link targets #main, is off screen until focused and visible when focused` (focus did not land on the link)
- `lunge 1280x800` and `lunge 360x800: feeding a possessed creature triggers a full lunge`
- `lunge setting (horror 1): lunge-full`, and `lunge-still` plus `nothing animates` for the reduced motion setting and for calm effects

The same script run against an unmodified build of `main` at `3ca0730` in the same sandbox failed the same 8 checks, and failed the 4 new checks below as well. Those 8 checks passed in the independent audit, and none of this freeze's changes touch the lunge, the skip link or the console. They are therefore treated as specific to this sandbox (possibly its clock: the demo ledger ends in March 2025 and an added expense is dated today). That cause has not been confirmed, so they need an independent rerun.

### Fixes in this freeze

| Issue | Reproduced? | Fix | Check |
| --- | --- | --- | --- |
| `src/atlas/Wrapped.tsx` and `src/atlas/wrapped.ts` collide on case-insensitive volumes (TS1149) | Shown by the independent audit | Renamed the calculation module to `src/atlas/wrappedCalculations.ts` (100% similarity, no logic change) and its test to `wrappedCalculations.test.ts`; updated imports | `src/fileCaseCollision.test.ts` fails if two tracked files, or two `src` modules, differ only by case |
| Console button row reaching y=804 at 1280x800 | Not reproduced. Button row 680 to 730 at 1280x800, 1440x900 and 1366x768; 633 to 751 at 390x844; canvas 582 px wide at 1280 | None | Existing `verify:release` check passes at 1280x800 and 1440x900 |
| Atlas "Hide the reveal" control below 28 px while animating | Yes: 25.76 px at 360x800 and 480x900, 27.69 px at 390x844 (the reveal keyframe started at `scale(0.92)`) | The `atlas-reveal` keyframe keeps its fade, slide and blur but no longer scales (`src/atlas/atlas.css`) | Measured 28x28 at every 100 ms sample over 3 s at 360x800, 390x844 and 480x900. New `verify:release` check samples 20 frames during the animation; `src/atlas/revealCss.test.ts` fails if the keyframe scales below 1 |
| Wrapped Previous, Play and Next clipped at 1440x900 | Yes: on card 1 at load the buttons spanned y=854 to 892 while the scrolling panel ended at y=875, and their lower corners did not hit-test | On desktop widths the Wrapped card's minimum height follows the window (`clamp(440px, 100vh - 420px, 520px)`) with 10 px less vertical padding (`src/atlas/atlas.css`) | Buttons end at y=853 (865 on the chart card) inside the panel's 875 on all 7 cards, with all corners hit. New `verify:release` check covers all seven cards at 1440x900 |

At 1280x800 and 1366x768 the Wrapped buttons still sit below the panel's visible area until the panel is scrolled, as before. That is the panel's ordinary internal scrolling, which the freeze brief excludes. At 1920x1080 nothing changed: the card stays 520 px tall.

Targeted browser checks (Chromium, built `dist/` on `vite preview`) were run at 1280x800, 1440x900, 1366x768, 390x844 and 360x800 for the console, at 360x800, 390x844 and 480x900 (touch) for the reveal, and at 1440x900, 1280x800, 1366x768 and 1920x1080 for Wrapped.

Scope: `git diff origin/main..HEAD` shows no changes under `src/finance`, `src/storage`, `src/mutation`, `src/parallel`, `src/ritual`, `src/events`, `src/grimoire`, `src/pet`, `vercel.json`, `deploy`, `package.json`, `package-lock.json`, `public` or `.github`. Financial calculations, creature behaviour, privacy protections and security headers were not changed. Production is not redeployed by this change.

Not verified in this freeze: a default case-insensitive macOS checkout (Codex or the owner must verify it independently), Safari, Firefox and WebKit, real phones, real GPUs, audible speech, and real OS drag and drop. Node 26 is not supported by the tests: one unit test assumes Node has no Web Locks. That issue is known and left unfixed.

## Independent audit of main (historical, December 3, 2026)

An independent audit by Codex (draft pull request 6) tested commit `3ca073069bd63a24878d1d59c46112f609180be4`. These are Codex's results, recorded as reported and not rerun in this freeze. All browser data was fictional. The configuration was Node 22.23.5 on case-sensitive APFS, with Playwright Chromium 159.0.8154.6.

| Command | Independent result |
| --- | --- |
| `npm ci` | PASS; MediaPipe postinstall copied four files |
| `npm run typecheck` | PASS on case-sensitive APFS |
| `npx vitest run` | 471 PASS in 52 files on case-sensitive APFS |
| `npm run build` | PASS on case-sensitive APFS |
| `npm run verify:release` | 242 PASS, 2 FAIL; exit 1 |
| `npm run smoke` | PASS (standalone Chromium) |

On a default case-insensitive macOS checkout, typecheck and build failed with TS1149 (the `Wrapped.tsx` and `wrapped.ts` collision), and the Node 26 test run had 459 pass and 12 fail. Eleven failures followed the casing collision. The remaining one is a test that assumes Node does not expose Web Locks.

**Public production.** The site responded without credentials. Production sent CSP, HSTS, permissions, referrer, MIME and framing headers. All 14 built assets matched the public files by SHA-256. The independent Chromium retest passed fictional onboarding (118 rows), mutation evidence and the Grimoire, Parallel Universe with the ledger unchanged, the Atlas Lite fallback, the seven-card Wrapped sequence with a valid PNG export, and mobile-width Settings with JSON export. No uncaught or console errors and no off-origin requests were observed on that path. The first software WebGL attempt was inconclusive, so the retest used Lite mode.

The 2 release failures were the console control row reaching y=804 in a 1280x800 viewport and the Atlas reveal close control measuring 25.76x25.76 in the 360x800 touch Globe case (28 px minimum). See the freeze section above for what was reproduced and fixed.

## Documentation pass (historical, 2026-12-04)

On branch `docs/final-presentation` (based on `main` at `3ca0730`, no source changes): 52 test files and 471 tests passed, and the build passed. `npm run verify:release` ended without a PASS/FAIL summary; see the crash explained in the freeze section.

## Status of the production release

Production at `https://kiroween-lime.vercel.app` serves the `vercel.json` headers (Content-Security-Policy, Strict-Transport-Security, Permissions-Policy, Referrer-Policy, X-Content-Type-Options and X-Frame-Options), rechecked with `curl -I` on 2026-12-04. The independent audit above covers the logged-out browser check of the live site. This freeze does not deploy anything.

## How it was run (historical report, 2026-12-02)

- `npm ci`, `npm run typecheck`, `npm test -- --run` (47 files, 410 tests passed at that time), `npm run build`.
- `npm run verify:release` (`scripts/verify-release.mjs`): Playwright driving Chromium 159.0.8154.6 (Playwright's bundled Chromium, not branded Google Chrome) headless against the built `dist/` served by `vite preview`. It reported 216 PASS lines and no FAIL in that historical run. Every browser context serves the app with the Content-Security-Policy read from `vercel.json`, and a final check fails the run on any CSP violation (covers CSV paste, camera with the fake device and injected detector, speech fallbacks and the Atlas globe with and without WebGL). Synthetic CSV drop is covered by unit tests only, not by a browser check. Screenshots go to a fresh temp directory by default so tracked files are not modified. Set `RELEASE_SHOTS_DIR=docs/screenshots` to regenerate the committed set on purpose.
- Re-run it with `npm run build && npm run verify:release`.

## Real versus simulated

| Kind | Meaning here |
| --- | --- |
| REAL (browser) | Real Chromium, real DOM, real localStorage, real file download events, real canvas. |
| SIMULATED | Chromium's fake media device (`--use-fake-device-for-media-stream`) for the camera. Microphone, speech recognition and audible playback were not exercised at all. |
| NOT TESTED | Physical camera hand recognition, microphone speech recognition, audible playback, real mobile devices (390x844 is an emulated desktop viewport), branded Chrome, Safari and Firefox. The production check is the independent audit above. |

The owner separately reports that real microphone recognition, real camera palm recognition and a successful exorcism ritual worked on the owner's own device. That is owner-reported, not automated, and not reproduced here. Audible audio quality remains untested.

## The 14 checks

| # | Check | Result | Kind | Evidence |
| --- | --- | --- | --- | --- |
| 1 | Fictional onboarding and creature hatching | PASS | REAL browser | Wizard to hatch to console, stored game marked onboarded. |
| 2 | CSV import, valid and malformed values | PASS | REAL browser | Of 4 rows, 2 valid imported. `1O0.00` and `not-a-date` rejected with a visible "Row N: ..." reason. Malformed spacing `1 2.34`, `1'2.34` and `1.2 3` are rejected with a row-level error naming the value, while `-1 234.50` imports as -123450 cents. |
| 3 | Separate Debit/Credit mapping | PASS | REAL browser | Debit 5.00 stored as -500, credit 200.00 as +20000, 12.34 as -1234. |
| 4 | Refund matching | PASS | REAL browser | Full refund nets spend to $0.00. Partial $10 on $30 leaves $20.00. A refund timed before a same-day purchase stays unmatched (spend stays $30.00). |
| 5 | Full and partial refund simulations | PASS | REAL browser | Parallel "Halve shopping" at 100%: full refund saves $0.00 per month, partial saves $100.00 per month, unmatched $150.00. Stored ledger identical before and after. |
| 6 | Mutation explanations backed by transactions | PASS | REAL browser | All 8 rows in the Inspect card match stored transactions by date and description, each with a "why it counts" reason. |
| 7 | Typed and keyboard-event exorcism | PASS | REAL browser (mouse and typing; keyboard run uses programmatic focus, then Enter and a 2.6 s Space hold) | Pact sealed, ritual count 1, ledger byte-identical after both runs. A separate check presses the real Tab and Shift+Tab keys from the page start, confirms focus reaches Interact then Inspect with a visible focus ring, and Enter opens the mutation card. Tab order was not audited across every screen, so this is not a full keyboard-only accessibility claim. |
| 8 | Camera cleanup during delayed initialization | PASS | SIMULATED camera (fake device) | Hand model request held open, a live track existed, leaving the ritual ended it at once, no revival after the model request was released. |
| 8b | Camera cleanup after an injected detector failure | PASS | SIMULATED camera (fake device) and a stub hand-model module whose detector throws on its first frame | Typed fallback message appears, every track ends, the landmarker closes once, the preview is detached, and the hold button still completes the ritual step. The real hand model was not run. |
| 9 | Damaged saved-data recovery | PASS | REAL browser | One row corrupted in localStorage: recovery notice shown, 118 of 119 rows kept, original kept byte for byte (compared to the exact string written) in a `:corrupt.N` backup key, Download original data offered. |
| 10 | Two-tab deletion and unsynced edits | PASS | REAL browser (two pages, one context), fixed step order | These browser tests run steps in a fixed sequence (A, then B, then A). They show the write boundary and merge handle those orders. They do not prove arbitrary concurrent interleavings. The exact race (A paused before its primary write while B deletes and saves a new generation) is covered deterministically in `src/storage/storage.test.ts` with a shared injected store. |
| 10b | Delete All wording, stale tab, simultaneous Delete All | PASS | REAL browser (pages in one context) with the browser's real Web Locks | The confirmation shows the exact cross-tab warning, Cancel deletes nothing, cancelling in a stale tab leaves a newer generation untouched, confirming in that stale tab deletes the newer data in one click (generation 2), and two tabs confirming at the same moment advance the generation once (to 1) with no data left, after which a deliberate Delete All reaches generation 2. The two clicks are issued together, so this is a real two-page check but not an exhaustive interleaving proof. The deterministic interleavings are in `src/storage/storage.test.ts`. |
| 11 | Reload and persistence | PASS | REAL browser | Added expense survives a reload. |
| 12 | JSON export and share-card privacy | PASS | REAL browser | `debt-goblin-export.json` downloads and parses. Share card preview text and image description contain no merchant name or dollar amount. `haunting-report.png` downloads. Pixel content of the PNG was reviewed only through the preview screenshot. |
| 13 | Parallel Universe calculations and layout | PASS | REAL browser | Savings math as in 5. No overlap, no horizontal overflow, goblin canvas at least 224 px (318 px at 390 wide), at three viewports. |
| 14 | Mobile responsiveness | PASS | REAL browser, emulated 390x844 viewport | No horizontal overflow on console, ritual, grimoire, Parallel and settings. Controls at least 24 px tall, including the persistent Dismiss buttons of the "Gremlin evolved" and "Badge earned: Cold Stove Cleansed" notices, which are on screen during the measurement. `.btn.tiny` now sets `min-height: 28px`. In this sandbox's fonts those buttons already measured 25 px before the fix (the independent review saw 23 px), so the browser check cannot fail here on its own. A unit test pins the CSS minimum. Not tested on a physical phone. |

Also covered: console creature at least 560 px wide at 1280, and no uncaught page errors across the whole run.

## Remediation of owner-reported review findings

The origin of these findings (an independent review) is owner-reported. No review document is tracked in this repository. The fixes and regression tests below are verifiable in git and the test suite.

| Issue | Fix | Regression test |
| --- | --- | --- |
| Stale old-generation write wiped a newer generation's saved data | Every storage key (primary, last known-good, v1 backup, corrupt slots) is namespaced by generation (`debt-goblin:v1:g<N>`; generation 0 keeps the plain key). A stale tab can only touch its own namespace and removes only what it just wrote. | `src/storage/storage.test.ts`, "stale write racing a delete-all and a new generation" |
| `1 2.34`, `1'2.34`, `1.2 3` became valid amounts | Space and apostrophe grouping is validated (one separator, leading group of 1 to 3 digits, then groups of 3, none after the decimal point) before it is removed. | `src/finance/integrity.test.ts` (unit, fast-check properties, CSV row errors) and the `csv spacing` browser checks |
| Notice Dismiss buttons 23 px at 390 wide | `.btn.tiny` `min-height: 28px` | `src/ui/styles.test.ts` and browser checks in `mobileNoticeScenario` |
| Camera left running when `detect()` threw after startup | The frame loop catches the error, then stops the loop, all tracks, closes the landmarker, clears `video.srcObject`, and calls `onError` so the ritual falls back to the hold button and typed path. Repeated stop is safe. | `src/interaction/gesture.test.ts` (simulated detector, not a real hand model) |

## Final remediation (concurrent Delete All, camera cleanup, sweep)

| Issue | Fix | Regression test |
| --- | --- | --- |
| Two tabs could both bump the same generation, so one tab's wipe could erase the other's new data | `reset()` is async and runs under an exclusive lock (`navigator.locks`, name `<key>:reset-lock`). Inside the lock it compares the stored generation with the generation this tab last synced. If another tab already advanced it and nothing has been saved in that generation, the call resolves `already-reset` and adopts it, so racing requests bump once. If data was saved there since, the confirmed Delete All bumps again and deletes it, as the warning says. A synced tab always bumps, so a later deliberate Delete All works. The new counter is written first, then older namespaces are removed, and the new namespace is never wiped. The lock is injectable. Without Web Locks, reset rejects with `LockUnavailableError` (user-visible message) and changes nothing. | `src/storage/storage.test.ts`, "cross-tab coordinated reset": two resets from one generation, a save during concurrent resets, a later deliberate Delete All, a stale save after deletion, reload of the surviving generation, generation-zero compatibility, lock unavailable. A test with a non-exclusive lock shows the old double bump. |
| Stale tab Delete All wording | The dialog says: "This will delete all Debt Goblin data across every open tab, including transactions and changes saved since this tab last synced. This cannot be undone." Deletion needs the explicit "Yes, delete" click. A confirmed Delete All from a tab that is behind a newer generation deletes that newer data too. | `src/ui/App.test.tsx` (wording, cancel, stale tab, lock error) and browser checks in 10b |
| One throwing `track.stop()` could leave other tracks live | Each track and the landmarker close have their own try/catch, `srcObject` is cleared, stop is idempotent, and `onOpen(false)` and `onError` still run. | `src/interaction/gesture.test.ts` (first track throws, second stops, landmarker closes, video detached, fallback called, repeated stop) and browser check 8b |
| Old-generation keys left behind | `sweepStale()` runs once at startup under the same lock and removes every namespace below the current generation (all of them when the store can list its keys, as localStorage can). The generation counter only increases, so an older namespace can never become current again, and a stale tab only writes into its own older namespace. Skipped quietly if the lock is unavailable, so on browsers without Web Locks leftovers are not cleaned. Reset also sweeps. | `src/storage/storage.test.ts`: interrupted stale tab leftovers, current generation untouched |

Limits: the sweep has no generation limit with localStorage; only a store that cannot list keys falls back to generation 0 and the 200 generations below the current one. A tab running without Web Locks cannot delete all data and tells the user. Real camera, microphone and hand-model behavior remain unverified in this sandbox.

## Final stabilization (simulated vs manual hardware)

Audit run on headless Chromium (Playwright bundled build) with `--use-fake-device-for-media-stream`, fictional data only, at 1280x800 and 360x800.

Two bugs were found and fixed, each with a regression test:

| Bug | Fix | Test |
| --- | --- | --- |
| The speaking indicator stayed on when the speech engine never fired `onend` or `onerror` | A per-chunk watchdog (3 s plus 120 ms per character) ends the line and clears the indicator | `src/interaction/speech.test.ts`, `verify:release` "never-ends" check |
| An engine whose `speechSynthesis.speak` or `cancel` threw raised an uncaught error | Both calls are wrapped, the indicator is cleared and the line still shows in the bubble | `src/interaction/speech.test.ts`, `verify:release` "throws" check |

What was SIMULATED (no audio was heard, no real device was used):

- Speech output: a mocked `speechSynthesis` records utterances and voices, and can end normally, never end, throw, or be absent. This shows voice selection persists, Test voice passes the chosen voice to the engine, mute calls `cancel`, and the app works with `speechSynthesis`, `SpeechRecognition` and `AudioContext` all missing. It does not show that anything is audible.
- Camera: Chromium's fake video device. `track.stop()` was counted and no track stayed live when leaving the ritual by Start over, by another tab, or after model load. The real hand model also loaded in that fake-device run, but the fake feed has no hand in it, so recognition was not exercised.
- Possession Lunge: real browser rendering and real timers. Checked at both viewports for a trigger on feeding a possessed creature, the 90 s cooldown, Escape, the button and the automatic end, horror 0 and 1, the reduced-motion and calm-effects settings, `prefers-reduced-motion` emulation, and the creature returning to a clickable state with body-part hit detection intact. Lunge audio was not heard.
- `requestAnimationFrame`: the creature loop runs at about 40 calls per second on every tab, stops when `document.hidden` is true, resumes when visible, and is idle under reduced motion. No extra loop runs on the Parallel or ritual views.
- Interactions, Add expense, CSV drag and drop (synthetic `DataTransfer`), manual column mapping and Reset creature ran with no console errors at both viewports.

Not verified by automation (the owner reports microphone, camera and ritual success on their own device; the rest is untested):

- Audible speech and effects on real speakers, including voice quality and the real voice list per OS and browser.
- Real microphone speech recognition and its browser permission prompts.
- Real camera hand recognition in varied light, and the permission prompt flow.
- Touch use on real phones and tablets (360x800 and 390x844 here are emulated desktop viewports), and Safari, Firefox and branded Chrome.
- Real file dragging from an operating system file manager (the drop here is a synthetic event).

## Screenshots

The curated README screenshots are in `docs/screenshots/readme/` (24 PNGs, fictional demo data, 1440x900 desktop and 390x844 mobile, captured 2026-12-04 from a local build). The older top-level `docs/screenshots/*.png` files were removed because they showed the UI before later changes.

`npm run smoke` writes `onboarding`, `hatching`, `console`, `ritual`, `grimoire`, `parallel`, `settings`, `interact`, `add-expense` and `ledger` PNGs to the top level of `docs/screenshots/`, and `RELEASE_SHOTS_DIR=docs/screenshots npm run verify:release` writes its screenshots there too. Those files are untracked outputs. Discard them with `git clean -f docs/screenshots` after a run. By default `verify:release` writes to a temp directory.

## Regression tests

Clearing the monthly budget input restores the documented $400 default (`DEFAULT_BUDGET.monthlyCents` is 40000), asserted in `src/ui/forms.test.tsx`.

## Documentation gaps stated honestly

- No general period picker.
- No full transaction audit-trail interface.
- Kiro hooks are configured. No execution evidence is stored in this repository.

## Pending

- Physical camera, microphone and audible playback checks. The detector failure path is tested with a simulated detector only.
- localStorage has no compare-and-set. Cross-tab resets are coordinated with Web Locks, saves are guarded by generation-scoped keys, and a save in the same generation by a tab that has not synced still merges rather than being blocked. Browsers without Web Locks cannot run Delete All.
- A default case-insensitive macOS checkout after the `wrappedCalculations.ts` rename, to be verified independently.
- An independent rerun of the 8 lunge and skip-link checks that fail in this sandbox.
