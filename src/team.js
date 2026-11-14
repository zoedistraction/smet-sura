import { attachTilt } from "./fx/interact.js";

/* =========================================================
   ✏️  แก้ข้อมูลสมาชิกตรงนี้
   - name / no / role   : ชื่อ เลขที่ ตำแหน่ง (เลขที่แสดงเป็นตัวเลขใหญ่บนการ์ด)
   - nick (ไม่บังคับ)    : ชื่อเล่น ถ้าใส่จะแสดงคู่กับเลขที่
   - color              : สีประจำตัว (สีเนคไทและแสงพื้นหลังการ์ด)
   - ig                 : ชื่อผู้ใช้ Instagram (ไม่ต้องใส่ @) กดการ์ดแล้วจะเปิด IG ของคนนั้น  เว้นว่าง "" = กดไม่ได้
   - photo              : รูปเต็มตัว/ครึ่งตัว (พื้นหลังโปร่งใส) ถ้าใส่ จะแสดงรูปนี้แทนตัวสูทการ์ตูนทั้งหมด
                          เช่น photo: "/team/member35.webp"
   - face               : รูปหน้า (PNG พื้นหลังโปร่งใส) วางไว้ในโฟลเดอร์ public/team/
                          เช่น face: "/team/face06.png"   ถ้าเป็น null จะแสดงหัว "?" ไว้ก่อน
   - fit                : ปรับรูปหน้าให้พอดีกับตัวสูท
                          scale = ขนาด (1 = ปกติ, 1.2 = ใหญ่ขึ้น 20%)
                          x     = เลื่อนซ้าย(-)/ขวา(+) เป็น %
                          y     = เลื่อนขึ้น(-)/ลง(+) เป็น %

   วิธีเตรียมรูปหน้า
   1. ใช้รูปหน้าตรงที่เห็นถึงคอหรือไหล่ (รูปติดบัตรใช้ได้เลย ไม่ต้องครอป)
      ถ้าจะครอป อย่าตัดชิดผมด้านข้าง และต้องเห็นคาง
   2. เอาไปลบพื้นหลังในหน้า "ลบพื้นหลังภาพ" ของเว็บเรา (โมเดลภาพบุคคล) แล้วดาวน์โหลด PNG
   3. วางไฟล์ใน public/team/ แล้วใส่ชื่อไฟล์ที่ face
   เว็บจะหาตำแหน่งหัวให้อัตโนมัติ ตัดไหล่/เสื้อเดิมออก แล้ววางหัวโตให้คางชิดปกสูทและโยกเบาๆ
   ถ้ายังไม่พอดี ค่อยปรับ fit ทีละนิด
   ========================================================= */
export const MEMBERS = [
  { name: "นายกิตติภัท ชุมศรี", nick: "NBA Player", no: 6, ig: "cynoxslurpy", role: "Frontend Developer", color: "#2e8bff", photo: "/team/member06.webp", face: null, fit: { scale: 1, x: 0, y: 0 } },
  { name: "นายธิติวรรธ มีแก้ว", nick: "อันตราย", no: 7, ig: "_.thiti_g", role: "UI / Motion Designer", color: "#8a5cff", photo: "/team/member07.webp", face: null, fit: { scale: 1, x: 0, y: 0 } },
  { name: "นายอัยการ ศรีสุข", nick: "ราชา", no: 10, ig: "qatar.21sv", role: "AI & Tools Developer", color: "#2ee6ff", photo: "/team/member10.webp", face: null, fit: { scale: 1, x: 0, y: 0 } },
  { name: "นายปรเมษฐ์ พริ้งเพราะ", nick: "ระดับสั่งการ", no: 34, ig: "zoedistraction", role: "Project Lead", color: "#ff3d7f", photo: "/team/member34.webp", face: null, fit: { scale: 1, x: 0, y: 0 } },
  { name: "นายวีรภัท บุญยืน", nick: "หัวหน้าแก๊งเต็งเง็งเง็ง", no: 35, ig: "ta_eng_.888", role: "QA & Content", color: "#ffb02e", photo: "/team/member35.webp", face: null, fit: { scale: 1, x: 0, y: 0 } },
];

/* ---------- suit artwork (viewBox 300×380), split into layers ---------- */
// behind the face: jacket
const suitBack = (id) => `
  <svg viewBox="0 0 300 380" aria-hidden="true">
    <defs><linearGradient id="j${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2a36"/><stop offset="1" stop-color="#14141c"/></linearGradient></defs>
    <path d="M20 380 C24 300 60 262 112 250 L150 300 L188 250 C240 262 276 300 280 380 Z" fill="url(#j${id})"/>
  </svg>`;

