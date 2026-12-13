import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// Cross-origin isolation lets ONNX Runtime use several CPU threads (SharedArrayBuffer).
// "credentialless" keeps Google Fonts and the Hugging Face model downloads working.
const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "credentialless",
};

function musicRoute(server) {
  server.middlewares.use((req, _res, next) => {
    if (/^\/(?:music\/player|music2(?:\/player2)?|music3(?:\/player3)?)\/?(?:\?|$)/.test(req.url)) req.url = "/music/index.html";
    next();
  });
}

export default defineConfig({
  plugins: [{ name: "music-route", configureServer: musicRoute, configurePreviewServer: musicRoute }],
  server: { port: 5173, strictPort: true, headers: isolation },
  preview: { headers: isolation },
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  worker: { format: "es" },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        music: fileURLToPath(new URL("./music/index.html", import.meta.url)),
      },
    },
  },
});
