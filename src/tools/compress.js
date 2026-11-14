import { toast, downloadBlob, wireDrop } from "../fx/interact.js";
import { initChips } from "../fx/seg.js";

// q = image quality, maxSide = longest side in px, pdfScale = render scale for PDF pages (1 = 72 dpi)
// video: vSide = longest side of the output video, vBitrate = target video bitrate (bits/s)
const LEVELS = {
  low: { q: 0.85, maxSide: 3200, pdfScale: 1.75, vSide: 1920, vBitrate: 4_000_000 },
  mid: { q: 0.72, maxSide: 2200, pdfScale: 1.4, vSide: 1280, vBitrate: 2_000_000 },
  high: { q: 0.55, maxSide: 1500, pdfScale: 1.05, vSide: 854, vBitrate: 800_000 },
};
const isPdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
const isVideo = (f) => f.type.startsWith("video/") || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name);

export function initCompress() {
  const $ = (id) => document.getElementById(id);
  const drop = $("cp-drop");
  const input = $("cp-input");
  const list = $("cp-files");
  const runBtn = $("cp-run");
  const results = $("cp-results");
  const grid = $("cp-grid");
  const zipBtn = $("cp-zip");
  const st = { level: "mid", files: [], out: [] };

  initChips($("cp-levels"), (c) => (st.level = c.dataset.level));

  wireDrop(drop, input, (files) => {
    const ok = files.filter((f) => isPdf(f) || isVideo(f) || f.type.startsWith("image/"));
    if (ok.length < files.length) toast("รองรับเฉพาะไฟล์ภาพ PDF และวิดีโอ");
    ok.forEach((file) => st.files.push({ file, thumb: file.type.startsWith("image/") ? URL.createObjectURL(file) : null }));
    renderList();
  });

  function renderList() {
    list.innerHTML = "";
    st.files.forEach((f, i) => {
      const li = document.createElement("li");
      li.innerHTML = `
        <span class="idx">${String(i + 1).padStart(2, "0")}</span>
        ${f.thumb ? `<img class="thumb" src="${f.thumb}" alt="" />` : `<span class="thumb">${isVideo(f.file) ? "VIDEO" : "PDF"}</span>`}
        <span class="name"></span>
        <span class="acts"><button data-a="del" title="ลบ" aria-label="ลบไฟล์"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></span>`;
      const name = li.querySelector(".name");
      name.textContent = f.file.name;
      const small = document.createElement("small");
      small.textContent = fmtSize(f.file.size);
      name.appendChild(small);
      li.querySelector("[data-a=del]").addEventListener("click", () => {
        if (f.thumb) URL.revokeObjectURL(f.thumb);
        st.files.splice(i, 1);
        renderList();
      });
      list.appendChild(li);
    });
    runBtn.disabled = st.files.length === 0;
  }

  runBtn.addEventListener("click", async () => {
    if (!st.files.length) return;
    runBtn.disabled = true;
    const label = runBtn.querySelector("span");
    const orig = label.textContent;
    clearResults();
    try {
      const L = LEVELS[st.level];
      let i = 0;
      for (const { file } of st.files) {
        label.textContent = `กำลังบีบอัด ${++i}/${st.files.length}`;
        let blob, name;
        if (isPdf(file)) ({ blob, name } = await compressPdf(file, L, (p, n) => (label.textContent = `กำลังบีบอัด ${i}/${st.files.length} · หน้า ${p}/${n}`)));
        else if (isVideo(file)) ({ blob, name } = await compressVideo(file, L, (p) => (label.textContent = `กำลังบีบอัดวิดีโอ ${i}/${st.files.length} · ${Math.round(p * 100)}%`)));
        else ({ blob, name } = await compressImage(file, L));
        // never hand back something bigger than what came in
        if (blob.size >= file.size) { blob = file; name = file.name; }
        addResult(blob, name, file.size, isPdf(file) ? "pdf" : isVideo(file) ? "video" : "image");
      }
      $("cp-results-title").textContent = `ผลลัพธ์ ${st.out.length} ไฟล์`;
      zipBtn.hidden = st.out.length < 2;
      results.hidden = false;
      window.smetScroll?.(results);
      const before = st.out.reduce((a, o) => a + o.before, 0);
      const after = st.out.reduce((a, o) => a + o.blob.size, 0);
      toast(`บีบอัดไฟล์เรียบร้อย ลดขนาดรวม ${pct(before, after)}% (${fmtSize(before)} → ${fmtSize(after)})`, 3500);
    } catch (err) {
      console.error(err);
      toast(err?.userMessage || "ไม่สามารถบีบอัดไฟล์ได้ ไฟล์อาจเสียหายหรือมีการตั้งรหัสผ่าน", 4500);
    } finally {
      label.textContent = orig;
      runBtn.disabled = false;
    }
  });

  function addResult(blob, name, before, kind) {
    st.out.push({ blob, name, before });
    const card = document.createElement("div");
    card.className = "result";
    card.style.animationDelay = `${Math.min(st.out.length, 12) * 0.05}s`;
    const preview =
      kind === "pdf" ? `<div class="result__pdfthumb">PDF</div>`
      : kind === "video" ? `<video class="result__video" muted playsinline controls preload="metadata"></video>`
      : `<img alt="" loading="lazy" />`;
    card.innerHTML = `${preview}
      <div class="result__bar result__bar--stack">
        <span class="result__name"></span>
        <span class="result__size"></span>
        <span class="result__row"><b class="result__save"></b><a href="#">ดาวน์โหลด</a></span>
      </div>`;
    if (kind !== "pdf") card.querySelector(kind === "video" ? "video" : "img").src = URL.createObjectURL(blob);
    card.querySelector(".result__name").textContent = name;
    card.querySelector(".result__name").title = name;
    card.querySelector(".result__size").textContent = `${fmtSize(before)} → ${fmtSize(blob.size)}`;
    const saved = pct(before, blob.size);
    card.querySelector(".result__save").textContent = saved > 0 ? `−${saved}%` : "ขนาดเท่าเดิม";
    card.querySelector("a").addEventListener("click", (e) => { e.preventDefault(); downloadBlob(blob, name); });
    grid.appendChild(card);
  }

  function clearResults() {
    grid.querySelectorAll("img, video").forEach((m) => URL.revokeObjectURL(m.src));
    grid.innerHTML = "";
    st.out = [];
    results.hidden = true;
  }

  zipBtn.addEventListener("click", async () => {
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    st.out.forEach(({ blob, name }) => zip.file(name, blob));
    downloadBlob(await zip.generateAsync({ type: "blob" }), "smetsura-compressed.zip");
  });
}

