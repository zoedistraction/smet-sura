import { toast, downloadBlob, wireDrop, onPaste } from "../fx/interact.js";
import { initSeg } from "../fx/seg.js";

/* Watermark: text or logo, placed at one of 9 spots (or dragged anywhere), or tiled across the image.
   The same settings apply to every image; sizes are relative to each image so they look alike. */
const FONT = "Anuphan";
const ANCHORS = {
  tl: [0, 0], tc: [0.5, 0], tr: [1, 0],
  ml: [0, 0.5], mc: [0.5, 0.5], mr: [1, 0.5],
  bl: [0, 1], bc: [0.5, 1], br: [1, 1],
};

export function initWatermark() {
  const $ = (id) => document.getElementById(id);
  const canvas = $("wm-canvas");
  const ctx = canvas.getContext("2d");
  const thumbs = $("wm-thumbs");
  const st = {
    items: [], // { file, bmp, url }
    active: 0,
    kind: "text",
    logo: null,
    pos: "br",
    custom: null, // { x, y } centre as a fraction of the image, after dragging
  };
  const val = (id) => $(id).value;
  const opts = () => ({
    kind: st.kind,
    text: val("wm-text").trim(),
    color: val("wm-color"),
    shadow: $("wm-shadow").checked,
    tile: $("wm-tile").checked,
    size: +val("wm-size"),
    opacity: +val("wm-opacity") / 100,
    rotate: +val("wm-rotate"),
  });

  initSeg($("wm-kind"), (b) => {
    st.kind = b.dataset.kind;
    $("wm-text-fields").hidden = st.kind !== "text";
    $("wm-logo-fields").hidden = st.kind !== "logo";
    draw();
  });

  // ---------- images ----------
  async function addFiles(files) {
    const imgs = files.filter((f) => f.type.startsWith("image/"));
    if (!imgs.length) return toast("กรุณาเลือกไฟล์รูปภาพ");
    for (const f of imgs) {
      try {
        st.items.push({ file: f, bmp: await createImageBitmap(f), url: URL.createObjectURL(f) });
      } catch {
        toast(`เปิดไฟล์ ${f.name} ไม่ได้`);
      }
    }
    if (!st.items.length) return;
    st.active = st.items.length - 1;
    $("wm-drop").hidden = true;
    $("wm-preview").hidden = false;
    $("wm-dl").disabled = false;
    renderThumbs();
    await document.fonts?.load(`700 40px ${FONT}`).catch(() => {});
    draw();
  }
  wireDrop($("wm-drop"), $("wm-input"), addFiles);
  onPaste("watermark", (f) => addFiles([f]));

  function renderThumbs() {
    thumbs.hidden = false;
    thumbs.replaceChildren();
    st.items.forEach((it, i) => {
      const b = document.createElement("button");
      b.className = i === st.active ? "is-active" : "";
      b.title = it.file.name || "ภาพ";
      const img = document.createElement("img");
      img.src = it.url;
      img.alt = "";
      b.append(img);
      b.addEventListener("click", () => { st.active = i; renderThumbs(); draw(); });
      thumbs.append(b);
    });
    const add = document.createElement("button");
    add.className = "wm__add";
    add.textContent = "+";
    add.title = "เพิ่มภาพ";
    add.addEventListener("click", () => $("wm-input").click());
    const clear = document.createElement("button");
    clear.className = "wm__add";
    clear.textContent = "×";
    clear.title = "ล้างภาพทั้งหมด";
    clear.addEventListener("click", () => {
      st.items.forEach((it) => { it.bmp.close?.(); URL.revokeObjectURL(it.url); });
      st.items = [];
      st.active = 0;
      thumbs.hidden = true;
      $("wm-preview").hidden = true;
      $("wm-drop").hidden = false;
      $("wm-dl").disabled = true;
    });
    thumbs.append(add, clear);
    $("wm-dl").querySelector("span").textContent = st.items.length > 1 ? `ดาวน์โหลดทั้งหมด (${st.items.length} ภาพ · ZIP)` : "ดาวน์โหลด";
  }

  $("wm-logo").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      st.logo?.close?.();
      st.logo = await createImageBitmap(f);
      $("wm-logo-label").textContent = f.name;
      draw();
    } catch {
      toast("เปิดไฟล์โลโก้ไม่ได้");
    }
  });

  // ---------- controls ----------
  ["wm-text", "wm-color", "wm-shadow", "wm-tile", "wm-size", "wm-opacity", "wm-rotate"].forEach((id) =>
    $(id).addEventListener("input", () => {
      const o = $(`${id}-out`);
      if (o) o.textContent = val(id);
      $("wm-pos").classList.toggle("is-off", $("wm-tile").checked);
      draw();
    })
  );
  $("wm-pos").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    st.pos = b.dataset.pos;
    st.custom = null;
    $("wm-pos").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
    draw();
  });

  // drag the watermark on the preview
  let dragging = false;
  const moveTo = (e) => {
    const r = canvas.getBoundingClientRect();
    st.custom = {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    };
    $("wm-pos").querySelectorAll("button").forEach((x) => x.classList.remove("is-active"));
    draw();
  };
  canvas.addEventListener("pointerdown", (e) => {
    if ($("wm-tile").checked) return;
    dragging = true;
    canvas.setPointerCapture(e.pointerId);
    moveTo(e);
  });
  canvas.addEventListener("pointermove", (e) => dragging && moveTo(e));
  canvas.addEventListener("pointerup", () => (dragging = false));
  canvas.addEventListener("pointercancel", () => (dragging = false));

  // ---------- drawing ----------
  let raf = 0;
  function draw() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const it = st.items[st.active];
      if (!it) return;
      const { width: w, height: h } = it.bmp;
      const k = Math.min(1, 1400 / Math.max(w, h));
      canvas.width = Math.round(w * k);
      canvas.height = Math.round(h * k);
      ctx.drawImage(it.bmp, 0, 0, canvas.width, canvas.height);
      paint(ctx, canvas.width, canvas.height, opts(), st);
    });
  }

  // ---------- export ----------
  $("wm-dl").addEventListener("click", async () => {
    if (!st.items.length) return;
    const o = opts();
    if (o.kind === "logo" && !st.logo) return toast("กรุณาเลือกไฟล์โลโก้ก่อน");
    if (o.kind === "text" && !o.text) return toast("กรุณาพิมพ์ข้อความลายน้ำ");
    const btn = $("wm-dl");
    btn.disabled = true;
    try {
      const outs = [];
      for (const it of st.items) {
        const c = document.createElement("canvas");
        c.width = it.bmp.width;
        c.height = it.bmp.height;
        const x = c.getContext("2d");
        const type = /jpe?g|webp/.test(it.file.type) ? it.file.type : "image/png";
        if (type === "image/jpeg") { x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); }
        x.drawImage(it.bmp, 0, 0);
        paint(x, c.width, c.height, o, st);
        const blob = await new Promise((r) => c.toBlob(r, type, 0.92));
        const ext = type === "image/jpeg" ? "jpg" : type.split("/")[1];
        const base = (it.file.name || "image").replace(/\.[^.]+$/, "") || "image";
        outs.push({ blob, name: `${base}-watermark.${ext}` });
      }
      if (outs.length === 1) {
        downloadBlob(outs[0].blob, outs[0].name);
      } else {
        const { default: JSZip } = await import("jszip");
        const zip = new JSZip();
        const used = new Set();
        outs.forEach(({ blob, name }) => {
          let n = name, i = 2;
          while (used.has(n)) n = name.replace(/(\.[^.]+)$/, `-${i++}$1`);
          used.add(n);
          zip.file(n, blob);
        });
        downloadBlob(await zip.generateAsync({ type: "blob" }), "smetsura-watermark.zip");
      }
      toast("ใส่ลายน้ำเรียบร้อยแล้ว");
    } catch (err) {
      console.error(err);
      toast("ไม่สามารถสร้างไฟล์ได้");
    } finally {
      btn.disabled = false;
    }
  });
}

