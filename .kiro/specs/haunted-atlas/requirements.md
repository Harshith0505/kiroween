# Haunted Atlas and Goblin Wrapped: requirements

An optional geographic view of recorded spending, and a year in review. Locations are optional free text. Nothing about a location, a merchant or money leaves the browser.

## R1 Locations on transactions
1. The Transaction type SHALL have an optional `location` string (free text such as "Lisbon, Portugal"). Coordinates SHALL NOT be stored.
2. WHEN saved data contains a `location` that is not a string or is longer than 120 characters, storage SHALL remove that field, keep the row and report a recovery issue.
3. WHEN saved data has no `location` fields, it SHALL load byte-identically.
4. The dedupe key SHALL NOT include `location`. WHEN the same CSV is imported again with a location column, the app SHALL add no duplicates and SHALL NOT add locations to rows already in the ledger.
5. The CSV import SHALL accept an optional location column, or city and country columns joined as "City, Country", trimmed, capped at 120 characters and left out when blank.
6. Header detection for location, city and country SHALL only use headers no existing field uses, so it SHALL NOT change the detection of date, description, amount, debit, credit, time or category.
7. WHEN no location column is mapped, the imported transactions SHALL be deep-equal to an import without that column.
8. The Add expense claim form SHALL offer an optional "Location (optional)" field with suggestions from the bundled gazetteer and SHALL only check its length.
9. Each Ledger slip SHALL offer Set location or Edit location with Save, Clear and Cancel. WHEN saved, only that transaction's `location` SHALL change.
10. The app SHALL NOT use GPS or any automatic tracking.

## R2 Bundled place lookup
1. Place data SHALL be bundled with the app (Natural Earth, public domain) and SHALL NOT be fetched from another origin at runtime.
2. Lookup SHALL normalize case, accents, punctuation and spacing, and SHALL try "City, Country" first, then a unique city name, then a country name (country level).
3. WHEN a city name is shared by several countries and no country is given, the text SHALL stay unmapped.
4. WHEN the country part is not a recognized country, OR the city exists only in another country, the text SHALL stay unmapped.
5. Unrecognized text SHALL stay as text and SHALL NOT receive coordinates.

## R3 Aggregation
1. For every period (this month, this year, each previous year with data, all time), mapped net spending plus unmapped net spending SHALL equal the period's net spending from `summarize` (essential plus discretionary).
2. Income and transfers SHALL be excluded and SHALL NOT be counted. Each purchase and refund SHALL be counted in exactly one bucket.
3. A refund SHALL net against its own location, because the finance module's matching exposes only the category of the matched purchase. A refund with no recognized location SHALL net in the unmapped bucket.
4. WHEN a bucket's refunds in a category exceed its purchases there, the excess SHALL reduce that category's other buckets in proportion, in whole cents, and no bucket SHALL go below zero.
5. The Atlas SHALL show per place and per country net spend, receipt counts, category breakdowns, the top place and country, and the receipts behind a selected place.
6. Wording SHALL be neutral ("most recorded spending") and SHALL NOT call a place healthy or unhealthy.

## R4 Globe
1. The Atlas SHALL show a rotatable globe as the main element of the view, with drag, zoom controls and optional slow idle rotation.
2. The WebGL globe SHALL use globe.gl with no globe image, bump map or tiles, drawing a dark sphere, country polygons from the bundled topojson, an atmosphere glow, and hotspots.
3. Hotspot size and colour SHALL scale with the displayed amount (green, orange, red as a share of the largest place in the period). A legend SHALL explain this.
4. WHEN WebGL is unavailable, OR the user chooses Lite map, the app SHALL show a canvas 2D globe with drag, zoom and clickable hotspots.
5. Every hotspot SHALL also be a button in a list of places that selects the same place. Arrow keys SHALL rotate, plus and minus SHALL zoom, and Enter SHALL select the hotspot nearest the centre.
6. The Atlas code and data SHALL load as separate chunks only when the Atlas is opened.
7. WHEN the Atlas unmounts, the renderer, controls, listeners and animation loop SHALL be disposed.
8. WHILE the tab is hidden or Goblin Wrapped is showing, the globe SHALL stop rendering.

## R5 Horror effects
1. WHEN a period is shown, the app SHALL reveal the place with the most recorded spending in it.
2. WHILE horror is above 0, the globe SHALL show fog and one creature silhouette per top hotspot (at most three). WHILE horror is 0, it SHALL show neither.
3. WHILE reduced motion or Calm is on, there SHALL be no idle rotation, no pulsing, no animated reveal and the rings SHALL be static.
4. WHILE sound is muted or sound effects are off, the Atlas SHALL play no sound.
5. Each place SHALL have a goblin remark in the current personality, about recorded receipts only.

## R6 Goblin Wrapped
1. Goblin Wrapped SHALL be a mode of the Atlas, defaulting to the latest year with data.
2. It SHALL show annual spending, the cities and countries appearing in recorded spending, the top three hotspots, the top categories, a monthly bar chart and a personality line.
3. It SHALL page with Previous and Next buttons and the arrow keys, without animation under reduced motion or Calm.
4. It SHALL NOT imply that a receipt proves anyone visited a place.

## R7 Navigation and privacy
1. A "Haunted Atlas" section tab SHALL sit before Settings, keeping the other tabs and their order.
2. At 1440x900, 1280x800, 390x844 and 360x800 the tab bar SHALL fit without horizontal overflow and every tab SHALL be at least 24 px.
3. WHEN the Atlas is opened, rotated, a hotspot selected and Wrapped opened, the app SHALL make no request to another origin.
4. Settings and the README SHALL say that location text stays local and the map is drawn from bundled data.
