// Upscale worker: Real-ESRGAN models (from ImageToolbox's collection on Hugging Face)
// run tile by tile with ONNX Runtime Web, off the main thread.
import * as ort from "onnxruntime-web/webgpu";

const BASE = "https://huggingface.co/T8RIN/imagetoolbox-models/resolve/main/onnx/enhance/upscale/";
const CACHE = "smet-models-v1";
export const UPSCALE_MODELS = {
  photo: { file: "RealESRGAN-x4v3.ort", scale: 4 },
  anime: { file: "RealESRGAN_x4plus_anime_6B.ort", scale: 4 },
};

ort.env.logLevel = "error";
ort.env.wasm.wasmPaths = new URL("/ort/", self.location.origin).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, self.navigator.hardwareConcurrency || 2) : 1;

const sessions = {};
let gpuBroken = false;
const HAS_F16 = typeof Float16Array !== "undefined";
const post = (id, phase, value, extra) => self.postMessage({ id, type: "progress", phase, value, ...extra });

async function fetchModel(key, id) {
  const url = BASE + UPSCALE_MODELS[key].file;
  let cache = null;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) return new Uint8Array(await hit.arrayBuffer());
  } catch {}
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
    if (total) post(id, "fetch", loaded / total);
  }
  const blob = new Blob(chunks);
  try { await cache?.put(url, new Response(blob)); } catch {}
  return new Uint8Array(await blob.arrayBuffer());
}

async function getSession(key, id, forceWasm) {
  const slot = key + (forceWasm ? ":wasm" : "");
  if (sessions[slot]) return sessions[slot];
  const bytes = await fetchModel(key, id);
  post(id, "init", 0);
  let lastErr;
  // these models are fp16: WebGPU only works when the GPU supports f16 shaders
  let gpuOk = false;
  try { gpuOk = !!(await self.navigator.gpu?.requestAdapter())?.features.has("shader-f16"); } catch {}
  for (const ep of forceWasm || !gpuOk ? ["wasm"] : ["webgpu", "wasm"]) {
    try {
      const s = await ort.InferenceSession.create(bytes, { executionProviders: [ep], graphOptimizationLevel: "all" });
      const meta = s.inputMetadata?.[0];
      const half = meta?.type === "float16";
      sessions[slot] = { s, ep, half };
      return sessions[slot];
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

// float32 <-> float16 (IEEE half) for models exported in fp16
const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
function toHalf(v) {
  f32[0] = v;
  const x = u32[0];
  const sign = (x >>> 16) & 0x8000;
  let exp = ((x >>> 23) & 0xff) - 127 + 15;
  const man = x & 0x7fffff;
  if (exp <= 0) return sign;
  if (exp >= 31) return sign | 0x7c00;
  return sign | (exp << 10) | (man >>> 13);
}
function fromHalf(h) {
  const sign = h & 0x8000 ? -1 : 1;
  const exp = (h >>> 10) & 0x1f;
  const man = h & 0x3ff;
  if (exp === 0) return sign * man * 2 ** -24;
  if (exp === 31) return man ? NaN : sign * Infinity;
  return sign * (1 + man / 1024) * 2 ** (exp - 15);
}

async function upscale({ id, key, width: W, height: H, pixels, forceWasm }) {
  const { s, ep, half } = await getSession(key, id, forceWasm || gpuBroken);
  const S = UPSCALE_MODELS[key].scale;
  const OW = W * S, OH = H * S;
  const out = new Uint8ClampedArray(OW * OH * 4);
  // tiles with an overlapping margin so seams don't show
  const TILE = ep === "webgpu" ? 256 : 128;
  const PAD = 12;
  const cols = Math.ceil(W / TILE), rows = Math.ceil(H / TILE);
  const total = cols * rows;
  let done = 0;
  post(id, "compute", 0, { ep });
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      const x0 = tx * TILE, y0 = ty * TILE;
      const x1 = Math.min(W, x0 + TILE), y1 = Math.min(H, y0 + TILE);
      const px0 = Math.max(0, x0 - PAD), py0 = Math.max(0, y0 - PAD);
      const px1 = Math.min(W, x1 + PAD), py1 = Math.min(H, y1 + PAD);
      const tw = px1 - px0, th = py1 - py0, N = tw * th;
      const data = half ? (HAS_F16 ? new Float16Array(3 * N) : new Uint16Array(3 * N)) : new Float32Array(3 * N);
      for (let y = 0; y < th; y++) {
        for (let x = 0; x < tw; x++) {
          const si = ((py0 + y) * W + px0 + x) * 4, di = y * tw + x;
          for (let c = 0; c < 3; c++) {
            const v = pixels[si + c] / 255;
            data[c * N + di] = half && !HAS_F16 ? toHalf(v) : v;
          }
        }
      }
      const feeds = { [s.inputNames[0]]: new ort.Tensor(half ? "float16" : "float32", data, [1, 3, th, tw]) };
      const res = (await s.run(feeds))[s.outputNames[0]];
      const o = res.data;
      // some GPUs return an all-black result for these fp16 models: detect it on the first tile and use the CPU instead
      if (!done && ep === "webgpu") {
        let inMax = 0, outMax = 0;
        for (let i = 0; i < data.length; i += 7) inMax = Math.max(inMax, +data[i]);
        for (let i = 0; i < o.length; i += 7) outMax = Math.max(outMax, +o[i]);
        if (inMax > 0.05 && !(outMax > 0.01)) throw new Error("webgpu-blank");
      }
      const ow = tw * S, oh = th * S, ON = ow * oh;
      const isHalf = o instanceof Uint16Array; // raw half bits (no native Float16Array)
      // copy only the un-padded centre of this tile into the output
      const cx0 = (x0 - px0) * S, cy0 = (y0 - py0) * S;
      const cw = (x1 - x0) * S, ch = (y1 - y0) * S;
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          const si = (cy0 + y) * ow + cx0 + x;
          const di = ((y0 * S + y) * OW + x0 * S + x) * 4;
          for (let c = 0; c < 3; c++) {
            const v = isHalf ? fromHalf(o[c * ON + si]) : o[c * ON + si];
            out[di + c] = v * 255;
          }
          out[di + 3] = 255;
        }
      }
      res.dispose?.();
      done++;
      post(id, "compute", done / total, { ep });
    }
  }
  return { out, width: OW, height: OH, ep };
}

self.onmessage = async (e) => {
  const msg = e.data;
  if (msg.id == null) return;
  try {
    const r = await upscale(msg);
    self.postMessage({ id: msg.id, type: "done", ...r }, [r.out.buffer]);
  } catch (err) {
    if (!msg.forceWasm) {
      // WebGPU can fail (or return a blank image) on some GPUs — retry once on the CPU
      gpuBroken = true;
      try {
        const r = await upscale({ ...msg, forceWasm: true });
        self.postMessage({ id: msg.id, type: "done", ...r }, [r.out.buffer]);
        return;
      } catch (err2) {
        err = err2;
      }
    }
    self.postMessage({ id: msg.id, type: "error", message: String(err?.message || err) });
  }
};