// draws the watermark on a W×H context (used for both the preview and the full-size export)
function paint(ctx, W, H, o, st) {
  const short = Math.min(W, H);
  let mark; // { w, h, draw(ctx) } drawn centred on 0,0
  if (o.kind === "logo") {
    if (!st.logo) return;
    const w = (W * o.size * 1.5) / 100;
    const h = (w * st.logo.height) / st.logo.width;
    mark = { w, h, draw: (c) => c.drawImage(st.logo, -w / 2, -h / 2, w, h) };
  } else {
    if (!o.text) return;
    const px = Math.max(8, (short * o.size) / 200);
    ctx.font = `700 ${px}px ${FONT}, sans-serif`;
    const w = ctx.measureText(o.text).width;
    mark = {
      w,
      h: px * 1.25,
      draw: (c) => {
        c.font = `700 ${px}px ${FONT}, sans-serif`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        if (o.shadow) {
          c.shadowColor = "rgba(0,0,0,0.55)";
          c.shadowBlur = px * 0.18;
          c.shadowOffsetY = px * 0.05;
        }
        c.fillStyle = o.color;
        c.fillText(o.text, 0, 0);
      },
    };
  }
  const rad = (o.rotate * Math.PI) / 180;
  ctx.save();
  ctx.globalAlpha = o.opacity;
  if (o.tile) {
    const angle = o.rotate === 0 ? -Math.PI / 6 : rad;
    const gx = mark.w + short * 0.12;
    const gy = mark.h + short * 0.14;
    const reach = Math.hypot(W, H);
    ctx.translate(W / 2, H / 2);
    ctx.rotate(angle);
    let row = 0;
    for (let y = -reach / 2; y < reach / 2 + gy; y += gy, row++) {
      for (let x = -reach / 2 - (row % 2 ? gx / 2 : 0); x < reach / 2 + gx; x += gx) {
        ctx.save();
        ctx.translate(x, y);
        mark.draw(ctx);
        ctx.restore();
      }
    }
  } else {
    let cx, cy;
    if (st.custom) {
      cx = st.custom.x * W;
      cy = st.custom.y * H;
    } else {
      const [ax, ay] = ANCHORS[st.pos];
      const m = short * 0.04;
      cx = ax === 0 ? m + mark.w / 2 : ax === 1 ? W - m - mark.w / 2 : W / 2;
      cy = ay === 0 ? m + mark.h / 2 : ay === 1 ? H - m - mark.h / 2 : H / 2;
    }
    ctx.translate(cx, cy);
    ctx.rotate(rad);
    mark.draw(ctx);
  }
  ctx.restore();
}
