import "./style.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { initAurora } from "./fx/aurora.js";
import { initCursor, initMagnetic, initTilt } from "./fx/interact.js";
import { initRemoveBg } from "./tools/removebg.js";
import { initConverter } from "./tools/converter.js";
import { initQr } from "./tools/qr.js";
import { initQrScan } from "./tools/qrscan.js";
import { initUpscale } from "./tools/upscale.js";
import { initWatermark } from "./tools/watermark.js";
import { initCompress } from "./tools/compress.js";
import { initOcr } from "./tools/ocr.js";
import { initPalette } from "./tools/palette.js";
import { initEnding, initSlides, initTestKit } from "./ending.js";
import { initGame } from "./tools/game.js";
import { initTeam } from "./team.js";
import { initHelp } from "./help.js";

gsap.registerPlugin(ScrollTrigger);
document.documentElement.classList.add("js");
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (reduce) document.documentElement.classList.add("reduce-motion");

/* ---------------- smooth scroll ---------------- */
let lenis = null;
if (!reduce) {
  lenis = new Lenis({ duration: 1.15, smoothWheel: true });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.scrollTo(0, { immediate: true, force: true });
  lenis.stop();
}
window.scrollTo(0, 0);
function scrollToEl(target) {
  const el = typeof target === "string" ? document.querySelector(target) : target;
  if (!el) return;
  if (lenis) lenis.scrollTo(el, { offset: -20, duration: 1.4 });
  else el.scrollIntoView({ behavior: "smooth" });
}
window.smetScroll = scrollToEl;
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const id = a.getAttribute("href");
  if (id === "#top") { e.preventDefault(); lenis ? lenis.scrollTo(0, { duration: 1.6 }) : window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  if (document.querySelector(id)) { e.preventDefault(); scrollToEl(id); }
});

/* ---------------- split helpers ---------------- */
function splitChars(el) {
  const text = el.textContent;
  el.textContent = "";
  [...text].forEach((c) => {
    const s = document.createElement("span");
    s.className = "ch";
    s.textContent = c;
    el.appendChild(s);
  });
  return el.querySelectorAll(".ch");
}
function splitWords(el) {
  // keep <em> as its own block, split plain text into words
  const nodes = [...el.childNodes];
  el.textContent = "";
  nodes.forEach((n) => {
    if (n.nodeType === 3) {
      n.textContent.split(/(\s+)/).forEach((part) => {
        if (!part.trim()) { el.append(part); return; }
        const w = document.createElement("span");
        w.className = "w";
        w.innerHTML = `<span>${part}</span>`;
        el.appendChild(w);
      });
    } else {
      const inner = n.textContent;
      n.textContent = "";
      const w = document.createElement("span");
      w.className = "w";
      w.innerHTML = `<span>${inner}</span>`;
      n.appendChild(w);
      el.appendChild(n);
    }
  });
  return el.querySelectorAll(".w > span");
}

