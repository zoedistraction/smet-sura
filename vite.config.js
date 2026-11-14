import { defineConfig } from "vite";

// Cross-origin isolation lets ONNX Runtime use several CPU threads (SharedArrayBuffer).
// "credentialless" keeps Google Fonts and the Hugging Face model downloads working.
const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "credentialless",
};

export default defineConfig({
  server: { port: 5173, strictPort: true, headers: isolation },
  preview: { headers: isolation },
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  worker: { format: "es" },
  build: { target: "es2022", chunkSizeWarningLimit: 2000 },
});
