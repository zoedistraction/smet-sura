// Background segmentation client.
// Sends the image to bg-worker.js (ONNX Runtime, off the main thread) and returns
// a soft alpha mask (Uint8Array, W×H, 0–255) at the image's working size.

export const MODEL_INFO = {
  modnet: { size: 512, mb: 26 },
  isnet: { size: 1024, mb: 179 },
};

let worker = null;
let wasmOnly = false; // set after a WebGPU failure; a fresh worker then sticks to the CPU
let seq = 0;

function getWorker() {
  if (!worker) worker = new Worker(new URL("./bg-worker.js", import.meta.url), { type: "module" });
  return worker;
}

function ask(key, pixels, onProgress) {
  const w = getWorker();
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const onMsg = (e) => {
      const m = e.data;
      if (m.id !== id) return;
      if (m.type === "progress") onProgress?.(m.phase, m.value);
      else {
        w.removeEventListener("message", onMsg);
        m.type === "done" ? resolve(m) : reject(new Error(m.message));
      }
    };
    w.addEventListener("message", onMsg);
    w.postMessage({ id, key, pixels, forceWasm: wasmOnly }, [pixels.buffer]);
  });
}

function modelInput(srcCanvas, size) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.imageSmoothingQuality = "high";
  x.drawImage(srcCanvas, 0, 0, size, size);
  return x.getImageData(0, 0, size, size).data;
}

// model-resolution mask -> W×H mask (bilinear, like ImageToolbox)
function upscale(mask, size, W, H) {
  const small = document.createElement("canvas");
  small.width = small.height = size;
  const id = new ImageData(size, size);
  for (let i = 0; i < mask.length; i++) {
    const j = i * 4;
    id.data[j] = id.data[j + 1] = id.data[j + 2] = 255;
    id.data[j + 3] = mask[i];
  }
  small.getContext("2d").putImageData(id, 0, 0);
  const big = document.createElement("canvas");
  big.width = W;
  big.height = H;
  const bx = big.getContext("2d", { willReadFrequently: true });
  bx.imageSmoothingQuality = "high";
  bx.drawImage(small, 0, 0, W, H);
  const d = bx.getImageData(0, 0, W, H).data;
  const out = new Uint8Array(W * H);
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4 + 3];
  return out;
}

export async function segment(key, srcCanvas, W, H, onProgress) {
  const { size } = MODEL_INFO[key];
  let res;
  try {
    res = await ask(key, modelInput(srcCanvas, size), onProgress);
  } catch (err) {
    if (wasmOnly) throw err;
    // WebGPU can fail on some drivers; restart the worker on the CPU and retry once
    console.warn("GPU run failed, retrying on CPU", err);
    worker?.terminate();
    worker = null;
    wasmOnly = true;
    res = await ask(key, modelInput(srcCanvas, size), onProgress);
  }
  onProgress?.("compute", 1);
  return { mask: upscale(res.mask, size, W, H), ep: res.ep };
}

/* ---------------------------------------------------------
   Edge cleanup
   Removes small floating specks and fills tiny pinholes inside the subject.
   Soft edges are left untouched so hair matting keeps its detail.
   --------------------------------------------------------- */
export function refineMask(src, W, H) {
  const N = W * H;
  const out = Uint8Array.from(src);

  const labels = new Int32Array(N);
  const stack = new Int32Array(N);

  // label connected regions where pred(i) is true; returns [sizes, touchesBorder]
  function label(pred) {
    labels.fill(0);
    const sizes = [0];
    const border = [false];
    let next = 1;
    for (let s = 0; s < N; s++) {
      if (labels[s] || !pred(s)) continue;
      let sp = 0, size = 0, edge = false;
      stack[sp++] = s;
      labels[s] = next;
      while (sp) {
        const p = stack[--sp];
        size++;
        const x = p % W, y = (p / W) | 0;
        if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge = true;
        if (x > 0 && !labels[p - 1] && pred(p - 1)) { labels[p - 1] = next; stack[sp++] = p - 1; }
        if (x < W - 1 && !labels[p + 1] && pred(p + 1)) { labels[p + 1] = next; stack[sp++] = p + 1; }
        if (y > 0 && !labels[p - W] && pred(p - W)) { labels[p - W] = next; stack[sp++] = p - W; }
        if (y < H - 1 && !labels[p + W] && pred(p + W)) { labels[p + W] = next; stack[sp++] = p + W; }
      }
      sizes.push(size);
      border.push(edge);
      next++;
    }
    return { sizes, border };
  }

  // specks: foreground islands much smaller than the main subject
  {
    const { sizes } = label((i) => out[i] > 0);
    const largest = sizes.reduce((m, v) => (v > m ? v : m), 0);
    const minKeep = Math.max(N * 0.0015, largest * 0.04);
    for (let i = 0; i < N; i++) if (labels[i] && sizes[labels[i]] < minKeep) out[i] = 0;
  }
  // pinholes: enclosed background pockets that are tiny
  {
    const { sizes, border } = label((i) => out[i] < 128);
    const maxFill = N * 0.0004;
    for (let i = 0; i < N; i++) {
      const l = labels[i];
      if (l && !border[l] && sizes[l] < maxFill) out[i] = 255;
    }
  }
  return out;
}
