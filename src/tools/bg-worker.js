// Background-removal worker.
// Models come from ImageToolbox's model collection (huggingface.co/T8RIN/imagetoolbox-models)
// and are run with ONNX Runtime Web, entirely off the main thread.
import * as ort from "onnxruntime-web/webgpu";

const BASE = "https://huggingface.co/T8RIN/imagetoolbox-models/resolve/main/";
const CACHE = "smet-models-v1";

// size  = input resolution the model was trained at (from ImageToolbox)
// norm  = input normalisation. ImageToolbox feeds RGB/255 to every model; in our tests
//         ISNet needs x-0.5 or the subject comes out partly transparent.
// eps   = execution providers to try, in order (ISNet uses an op WebGPU can't run)
export const MODELS = {
  modnet: { file: "modnet_portrait_matting.onnx", size: 512, norm: "none", eps: ["webgpu", "wasm"] },
  isnet: { file: "isnet-general-use.onnx", size: 1024, norm: "half", eps: ["wasm"] },
};

ort.env.logLevel = "error"; // ORT prints harmless node-placement notices as console errors otherwise
ort.env.wasm.wasmPaths = new URL("/ort/", self.location.origin).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, self.navigator.hardwareConcurrency || 2) : 1;

const sessions = {};

async function fetchModel(key, id) {
  const url = BASE + MODELS[key].file;
  let cache = null;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) return new Uint8Array(await hit.arrayBuffer());
  } catch {
    /* Cache API unavailable (private mode) — just download */
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed: ${res.status}`);
  const total = +res.headers.get("content-length") || 0;
  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    if (total) self.postMessage({ id, type: "progress", phase: "fetch", value: loaded / total });
  }
  const blob = new Blob(chunks);
  try { await cache?.put(url, new Response(blob)); } catch { /* quota — fine */ }
  return new Uint8Array(await blob.arrayBuffer());
}

async function getSession(key, id, forceWasm) {
  const slot = key + (forceWasm ? ":wasm" : "");
  if (sessions[slot]) return sessions[slot];
  const bytes = await fetchModel(key, id);
  self.postMessage({ id, type: "progress", phase: "init", value: 0 });
  const eps = forceWasm ? ["wasm"] : MODELS[key].eps;
  let lastErr;
  for (const ep of eps) {
    try {
      const s = await ort.InferenceSession.create(bytes, { executionProviders: [ep], graphOptimizationLevel: "all" });
      sessions[slot] = { s, ep };
      return sessions[slot];
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

async function run(key, pixels, id, forceWasm) {
  const { size, norm } = MODELS[key];
  const { s, ep } = await getSession(key, id, forceWasm);
  self.postMessage({ id, type: "progress", phase: "compute", value: 0, ep });

  const N = size * size;
  const input = new Float32Array(3 * N);
  const shift = norm === "half" ? 0.5 : 0;
  for (let i = 0; i < N; i++) {
    input[i] = pixels[i * 4] / 255 - shift;
    input[N + i] = pixels[i * 4 + 1] / 255 - shift;
    input[2 * N + i] = pixels[i * 4 + 2] / 255 - shift;
  }
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, size, size]) });
  const o = out[s.outputNames[0]].data;
  const mask = new Uint8ClampedArray(N);
  for (let i = 0; i < N; i++) mask[i] = o[i] * 255 + 0.5;
  return { mask, ep };
}

self.onmessage = async (e) => {
  const { id, key, pixels, forceWasm } = e.data;
  try {
    const { mask, ep } = await run(key, pixels, id, forceWasm);
    self.postMessage({ id, type: "done", mask, ep }, [mask.buffer]);
  } catch (err) {
    self.postMessage({ id, type: "error", message: String(err?.message || err) });
  }
};
