import { toast, downloadBlob, wireDrop, onPaste } from "../fx/interact.js";
import { initChips } from "../fx/seg.js";
import { segment, refineMask, MODEL_INFO } from "./segment.js";
import { defringe } from "./defringe.js";

const MAX_SIDE = 2400; // working resolution cap for compositing
const UNDO_LIMIT = 8;

export function initRemoveBg({ game }) {
  const $ = (id) => document.getElementById(id);
  const drop = $("rb-drop");
  const input = $("rb-input");
  const compare = $("rb-compare");
  const frame = $("rb-frame");
  const canvas = $("rb-canvas");
  const ctx = canvas.getContext("2d");
  const original = $("rb-original");
  const status = $("rb-status");
  const statusText = $("rb-status-text");
  const arc = $("rb-arc");
  const pct = $("rb-pct");
  const panel = $("rb-panel");
  const dlBtn = $("rb-download");
  const resetBtn = $("rb-reset");
  const ring = $("rb-brush-ring");
  const undoBtn = $("rb-undo");

  const st = {
    busy: false,
    file: null,
    name: "image",
    refine: true,
    defringe: true,
    fgImg: null, // original with edge colour decontaminated
    model: "modnet",
    srcImg: null, // canvas of original (scaled)
    rawMask: null, // Uint8Array straight from the model
    aiMask: null, // Uint8Array after optional refinement (brush "reset" target)
    maskCanvas: null, // white pixels, alpha = current mask (brush edits here)
    cutout: null, // canvas: original with mask applied
    W: 0,
    H: 0,
    pad: 0,
    bg: "none",
    color: "#2e8bff",
    blur: 14,
    bgImg: null,
    sticker: false,
    stroke: 22,
    shadow: false,
    brush: "off",
    brushSize: 35,
    undo: [],
  };
  panel.classList.add("is-locked");

  /* ---------- input ---------- */
  wireDrop(drop, input, (files) => handleFile(files[0]));
  onPaste("remove", (file) => {
    if (game.isOpen()) return;
    handleFile(file);
    window.smetScroll?.("#remove");
  }, { isDefault: true });

  async function handleFile(file) {
    if (!file || st.busy) return;
    if (!file.type.startsWith("image/")) { toast("ไฟล์ที่เลือกไม่ใช่ไฟล์ภาพ กรุณาเลือกใหม่อีกครั้ง"); return; }
    st.busy = true;
    st.file = file;
    st.name = (file.name || "image").replace(/\.[^.]+$/, "");

    const url = URL.createObjectURL(file);
    original.src = url;
    let img;
    try {
      img = await loadImage(url);
    } catch {
      toast("ไม่สามารถเปิดไฟล์ภาพนี้ได้ กรุณาเลือกไฟล์อื่น");
      st.busy = false;
      return;
    }
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    st.W = Math.round(img.naturalWidth * scale);
    st.H = Math.round(img.naturalHeight * scale);
    st.srcImg = toCanvas(img, st.W, st.H);
    sizeFrame(st.W, st.H);
    setBrush("off");

    drop.hidden = true;
    compare.hidden = false;
    frame.classList.remove("is-reveal", "is-solo");
    frame.classList.add("is-processing");
    status.hidden = false;
    setProgress(0, "กำลังเตรียมระบบ AI");
    panel.classList.add("is-locked");
    dlBtn.disabled = true;
    resetBtn.disabled = true;

    const onProgress = (phase, f) => {
      if (phase === "fetch") setProgress(f * 0.8, `กำลังดาวน์โหลดโมเดล AI (${MODEL_INFO[st.model].mb} MB)`);
      else if (phase === "init") setProgress(0.84, "กำลังเตรียมโมเดล");
      else setProgress(f >= 1 ? 1 : 0.9, "กำลังประมวลผลภาพ");
    };

    try {
      const { mask } = await segment(st.model, st.srcImg, st.W, st.H, onProgress);
      setProgress(1, "ประมวลผลเสร็จสิ้น");
      st.rawMask = mask;
      applyAiMask();
      finish();
    } catch (err) {
      console.error(err);
      toast("ไม่สามารถลบพื้นหลังได้ กรุณาลองใหม่อีกครั้งหรือรีเฟรชหน้าเว็บ", 4000);
      resetAll();
    } finally {
      st.busy = false;
    }
  }

  function finish() {
    status.hidden = true;
    frame.classList.remove("is-processing");
    panel.classList.remove("is-locked");
    dlBtn.disabled = false;
    resetBtn.disabled = false;
    compose();
    void frame.offsetWidth;
    frame.classList.add("is-reveal");
    setPos(50);
    toast("ลบพื้นหลังเรียบร้อยแล้ว เลื่อนแถบเพื่อเปรียบเทียบภาพก่อนและหลัง");
  }

  function setProgress(p, text) {
    const v = Math.max(0, Math.min(1, p));
    arc.style.strokeDashoffset = String(119.4 * (1 - v));
    pct.textContent = `${Math.round(v * 100)}%`;
    if (text) statusText.textContent = text;
  }

  /* ---------- masks ---------- */
  // (re)build the editable mask from the AI result
  function applyAiMask() {
    const { W, H } = st;
    st.aiMask = st.refine ? refineMask(st.rawMask, W, H) : st.rawMask;
    st.maskCanvas = document.createElement("canvas");
    st.maskCanvas.width = W;
    st.maskCanvas.height = H;
    const mc = st.maskCanvas.getContext("2d", { willReadFrequently: true });
    const id = mc.createImageData(W, H);
    const d = id.data;
    for (let i = 0, j = 0; i < st.aiMask.length; i++, j += 4) {
      d[j] = d[j + 1] = d[j + 2] = 255;
      d[j + 3] = st.aiMask[i];
    }
    mc.putImageData(id, 0, 0);
    st.undo = [];
    undoBtn.disabled = true;
    applyDefringe();
  }

  // subject colours with the old background's tint removed from soft edges
  function applyDefringe() {
    st.fgImg = st.defringe ? defringe(st.srcImg, st.aiMask, st.W, st.H) : st.srcImg;
    rebuildCutout();
  }

  function rebuildCutout() {
    const { W, H } = st;
    if (!st.cutout) st.cutout = document.createElement("canvas");
    if (st.cutout.width !== W || st.cutout.height !== H) { st.cutout.width = W; st.cutout.height = H; }
    const c = st.cutout.getContext("2d");
    c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, W, H);
    c.drawImage(st.fgImg || st.srcImg, 0, 0);
    c.globalCompositeOperation = "destination-in";
    c.drawImage(st.maskCanvas, 0, 0);
    c.globalCompositeOperation = "source-over";
  }

  /* ---------- model + cleanup ---------- */
  initChips($("rb-models"), (chip) => {
    st.model = chip.dataset.model;
    if (st.file && !st.busy) handleFile(st.file);
  });
  $("rb-refine").addEventListener("change", (e) => {
    st.refine = e.target.checked;
    if (st.rawMask && !st.busy) { applyAiMask(); queue(); }
  });
  $("rb-defringe").addEventListener("change", (e) => {
    st.defringe = e.target.checked;
    if (st.aiMask && !st.busy) { applyDefringe(); queue(); }
  });

  /* ---------- compare slider + brush pointer ---------- */
  let dragging = false;
  let painting = false;
  let last = null;
  function setPos(p) { frame.style.setProperty("--pos", `${p}%`); }
  function posFromEvent(e) {
    const r = frame.getBoundingClientRect();
    setPos(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)));
  }
  // screen point -> mask pixel coords
  function toMask(e) {
    const r = canvas.getBoundingClientRect();
    const k = canvas.width / r.width;
    return { x: (e.clientX - r.left) * k - st.pad, y: (e.clientY - r.top) * k - st.pad, k };
  }
  function brushRadius() { return (st.brushSize * Math.max(st.W, st.H)) / 1000; }

  function moveRing(e) {
    if (st.brush === "off") return;
    const r = frame.getBoundingClientRect();
    const { k } = toMask(e);
    const d = (brushRadius() * 2) / k;
    ring.style.width = ring.style.height = `${d}px`;
    ring.style.left = `${e.clientX - r.left}px`;
    ring.style.top = `${e.clientY - r.top}px`;
  }

  function dab(x, y) {
    const mc = st.maskCanvas.getContext("2d");
    const rad = brushRadius();
    const g = mc.createRadialGradient(x, y, rad * 0.55, x, y, rad);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    mc.globalCompositeOperation = st.brush === "erase" ? "destination-out" : "source-over";
    mc.fillStyle = g;
    mc.beginPath();
    mc.arc(x, y, rad, 0, Math.PI * 2);
    mc.fill();
    mc.globalCompositeOperation = "source-over";
  }
  function strokeTo(p) {
    if (!last) { dab(p.x, p.y); last = p; return; }
    const dist = Math.hypot(p.x - last.x, p.y - last.y);
    const step = Math.max(1, brushRadius() / 4);
    const n = Math.ceil(dist / step);
    for (let i = 1; i <= n; i++) dab(last.x + ((p.x - last.x) * i) / n, last.y + ((p.y - last.y) * i) / n);
    last = p;
  }

  frame.addEventListener("pointerdown", (e) => {
    if (frame.classList.contains("is-processing") || !st.maskCanvas) return;
    if (st.brush !== "off") {
      painting = true;
      last = null;
      frame.setPointerCapture(e.pointerId);
      pushUndo();
      strokeTo(toMask(e));
      queueCutout();
      return;
    }
    if (frame.classList.contains("is-solo")) return;
    dragging = true;
    frame.setPointerCapture(e.pointerId);
    posFromEvent(e);
  });
  frame.addEventListener("pointermove", (e) => {
    moveRing(e);
    if (painting) { strokeTo(toMask(e)); queueCutout(); }
    else if (dragging) posFromEvent(e);
  });
  const endPointer = () => { dragging = false; painting = false; last = null; };
  frame.addEventListener("pointerup", endPointer);
  frame.addEventListener("pointercancel", endPointer);
  frame.addEventListener("pointerenter", () => {
    if (st.brush !== "off") { ring.hidden = false; document.body.classList.add("is-brush-hover"); }
  });
  frame.addEventListener("pointerleave", () => { ring.hidden = true; document.body.classList.remove("is-brush-hover"); });

  let cutPending = false;
  function queueCutout() {
    if (cutPending) return;
    cutPending = true;
    requestAnimationFrame(() => { cutPending = false; rebuildCutout(); compose(); });
  }

  function pushUndo() {
    const mc = st.maskCanvas.getContext("2d", { willReadFrequently: true });
    st.undo.push(mc.getImageData(0, 0, st.W, st.H));
    if (st.undo.length > UNDO_LIMIT) st.undo.shift();
    undoBtn.disabled = false;
  }
  undoBtn.addEventListener("click", () => {
    const snap = st.undo.pop();
    if (!snap) return;
    st.maskCanvas.getContext("2d").putImageData(snap, 0, 0);
    undoBtn.disabled = st.undo.length === 0;
    rebuildCutout();
    compose();
  });
  $("rb-brush-reset").addEventListener("click", () => {
    if (!st.rawMask) return;
    applyAiMask();
    compose();
    toast("คืนค่าผลลัพธ์จาก AI แล้ว");
  });

  function setBrush(mode) {
    st.brush = mode;
    $("rb-brush-modes").querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b.dataset.brush === mode));
    $("rb-brush-wrap").hidden = mode === "off";
    $("rb-brush-acts").hidden = mode === "off";
    frame.classList.toggle("is-brushing", mode !== "off");
    ring.className = `brush-ring ${mode === "erase" ? "is-erase" : "is-restore"}`;
    ring.hidden = true;
    if (mode === "off") document.body.classList.remove("is-brush-hover");
  }
  initChips($("rb-brush-modes"), (chip) => {
    setBrush(chip.dataset.brush);
    if (st.brush !== "off") toast(st.brush === "erase" ? "ระบายบนภาพเพื่อลบส่วนที่ไม่ต้องการ" : "ระบายบนภาพเพื่อคืนส่วนที่ถูกลบไป");
    queue();
  });
  bindRange("rb-brush-size", "rb-brush-out", (v) => (st.brushSize = v), false);

  /* ---------- background controls ---------- */
  const swatches = $("rb-swatches");
  const blurWrap = $("rb-blur-wrap");
  const bgImgBtn = $("rb-bgimg-btn");

  initChips($("rb-bg-modes"), (chip) => {
    st.bg = chip.dataset.bg;
    swatches.hidden = st.bg !== "color";
    blurWrap.hidden = st.bg !== "blur";
    bgImgBtn.hidden = st.bg !== "image";
    if (st.bg === "image" && !st.bgImg) $("rb-bgimg").click();
    queue();
  });
  swatches.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-color]");
    if (!b) return;
    swatches.querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
    st.color = b.dataset.color;
    queue();
  });
  $("rb-color").addEventListener("input", (e) => {
    swatches.querySelectorAll("button").forEach((x) => x.classList.remove("is-active"));
    st.color = e.target.value;
    queue();
  });
  bindRange("rb-blur", "rb-blur-out", (v) => (st.blur = v));
  bindRange("rb-stroke", "rb-stroke-out", (v) => (st.stroke = v));
  $("rb-bgimg").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    st.bgImg = await loadImage(URL.createObjectURL(f));
    queue();
  });
  $("rb-sticker").addEventListener("change", (e) => {
    st.sticker = e.target.checked;
    $("rb-stroke-wrap").hidden = !st.sticker;
    queue();
  });
  $("rb-shadow").addEventListener("change", (e) => { st.shadow = e.target.checked; queue(); });

  function bindRange(id, outId, set, recompose = true) {
    const el = $(id), out = $(outId);
    el.addEventListener("input", () => { out.textContent = el.value; set(+el.value); if (recompose) queue(); });
  }

  dlBtn.addEventListener("click", () => {
    compose({ ghost: false }); // never export the brush guide
    canvas.toBlob((b) => {
      downloadBlob(b, `${st.name}-${st.sticker ? "sticker" : "nobg"}-smetsura.png`);
      toast("ดาวน์โหลดเรียบร้อยแล้ว");
      compose();
    }, "image/png");
  });
  resetBtn.addEventListener("click", resetAll);

  function resetAll() {
    compare.hidden = true;
    status.hidden = true;
    drop.hidden = false;
    st.cutout = null;
    st.maskCanvas = null;
    st.rawMask = null;
    st.file = null;
    setBrush("off");
    panel.classList.add("is-locked");
    dlBtn.disabled = true;
    resetBtn.disabled = true;
  }

  /* ---------- compositing ---------- */
  let pending = false;
  function queue() {
    if (!st.cutout || pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; compose(); });
  }

  function compose({ ghost = st.brush !== "off" } = {}) {
    if (!st.cutout) return;
    const { W, H } = st;
    const unit = Math.max(W, H) / 1000;
    const strokePx = st.sticker ? Math.round(st.stroke * unit) : 0;
    const shadowPad = st.shadow && st.sticker ? Math.round(40 * unit) : 0;
    const pad = strokePx + shadowPad;
    st.pad = pad;
    const CW = W + pad * 2;
    const CH = H + pad * 2;
    if (canvas.width !== CW || canvas.height !== CH) {
      canvas.width = CW;
      canvas.height = CH;
    }
    ctx.clearRect(0, 0, CW, CH);

    // background
    if (st.bg === "color") {
      ctx.fillStyle = st.color;
      ctx.fillRect(0, 0, CW, CH);
    } else if (st.bg === "blur") {
      drawBlurred(ctx, st.srcImg, CW, CH, st.blur);
    } else if (st.bg === "image" && st.bgImg) {
      drawCover(ctx, st.bgImg, CW, CH);
    }

    // while brushing: faint original underneath so removed parts are visible
    if (ghost) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.drawImage(st.srcImg, pad, pad);
      ctx.restore();
    }

    // subject layer
    const layer = document.createElement("canvas");
    layer.width = CW;
    layer.height = CH;
    const l = layer.getContext("2d");
    if (st.sticker) {
      const sil = document.createElement("canvas");
      sil.width = W;
      sil.height = H;
      const s = sil.getContext("2d");
      s.drawImage(st.cutout, 0, 0);
      s.globalCompositeOperation = "source-in";
      s.fillStyle = "#ffffff";
      s.fillRect(0, 0, W, H);
      const steps = 40;
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        l.drawImage(sil, pad + Math.cos(a) * strokePx, pad + Math.sin(a) * strokePx);
      }
      l.drawImage(sil, pad, pad);
    }
    l.drawImage(st.cutout, pad, pad);

    if (st.shadow) {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 36 * unit;
      ctx.shadowOffsetY = 16 * unit;
      ctx.drawImage(layer, 0, 0);
      ctx.restore();
    } else {
      ctx.drawImage(layer, 0, 0);
    }

    frame.classList.toggle("is-solo", pad > 0 || st.brush !== "off");
    sizeFrame(CW, CH);
  }

  function sizeFrame(w, h) {
    const ratio = w / h;
    frame.style.aspectRatio = `${w} / ${h}`;
    frame.style.width = `min(100%, calc(66vh * ${ratio.toFixed(4)}))`;
  }
}

