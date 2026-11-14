import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import QRCodeStyling from "qr-code-styling";

const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Closing slides: counting stats, the "try it" QR code, and the thank-you team list.
export function initEnding() {
  // stats count up the first time they come into view
  document.querySelectorAll(".bento b[data-count]").forEach((el) => {
    const to = +el.dataset.count;
    const suffix = el.dataset.suffix || "";
    const set = (v) => {
      el.textContent = `${Math.round(v)}${suffix}`;
    };
    if (reduce || to === 0) return set(to);
    set(0);
    const o = { v: 0 };
    ScrollTrigger.create({
      trigger: el,
      start: "top 85%",
      once: true,
      onEnter: () => gsap.to(o, { v: to, duration: 1.6, ease: "power3.out", onUpdate: () => set(o.v) }),
    });
  });

  // QR code pointing at the live site (dark blue on white scans most reliably)
  const qr = new QRCodeStyling({
    width: 680,
    height: 680,
    type: "canvas",
    margin: 0,
    data: "https://smet-sura.online",
    qrOptions: { errorCorrectionLevel: "Q" },
    dotsOptions: { type: "rounded", gradient: { type: "linear", rotation: 0.8, colorStops: [{ offset: 0, color: "#0b4fd6" }, { offset: 1, color: "#2e8bff" }] } },
    cornersSquareOptions: { type: "extra-rounded", color: "#0b2f80" },
    cornersDotOptions: { type: "dot", color: "#2e8bff" },
    backgroundOptions: { color: "#ffffff" },
  });
  qr.append(document.getElementById("try-qr"));
}

/* Presentation mode: → / ← / PageDown / PageUp step through the page one "slide" (section) at a time.
   Presentation clickers send PageDown / PageUp, so they work too. */
export function initSlides() {
  const ids = ["hero", "about", "team", "remove", "convert", "compress", "qr", "ocr", "palette", "upscale", "watermark", "how", "summary", "try", "thanks"];
  const slides = () => ids.map((id) => document.getElementById(id)).filter(Boolean);
  const NEXT = ["ArrowRight", "PageDown"];
  const PREV = ["ArrowLeft", "PageUp"];

  window.addEventListener("keydown", (e) => {
    if (!NEXT.includes(e.key) && !PREV.includes(e.key)) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t.closest?.("input, textarea, select, [contenteditable='true']")) return;
    if (document.getElementById("loader") || document.body.classList.contains("is-loading")) return;
    if (document.getElementById("game-modal")?.hidden === false) return;

    const list = slides();
    // the slide we're on = the last one whose top has reached the upper third of the screen
    const line = innerHeight * 0.35;
    let cur = 0;
    list.forEach((el, i) => { if (el.getBoundingClientRect().top <= line) cur = i; });
    const next = Math.max(0, Math.min(list.length - 1, cur + (NEXT.includes(e.key) ? 1 : -1)));
    if (next === cur && !(cur === 0 && PREV.includes(e.key))) return;
    e.preventDefault();
    if (next === 0) window.smetScroll?.(document.body) ?? window.scrollTo({ top: 0, behavior: "smooth" });
    else window.smetScroll?.(list[next]);
  });
}

/* Hidden test kit: tap "© 2026 SMET-SURA" in the footer 5 times within 2 seconds
   to download the sample files used for testing every tool. */
export function initTestKit() {
  const el = document.getElementById("copyright");
  if (!el) return;
  let taps = [];
  el.style.userSelect = "none";
  el.addEventListener("click", () => {
    const now = Date.now();
    taps = taps.filter((t) => now - t < 2000).concat(now);
    if (taps.length < 5) return;
    taps = [];
    const a = document.createElement("a");
    a.href = "/kit/smetsura-test-files.zip";
    a.download = "smetsura-test-files.zip";
    document.body.appendChild(a);
    a.click();
    a.remove();
  });
}
