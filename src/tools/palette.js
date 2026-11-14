import { toast, wireDrop, onPaste } from "../fx/interact.js";
import { initChips } from "../fx/seg.js";

// Colour palette: k-means (k-means++ seeding) on a downscaled copy of the image, plus a click-to-pick eyedropper.
export function initPalette() {
  const $ = (id) => document.getElementById(id);
  const drop = $("pal-drop");
  const stage = $("pal-stage");
  const canvas = $("pal-canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const loupe = $("pal-loupe");
  const list = $("pal-list");
  const copyAll = $("pal-copy");
  const newBtn = $("pal-new");
  let n = 8;
  let pixels = null;
  let palette = [];

  initChips($("pal-count"), (c) => { n = +c.dataset.n; if (pixels) render(); });

  const load = async (files) => {
    const f = files.find((x) => x.type.startsWith("image/"));
    if (!f) return toast("กรุณาเลือกไฟล์รูปภาพ");
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const max = 1400;
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.round(img.naturalWidth * k);
      canvas.height = Math.round(img.naturalHeight * k);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      // sample for clustering
      const s = Math.min(1, 160 / Math.max(canvas.width, canvas.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(canvas.width * s));
      c.height = Math.max(1, Math.round(canvas.height * s));
      c.getContext("2d").drawImage(canvas, 0, 0, c.width, c.height);
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      pixels = [];
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 125) pixels.push([d[i], d[i + 1], d[i + 2]]);
      drop.hidden = true;
      stage.hidden = false;
      newBtn.hidden = false;
      render();
    };
    img.onerror = () => toast("ไม่สามารถอ่านไฟล์ภาพนี้ได้");
    img.src = url;
  };
  wireDrop(drop, $("pal-input"), load);
  onPaste("palette", (f) => load([f]));

  newBtn.addEventListener("click", () => $("pal-input").click());

  function render() {
    palette = kmeans(pixels, n);
    list.innerHTML = `<div class="pal__bar">${palette.map((p) => `<span style="background:${hex(p.c)}"></span>`).join("")}</div>`;
    palette.forEach((p) => {
      const b = document.createElement("button");
      b.className = "pal__row";
      const h = hex(p.c);
      b.innerHTML = `<span class="pal__sw" style="background:${h}"></span><span><strong>${h}</strong><small>rgb(${p.c.join(", ")})</small></span><em>${Math.round(p.share * 100)}%</em>`;
      b.addEventListener("click", () => copy(h));
      list.appendChild(b);
    });
    copyAll.disabled = false;
  }

  copyAll.addEventListener("click", () => copy(palette.map((p) => hex(p.c)).join("\n"), "คัดลอกรหัสสีทั้งหมดแล้ว"));

  // eyedropper
  const pick = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * canvas.width);
    const y = Math.floor(((e.clientY - r.top) / r.height) * canvas.height);
    if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return null;
    const sr = stage.getBoundingClientRect();
    loupe.style.left = `${e.clientX - sr.left}px`;
    loupe.style.top = `${e.clientY - sr.top}px`;
    const d = ctx.getImageData(x, y, 1, 1).data;
    loupe.style.background = `rgb(${d[0]},${d[1]},${d[2]})`;
    return [d[0], d[1], d[2]];
  };
  canvas.addEventListener("pointermove", (e) => { if (pick(e)) loupe.style.opacity = 1; });
  canvas.addEventListener("pointerleave", () => (loupe.style.opacity = 0));
  canvas.addEventListener("click", (e) => {
    const c = pick(e);
    if (!c) return;
    const h = hex(c);
    $("pal-picked").hidden = false;
    $("pal-picked-sw").style.background = h;
    $("pal-picked-hex").textContent = h;
    $("pal-picked-rgb").textContent = `rgb(${c.join(", ")})`;
    copy(h);
  });
  $("pal-picked-copy").addEventListener("click", () => copy($("pal-picked-hex").textContent));
}

async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg || `คัดลอก ${text} แล้ว`); }
  catch { toast(text); }
}

const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();

function kmeans(px, k) {
  if (!px.length) return [];
  k = Math.min(k, px.length);
  const dist = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  // deterministic k-means++ seeding (farthest-point after the mean)
  const mean = [0, 1, 2].map((i) => px.reduce((s, p) => s + p[i], 0) / px.length);
  const centers = [px.reduce((best, p) => (dist(p, mean) < dist(best, mean) ? p : best), px[0]).slice()];
  const dmin = px.map((p) => dist(p, centers[0]));
  while (centers.length < k) {
    let bi = 0;
    for (let i = 1; i < px.length; i++) if (dmin[i] > dmin[bi]) bi = i;
    centers.push(px[bi].slice());
    for (let i = 0; i < px.length; i++) dmin[i] = Math.min(dmin[i], dist(px[i], px[bi]));
  }
  const assign = new Int32Array(px.length);
  for (let iter = 0; iter < 12; iter++) {
    const sum = centers.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < px.length; i++) {
      let b = 0, bd = Infinity;
      for (let j = 0; j < centers.length; j++) { const d = dist(px[i], centers[j]); if (d < bd) { bd = d; b = j; } }
      assign[i] = b;
      const s = sum[b]; s[0] += px[i][0]; s[1] += px[i][1]; s[2] += px[i][2]; s[3]++;
    }
    sum.forEach((s, j) => { if (s[3]) centers[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  const counts = new Array(centers.length).fill(0);
  assign.forEach((a) => counts[a]++);
  return centers
    .map((c, j) => ({ c: c.map((v) => Math.round(v)), share: counts[j] / px.length }))
    .filter((p) => p.share >= 0.015)
    .sort((a, b) => b.share - a.share);
}