// in front of the face: shirt collar, tie, lapels (covers the bottom of the neck)
const suitFront = (color) => `
  <svg viewBox="0 0 300 380" aria-hidden="true">
    <path d="M120 248 L150 330 L180 248 L166 240 L150 252 L134 240 Z" fill="#f4f4f4"/>
    <path d="M143 262 L157 262 L162 330 L150 348 L138 330 Z" fill="${color}"/>
    <path d="M141 250 L159 250 L157 264 L143 264 Z" fill="${color}"/>
    <path d="M112 250 L150 340 L128 300 L100 262 Z" fill="#1c1c26"/>
    <path d="M188 250 L150 340 L172 300 L200 262 Z" fill="#1c1c26"/>
  </svg>`;

// shown until a real face is added
const placeholderHead = (id, color) => `
  <svg viewBox="70 30 160 232" aria-hidden="true">
    <defs><linearGradient id="s${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3a48"/><stop offset="1" stop-color="#22222c"/></linearGradient></defs>
    <ellipse cx="150" cy="178" rx="58" ry="66" fill="url(#s${id})"/>
    <text x="150" y="198" font-family="Montserrat, sans-serif" font-size="56" font-weight="900" text-anchor="middle" fill="${color}" opacity="0.9">?</text>
  </svg>`;

/* ---------- automatic face fitting ----------
   Reads the cut-out photo's shape: the widest row near the top is the head, the
   narrowest row below it is the neck. Everything a little below the neck (shoulders,
   clothes) is trimmed, then the head is scaled to the suit's head size and the neck
   is tucked under the collar. Works with any crop, from tight headshots to busts. */
const ART_W = 300, ART_H = 380;
const HEAD_W = 140; // bobblehead: a bit bigger than the body would suggest
const NECK_Y = 246; // chin / neck point rests on the collar (collar V spans ~240–252)
const HEAD_TOP_MIN = 26; // highest the top of the hair may reach on the artboard
const faceCache = new Map();

function analyseFace(src) {
  if (faceCache.has(src)) return faceCache.get(src);
  const job = new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight;
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const x = c.getContext("2d", { willReadFrequently: true });
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, w, h).data;
      // per-row opaque span
      const L = new Int32Array(h).fill(-1), R = new Int32Array(h).fill(-1);
      let top = -1, bottom = -1;
      for (let y = 0; y < h; y++) {
        for (let xx = 0; xx < w; xx++) if (d[(y * w + xx) * 4 + 3] > 128) { L[y] = xx; break; }
        if (L[y] < 0) continue;
        for (let xx = w - 1; xx >= 0; xx--) if (d[(y * w + xx) * 4 + 3] > 128) { R[y] = xx; break; }
        if (top < 0) top = y;
        bottom = y;
      }
      if (top < 0) return reject(new Error("empty image"));
      const span = (y) => (L[y] < 0 ? 0 : R[y] - L[y] + 1);
      // head = widest row in the upper 60% of the subject
      const upperEnd = top + Math.round((bottom - top) * 0.6);
      let headRow = top;
      for (let y = top; y <= upperEnd; y++) if (span(y) > span(headRow)) headRow = y;
      // neck = narrowest row between the head and the bottom
      let neckRow = bottom;
      for (let y = headRow; y <= bottom; y++) if (span(y) > 0 && span(y) < span(neckRow)) neckRow = y;
      // a real neck is clearly narrower than the head; otherwise the photo ends at the chin
      const hasNeck = span(neckRow) < span(headRow) * 0.72 && neckRow < bottom - 2;
      if (!hasNeck) neckRow = bottom;
      const cutRow = hasNeck ? Math.min(bottom, neckRow + Math.round((neckRow - top) * 0.1)) : bottom;
      const headW = span(headRow);
      const headCx = (L[headRow] + R[headRow]) / 2;

      // trimmed image: top of hair to just below the neck
      const out = document.createElement("canvas");
      out.width = w;
      out.height = cutRow - top + 1;
      const ox = out.getContext("2d");
      ox.drawImage(c, 0, top, w, out.height, 0, 0, w, out.height);
      // soften the cut so it never shows a hard edge above the collar (only when we cut a neck)
      if (hasNeck) {
      const fade = ox.createLinearGradient(0, out.height * 0.9, 0, out.height);
      fade.addColorStop(0, "rgba(0,0,0,1)");
      fade.addColorStop(1, "rgba(0,0,0,0)");
      ox.globalCompositeOperation = "destination-in";
      ox.fillStyle = fade;
      ox.fillRect(0, 0, w, out.height);
      }

      let k = HEAD_W / headW; // image px -> artboard units
      // tall close-ups: shrink so the hair stays inside the card even at the top of the bob
      const room = NECK_Y - HEAD_TOP_MIN;
      if ((neckRow - top) * k > room) k = room / (neckRow - top);
      resolve({
        url: out.toDataURL("image/png"),
        left: ART_W / 2 - headCx * k,
        top: NECK_Y - (neckRow - top) * k,
        width: w * k,
        height: out.height * k,
      });
    };
    img.onerror = reject;
    img.src = src;
  });
  faceCache.set(src, job);
  return job;
}

