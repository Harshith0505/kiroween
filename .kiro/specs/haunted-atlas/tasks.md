# Haunted Atlas and Goblin Wrapped: tasks

- [x] 1. Add `Transaction.location` and the storage rule that strips a malformed location and keeps the row (R1.1-R1.3)
- [x] 2. Add the optional CSV location, city and country mapping with oracle and property tests (R1.4-R1.7)
- [x] 3. Add demo locations, with a hash test that no other demo field changed
- [x] 4. Bundle the Natural Earth gazetteer and build the pure lookup (R2)
- [x] 5. Build the aggregation with the fast-check invariant (R3.1-R3.4)
- [x] 6. Add the claim-form Location field, the Ledger Set/Edit location editor and the CSV mapping fields (R1.8-R1.10)
- [x] 7. Build the Atlas view: globe.gl globe, Lite map fallback, place list, keyboard, totals, detail, receipts (R3.5, R4)
- [x] 8. Add horror effects with gating: reveal, fog, critters, static rings, sound through playSfx (R5)
- [x] 9. Build Goblin Wrapped (R6)
- [x] 10. Add the Haunted Atlas tab, the privacy text in Settings and the README (R7)
- [x] 11. Add verify:release Atlas scenarios: CSP, no other-origin requests, fallback, reopen, viewports, screenshots
- [ ] 12. Check the WebGL globe on real GPUs and phones (only software-rendered headless Chromium so far)
- [ ] 13. Expose the matched purchase from the finance refund matching, so a refund can net at its purchase's location (needs a finance change, out of scope here)
