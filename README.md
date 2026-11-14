# SMET-SURA

A smart image studio: AI background removal, stickers, PDF/image conversion, a QR generator, and mini games.
Everything runs in the browser, with no backend server required.

## Run locally

```bash
npm install
npm run dev
```
Open http://localhost:5173

## Adding member photos

The member cards already have a drawn suit body, so you only need to add a **face photo**.

1. Remove the background from the face photo (showing down to the neck or shoulders) using this site's "Remove Background" page. Choose the portrait model, then download the PNG.
2. Put the file in `public/team/`, e.g. `public/team/face1.png`.
3. Edit the `MEMBERS` variable in `src/team.js`: name, nickname, position, and `face: "/team/face1.png"`.

The site automatically finds the head and neck, trims off the original shoulders/clothing, and tucks the neck under the collar. If it still doesn't fit well, adjust `fit` (`scale`, `x`, `y`).

## Deploy to Firebase Hosting

1. Create a project at https://console.firebase.google.com (e.g. named `smet-sura`).
2. In this folder:

```bash
npx firebase-tools login
npx firebase-tools use --add
npm run deploy
```

The site will be live at `https://<project-id>.web.app`

## Background removal

Uses models from the [ImageToolbox](https://github.com/T8RIN/ImageToolbox) app's model library (`huggingface.co/T8RIN/imagetoolbox-models`), run with ONNX Runtime Web inside a Web Worker (so the page doesn't freeze).

| Model | Best for | Size | Runs on |
|---|---|---|---|
| MODNet portrait matting | People, hair (default) | 26 MB | GPU (WebGPU) if available, otherwise CPU |
| ISNet general | Objects, animals, food | 179 MB | Multi-threaded CPU |

- Models are downloaded once on first use, then stored in the browser cache. **Open the site and try both models before presenting.**
- ISNet requires subtracting 0.5 from the pixels before feeding them into the model (ImageToolbox doesn't do this); otherwise the subject comes out partially transparent.
- ImageToolbox's BiRefNet / InSPyReNet models are too large to run in a browser (not enough memory).
- The files in `public/ort/` are the ONNX runtime (copied from `node_modules/onnxruntime-web/dist`). They must be served from the same domain as the site for multi-threading to work.
- `firebase.json` and `vite.config.js` already set the COOP/COEP headers (required for multi-threading).

## Project structure

```
index.html             Entire page layout
src/style.css          Theme, colors, animations (edit colors in :root at the very top)
src/main.js            Intro, smooth scroll, scroll animations, theme toggle
src/fx/                Aurora background (WebGL), cursor, magnetic, tilt effects
src/tools/removebg.js  Background removal + brush + stickers + background replacement
src/tools/segment.js   Sends images to the worker + noise cleanup
src/tools/bg-worker.js Loads/caches models + runs ONNX
src/tools/converter.js PDF ↔ image conversion, image format conversion
src/tools/qr.js        QR Generator
src/tools/game.js      Formula Catch game
src/team.js            Member data + scrolling strip
```
