// Shared "game feel" for the Game Center: synthesized sounds, haptics, intro card,
// result screen and confetti. Sounds are generated with Web Audio, so nothing is downloaded.
import { pieceSVG } from "./chess-pieces.js";
const KEY = "smet-gc-sound";
let ctx = null;
let enabled = false;
try { enabled = localStorage.getItem(KEY) === "1"; } catch {}

export const sound = {
  get on() { return enabled; },
  set(v) {
    enabled = v;
    try { localStorage.setItem(KEY, v ? "1" : "0"); } catch {}
    if (v) audio();
  },
};

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone({ f = 440, f2, type = "sine", t = 0.12, vol = 0.18, delay = 0, attack = 0.005 }) {
  const a = audio();
  if (!a) return;
  const now = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, now);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, now + t);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(vol, now + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, now + t);
  o.connect(g).connect(a.destination);
  o.start(now);
  o.stop(now + t + 0.02);
}

function noise({ t = 0.08, vol = 0.25, freq = 900, q = 1, delay = 0, type = "lowpass" }) {
  const a = audio();
  if (!a) return;
  const now = a.currentTime + delay;
  const len = Math.floor(a.sampleRate * t);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = a.createBufferSource();
  src.buffer = buf;
  const filt = a.createBiquadFilter();
  filt.type = type;
  filt.frequency.value = freq;
  filt.Q.value = q;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(filt).connect(g).connect(a.destination);
  src.start(now);
}

// a small library of effects; each game picks what fits
const SFX = {
  tap: () => tone({ f: 660, t: 0.05, vol: 0.08 }),
  select: () => tone({ f: 520, f2: 780, t: 0.08, vol: 0.1, type: "triangle" }),
  wood: (d = 0) => { noise({ t: 0.07, vol: 0.5, freq: 1400, q: 2, delay: d, type: "bandpass" }); tone({ f: 190, f2: 120, t: 0.09, vol: 0.22, delay: d }); },
  coin: (d = 0) => { tone({ f: 1250, f2: 1900, t: 0.07, vol: 0.06, type: "triangle", delay: d }); noise({ t: 0.03, vol: 0.12, freq: 4000, type: "highpass", delay: d }); },
  capture: () => { SFX.wood(0); SFX.wood(0.07); tone({ f: 330, f2: 180, t: 0.18, vol: 0.12, type: "triangle", delay: 0.05 }); },
  king: () => [523, 659, 784, 1047].forEach((f, i) => tone({ f, t: 0.18, vol: 0.12, type: "triangle", delay: i * 0.06 })),
  error: () => tone({ f: 140, t: 0.16, vol: 0.12, type: "square" }),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ f, t: 0.35, vol: 0.13, type: "triangle", delay: i * 0.09 })),
  lose: () => [392, 330, 262].forEach((f, i) => tone({ f, t: 0.32, vol: 0.12, type: "sine", delay: i * 0.14 })),
  draw: () => [440, 440].forEach((f, i) => tone({ f, t: 0.2, vol: 0.1, type: "triangle", delay: i * 0.16 })),
  pen: (d = 0) => noise({ t: 0.22, vol: 0.09, freq: 3200, q: 0.9, delay: d, type: "bandpass" }),
  chalk: (d = 0) => { noise({ t: 0.09, vol: 0.14, freq: 2400, q: 1.4, delay: d, type: "bandpass" }); noise({ t: 0.05, vol: 0.08, freq: 5000, delay: d + 0.06, type: "highpass" }); },
  flip: (d = 0) => { noise({ t: 0.05, vol: 0.3, freq: 1800, q: 2, delay: d, type: "bandpass" }); tone({ f: 260, f2: 170, t: 0.07, vol: 0.12, delay: d }); },
  check: () => [660, 990].forEach((f, i) => tone({ f, t: 0.14, vol: 0.11, type: "triangle", delay: i * 0.09 })),
  tick: () => tone({ f: 1800, t: 0.03, vol: 0.05, type: "square" }),
  whoosh: () => noise({ t: 0.25, vol: 0.18, freq: 700, q: 0.7, type: "bandpass" }),
};
export function sfx(name, ...args) {
  if (!enabled) return;
  try { SFX[name]?.(...args); } catch {}
}
export const haptic = (ms = 12) => { try { navigator.vibrate?.(ms); } catch {} };

// title card shown for a moment when a game starts (tap to skip).
// Each game gets its own entrance/exit through the gx-intro--<game> class.
export function intro(root, { title, th, accent }) {
  const theme = root.className.match(/gc-game--(\w+)/)?.[1] || "base";
  const el = document.createElement("div");
  el.className = `gx-intro gx-intro--${theme}`;
  el.style.setProperty("--ac", accent);
  const letters = [...title].map((ch, i) => (ch === " " ? '<i class="is-sp"> </i>' : `<i style="--i:${i}">${ch}</i>`)).join("");
  el.innerHTML = `<div class="gx-intro__in"><b>${letters}</b><span>${th}</span></div>`;
  root.append(el);
  let gone = false;
  const done = () => {
    if (gone) return;
    gone = true;
    el.classList.add("is-out");
    setTimeout(() => el.remove(), 700);
  };
  const t = setTimeout(done, 1500);
  el.addEventListener("pointerdown", () => { clearTimeout(t); done(); });
  sfx("whoosh");
}

