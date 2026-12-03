# Third-party notices

Debt Goblin is MIT licensed (see `LICENSE`). It bundles or loads the components below. Licenses were read from each package's `package.json` and license file in `node_modules`.

## Production dependencies

| Component | License | Notes |
| --- | --- | --- |
| react, react-dom | MIT | |
| papaparse | MIT | CSV parsing |
| globe.gl and three | MIT | Haunted Atlas globe |
| topojson-client | ISC | Decodes the bundled map data |
| world-atlas | ISC | Redistributes Natural Earth data as TopoJSON |
| @fontsource/silkscreen | SIL OFL 1.1 | Silkscreen font files, see below |
| @mediapipe/tasks-vision | Apache-2.0 | Hand tracking runtime; the WASM files are copied to `public/mediapipe` at build time and self-hosted |

Full copyright notices and license texts for every production package, including transitive dependencies, are in [`public/licenses/THIRD-PARTY-LICENSES.txt`](public/licenses/THIRD-PARTY-LICENSES.txt). `scripts/gen-licenses.mjs` generates it from `node_modules` and it ships at `dist/licenses/`. `@mediapipe/tasks-vision` ships no license file, so the standard Apache-2.0 text (`public/licenses/APACHE-2.0.txt`) is included for it.

Development dependencies (Vite, Vitest, TypeScript, Playwright, and others) are not shipped in the built app.

## Fonts: Silkscreen (SIL Open Font License 1.1)

Copyright 2001 The Silkscreen Project Authors (https://github.com/googlefonts/silkscreen).

The font files are bundled through `@fontsource/silkscreen` and are used unmodified. The full OFL text is in `public/licenses/OFL-silkscreen.txt`, which is copied into the build output at `dist/licenses/`. The font is not sold on its own.

## Map data: Natural Earth (public domain)

Country polygons (via `world-atlas`) and the trimmed populated-places list in `src/atlas/data` come from [Natural Earth](https://www.naturalearthdata.com/). Natural Earth data is in the public domain and needs no attribution (statement in `public/licenses/NATURAL-EARTH.txt`, shipped at `dist/licenses/`). Credit is given here as a courtesy.

## Hand landmarker model: Google MediaPipe

The gesture ritual downloads `hand_landmarker.task` at runtime from `storage.googleapis.com/mediapipe-models` (see `MODEL_URL` in `src/interaction/gesture.ts`). The model is not stored in this repository or in the build. The app downloads it from `storage.googleapis.com` only after the user consents, and does not redistribute it in this repository or in the build. The Hugging Face [MediaPipe-HandLandmarker-Full model card](https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full) lists the license as Apache-2.0; this notice states that license as listed on that model card. Google's [Hand Landmarker documentation](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) describes the model. The camera feed is processed in the browser. Anyone redistributing the model file should confirm the current terms at that page. This is a good-faith reading; it is not legal advice.

## Trademarks

Debt Goblin is an original design inspired by 1990s handheld virtual pets. It is not affiliated with, sponsored by, or endorsed by Bandai or any owner of the Tamagotchi trademarks. "Tamagotchi" is a trademark of its owner. The in-app device name GOBLINTCHI is an original name. No Tamagotchi artwork, sprites, sounds, or logos are used; all pet and device art is drawn in code.
