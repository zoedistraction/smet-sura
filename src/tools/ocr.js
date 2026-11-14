import { toast, downloadBlob, wireDrop, onPaste } from "../fx/interact.js";
import { initChips } from "../fx/seg.js";

/* Text recognition with Tesseract.js.
   Accuracy comes mostly from what we feed it, so every image is cleaned up first:
   - resized so letters are roughly 30–40 px tall (small screenshots are upscaled, huge photos downscaled)
   - converted to grayscale with the contrast stretched
   - inverted when the text is light on a dark background (dark-mode screenshots)
   - also binarized with a local (adaptive) threshold, which copes with shadows and uneven light in photos
   Both versions are recognized and the result with the higher confidence wins. */
export function initOcr() {
  const $ = (id) => document.getElementById(id);
  const runBtn = $("ocr-run");
  const label = runBtn.querySelector("span");
  const out = $("ocr-out");
  const preview = $("ocr-preview");
  const text = $("ocr-text");
  let file = null;
  let lang = "tha+eng";
  let worker = null;
  let workerLang = "";
  let pass = "";

  initChips($("ocr-langs"), (c) => (lang = c.dataset.lang));

  const setFile = (f) => {
    file = f;
    $("ocr-drop-title").textContent = f.name || "ภาพจากคลิปบอร์ด";
    if (preview.src) URL.revokeObjectURL(preview.src);
    preview.src = URL.createObjectURL(f);
    // show the chosen image right inside the drop area so it can be checked before reading
    const drop = $("ocr-drop");
    let thumb = drop.querySelector(".drop__preview");
    if (!thumb) {
      thumb = document.createElement("img");
      thumb.className = "drop__preview";
      thumb.alt = "";
      drop.insertBefore(thumb, drop.querySelector(".drop__title"));
    }
    thumb.src = preview.src;
    drop.classList.add("has-preview");
    $("ocr-drop-sub").textContent = "คลิกเพื่อเปลี่ยนภาพ หรือกด Ctrl+V เพื่อวางภาพใหม่";
    out.hidden = true;
    runBtn.disabled = false;
  };
  wireDrop($("ocr-drop"), $("ocr-input"), (files) => {
    const f = files.find((x) => x.type.startsWith("image/"));
    if (!f) return toast("กรุณาเลือกไฟล์รูปภาพ");
    setFile(f);
  });
  // paste a screenshot straight from the clipboard while the OCR section is on screen
  onPaste("ocr", (f) => {
    setFile(f);
    toast("วางภาพจากคลิปบอร์ดแล้ว กด “อ่านข้อความ” เพื่อเริ่ม");
  });

  runBtn.addEventListener("click", async () => {
    if (!file) return;
    runBtn.disabled = true;
    const orig = label.textContent;
    try {
      if (!worker || workerLang !== lang) {
        label.textContent = "กำลังเตรียมข้อมูลภาษา…";
        const { createWorker } = await import("tesseract.js");
        if (worker) await worker.terminate();
        worker = await createWorker(lang, 1, {
          logger: (m) => {
            if (m.status === "recognizing text") label.textContent = `กำลังอ่านข้อความ ${pass}${Math.round(m.progress * 100)}%`;
          },
        });
        await worker.setParameters({ preserve_interword_spaces: "1", user_defined_dpi: "300" });
        workerLang = lang;
      }

      label.textContent = "กำลังปรับภาพ…";
      const { gray, binary } = await prepare(file);

      pass = "(1/2) ";
      const a = (await worker.recognize(gray)).data;
      pass = "(2/2) ";
      const b = (await worker.recognize(binary)).data;
      const best = score(b) > score(a) ? b : a;

      const clean = tidy(best.text);
      text.value = clean;
      const conf = Math.round(best.confidence);
      $("ocr-meta").textContent = clean
        ? `ข้อความที่อ่านได้ · ${clean.length.toLocaleString()} ตัวอักษร · ความมั่นใจ ${conf}%`
        : "ไม่พบข้อความในภาพ";
      out.hidden = false;
      window.smetScroll?.(out);
      if (!clean) toast("ไม่พบข้อความในภาพนี้ ลองใช้ภาพที่คมชัดขึ้นหรือครอปเฉพาะส่วนที่มีข้อความ", 4500);
      else if (conf < 60) toast("อ่านได้บางส่วน ความแม่นยำอาจต่ำ ลองครอปเฉพาะส่วนที่มีข้อความหรือใช้ภาพที่ตรงและคมชัดขึ้น", 5000);
      else toast("อ่านข้อความเรียบร้อย");
    } catch (err) {
      console.error(err);
      toast("ไม่สามารถอ่านข้อความได้ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตแล้วลองอีกครั้ง", 4500);
    } finally {
      pass = "";
      label.textContent = orig;
      runBtn.disabled = false;
    }
  });

  $("ocr-copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(text.value); toast("คัดลอกข้อความแล้ว"); }
    catch { text.select(); toast("กรุณากด Ctrl+C เพื่อคัดลอก"); }
  });
  $("ocr-dl").addEventListener("click", () => {
    const name = (file?.name || "text").replace(/\.[^.]+$/, "");
    downloadBlob(new Blob(["﻿" + text.value], { type: "text/plain;charset=utf-8" }), `${name}.txt`);
  });
}

