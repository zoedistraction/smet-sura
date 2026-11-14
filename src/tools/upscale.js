import { toast, downloadBlob, wireDrop, onPaste } from "../fx/interact.js";
import { initChips } from "../fx/seg.js";

/* AI upscale with Real-ESRGAN (runs in upscale-worker.js).
   The model always enlarges 4×; for 2× the 4× result is scaled down, which is still much sharper
   than a plain resize. Big inputs are shrunk first so the job finishes in a reasonable time on the CPU. */
const LIMIT = { photo: 1000, anime: 640 }; // longest input side in pixels

export function initUpscale() {
  const $ = (id) => document.getElementById(id);
  const runBtn = $("up-run");
  const label = runBtn.querySelector("span");
  const out = $("up-out");
  const view = $("up-view");
  const zoomEl = $("up-zoom");
  const after = $("up-after");
  const before = $("up-before");
  const st = { file: null, model: "photo", scale: 4, zoom: 1, pos: 50, ox: 50, oy: 50, busy: false, name: "image" };
  let worker = null;
  let jobId = 0;

  initChips($("up-models"), (c) => (st.model = c.dataset.model));
  initChips($("up-scales"), (c) => (st.scale = +c.dataset.scale));

  function setFile(f) {
    if (st.busy) return toast("กรุณารอให้ขยายภาพเสร็จก่อน");
    st.file = f;
    st.name = (f.name || "image").replace(/\.[^.]+$/, "") || "image";
    $("up-title").textContent = f.name || "ภาพจากคลิปบอร์ด";
    const drop = $("up-drop");
    let thumb = drop.querySelector(".drop__preview");
    if (!thumb) {
      thumb = document.createElement("img");
      thumb.className = "drop__preview";
      thumb.alt = "";
      drop.insertBefore(thumb, drop.querySelector(".drop__title"));
    }
    if (thumb.src) URL.revokeObjectURL(thumb.src);
    thumb.src = URL.createObjectURL(f);
    drop.classList.add("has-preview");
    $("up-sub").textContent = "คลิกเพื่อเปลี่ยนภาพ หรือกด Ctrl+V เพื่อวางภาพใหม่";
    out.hidden = true;
    runBtn.disabled = false;
  }
  wireDrop($("up-drop"), $("up-input"), (files) => {
    const f = files.find((x) => x.type.startsWith("image/"));
    if (!f) return toast("กรุณาเลือกไฟล์รูปภาพ");
    setFile(f);
  });
  onPaste("upscale", (f) => {
    setFile(f);
    toast("วางภาพจากคลิปบอร์ดแล้ว กด “ขยายภาพ” เพื่อเริ่ม");
  });

  function getWorker() {
    worker ||= new Worker(new URL("./upscale-worker.js", import.meta.url), { type: "module" });
    return worker;
  }

  runBtn.addEventListener("click", async () => {
    if (!st.file || st.busy) return;
    st.busy = true;
    runBtn.disabled = true;
    const orig = label.textContent;
    try {
      label.textContent = "กำลังเตรียมภาพ…";
      const bmp = await createImageBitmap(st.file);
      const longest = Math.max(bmp.width, bmp.height);
      const k = Math.min(1, LIMIT[st.model] / longest);
      const W = Math.max(1, Math.round(bmp.width * k));
      const H = Math.max(1, Math.round(bmp.height * k));
      const src = document.createElement("canvas");
      src.width = W;
      src.height = H;
      const sctx = src.getContext("2d", { willReadFrequently: true });
      sctx.imageSmoothingQuality = "high";
      sctx.drawImage(bmp, 0, 0, W, H);
      const srcData = sctx.getImageData(0, 0, W, H);
      let hasAlpha = false;
      for (let i = 3; i < srcData.data.length; i += 4) if (srcData.data[i] < 250) { hasAlpha = true; break; }
      // transparent areas → white, so the model doesn't invent dark fringes
      if (hasAlpha) {
        sctx.globalCompositeOperation = "destination-over";
        sctx.fillStyle = "#fff";
        sctx.fillRect(0, 0, W, H);
        sctx.globalCompositeOperation = "source-over";
      }
      const pixels = sctx.getImageData(0, 0, W, H).data;

      const id = ++jobId;
      const res = await new Promise((resolve, reject) => {
        const w = getWorker();
        w.onmessage = (e) => {
          const m = e.data;
          if (m.id !== id) return;
          if (m.type === "progress") {
            const pct = Math.round((m.value || 0) * 100);
            label.textContent =
              m.phase === "fetch" ? `กำลังดาวน์โหลดโมเดล AI ${pct}%` :
              m.phase === "init" ? "กำลังเตรียมโมเดล AI…" :
              `กำลังขยายภาพ ${pct}%`;
          } else if (m.type === "done") resolve(m);
          else reject(new Error(m.message));
        };
        w.onerror = (e) => reject(e);
        w.postMessage({ id, key: st.model, width: W, height: H, pixels }, [pixels.buffer]);
      });

      // 4× result → final size
      const big = new ImageData(new Uint8ClampedArray(res.out), res.width, res.height);
      const OW = Math.round(bmp.width * k * st.scale);
      const OH = Math.round(bmp.height * k * st.scale);
      let finalCanvas = document.createElement("canvas");
      finalCanvas.width = res.width;
      finalCanvas.height = res.height;
      finalCanvas.getContext("2d").putImageData(big, 0, 0);
      if (OW !== res.width || OH !== res.height) {
        const c2 = document.createElement("canvas");
        c2.width = OW;
        c2.height = OH;
        const x = c2.getContext("2d");
        x.imageSmoothingQuality = "high";
        x.drawImage(finalCanvas, 0, 0, OW, OH);
        finalCanvas = c2;
      }
      // put the original transparency back
      if (hasAlpha) {
        const ctx = finalCanvas.getContext("2d");
        ctx.globalCompositeOperation = "destination-in";
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(bmp, 0, 0, OW, OH);
        ctx.globalCompositeOperation = "source-over";
      }
      after.width = OW;
      after.height = OH;
      after.getContext("2d").drawImage(finalCanvas, 0, 0);
      if (before.src) URL.revokeObjectURL(before.src);
      before.src = URL.createObjectURL(st.file);
      bmp.close?.();

      $("up-info").innerHTML = `${W}×${H} → <b>${OW}×${OH}</b> px${k < 1 ? " · ย่อภาพต้นฉบับก่อนขยาย" : ""}`;
      out.hidden = false;
      setZoom(1);
      setPos(50);
      window.smetScroll?.(out);
    } catch (err) {
      console.error(err);
      toast("ไม่สามารถขยายภาพนี้ได้ ลองใช้ภาพที่เล็กลง");
    } finally {
      label.textContent = orig;
      st.busy = false;
      runBtn.disabled = !st.file;
    }
  });

  /* ---------- before / after view with zoom ---------- */
  function apply() {
    view.style.setProperty("--pos", `${st.pos}%`);
    view.style.setProperty("--ox", `${st.ox}%`);
    view.style.setProperty("--oy", `${st.oy}%`);
    // where the handle line falls inside the zoomed layer
    const cut = st.ox + (st.pos - st.ox) / st.zoom;
    view.style.setProperty("--cut", `${Math.max(0, Math.min(100, cut))}%`);
    zoomEl.style.transform = `scale(${st.zoom})`;
  }
  function setPos(p) { st.pos = p; apply(); }
  function setZoom(z) {
    st.zoom = z;
    if (z === 1) { st.ox = 50; st.oy = 50; }
    $("up-zooms").querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", +b.dataset.zoom === z));
    apply();
  }
  initChips($("up-zooms"), (c) => setZoom(+c.dataset.zoom));

  let dragging = false;
  const frac = (e) => {
    const r = view.getBoundingClientRect();
    return { x: Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)), y: Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100)) };
  };
  $("up-handle").addEventListener("pointerdown", (e) => {
    dragging = true;
    view.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  view.addEventListener("pointerdown", (e) => {
    if (dragging || st.zoom > 1) return;
    setPos(frac(e).x);
    dragging = true;
    view.setPointerCapture(e.pointerId);
  });
  view.addEventListener("pointermove", (e) => {
    const f = frac(e);
    if (dragging) return setPos(f.x);
    if (st.zoom > 1) {
      // look around: the zoom follows the pointer
      view.classList.add("is-panning");
      st.ox = f.x;
      st.oy = f.y;
      apply();
    }
  });
  const end = () => { dragging = false; view.classList.remove("is-panning"); };
  view.addEventListener("pointerup", end);
  view.addEventListener("pointercancel", end);
  view.addEventListener("pointerleave", () => view.classList.remove("is-panning"));

  /* ---------- download ---------- */
  const save = (type, ext, q) => {
    let c = after;
    if (type === "image/jpeg") {
      // JPG has no transparency: put a white background behind it
      c = document.createElement("canvas");
      c.width = after.width;
      c.height = after.height;
      const x = c.getContext("2d");
      x.fillStyle = "#fff";
      x.fillRect(0, 0, c.width, c.height);
      x.drawImage(after, 0, 0);
    }
    c.toBlob((b) => b && downloadBlob(b, `${st.name}-upscaled-${st.scale}x.${ext}`), type, q);
  };
  $("up-png").addEventListener("click", () => save("image/png", "png"));
  $("up-jpg").addEventListener("click", () => save("image/jpeg", "jpg", 0.92));
}
