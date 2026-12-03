# Bundled map data for the Haunted Atlas

Everything the Atlas draws or looks up ships with the app. Nothing is fetched from a map, tile or geocoding service at runtime.

| File | Source | Licence |
|---|---|---|
| `places.json` | [Natural Earth](https://www.naturalearthdata.com/) `ne_50m_populated_places_simple`, downloaded once from `nvkelso/natural-earth-vector` (`geojson/`). Trimmed to `name`, `nameascii`, `adm0name`, `iso_a2`, `lat`, `lon` (rounded to 4 decimals) and `pop` (`pop_max`). 1251 places. | Public domain (Natural Earth terms of use) |
| `world-atlas/countries-110m.json` (npm `world-atlas` 2.0.2, not copied here) | Natural Earth 1:110m admin 0 countries, as TopoJSON. Decoded with `topojson-client` 3.1.0. | Natural Earth data: public domain. The `world-atlas` package itself is ISC. |

`trim-places.mjs` reproduces `places.json` from the downloaded GeoJSON. It is a one-off script and is not part of the app or the build.

Made with Natural Earth. Free vector and raster map data @ naturalearthdata.com.

Limits of the data:
- About 1250 cities: capitals, large cities and regional centres. Many smaller towns (for example Porto) are not in it. A location such as "Porto, Portugal" then maps to the country, and "Porto" on its own stays unmapped.
- The 110m country map has no polygons for some small countries (for example Singapore, Malta, Monaco). Their country point is their most populous bundled place.
- Country centroids are the planar centroid of each country's largest polygon.