// confidence weighted by how much text was actually found (an empty result can't win)
function score(d) {
  const n = (d.text || "").replace(/\s/g, "").length;
  return n ? d.confidence * Math.min(1, n / 20 + 0.5) : -1;
}

function tidy(t) {
  return t
    // Tesseract writes สระอำ as nikhahit + sara aa (ํา); use the proper single character ำ
    .replace(/ํา/g, "ำ")
    .normalize("NFC")
    // Thai is written without spaces between words; Tesseract often puts one between Thai syllables
    .replace(/(?<=[฀-๿]) (?=[฀-๿])/g, "")
    // stray characters on otherwise empty lines (noise from borders and icons)
    .split("\n").filter((l) => !/^\s*[|_~\-=.,'"`]{0,3}\s*$/.test(l) || !l.trim()).join("\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function prepare(file) {
  const bmp = await createImageBitmap(file);
  // Aim for an image ~2000–2600px wide: small screenshots get upscaled 2–3x, big photos come down
  let k = 1;
  if (bmp.width < 1400) k = Math.min(3, 2000 / bmp.width);
  else if (bmp.width > 3200) k = 3200 / bmp.width;
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.fillStyle = "#fff";
  x.fillRect(0, 0, w, h);
  x.imageSmoothingQuality = "high";
  x.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();

  const img = x.getImageData(0, 0, w, h);
  const d = img.data;
  const g = new Uint8ClampedArray(w * h);
  let sum = 0;
  const hist = new Uint32Array(256);
  for (let i = 0, p = 0; p < g.length; i += 4, p++) {
    const v = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
    g[p] = v;
    sum += v;
    hist[g[p]]++;
  }
  // light text on a dark background → invert so text is always dark on light
  if (sum / g.length < 110) {
    for (let p = 0; p < g.length; p++) g[p] = 255 - g[p];
    hist.reverse();
  }
  // contrast stretch between the 1st and 99th percentile
  let lo = 0, hi = 255, acc = 0;
  const n = g.length;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.01) { lo = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.01) { hi = v; break; } }
  const span = Math.max(1, hi - lo);
  for (let p = 0; p < n; p++) g[p] = ((g[p] - lo) * 255) / span;

  // adaptive threshold (Bradley–Roth) using an integral image
  const integ = new Float64Array((w + 1) * (h + 1));
  for (let yy = 1; yy <= h; yy++) {
    let row = 0;
    for (let xx = 1; xx <= w; xx++) {
      row += g[(yy - 1) * w + (xx - 1)];
      integ[yy * (w + 1) + xx] = integ[(yy - 1) * (w + 1) + xx] + row;
    }
  }
  const r = Math.max(8, Math.round(Math.min(w, h) / 24));
  const bin = new Uint8ClampedArray(n);
  for (let yy = 0; yy < h; yy++) {
    const y0 = Math.max(0, yy - r), y1 = Math.min(h, yy + r + 1);
    for (let xx = 0; xx < w; xx++) {
      const x0 = Math.max(0, xx - r), x1 = Math.min(w, xx + r + 1);
      const area = (x1 - x0) * (y1 - y0);
      const s = integ[y1 * (w + 1) + x1] - integ[y0 * (w + 1) + x1] - integ[y1 * (w + 1) + x0] + integ[y0 * (w + 1) + x0];
      bin[yy * w + xx] = g[yy * w + xx] * area < s * 0.85 ? 0 : 255;
    }
  }

  const toCanvas = (arr) => {
    const o = document.createElement("canvas");
    o.width = w;
    o.height = h;
    const ctx = o.getContext("2d");
    const out = ctx.createImageData(w, h);
    for (let p = 0, i = 0; p < n; p++, i += 4) {
      out.data[i] = out.data[i + 1] = out.data[i + 2] = arr[p];
      out.data[i + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
    return o;
  };
  return { gray: toCanvas(g), binary: toCanvas(bin) };
}