// end-of-game card, dressed in the material of the game it belongs to
const crown = (cls = "") => `<svg class="gxr-crown ${cls}" viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z"/><circle cx="3" cy="7.5" r="1.4"/><circle cx="12" cy="4.4" r="1.4"/><circle cx="21" cy="7.5" r="1.4"/></svg>`;
const ICONS = {
  tictactoe: (k) => k === "win"
    ? `<svg class="gxr-ink" viewBox="0 0 100 100"><path pathLength="1" d="M50 10 L61 38 L91 39 L67 57 L76 87 L50 70 L24 87 L33 57 L9 39 L39 38 Z"/></svg>`
    : k === "draw"
      ? `<svg class="gxr-ink" viewBox="0 0 100 100"><path pathLength="1" d="M22 40 C40 38, 60 42, 78 39"/><path pathLength="1" d="M22 62 C42 60, 58 64, 78 61"/></svg>`
      : `<svg class="gxr-ink is-red" viewBox="0 0 100 100"><path pathLength="1" d="M30 34 C30 22, 70 20, 70 36 C70 50, 50 50, 50 64"/><path pathLength="1" d="M50 80 L50 82"/></svg>`,
  quickmath: (k) => `<span class="gxr-chalk">${k === "win" ? "✓" : k === "draw" ? "=" : "✗"}</span>`,
  checkers: (k) => crown(k === "win" ? "" : "is-dim"),
  reversi: () => `<span class="gxr-coins"><i></i><i></i></span>`,
  wordguess: (k) => `<span class="gxr-tiles">${(k === "win" ? "WIN" : k === "draw" ? "TIE" : "OOPS").split("").map((c, i) => `<i style="--i:${i}">${c}</i>`).join("")}</span>`,
  chess: (k) => `<span class="gxr-king${k === "lose" ? " is-down" : ""}">${pieceSVG(k === "lose" ? "k" : "K")}</span>`,
};
const CONFETTI = {
  tictactoe: ["#1f3fae", "#d3343f", "#ffd84d", "#2a2f3d"],
  quickmath: ["#ffffff", "#ffe58a", "#ffb8d0", "#b8e6ff", "#c8ffb8"],
  checkers: ["#ffd56a", "#c42a33", "#1d1d1f", "#f0c27b"],
  reversi: ["#111111", "#f2f4f2", "#59e3a7", "#ffffff"],
  wordguess: ["#5fd17a", "#f08a2c", "#f6e3bd", "#ffffff"],
  chess: ["#f1d08c", "#fffbf2", "#1d1c22", "#c99a48"],
};
export function result(root, { kind, title, detail, accent, stats = [], again, back }) {
  root.querySelector(".gx-result")?.remove();
  const theme = root.className.match(/gc-game--(\w+)/)?.[1] || "base";
  const el = document.createElement("div");
  el.className = `gx-result gx-result--${theme} is-${kind}`;
  el.style.setProperty("--ac", accent);
  const icon = ICONS[theme]?.(kind) || (kind === "win" ? "🏆" : kind === "draw" ? "🤝" : "💪");
  el.innerHTML = `
    <div class="gx-result__card">
      <div class="gx-result__icon">${icon}</div>
      <h3>${title}</h3>
      ${detail ? `<p>${detail}</p>` : ""}
      ${stats.length ? `<dl>${stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>` : ""}
      <div class="gx-result__acts">
        <button class="gx-btn gx-btn--main" data-gx="again">เล่นอีกครั้ง</button>
        <button class="gx-btn" data-gx="back">เลือกเกมอื่น</button>
      </div>
    </div>`;
  el.addEventListener("click", (e) => {
    const a = e.target.closest("[data-gx]")?.dataset.gx;
    if (a === "again") { el.classList.add("is-out"); setTimeout(() => { el.remove(); again?.(); }, 260); }
    if (a === "back") back?.();
  });
  root.append(el);
  sfx(kind === "win" ? "win" : kind === "draw" ? "draw" : "lose");
  haptic(kind === "win" ? [20, 40, 20] : 30);
  if (kind === "win") confetti(root, CONFETTI[theme]);
}

export function confetti(root, colors) {
  colors ||= ["#ffd84d", "#5ca8ff", "#ff7ab6", "#59e3a7", "#ffffff"];
  const c = document.createElement("canvas");
  c.className = "gx-confetti";
  root.append(c);
  const r = root.getBoundingClientRect();
  const dpr = Math.min(2, devicePixelRatio || 1);
  c.width = r.width * dpr;
  c.height = r.height * dpr;
  const g = c.getContext("2d");
  g.scale(dpr, dpr);
  const parts = Array.from({ length: 140 }, () => ({
    x: r.width / 2 + (Math.random() - 0.5) * 80,
    y: r.height * 0.45,
    vx: (Math.random() - 0.5) * 9,
    vy: -Math.random() * 11 - 4,
    w: 5 + Math.random() * 6,
    h: 8 + Math.random() * 8,
    a: Math.random() * 6,
    va: (Math.random() - 0.5) * 0.4,
    col: colors[Math.floor(Math.random() * colors.length)],
  }));
  let t0 = performance.now();
  (function frame(t) {
    const age = (t - t0) / 1000;
    g.clearRect(0, 0, r.width, r.height);
    for (const p of parts) {
      p.vy += 0.32;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.a += p.va;
      g.save();
      g.globalAlpha = Math.max(0, 1 - age / 2.6);
      g.translate(p.x, p.y);
      g.rotate(p.a);
      g.fillStyle = p.col;
      g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.a * 2)));
      g.restore();
    }
    if (age < 2.6 && c.isConnected) requestAnimationFrame(frame);
    else c.remove();
  })(t0);
}

// load a Google font only when the game that uses it opens
export function loadFont(family) {
  const id = `gf-${family.replace(/\W/g, "")}`;
  if (document.getElementById(id)) return;
  const l = document.createElement("link");
  l.id = id;
  l.rel = "stylesheet";
  l.href = `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}&display=swap`;
  document.head.append(l);
}
