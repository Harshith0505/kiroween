# Release verification

Branch `feat/debt-goblin-mvp`. All data in these runs is fictional.

## Status of the production release

**Not claimed.** The post-publication logged-out smoke test against the new public production revision is pending the owner publishing. Nothing in this file says the production release succeeded.

## How it was run

- `npm ci`, `npm run typecheck`, `npm test -- --run` (30 files, 266 tests passed), `npm run build`.
- `npm run verify:release` (`scripts/verify-release.mjs`): Playwright driving Chromium 159.0.8154.6 (Playwright's bundled Chromium, not branded Google Chrome) headless against the built `dist/` served by `vite preview`. It runs 109 checks, all PASS. Screenshots go to a fresh temp directory by default so tracked files are not modified. Set `RELEASE_SHOTS_DIR=docs/screenshots` to regenerate the committed set on purpose.
- Re-run it with `npm run build && npm run verify:release`.

## Real versus simulated

| Kind | Meaning here |
| --- | --- |
| REAL (browser) | Real Chromium, real DOM, real localStorage, real file download events, real canvas. |
| SIMULATED | Chromium's fake media device (`--use-fake-device-for-media-stream`) for the camera. Microphone, speech recognition and audible playback were not exercised at all. |
| NOT TESTED | Physical camera hand recognition, microphone speech recognition, audible playback, real mobile devices (390x844 is an emulated desktop viewport), branded Chrome, Safari, Firefox, production hosting. |

No claim is made that camera recognition, microphone recognition or audible audio works on hardware.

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
| 9 | Damaged saved-data recovery | PASS | REAL browser | One row corrupted in localStorage: recovery notice shown, 118 of 119 rows kept, original kept byte for byte (compared to the exact string written) in a `:corrupt.N` backup key, Download original data offered. |
| 10 | Two-tab deletion and unsynced edits | PASS | REAL browser (two pages, one context), fixed step order | These browser tests run steps in a fixed sequence (A, then B, then A). They show the write boundary and merge handle those orders. They do not prove arbitrary concurrent interleavings. The exact race (A paused before its primary write while B deletes and saves a new generation) is covered deterministically in `src/storage/storage.test.ts` with a shared injected store. |
| 11 | Reload and persistence | PASS | REAL browser | Added expense survives a reload. |
| 12 | JSON export and share-card privacy | PASS | REAL browser | `debt-goblin-export.json` downloads and parses. Share card preview text and image description contain no merchant name or dollar amount. `haunting-report.png` downloads. Pixel content of the PNG was reviewed only through the preview screenshot. |
| 13 | Parallel Universe calculations and layout | PASS | REAL browser | Savings math as in 5. No overlap, no horizontal overflow, goblin canvas at least 224 px (318 px at 390 wide), at three viewports. |
| 14 | Mobile responsiveness | PASS | REAL browser, emulated 390x844 viewport | No horizontal overflow on console, ritual, grimoire, Parallel and settings. Controls at least 24 px tall, including the persistent Dismiss buttons of the "Gremlin evolved" and "Badge earned: Cold Stove Cleansed" notices, which are on screen during the measurement. `.btn.tiny` now sets `min-height: 28px`. In this sandbox's fonts those buttons already measured 25 px before the fix (the independent review saw 23 px), so the browser check cannot fail here on its own. A unit test pins the CSS minimum. Not tested on a physical phone. |

Also covered: console creature at least 560 px wide at 1280, and no uncaught page errors across the whole run.

## Independent-review remediation

| Issue | Fix | Regression test |
| --- | --- | --- |
| Stale old-generation write wiped a newer generation's saved data | Every storage key (primary, last known-good, v1 backup, corrupt slots) is namespaced by generation (`debt-goblin:v1:g<N>`; generation 0 keeps the plain key). A stale tab can only touch its own namespace and removes only what it just wrote. | `src/storage/storage.test.ts`, "stale write racing a delete-all and a new generation" |
| `1 2.34`, `1'2.34`, `1.2 3` became valid amounts | Space and apostrophe grouping is validated (one separator, leading group of 1 to 3 digits, then groups of 3, none after the decimal point) before it is removed. | `src/finance/integrity.test.ts` (unit, fast-check properties, CSV row errors) and the `csv spacing` browser checks |
| Notice Dismiss buttons 23 px at 390 wide | `.btn.tiny` `min-height: 28px` | `src/ui/styles.test.ts` and browser checks in `mobileNoticeScenario` |
| Camera left running when `detect()` threw after startup | The frame loop catches the error, then stops the loop, all tracks, closes the landmarker, clears `video.srcObject`, and calls `onError` so the ritual falls back to the hold button and typed path. Repeated stop is safe. | `src/interaction/gesture.test.ts` (simulated detector, not a real hand model) |

## Screenshots

`docs/screenshots/{console,ritual,grimoire,parallel,settings}-{1440x900,1280x800,390x844}.png`, plus `inspect`, `exorcism`, `recovery` and `share-card` at 1280x800. They come from an earlier automated run on the fictional demo ledger and are not regenerated by default (see above). `notices-390x844.png` is written only to the temp directory.

## Regression tests

Clearing the monthly budget input restores the documented $400 default (`DEFAULT_BUDGET.monthlyCents` is 40000), asserted in `src/ui/forms.test.tsx`.

## Documentation gaps stated honestly

- No general period picker.
- No full transaction audit-trail interface.
- Kiro hooks are configured. No execution evidence is stored in this repository.

## Pending

- Physical camera, microphone and audible playback checks. The detector failure path is tested with a simulated detector only.
- Storage cannot make two real browser tabs atomic: a plain key-value store has no compare-and-set, so the guarantee comes from generation-scoped keys, not from locking.
- Owner publishes, then a logged-out smoke test of the new public production revision.