/* ---------------- loader ---------------- */
async function runIntro() {
  const loader = document.getElementById("loader");
  const heroWords = [...document.querySelectorAll("[data-hero-word]")];
  const heroChars = heroWords.flatMap((w) => [...splitChars(w)]);
  const fades = document.querySelectorAll("[data-hero-fade]");

  if (reduce) {
    loader.remove();
    return;
  }
  document.body.classList.add("is-loading");
  gsap.set(heroChars, { yPercent: 110, rotate: 8 });
  gsap.set(fades, { opacity: 0, y: 30 });

  // intro: the atom draws its three orbits, the nucleus pops in, then the name rises in letter by letter
  const atom = document.getElementById("loader-atom");
  const orbits = atom.querySelectorAll("ellipse");
  const nucleus = atom.querySelector("circle");
  const word = document.getElementById("loader-word");
  const letters = [];
  [...word.childNodes].forEach((node) => {
    if (node.nodeType === 3) {
      const frag = document.createDocumentFragment();
      [...node.textContent].forEach((ch) => {
        const span = document.createElement("span");
        span.className = "lc";
        span.textContent = ch;
        frag.appendChild(span);
        letters.push(span);
      });
      node.replaceWith(frag);
    } else {
      node.classList.add("lc");
      letters.push(node);
    }
  });
  orbits.forEach((o) => {
    const len = o.getTotalLength();
    gsap.set(o, { strokeDasharray: len, strokeDashoffset: len });
  });
  gsap.set(nucleus, { scale: 0 });
  gsap.set(letters, { opacity: 0, y: 26, filter: "blur(10px)" });
  // tap / click / Enter / Space / Esc skips the intro
  let skipped = false;
  let introTl = null;
  let exitTl = null;
  const skip = (e) => {
    if (e.type === "keydown" && !["Enter", " ", "Escape"].includes(e.key)) return;
    if (skipped) { exitTl?.timeScale(3); return; }
    skipped = true;
    introTl?.progress(1);
  };
  loader.addEventListener("pointerdown", skip);
  window.addEventListener("keydown", skip);
  const hint = document.createElement("span");
  hint.className = "loader__skip";
  hint.textContent = "แตะเพื่อข้าม";
  loader.appendChild(hint);
  gsap.fromTo(hint, { opacity: 0 }, { opacity: 1, duration: 0.6, delay: 0.8 });

  await document.fonts?.ready;

  // start big in the middle of the screen: measure the atom's final spot beside the name,
  // then offset + scale it so it sits centred and large; it travels back to that spot later
  const ar = atom.getBoundingClientRect();
  const bigSize = Math.min(window.innerWidth, window.innerHeight) * 0.38;
  gsap.set(atom, {
    x: window.innerWidth / 2 - (ar.left + ar.width / 2),
    y: window.innerHeight / 2 - (ar.top + ar.height / 2),
    scale: bigSize / ar.width,
    transformOrigin: "50% 50%",
  });

  await new Promise((resolve) => {
    introTl = gsap
      .timeline({ onComplete: resolve })
      .to(orbits, { strokeDashoffset: 0, duration: 1.1, ease: "power2.inOut", stagger: 0.15 })
      .to(nucleus, { scale: 1, duration: 0.6, ease: "back.out(2.4)" }, "-=0.45")
      .add(() => gsap.to(atom, { rotation: 360, duration: 14, ease: "none", repeat: -1 }), "<")
      // loaded: shrink and glide left into place beside the name
      .to(atom, { x: 0, y: 0, scale: 1, duration: 1, ease: "power3.inOut" }, "+=0.3")
      // then the name: each letter fades up out of a soft blur, overlapping its neighbours
      .to(letters, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.9, ease: "power3.out", stagger: { each: 0.06, ease: "power1.in" } }, "-=0.3")
      .to({}, { duration: 0.35 }); // short hold so the name can be read
    if (skipped) introTl.progress(1);
  });

  window.removeEventListener("keydown", skip);
  gsap.to(hint, { opacity: 0, duration: 0.2 });
  const tl = (exitTl = gsap.timeline());
  if (skipped) tl.timeScale(1.8); // after a skip, lift the curtain quicker too
  tl.to(".loader__inner", { y: -40, opacity: 0, duration: 0.5, ease: "power3.in" })
    .to(loader, { clipPath: "inset(0 0 100% 0)", duration: 0.9, ease: "expo.inOut" }, "-=0.1")
    // unlock scrolling as soon as the curtain is up — don't wait for the title letters
    .call(() => {
      loader.remove();
      document.body.classList.remove("is-loading");
      window.scrollTo(0, 0);
      lenis?.scrollTo(0, { immediate: true, force: true });
      lenis?.start();
    })
    .to(heroChars, { yPercent: 0, rotate: 0, duration: 1.2, ease: "expo.out", stagger: 0.045 }, "-=0.45")
    .to(fades, { opacity: 1, y: 0, duration: 0.9, ease: "power3.out", stagger: 0.08 }, "-=0.9");
}

