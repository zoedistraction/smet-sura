import { toast, wireDrop, onPaste } from "../fx/interact.js";
import { initSeg } from "../fx/seg.js";

/* QR scanner: reads a QR code from an image file, a pasted screenshot, or the live camera.
   Decoding runs on this device with jsQR (loaded only when first needed). */
export function initQrScan() {
  const $ = (id) => document.getElementById(id);
  const make = $("qr-make");
  const scan = $("qr-scan");
  const video = $("qrs-video");
  const camBox = $("qrs-cam-box");
  const camBtn = $("qrs-cam");
  const out = $("qrs-out");
  const preview = $("qrs-preview");
  let stream = null;
  let lastText = "";

  const seg = initSeg($("qr-mode"), (b) => showMode(b.dataset.mode));
  function showMode(mode) {
    make.hidden = mode !== "make";
    scan.hidden = mode !== "scan";
    if (mode !== "scan") stopCam();
  }
  // switch the toggle from code (used when an image is pasted while the generator is showing)
  function toScan() {
    if (!scan.hidden) return;
    $("qr-mode").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x.dataset.mode === "scan"));
    seg.place();
    showMode("scan");
  }

  let jsQR = null;
  const decoder = async () => (jsQR ||= (await import("jsqr")).default);

  // try a few sizes: big images are slow and small QR codes in screenshots need full resolution
  async function decodeImage(file) {
    const bmp = await createImageBitmap(file);
    const qr = await decoder();
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d", { willReadFrequently: true });
    const longest = Math.max(bmp.width, bmp.height);
    const sizes = [...new Set([Math.min(longest, 1400), Math.min(longest, 2400), 800, 500])].filter((n) => n <= longest);
    for (const size of sizes) {
      const k = size / longest;
      c.width = Math.round(bmp.width * k);
      c.height = Math.round(bmp.height * k);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height); // transparent PNGs → white, not black
      ctx.drawImage(bmp, 0, 0, c.width, c.height);
      const img = ctx.getImageData(0, 0, c.width, c.height);
      const hit = qr(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" });
      if (hit?.data) { bmp.close?.(); return hit.data; }
    }
    bmp.close?.();
    // last resort: the browser's own detector, where one exists (Chrome on Android/Mac)
    if ("BarcodeDetector" in window) {
      try {
        const found = await new window.BarcodeDetector({ formats: ["qr_code"] }).detect(file);
        if (found[0]?.rawValue) return found[0].rawValue;
      } catch {}
    }
    return null;
  }

  async function loadFile(f) {
    stopCam();
    $("qrs-title").textContent = f.name || "ภาพจากคลิปบอร์ด";
    $("qrs-sub").textContent = "กำลังอ่าน QR Code…";
    if (preview.src) URL.revokeObjectURL(preview.src);
    preview.src = URL.createObjectURL(f);
    try {
      const text = await decodeImage(f);
      if (text == null) {
        out.hidden = true;
        toast("ไม่พบ QR Code ในภาพนี้ ลองครอปให้เห็น QR Code ชัดขึ้น");
      } else show(text);
    } catch {
      toast("ไม่สามารถเปิดไฟล์ภาพนี้ได้");
    }
    $("qrs-sub").textContent = "คลิกเพื่อเลือกภาพใหม่ หรือกด Ctrl+V เพื่อวางภาพหน้าจอ";
  }

  wireDrop($("qrs-drop"), $("qrs-input"), (files) => {
    const f = files.find((x) => x.type.startsWith("image/"));
    if (!f) return toast("กรุณาเลือกไฟล์รูปภาพ");
    loadFile(f);
  });
  onPaste("qr", (f) => {
    toScan();
    loadFile(f);
  });

  // ---------- camera ----------
  async function startCam() {
    if (!navigator.mediaDevices?.getUserMedia) return toast("อุปกรณ์หรือเบราว์เซอร์นี้ไม่รองรับการใช้กล้อง");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    } catch (e) {
      return toast(e?.name === "NotAllowedError" ? "ไม่ได้รับอนุญาตให้ใช้กล้อง กรุณาอนุญาตในการตั้งค่าเบราว์เซอร์" : "ไม่พบกล้องที่ใช้งานได้");
    }
    video.srcObject = stream;
    await video.play().catch(() => {});
    camBox.hidden = false;
    out.hidden = true;
    camBtn.querySelector("span").textContent = "ปิดกล้อง";
    window.smetScroll?.(camBox);
    const qr = await decoder();
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d", { willReadFrequently: true });
    const tick = () => {
      if (!stream) return;
      if (video.readyState >= 2 && video.videoWidth) {
        const k = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
        c.width = Math.round(video.videoWidth * k);
        c.height = Math.round(video.videoHeight * k);
        ctx.drawImage(video, 0, 0, c.width, c.height);
        const img = ctx.getImageData(0, 0, c.width, c.height);
        const hit = qr(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
        if (hit?.data) {
          // keep the frame that was read as the preview
          c.toBlob((b) => {
            if (preview.src) URL.revokeObjectURL(preview.src);
            if (b) preview.src = URL.createObjectURL(b);
          }, "image/jpeg", 0.85);
          stopCam();
          navigator.vibrate?.(60);
          show(hit.data);
          return;
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  function stopCam() {
    if (!stream) return;
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
    camBox.hidden = true;
    camBtn.querySelector("span").textContent = "เปิดกล้อง";
  }
  camBtn.addEventListener("click", () => (stream ? stopCam() : startCam()));
  $("qrs-stop").addEventListener("click", stopCam);
  // don't leave the camera on when the section is scrolled away or the tab is hidden
  new IntersectionObserver(([e]) => { if (!e.isIntersecting) stopCam(); }).observe(scan);
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopCam(); });

  // ---------- result ----------
  function show(text) {
    lastText = text;
    const open = $("qrs-open");
    const wifi = $("qrs-wifi");
    const kind = $("qrs-kind");
    const body = $("qrs-text");
    open.hidden = true;
    wifi.hidden = true;
    body.hidden = false;
    body.textContent = text;

    const w = parseWifi(text);
    if (w) {
      kind.textContent = "ข้อมูล WiFi";
      wifi.replaceChildren();
      [["ชื่อ WiFi", w.S || "-"], ["รหัสผ่าน", w.P || "(ไม่มีรหัสผ่าน)"], ["การเข้ารหัส", w.T || "ไม่มี"]].forEach(([k, v]) => {
        const dt = document.createElement("dt");
        const dd = document.createElement("dd");
        dt.textContent = k;
        dd.textContent = v;
        wifi.append(dt, dd);
      });
      wifi.hidden = false;
      body.hidden = true;
      lastText = w.P || text;
    } else if (/^https?:\/\//i.test(text)) {
      kind.textContent = "ลิงก์";
      open.href = text;
      open.hidden = false;
    } else if (/^mailto:/i.test(text)) {
      kind.textContent = "อีเมล";
      open.href = text;
      open.textContent = "ส่งอีเมล";
      open.hidden = false;
    } else if (/^tel:/i.test(text)) {
      kind.textContent = "เบอร์โทรศัพท์";
      open.href = text;
      open.textContent = "โทร";
      open.hidden = false;
    } else {
      kind.textContent = "ข้อความ";
    }
    if (/^https?:/i.test(text)) open.textContent = "เปิดลิงก์";
    $("qrs-copy").textContent = w ? "คัดลอกรหัสผ่าน" : "คัดลอก";
    out.hidden = false;
    window.smetScroll?.(out);
  }

  $("qrs-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(lastText);
      toast("คัดลอกแล้ว");
    } catch {
      toast("ไม่สามารถคัดลอกได้");
    }
  });
}

// WIFI:T:WPA;S:name;P:pass;; — values may escape ; , : \ with a backslash
function parseWifi(text) {
  if (!/^WIFI:/i.test(text)) return null;
  const res = {};
  const re = /([TSPH]):((?:\\.|[^;])*);/gi;
  let m;
  while ((m = re.exec(text.slice(5)))) res[m[1].toUpperCase()] = m[2].replace(/\\(.)/g, "$1");
  return res;
}
