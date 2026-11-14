import { toast, downloadBlob, wireDrop } from "../fx/interact.js";
import { initChips } from "../fx/seg.js";

/* =========================================================
   Any-to-any file converter (everything runs in the browser)
   - images  : decode with the browser, encode PNG/JPG/WEBP natively,
               BMP and ICO with small hand-written encoders, PDF with pdf-lib
   - PDF     : render pages with pdf.js, or pull out the text
   - video / audio : remux / re-encode with Mediabunny (WebCodecs)
   - data    : CSV <-> JSON
   ========================================================= */

const GROUPS = [
  { key: "image", label: "รูปภาพ", fmts: ["png", "jpg", "jpeg", "webp", "gif", "bmp", "ico", "svg", "avif"] },
  { key: "doc", label: "เอกสาร", fmts: ["pdf"] },
  { key: "video", label: "วิดีโอ", fmts: ["mp4", "mov", "webm", "mkv"] },
  { key: "audio", label: "เสียง", fmts: ["mp3", "wav", "m4a", "ogg", "flac", "aac"] },
  { key: "data", label: "ข้อมูล", fmts: ["csv", "json"] },
];
const groupOf = (fmt) => GROUPS.find((g) => g.fmts.includes(fmt))?.key;
const TARGETS = {
  image: ["png", "jpg", "jpeg", "webp", "bmp", "ico", "pdf"],
  doc: ["png", "jpg", "jpeg", "webp", "txt"],
  video: ["mp4", "webm", "mov", "mkv", "mp3", "wav", "m4a"],
  audio: ["mp3", "wav", "m4a", "ogg"],
  csv: ["json"],
  json: ["csv"],
};
const targetsFor = (from) => (TARGETS[from] || TARGETS[groupOf(from)] || []).filter((t) => t !== from);
const AUDIO_OUT = ["mp3", "wav", "m4a", "ogg"];
const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };
const extOf = (name) => (name.match(/\.([a-z0-9]+)$/i)?.[1] || "").toLowerCase();
const baseOf = (name) => name.replace(/\.[^.]+$/, "");

