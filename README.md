<div align="center">

<img src="public/og.png" alt="SMET-SURA — online file and image tools" width="820" />

# SMET-SURA

**An all-in-one image and file studio that runs entirely in the browser.**
AI background removal, AI upscaling, OCR, file conversion and compression, QR codes, and a game center — with no backend server. Your files never leave your device.

[**🌐 Live site: smet-sura.online**](https://smet-sura.online)

![Status](https://img.shields.io/badge/status-completed-2ea44f)
![JavaScript](https://img.shields.io/badge/JavaScript-ES%20modules-f7df1e?logo=javascript&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-5-646cff?logo=vite&logoColor=white)
![ONNX Runtime Web](https://img.shields.io/badge/ONNX%20Runtime-Web-005ced)
![Firebase Hosting](https://img.shields.io/badge/Firebase-Hosting-ffca28?logo=firebase&logoColor=black)

</div>

---

## Highlights

- **100% client-side.** Every tool runs on the user's own device with WebAssembly, WebGPU and Web Workers. Nothing is uploaded to a server.
- **AI models in the browser.** Background removal (MODNet / ISNet) and 4× upscaling (Real-ESRGAN) run through ONNX Runtime Web, on the GPU when WebGPU is available and on multi-threaded CPU otherwise.
- **Non-blocking UI.** Heavy work happens in Web Workers, so the page stays smooth while models run.
- **Polished front end.** WebGL aurora background, scroll animations (GSAP + Lenis), magnetic and tilt effects, and light and dark themes.

## Features

### 🖼️ Image and file tools

| Tool | What it does |
|---|---|
| **Background removal** | AI cut-out with two models (portrait and general). Includes automatic noise cleanup, edge color de-fringing, brush touch-ups, background replacement, sticker mode and drop shadows. |
| **AI upscale** | Enlarges images 2× or 4× with Real-ESRGAN. |
| **File converter** | PDF ↔ image, image format conversion, icon sizes, and video and audio conversion. |
| **Compression** | Shrinks images, PDFs and videos at three compression levels. |
| **QR code** | Generates styled QR codes (color presets, dot styles, logo) and scans them with the camera. |
| **OCR** | Reads Thai and English text from images (Tesseract.js). |
| **Color palette** | Extracts a color palette from any image. |
| **Watermark** | Adds a text or logo watermark at one of nine positions, anywhere by dragging, or tiled across the image. |

### 🎮 Game center

Chess (with a built-in engine running in a Web Worker), checkers, reversi, tic-tac-toe, word guess, quick math, and Formula Catch. Each game's code loads only when it is opened.

## Tech stack

| Area | Tools |
|---|---|
| Build | Vite, vanilla JavaScript (ES modules), CSS |
| AI and ML | ONNX Runtime Web (WebGPU and WASM), MODNet, ISNet, Real-ESRGAN, Tesseract.js |
| Files and media | pdf-lib, pdf.js, Mediabunny, JSZip |
| QR | qr-code-styling, jsQR |
| Animation | GSAP, Lenis, WebGL |
| Hosting | Firebase Hosting (with COOP and COEP headers for multi-threaded WASM) |

## Team

| Name | Role |
|---|---|
| ปรเมษฐ์ พริ้งเพราะ ([@zoedistraction](https://github.com/zoedistraction)) | Project Lead |
| กิตติภัท ชุมศรี | Frontend Developer |
| ธิติวรรธ มีแก้ว | UI / Motion Designer |
| อัยการ ศรีสุข | AI & Tools Developer |
| วีรภัท บุญยืน | QA & Content |

## Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

To deploy your own copy to Firebase Hosting:

```bash
npx firebase-tools login
npx firebase-tools use --add
npm run deploy
```

## Bus music queue

Choose the screen for each bus ([player 1](https://smet-sura.online/music/player), [player 2](https://smet-sura.online/music2/player2), or [player 3](https://smet-sura.online/music3/player3)). The QR on each screen links to its own request page ([playlist 1](https://smet-sura.online/music/), [playlist 2](https://smet-sura.online/music2), or [playlist 3](https://smet-sura.online/music3)). Each Firestore queue and optional PIN lock work independently. Passengers can paste a YouTube link or search by name without signing into an account.

Set `VITE_BUS_YOUTUBE_KEY` in `.env.production.local` to enable in-page search. Build with `npm run build` and deploy with `npx firebase-tools deploy --only hosting,firestore:rules --project smet-sura`.

## Technical notes

- Background removal models come from the [ImageToolbox](https://github.com/T8RIN/ImageToolbox) model library (`huggingface.co/T8RIN/imagetoolbox-models`). They download once on first use and are then cached by the browser.

  | Model | Best for | Size | Runs on |
  |---|---|---|---|
  | MODNet portrait matting | People and hair (default) | 26 MB | GPU (WebGPU) if available, otherwise CPU |
  | ISNet general | Objects, animals, food | 179 MB | Multi-threaded CPU |

- ISNet needs 0.5 subtracted from each pixel before inference; otherwise the subject comes out partly transparent.
- BiRefNet and InSPyReNet were tested but are too large to run in a browser.
- `public/ort/` holds the ONNX Runtime files. They must be served from the same domain as the site for multi-threading to work, which is why `firebase.json` and `vite.config.js` set the COOP and COEP headers.

## Project structure

```
index.html              Page layout
src/style.css           Theme, colors and animations (colors live in :root at the top)
src/main.js             Intro, smooth scroll, scroll animations, theme toggle
src/fx/                 WebGL aurora background, cursor, magnetic and tilt effects
src/tools/              One module per tool (removebg, upscale, converter, compress, qr, ocr, ...)
src/tools/*-worker.js   Web Workers that load and run the AI models
src/games/              Game center: one module per game, plus the chess engine
src/team.js             Team member cards
```