/* ---------------- scroll motion ---------------- */
function initScrollMotion() {
  if (reduce) {
    document.querySelectorAll("[data-reveal]").forEach((el) => (el.style.cssText += "opacity:1;transform:none"));
    return;
  }
  document.querySelectorAll("[data-split]").forEach((h) => {
    const words = splitWords(h);
    gsap.set(words, { yPercent: 110 });
    ScrollTrigger.create({
      trigger: h,
      start: "top 85%",
      once: true,
      onEnter: () => gsap.to(words, { yPercent: 0, duration: 1.1, ease: "expo.out", stagger: 0.07 }),
    });
  });

  document.querySelectorAll("[data-reveal]").forEach((el) => {
    gsap.to(el, {
      opacity: 1,
      y: 0,
      duration: 1.1,
      ease: "power3.out",
      scrollTrigger: { trigger: el, start: "top 88%", once: true },
    });
  });

  // hero parallax out
  gsap.to(".hero__content", {
    yPercent: -18,
    opacity: 0.2,
    ease: "none",
    scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true },
  });
  gsap.to(".hero__line--2", {
    xPercent: -6,
    ease: "none",
    scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true },
  });
  // statement: the card pops up and grows as it enters, then shrinks away as it leaves.
  // No pinning — it follows normal scrolling, so it costs no extra scroll distance.
  const card = document.querySelector(".statement__card");
  gsap
    .timeline({
      scrollTrigger: { trigger: card, start: "top bottom", end: "bottom top", scrub: 0.6 },
    })
    .fromTo(card, { scale: 0.8, opacity: 0, y: 60 }, { scale: 1, opacity: 1, y: 0, duration: 1, ease: "power2.out" })
    .fromTo(
      [...card.querySelector(".statement__head").children, ...card.querySelectorAll(".pillar")],
      { opacity: 0, y: 24 },
      { opacity: 1, y: 0, duration: 0.4, stagger: 0.07, ease: "power2.out" },
      0.3
    )
    .to({}, { duration: 0.5 })
    .to(card, { scale: 0.88, opacity: 0, y: -30, duration: 0.8, ease: "power2.in" });
  gsap.fromTo(
    ".footer__big",
    { yPercent: 40, scale: 0.92 },
    { yPercent: 0, scale: 1, ease: "none", scrollTrigger: { trigger: ".footer", start: "top bottom", end: "bottom bottom", scrub: true } }
  );
}

/* ---------------- nav ---------------- */
function initNav() {
  const nav = document.getElementById("nav");
  let last = 0;
  const onScroll = () => {
    const y = window.scrollY;
    nav.classList.toggle("is-hidden", y > last && y > 300);
    last = y;
  };
  window.addEventListener("scroll", onScroll, { passive: true });

  const links = [...document.querySelectorAll("[data-nav]")];
  links.forEach((a) => {
    const sec = document.querySelector(a.getAttribute("href"));
    ScrollTrigger.create({
      trigger: sec,
      start: "top 50%",
      end: "bottom 50%",
      onToggle: (self) => {
        if (self.isActive) links.forEach((l) => l.classList.toggle("is-active", l === a));
        else a.classList.remove("is-active");
      },
    });
  });
}

/* ---------------- theme ---------------- */
function initTheme(particles) {
  const btn = document.getElementById("theme-toggle");
  const meta = document.querySelector('meta[name="theme-color"]');
  const apply = (t) => {
    document.documentElement.dataset.theme = t;
    meta.setAttribute("content", t === "light" ? "#f1efe8" : "#06060a");
    try { localStorage.setItem("smet-theme", t); } catch (e) {}
    particles?.refreshColors();
    window.dispatchEvent(new CustomEvent("themechange", { detail: t }));
  };
  meta.setAttribute("content", document.documentElement.dataset.theme === "light" ? "#f1efe8" : "#06060a");

  btn.addEventListener("click", (e) => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    if (!document.startViewTransition || reduce) { apply(next); return; }
    const x = e.clientX || window.innerWidth - 40;
    const y = e.clientY || 40;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = document.startViewTransition(() => apply(next));
    vt.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 800, easing: "cubic-bezier(.7,0,.2,1)", pseudoElement: "::view-transition-new(root)" }
      );
    });
  });
}

/* ---------------- boot ---------------- */
const particles = initAurora(document.getElementById("hero-canvas"));
initTheme(particles);
initCursor();
initMagnetic();
initTilt();
initNav();
const game = initGame();
initRemoveBg({ game });
initConverter();
initCompress();
initQr();
initQrScan();
initUpscale();
initWatermark();
initOcr();
initPalette();
initEnding();
initSlides();
initTestKit();
initTeam();
initHelp();
initMagnetic();
document.getElementById("open-game").addEventListener("click", () => game.open());
window.addEventListener("modal", (e) => {
  document.body.classList.toggle("modal-open", e.detail);
  e.detail ? lenis?.stop() : lenis?.start();
});

runIntro().then(() => {
  initScrollMotion();
  ScrollTrigger.refresh();
});