export function initConverter() {
  const $ = (id) => document.getElementById(id);
  const drop = $("cv-drop");
  const input = $("cv-input");
  const list = $("cv-files");
  const runBtn = $("cv-run");
  const results = $("cv-results");
  const grid = $("cv-grid");
  const zipBtn = $("cv-zip");
  const fromBox = $("cv-from");
  const toBox = $("cv-to");

  const st = { from: "pdf", to: "png", scale: 2, page: "fit", quality: 92, ico: "all", res: "keep", abr: 192000, files: [], out: [] };

  /* ---------- pickers ---------- */
  fromBox.innerHTML = GROUPS.map(
    (g) => `<div class="cvx__group"><span class="cvx__glabel">${g.label}</span>${g.fmts
      .map((f) => `<button class="chip" data-from="${f}">${f.toUpperCase()}</button>`)
      .join("")}</div>`
  ).join("");
  fromBox.addEventListener("click", (e) => {
    const b = e.target.closest("[data-from]");
    if (b) setFrom(b.dataset.from);
  });
  toBox.addEventListener("click", (e) => {
    const b = e.target.closest("[data-to]");
    if (!b) return;
    st.to = b.dataset.to;
    renderTo();
    applyOptions();
    renderList();
  });

  function setFrom(fmt, keepFiles = false) {
    const changedGroup = groupOf(fmt) !== groupOf(st.from);
    st.from = fmt;
    if (!targetsFor(fmt).includes(st.to)) st.to = targetsFor(fmt)[0];
    fromBox.querySelectorAll("[data-from]").forEach((b) => b.classList.toggle("is-active", b.dataset.from === fmt));
    renderTo();
    if (changedGroup && !keepFiles) {
      st.files.forEach((f) => f.thumb && URL.revokeObjectURL(f.thumb));
      st.files = [];
      clearResults();
    }
    const g = groupOf(fmt);
    input.accept = g === "image" ? "image/*,.svg,.ico,.avif" : g === "video" ? "video/*,.mkv" : g === "audio" ? "audio/*,.flac,.aac,.m4a" : `.${fmt}`;
    const what = g === "image" ? "รูปภาพ" : g === "video" ? "วิดีโอ" : g === "audio" ? "เสียง" : fmt.toUpperCase();
    $("cv-drop-title").textContent = `ลากไฟล์${what}มาวางที่นี่`;
    applyOptions();
    renderList();
  }

  function renderTo() {
    toBox.innerHTML = `<div class="cvx__group">${targetsFor(st.from)
      .map((f) => `<button class="chip${f === st.to ? " is-active" : ""}" data-to="${f}">${f.toUpperCase()}</button>`)
      .join("")}</div>`;
    $("cv-route").innerHTML = `<span>${st.from.toUpperCase()}</span><b>→</b><span>${st.to.toUpperCase()}</span>`;
    runBtn.querySelector("span").textContent = `แปลง ${st.from.toUpperCase()} เป็น ${st.to.toUpperCase()}`;
  }

  function applyOptions() {
    const g = groupOf(st.from);
    $("cv-scale-group").hidden = !(g === "doc" && MIME[st.to]);
    $("cv-page-group").hidden = st.to !== "pdf";
    $("cv-ico-group").hidden = st.to !== "ico";
    $("cv-res-group").hidden = !(g === "video" && !AUDIO_OUT.includes(st.to));
    $("cv-abr-group").hidden = !["mp3", "m4a", "ogg"].includes(st.to);
    $("cv-quality-wrap").hidden = !["jpg", "jpeg", "webp"].includes(st.to);
    const hint = $("cv-hint");
    const hints = {
      pdf: "รูปภาพทั้งหมดจะถูกรวมเป็นไฟล์ PDF เดียว เรียงตามลำดับในรายการ",
      txt: "ดึงข้อความจาก PDF ทุกหน้า (PDF ที่เป็นภาพสแกนจะไม่มีข้อความให้ดึง)",
      ico: "ไอคอนจะถูกจัดให้เป็นสี่เหลี่ยมจัตุรัส ขอบที่เหลือเป็นพื้นโปร่งใส",
    };
    const media = g === "video" || g === "audio";
    hint.textContent = hints[st.to] || (media ? "การแปลงวิดีโอและเสียงแนะนำให้ใช้ Google Chrome หรือ Microsoft Edge" : "");
    hint.hidden = !hint.textContent;
  }

  initChips($("cv-scales"), (c) => (st.scale = +c.dataset.scale));
  initChips($("cv-pages"), (c) => (st.page = c.dataset.page));
  initChips($("cv-ico"), (c) => (st.ico = c.dataset.ico));
  initChips($("cv-res"), (c) => (st.res = c.dataset.res));
  initChips($("cv-abr"), (c) => (st.abr = +c.dataset.abr));
  const q = $("cv-quality"), qo = $("cv-quality-out");
  q.addEventListener("input", () => { st.quality = +q.value; qo.textContent = q.value; });

  /* ---------- files ---------- */
  wireDrop(drop, input, (files) => {
    // nothing queued yet: pick the source format from what was dropped
    const firstExt = extOf(files[0]?.name || "");
    if (!st.files.length && groupOf(firstExt) && firstExt !== st.from) setFrom(firstExt, true);
    const g = groupOf(st.from);
    const exact = g === "data" || g === "doc";
    const ok = files.filter((f) => (exact ? extOf(f.name) === st.from : groupOf(extOf(f.name)) === g));
    if (ok.length < files.length) {
      const label = exact ? st.from.toUpperCase() : GROUPS.find((x) => x.key === g).label;
      toast(`เพิ่มได้เฉพาะไฟล์${label} ไฟล์อื่นจึงไม่ถูกเพิ่ม`);
    }
    ok.forEach((file) => st.files.push({ file, thumb: g === "image" ? URL.createObjectURL(file) : null }));
    renderList();
  });

  function renderList() {
    list.innerHTML = "";
    const reorder = st.to === "pdf";
    st.files.forEach((f, i) => {
      const li = document.createElement("li");
      li.innerHTML = `
        <span class="idx">${String(i + 1).padStart(2, "0")}</span>
        ${f.thumb ? `<img class="thumb" src="${f.thumb}" alt="" />` : `<span class="thumb">${extOf(f.file.name).toUpperCase().slice(0, 4)}</span>`}
        <span class="name"></span>
        <span class="acts">
          ${reorder ? `<button data-a="up" title="ขึ้น" aria-label="เลื่อนขึ้น"><svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button>
          <button data-a="down" title="ลง" aria-label="เลื่อนลง"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12l7 7 7-7"/></svg></button>` : ""}
          <button data-a="del" title="ลบ" aria-label="ลบไฟล์"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        </span>`;
      const name = li.querySelector(".name");
      name.textContent = f.file.name;
      const small = document.createElement("small");
      small.textContent = fmtSize(f.file.size);
      name.appendChild(small);
      li.querySelector(".acts").addEventListener("click", (e) => {
        const a = e.target.closest("button")?.dataset.a;
        if (a === "del") { if (f.thumb) URL.revokeObjectURL(f.thumb); st.files.splice(i, 1); }
        if (a === "up" && i > 0) [st.files[i - 1], st.files[i]] = [st.files[i], st.files[i - 1]];
        if (a === "down" && i < st.files.length - 1) [st.files[i + 1], st.files[i]] = [st.files[i], st.files[i + 1]];
        renderList();
      });
      list.appendChild(li);
    });
    runBtn.disabled = st.files.length === 0;
  }

  /* ---------- run ---------- */
  runBtn.addEventListener("click", async () => {
    if (!st.files.length) return;
    runBtn.disabled = true;
    const label = runBtn.querySelector("span");
    const orig = label.textContent;
    const progress = (t) => (label.textContent = t);
    clearResults();
    try {
      const g = groupOf(st.from);
      if (g === "image" && st.to === "pdf") await imagesToPdf(progress);
      else {
        let i = 0;
        for (const { file } of st.files) {
          const n = `${++i}/${st.files.length}`;
          progress(`กำลังแปลง ${n}`);
          if (g === "image") await convertImage(file);
          else if (g === "doc") {
            if (st.to === "txt") await pdfToText(file, (p, t) => progress(`กำลังอ่าน ${n} · หน้า ${p}/${t}`));
            else await pdfToImages(file, (p, t) => progress(`กำลังแปลง ${n} · หน้า ${p}/${t}`));
          } else if (g === "video" || g === "audio") await convertMedia(file, (p) => progress(`กำลังแปลง ${n} · ${Math.round(p * 100)}%`));
          else await convertData(file);
        }
      }
      $("cv-results-title").textContent = `ผลลัพธ์ ${st.out.length} ไฟล์`;
      zipBtn.hidden = st.out.length < 2;
      results.hidden = false;
      window.smetScroll?.(results);
      toast(`แปลงไฟล์เรียบร้อย จำนวน ${st.out.length} ไฟล์`);
    } catch (err) {
      console.error(err);
      toast(err?.userMessage || "ไม่สามารถแปลงไฟล์ได้ ไฟล์อาจเสียหายหรือรูปแบบไม่รองรับ", 4500);
    } finally {
      label.textContent = orig;
      runBtn.disabled = false;
    }
  });

  /* ---------- image → image ---------- */
  async function convertImage(file) {
    const img = await decodeImage(file);
    const to = st.to;
    let blob;
    if (to === "ico") blob = await encodeIco(img, st.ico === "all" ? [16, 24, 32, 48, 64, 128, 256] : [+st.ico]);
    else {
      const c = toCanvas(img, img.width, img.height, to === "png" || to === "webp" ? null : "#fff");
      blob = to === "bmp" ? encodeBmp(c) : await toBlob(c, MIME[to], st.quality / 100);
    }
    addResult(blob, `${baseOf(file.name)}.${to}`, "image");
  }

  /* ---------- images → one PDF ---------- */
  async function imagesToPdf(progress) {
    const { PDFDocument } = await import("pdf-lib");
    const pdf = await PDFDocument.create();
    let i = 0;
    for (const { file } of st.files) {
      progress(`กำลังเพิ่มภาพ ${++i}/${st.files.length}`);
      // trust the file's real bytes, not its name: many "png" downloads are really WebP/JPEG
      let embedded;
      const bytes = new Uint8Array(await file.arrayBuffer());
      const kind = sniff(bytes);
      try {
        if (kind === "jpg") embedded = await pdf.embedJpg(bytes);
        else if (kind === "png") embedded = await pdf.embedPng(bytes);
      } catch { embedded = null; }
      if (!embedded) {
        // anything else (WebP, GIF, AVIF, SVG, BMP, unusual PNG/JPEG variants): redraw through the browser
        const img = await decodeImage(file);
        embedded = await pdf.embedPng(new Uint8Array(await (await toBlob(toCanvas(img, img.width, img.height), "image/png")).arrayBuffer()));
      }
      const iw = embedded.width, ih = embedded.height;
      let pw, ph;
      if (st.page === "fit") { pw = iw * 0.75; ph = ih * 0.75; }
      else if (st.page === "a4") { pw = 595.28; ph = 841.89; }
      else { pw = 841.89; ph = 595.28; }
      const page = pdf.addPage([pw, ph]);
      const m = st.page === "fit" ? 0 : 28;
      const s = Math.min((pw - m * 2) / iw, (ph - m * 2) / ih);
      page.drawImage(embedded, { x: (pw - iw * s) / 2, y: (ph - ih * s) / 2, width: iw * s, height: ih * s });
    }
    pdf.setTitle("SMET-SURA PDF");
    pdf.setProducer("SMET-SURA");
    const blob = new Blob([await pdf.save()], { type: "application/pdf" });
    addResult(blob, `smetsura-${st.files.length}pages.pdf`, "file");
  }

  /* ---------- PDF → images / text ---------- */
  async function loadPdf(file) {
    const pdfjs = await import("pdfjs-dist");
    const { default: workerUrl } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    return pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  }
  async function pdfToImages(file, onPage) {
    const doc = await loadPdf(file);
    for (let p = 1; p <= doc.numPages; p++) {
      onPage(p, doc.numPages);
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: st.scale });
      const c = document.createElement("canvas");
      c.width = Math.ceil(vp.width);
      c.height = Math.ceil(vp.height);
      const x = c.getContext("2d");
      if (st.to !== "png" && st.to !== "webp") { x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); }
      // "print" intent renders without waiting on animation frames (keeps going in background tabs)
      await page.render({ canvasContext: x, viewport: vp, intent: "print" }).promise;
      addResult(await toBlob(c, MIME[st.to], st.quality / 100), `${baseOf(file.name)}-page${String(p).padStart(2, "0")}.${st.to}`, "image");
      page.cleanup();
    }
    doc.destroy();
  }
  async function pdfToText(file, onPage) {
    const doc = await loadPdf(file);
    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) {
      onPage(p, doc.numPages);
      const tc = await (await doc.getPage(p)).getTextContent();
      pages.push(tc.items.map((it) => it.str + (it.hasEOL ? "\n" : "")).join(""));
    }
    doc.destroy();
    const text = pages.map((t, i) => `----- หน้า ${i + 1} -----\n${t.trim()}`).join("\n\n");
    addResult(new Blob(["﻿" + text], { type: "text/plain;charset=utf-8" }), `${baseOf(file.name)}.txt`, "file");
  }

  /* ---------- video / audio ---------- */
  async function convertMedia(file, onProgress) {
    const mb = await import("mediabunny");
    const fail = (msg) => Object.assign(new Error(msg), { userMessage: msg });
    if (typeof AudioEncoder === "undefined") throw fail("เบราว์เซอร์นี้ไม่รองรับการแปลงวิดีโอและเสียง กรุณาใช้ Google Chrome หรือ Microsoft Edge");
    if (st.to === "mp3" && !(await mb.canEncodeAudio("mp3"))) {
      const { registerMp3Encoder } = await import("@mediabunny/mp3-encoder");
      registerMp3Encoder();
    }
    const formats = {
      mp4: () => new mb.Mp4OutputFormat({ fastStart: "in-memory" }),
      m4a: () => new mb.Mp4OutputFormat({ fastStart: "in-memory" }),
      mov: () => new mb.MovOutputFormat({ fastStart: "in-memory" }),
      mkv: () => new mb.MkvOutputFormat(),
      webm: () => new mb.WebMOutputFormat(),
      mp3: () => new mb.Mp3OutputFormat(),
      wav: () => new mb.WavOutputFormat(),
      ogg: () => new mb.OggOutputFormat(),
    };
    const audioOnly = AUDIO_OUT.includes(st.to);
    const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
    const output = new mb.Output({ format: formats[st.to](), target: new mb.BufferTarget() });

    let video;
    if (audioOnly) video = { discard: true };
    else {
      video = {};
      if (st.to === "webm") video.codec = "vp9";
      if (st.res !== "keep") {
        const t = await input.getPrimaryVideoTrack();
        const side = st.res === "1080" ? 1920 : 1280;
        const k = t ? Math.min(1, side / Math.max(t.displayWidth, t.displayHeight)) : 1;
        if (t && k < 1) Object.assign(video, { width: Math.round((t.displayWidth * k) / 2) * 2, height: Math.round((t.displayHeight * k) / 2) * 2, fit: "contain" });
      }
    }
    const audioCodec = { mp3: "mp3", m4a: "aac", ogg: "opus", wav: "pcm-s16", webm: "opus" }[st.to];
    const audio = audioCodec ? { codec: audioCodec, ...(audioCodec !== "pcm-s16" ? { bitrate: st.abr } : {}) } : {};

    const conversion = await mb.Conversion.init({ input, output, video, audio });
    if (!conversion.isValid) throw fail(audioOnly ? "ไม่พบเสียงในไฟล์นี้ หรือแปลงเป็นรูปแบบที่เลือกไม่ได้" : "ไม่สามารถแปลงไฟล์นี้เป็นรูปแบบที่เลือกได้");
    conversion.onProgress = onProgress;
    await conversion.execute();
    const mime = { mp4: "video/mp4", m4a: "audio/mp4", mov: "video/quicktime", mkv: "video/x-matroska", webm: "video/webm", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg" }[st.to];
    addResult(new Blob([output.target.buffer], { type: mime }), `${baseOf(file.name)}.${st.to}`, audioOnly ? "audio" : "video");
  }

  /* ---------- data ---------- */
  async function convertData(file) {
    const text = (await file.text()).replace(/^﻿/, "");
    let out, type;
    if (st.to === "json") {
      const rows = parseCsv(text);
      const head = rows.shift() || [];
      out = JSON.stringify(rows.filter((r) => r.some((c) => c !== "")).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""]))), null, 2);
      type = "application/json";
    } else {
      let data;
      try { data = JSON.parse(text); } catch { throw Object.assign(new Error("json"), { userMessage: `ไฟล์ ${file.name} ไม่ใช่ JSON ที่ถูกต้อง` }); }
      if (!Array.isArray(data)) data = [data];
      const cols = [...new Set(data.flatMap((o) => (o && typeof o === "object" ? Object.keys(o) : [])))];
      const cell = (v) => {
        const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      out = "﻿" + [cols.map(cell).join(","), ...data.map((o) => cols.map((c) => cell(o?.[c])).join(","))].join("\r\n");
      type = "text/csv;charset=utf-8";
    }
    addResult(new Blob([out], { type }), `${baseOf(file.name)}.${st.to}`, "file");
  }

  /* ---------- results ---------- */
  function addResult(blob, name, kind) {
    st.out.push({ blob, name });
    const url = URL.createObjectURL(blob);
    const card = document.createElement("div");
    card.className = "result";
    card.style.animationDelay = `${Math.min(st.out.length, 12) * 0.05}s`;
    const preview =
      kind === "image" ? `<img alt="" loading="lazy" />`
      : kind === "video" ? `<div class="result__media"><video muted playsinline controls preload="metadata"></video></div>`
      : kind === "audio" ? `<div class="result__media"><audio controls preload="metadata"></audio></div>`
      : `<div class="result__tile">${extOf(name).toUpperCase()}</div>`;
    card.innerHTML = `${preview}<div class="result__bar"><span></span><a href="#">ดาวน์โหลด</a></div>`;
    const media = card.querySelector("img, video, audio");
    if (media) media.src = url;
    const label = card.querySelector(".result__bar span");
    label.textContent = `${name.length > 16 ? "…" + name.slice(-15) : name} · ${fmtSize(blob.size)}`;
    label.title = name;
    card.querySelector("a").addEventListener("click", (e) => { e.preventDefault(); downloadBlob(blob, name); });
    grid.appendChild(card);
  }

  function clearResults() {
    grid.querySelectorAll("img, video, audio").forEach((m) => URL.revokeObjectURL(m.src));
    grid.innerHTML = "";
    st.out = [];
    results.hidden = true;
  }

  zipBtn.addEventListener("click", async () => {
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    st.out.forEach(({ blob, name }) => zip.file(name, blob));
    downloadBlob(await zip.generateAsync({ type: "blob" }), "smetsura-converted.zip");
  });

  setFrom("pdf");
}

/* ---------- helpers ---------- */
async function decodeImage(file) {
  const url = URL.createObjectURL(file);
  const img = await new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(Object.assign(new Error("decode"), { userMessage: `ไม่สามารถอ่านไฟล์ ${file.name} ได้` }));
    i.src = url;
  });
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  // SVGs without width/height report 0 — give them a sensible size
  let w = img.naturalWidth, h = img.naturalHeight;
  if (!w || !h) { w = 1024; h = 1024; }
  return { el: img, width: w, height: h };
}

function toCanvas(img, w, h, bg = null) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  x.imageSmoothingQuality = "high";
  x.drawImage(img.el, 0, 0, w, h);
  return c;
}

function toBlob(canvas, type, q) {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), type, q));
}

// 24-bit Windows BMP (bottom-up rows, padded to 4 bytes)
function encodeBmp(canvas) {
  const w = canvas.width, h = canvas.height;
  const d = canvas.getContext("2d").getImageData(0, 0, w, h).data;
  const row = Math.ceil((w * 3) / 4) * 4;
  const size = 54 + row * h;
  const buf = new ArrayBuffer(size);
  const v = new DataView(buf);
  v.setUint16(0, 0x4d42, true);
  v.setUint32(2, size, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, w, true);
  v.setInt32(22, h, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(34, row * h, true);
  v.setInt32(38, 2835, true);
  v.setInt32(42, 2835, true);
  const out = new Uint8Array(buf);
  for (let y = 0; y < h; y++) {
    const dst = 54 + (h - 1 - y) * row;
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      out[dst + x * 3] = d[s + 2];
      out[dst + x * 3 + 1] = d[s + 1];
      out[dst + x * 3 + 2] = d[s];
    }
  }
  return new Blob([buf], { type: "image/bmp" });
}

// ICO containing one PNG per size (supported by Windows Vista+ and every browser)
async function encodeIco(img, sizes) {
  const pngs = [];
  for (const s of sizes) {
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const x = c.getContext("2d");
    x.imageSmoothingQuality = "high";
    const k = Math.min(s / img.width, s / img.height);
    const dw = img.width * k, dh = img.height * k;
    x.drawImage(img.el, (s - dw) / 2, (s - dh) / 2, dw, dh);
    pngs.push(new Uint8Array(await (await toBlob(c, "image/png")).arrayBuffer()));
  }
  const head = 6 + 16 * sizes.length;
  const out = new Uint8Array(head + pngs.reduce((a, p) => a + p.length, 0));
  const v = new DataView(out.buffer);
  v.setUint16(2, 1, true);
  v.setUint16(4, sizes.length, true);
  let off = head;
  sizes.forEach((s, i) => {
    const e = 6 + i * 16;
    out[e] = s >= 256 ? 0 : s;
    out[e + 1] = s >= 256 ? 0 : s;
    v.setUint16(e + 4, 1, true);
    v.setUint16(e + 6, 32, true);
    v.setUint32(e + 8, pngs[i].length, true);
    v.setUint32(e + 12, off, true);
    out.set(pngs[i], off);
    off += pngs[i].length;
  });
  return new Blob([out], { type: "image/x-icon" });
}

// RFC 4180-style CSV parser (quotes, escaped quotes, newlines inside quotes)
function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else q = false;
      } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function fmtSize(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}

// identify an image by its first bytes
function sniff(b) {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  return "other";
}
