# Release verification

All data in these runs is fictional. The detailed sections below are historical reports. Their counts (47 test files and 410 tests, 216 PASS lines) were recorded on 2026-12-02 and 2026-12-03 on the `chore/submission-readiness` branch, before later fixes, and are not results of the current code. The current counts are in the documentation pass note that follows.

## Documentation pass (run on 2026-12-04)

During the documentation pass on branch `docs/final-presentation` (based on `main` at `3ca0730`), with no source changes:

- `npm test -- --run`: 52 test files, 471 tests passed.
- `npm run build` (type check, then Vite build): passed, with the existing large-chunk warning for the globe bundle.
- `npm run verify:release`: started with a 1200 s timeout, printed only the screenshot directory and ended without a PASS/FAIL summary. It is not counted as a pass, and no new browser result is claimed. The last recorded full run is the historical one in the repository history and README, not a rerun.

Results from an independent audit are not included here until they are verified and added with their date and commit.

## Status of the production release

**Historical text, superseded.** When this report was written (2026-12-02) the owner had not yet published, and no logged-out smoke test was claimed. The site is now served from Vercel at `https://kiroween-lime.vercel.app`. On 2026-12-04 a header request (`curl -I`) returned HTTP 200 with the `vercel.json` Content-Security-Policy, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy` headers. That checks headers only. No logged-out browser smoke test of the live site is recorded in this repository.

## How it was run (historical report, 2026-12-02)

- `npm ci`, `npm run typecheck`, `npm test -- --run` (47 files, 410 tests passed at that time), `npm run build`.
- `npm run verify:release` (`scripts/verify-release.mjs`): Playwright driving Chromium 159.0.8154.6 (Playwright's bundled Chromium, not branded Google Chrome) headless against the built `dist/` served by `vite preview`. It reported 216 PASS lines and no FAIL in that historical run. Every browser context serves the app with the Content-Security-Policy read from `vercel.json`, and a final check fails the run on any CSP violation (covers CSV paste, camera with the fake device and injected detector, speech fallbacks and the Atlas globe with and without WebGL). Synthetic CSV drop is covered by unit tests only, not by a browser check. Screenshots go to a fresh temp directory by default so tracked files are not modified. Set `RELEASE_SHOTS_DIR=docs/screenshots` to regenerate the committed set on purpose.
- Re-run it with `npm run build && npm run verify:release`.

## Real versus simulated

| Kind | Meaning here |
| --- | --- |
| REAL (browser) | Real Chromium, real DOM, real localStorage, real file download events, real canvas. |
| SIMULATED | Chromium's fake media device (`--use-fake-device-for-media-stream`) for the camera. Microphone, speech recognition and audible playback were not exercised at all. |
| NOT TESTED | Physical camera hand recognition, microphone speech recognition, audible playback, real mobile devices (390x844 is an emulated desktop viewport), branded Chrome, Safari, Firefox, production hosting. |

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
- A logged-out browser smoke test of the live Vercel site (only a header check was run, on 2026-12-04).