async function compressImage(file, L) {
  const img = await loadImage(URL.createObjectURL(file));
  const k = Math.min(1, L.maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const x = c.getContext("2d", { willReadFrequently: true });
  x.imageSmoothingQuality = "high";
  x.drawImage(img, 0, 0, c.width, c.height);
  // keep JPG/WEBP as they are; other formats -> JPG, or WEBP when they have transparency
  let type, ext;
  if (file.type === "image/jpeg") [type, ext] = ["image/jpeg", "jpg"];
  else if (file.type === "image/webp") [type, ext] = ["image/webp", "webp"];
  else if (hasTransparency(x, c.width, c.height)) [type, ext] = ["image/webp", "webp"];
  else [type, ext] = ["image/jpeg", "jpg"];
  if (type === "image/jpeg") {
    x.globalCompositeOperation = "destination-over";
    x.fillStyle = "#fff";
    x.fillRect(0, 0, c.width, c.height);
  }
  const blob = await toBlob(c, type, L.q);
  return { blob, name: `${file.name.replace(/\.[^.]+$/, "")}-compressed.${ext}` };
}

async function compressPdf(file, L, onPage) {
  const pdfjs = await import("pdfjs-dist");
  const { default: workerUrl } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const { PDFDocument } = await import("pdf-lib");
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const out = await PDFDocument.create();
  for (let p = 1; p <= doc.numPages; p++) {
    onPage(p, doc.numPages);
    const page = await doc.getPage(p);
    const size = page.getViewport({ scale: 1 }); // original page size in points
    const vp = page.getViewport({ scale: L.pdfScale });
    const c = document.createElement("canvas");
    c.width = Math.ceil(vp.width);
    c.height = Math.ceil(vp.height);
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, c.width, c.height);
    // "print" intent renders without waiting on animation frames, so it keeps going in background tabs
    await page.render({ canvasContext: x, viewport: vp, intent: "print" }).promise;
    const jpg = await out.embedJpg(new Uint8Array(await (await toBlob(c, "image/jpeg", L.q)).arrayBuffer()));
    out.addPage([size.width, size.height]).drawImage(jpg, { x: 0, y: 0, width: size.width, height: size.height });
    page.cleanup();
  }
  doc.destroy();
  out.setProducer("SMET-SURA");
  const blob = new Blob([await out.save()], { type: "application/pdf" });
  return { blob, name: `${file.name.replace(/\.pdf$/i, "")}-compressed.pdf` };
}

// Re-encode a video with the browser's own encoder (WebCodecs) via Mediabunny:
// fast, hardware-accelerated where available, nothing leaves the device.
async function compressVideo(file, L, onProgress) {
  const mb = await import("mediabunny");
  const fail = (msg) => Object.assign(new Error(msg), { userMessage: msg });
  if (typeof VideoEncoder === "undefined") throw fail("เบราว์เซอร์นี้ไม่รองรับการบีบอัดวิดีโอ กรุณาใช้ Google Chrome หรือ Microsoft Edge");

  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track) throw fail("ไม่พบภาพวิดีโอในไฟล์นี้");
  const w = track.displayWidth, h = track.displayHeight;
  const k = Math.min(1, L.vSide / Math.max(w, h));
  const even = (n) => Math.max(2, Math.round(n / 2) * 2);
  const outW = even(w * k), outH = even(h * k);

  const codec = await mb.getFirstEncodableVideoCodec(["avc", "vp9", "av1", "hevc"], { width: outW, height: outH, bitrate: L.vBitrate });
  if (!codec) throw fail("เบราว์เซอร์นี้ไม่สามารถเข้ารหัสวิดีโอได้ กรุณาใช้ Google Chrome หรือ Microsoft Edge");

  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() });
  const conversion = await mb.Conversion.init({
    input,
    output,
    video: { width: outW, height: outH, fit: "contain", codec, bitrate: L.vBitrate, forceTranscode: true },
    // audio: no options -> copied as-is when possible, re-encoded only if MP4 can't hold it
  });
  if (!conversion.isValid) throw fail("ไม่สามารถบีบอัดวิดีโอนี้ได้ รูปแบบไฟล์อาจไม่รองรับ");
  conversion.onProgress = (p) => onProgress(p);
  await conversion.execute();
  const blob = new Blob([output.target.buffer], { type: "video/mp4" });
  return { blob, name: `${file.name.replace(/\.[^.]+$/, "")}-compressed.mp4` };
}

function toBlob(canvas, type, q) {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), type, q));
}
function loadImage(src) {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}
function pct(before, after) {
  return Math.max(0, Math.round((1 - after / before) * 100));
}
function hasTransparency(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h).data;
  for (let i = 3; i < d.length; i += 16) if (d[i] < 250) return true; // sample every 4th pixel
  return false;
}
function fmtSize(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}