/* ---------- helpers ---------- */
function loadImage(src) {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}
function toCanvas(img, w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  x.imageSmoothingQuality = "high";
  x.drawImage(img, 0, 0, w, h);
  return c;
}
function drawCover(ctx, img, W, H) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const s = Math.max(W / iw, H / ih);
  const dw = iw * s, dh = ih * s;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
}
// Blur via down/up-scaling (works in every browser, unlike ctx.filter)
function drawBlurred(ctx, src, W, H, amount) {
  const factor = Math.max(2, amount);
  const sw = Math.max(4, Math.round(W / factor));
  const sh = Math.max(4, Math.round(H / factor));
  const a = document.createElement("canvas");
  a.width = sw;
  a.height = sh;
  const ac = a.getContext("2d");
  ac.imageSmoothingQuality = "high";
  drawCover(ac, src, sw, sh);
  const b = document.createElement("canvas");
  b.width = Math.max(2, sw >> 1);
  b.height = Math.max(2, sh >> 1);
  const bc = b.getContext("2d");
  bc.imageSmoothingQuality = "high";
  bc.drawImage(a, 0, 0, b.width, b.height);
  ac.clearRect(0, 0, sw, sh);
  ac.drawImage(b, 0, 0, sw, sh);
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(a, 0, 0, W, H);
  ctx.restore();
}