function placeFace(slot, src, alt) {
  const img = document.createElement("img");
  img.alt = alt;
  img.className = "is-loading";
  slot.innerHTML = "";
  slot.appendChild(img);
  analyseFace(src)
    .then((f) => {
      img.src = f.url;
      Object.assign(img.style, {
        left: `${(f.left / ART_W) * 100}%`,
        top: `${(f.top / ART_H) * 100}%`,
        width: `${(f.width / ART_W) * 100}%`,
        height: `${(f.height / ART_H) * 100}%`,
      });
      img.className = "";
    })
    .catch(() => {
      // could not read the image — show it as-is inside the head area
      img.src = src;
      img.className = "is-raw";
    });
}

if (import.meta.env.DEV) window.__placeFace = placeFace; // dev-only: preview a face without editing MEMBERS

export function initTeam() {
  const track = document.getElementById("team-track");
  const wrap = document.getElementById("team-track-wrap");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let uid = 0;

  const card = (m, i) => {
    const id = ++uid;
    // with an Instagram username the whole card is a link that opens their profile in a new tab
    const el = document.createElement(m.ig ? "a" : "article");
    el.className = "member";
    if (m.ig) {
      el.href = `https://www.instagram.com/${encodeURIComponent(m.ig.replace(/^@/, ""))}/`;
      el.target = "_blank";
      el.rel = "noopener noreferrer";
    }
    el.style.setProperty("--m", m.color);
    const fit = { scale: 1, x: 0, y: 0, ...(m.fit || {}) };
    el.innerHTML = `
      <div class="member__card">
        <div class="member__bg"></div>
        <span class="member__num">${String(m.no ?? i + 1).padStart(2, "0")}</span>
        <div class="member__figure">${
          m.photo
            ? `<img class="member__photo" alt="" />`
            : `<div class="member__layer">${suitBack(id)}</div>
          <div class="member__face" style="--fs:${fit.scale};--fx:${fit.x}%;--fy:${fit.y}%;--bob-delay:${(-i * 0.73).toFixed(2)}s">${m.face ? "" : placeholderHead(id, m.color)}</div>
          <div class="member__layer">${suitFront(m.color)}</div>`
        }</div>
        <div class="member__shine"></div>
      </div>
      <div class="member__info">
        <h3 class="member__name"></h3>
        <div class="member__meta"><span class="member__nick"></span><span class="member__role"></span></div>
      </div>`;
    if (m.photo) {
      const img = el.querySelector(".member__photo");
      img.src = m.photo;
      img.alt = m.name;
    } else if (m.face) placeFace(el.querySelector(".member__face"), m.face, m.name);
    el.querySelector(".member__name").textContent = m.name;
    el.querySelector(".member__nick").textContent = [m.nick, m.no != null ? `เลขที่ ${m.no}` : ""].filter(Boolean).join(" · ");
    el.querySelector(".member__role").textContent = m.role;
    attachTilt(el.querySelector(".member__card"), 8, false);
    return el;
  };

  // two copies → seamless loop
  for (let k = 0; k < 2; k++) MEMBERS.forEach((m, i) => {
    const c = card(m, i);
    if (k) c.setAttribute("aria-hidden", "true");
    track.appendChild(c);
  });

  if (reduce) { wrap.style.overflowX = "auto"; return; }

  // slow cinematic drift, nudged by scroll velocity, eased to a crawl on hover
  let x = 0, speed = 0.45, target = 0.45, boost = 0, lastY = window.scrollY, half = 0, visible = false;
  const measure = () => (half = track.scrollWidth / 2);
  measure();
  window.addEventListener("resize", measure);
  window.addEventListener("load", measure);
  wrap.addEventListener("pointerenter", () => (target = 0.08));
  wrap.addEventListener("pointerleave", () => (target = 0.45));
  window.addEventListener("scroll", () => {
    const y = window.scrollY;
    boost += (y - lastY) * 0.06;
    lastY = y;
  }, { passive: true });
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(wrap);

  (function tick() {
    if (visible) {
      speed += (target - speed) * 0.05;
      boost *= 0.92;
      x -= speed + boost;
      if (half) {
        if (x <= -half) x += half;
        if (x > 0) x -= half;
      }
      track.style.transform = `translate3d(${x}px,0,0)`;
    }
    requestAnimationFrame(tick);
  })();
}
