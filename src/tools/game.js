// GAME CENTER — a small arcade in the game modal. Each game is a module with mount(root) → cleanup.

import { PREVIEWS } from "../games/previews.js";
import { sound, sfx, loadFont } from "../games/fx.js";
import { pieceSVG, ensureDefs } from "../games/chess-pieces.js";
import { dressFrame } from "../games/frames.js";

// each game's code is fetched only when it is opened (or hovered), so the site itself stays light
const lazy = (fn) => { let p; return () => (p ||= fn().then((m) => m.default)); };
const GAMES = [
  { id: "quickmath", title: "QUICK MATH", th: "คิดเลขเร็ว", color: "#5ca8ff", load: lazy(() => import("../games/quickmath.js")) },
  { id: "wordguess", title: "WORD GUESS", th: "ทายคำศัพท์", color: "#8a7dff", load: lazy(() => import("../games/wordguess.js")) },
  { id: "tictactoe", title: "TIC-TAC-TOE", th: "โอเอกซ์", color: "#2ee6ff", load: lazy(() => import("../games/tictactoe.js")) },
  { id: "reversi", title: "REVERSI", th: "หมากพลิก", color: "#59e3a7", load: lazy(() => import("../games/reversi.js")) },
  { id: "checkers", title: "THAI CHECKERS", th: "หมากฮอส", color: "#e0a458", load: lazy(() => import("../games/checkers.js")) },
  { id: "chess", title: "CHESS", th: "หมากรุกสากล", color: "#d9b26a", load: lazy(() => import("../games/chess.js")) },
];
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const num = (k) => +read(k) || 0;
const fmt = (n) => n.toLocaleString("th-TH");
// card details + a personal stat pulled from what each game already saves
const META = {
  quickmath: { short: "ใช้ + − × ÷ กับเลข 4 ตัวให้ได้เป้าหมาย", players: "1 คน", time: "~1 นาที/ข้อ", stat: () => (num("smet-qm-best") ? `ทำได้ต่อเนื่องสูงสุด ${num("smet-qm-best")} ข้อ` : "") },
  wordguess: {
    short: "ทายคำภาษาอังกฤษ 5 ตัวอักษรใน 6 ครั้ง",
    players: "1 คน",
    time: "~3 นาที",
    stat: () => { try { const s = JSON.parse(read("smet-wl") || "{}"); return s.played ? `ทายถูก ${s.won}/${s.played} คำ` : ""; } catch { return ""; } },
  },
  tictactoe: { short: "เรียงให้ครบ 3 ช่องก่อนอีกฝ่าย", players: "1–2 คน", time: "~1 นาที", stat: () => (num("smet-ttt-wins") ? `ชนะคอมพิวเตอร์ ${num("smet-ttt-wins")} ครั้ง` : "") },
  reversi: { short: "ประกบหมากเพื่อพลิกเป็นสีของเรา", players: "1–2 คน", time: "~10 นาที", stat: () => (num("smet-rv-wins") ? `ชนะคอมพิวเตอร์ ${num("smet-rv-wins")} ครั้ง` : "") },
  checkers: { short: "กติกาไทย บังคับกิน ถึงฝั่งเป็นฮอส", players: "1–2 คน", time: "~10 นาที", stat: () => (num("smet-ck-wins") ? `ชนะคอมพิวเตอร์ ${num("smet-ck-wins")} ครั้ง` : "") },
  chess: { short: "หมากรุกสากลกติกาครบ เล่นกับคอม 3 ระดับ", players: "1–2 คน", time: "~15 นาที", stat: () => (num("smet-chess-wins") ? `ชนะคอมพิวเตอร์ ${num("smet-chess-wins")} ครั้ง` : "") },
};
const HUB_TITLE = "GAME CENTER";
const HUB_SUB = "เลือกเกมที่อยากเล่น เพื่อพักสมองระหว่างใช้งาน";

export function initGame() {
  const modal = document.getElementById("game-modal");
  const title = document.getElementById("game-title");
  const sub = document.getElementById("game-sub");
  const back = document.getElementById("game-back");
  const box = modal.querySelector(".modal__box");
  const soundBtn = document.getElementById("game-sound");
  const syncSound = () => soundBtn.classList.toggle("is-on", sound.on);
  soundBtn.addEventListener("click", () => { sound.set(!sound.on); syncSound(); sfx("select"); });
  syncSound();
  const hub = document.getElementById("gc-hub");
  const view = document.getElementById("gc-view");
  const progWrap = document.getElementById("game-progress");
  const progBar = document.getElementById("game-bar");
  const progPct = document.getElementById("game-pct");
  const doneBtn = document.getElementById("game-done");
  let onDone = null;
  let current = null; // { game, cleanup }

  // floating pieces from every game drift behind the hub
  const FLOAT = ["✕", "○", "⛀", "⛂", "A", "W", "7", "÷", "×", "●", "◐", "24", "+", "G", "♛", "○"];

  // patchwork frame around the hub: every game lends a strip of its own material
  const CROWN = '<svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z"/></svg>';
  const frame = document.createElement("div");
  frame.className = "gcf";
  frame.setAttribute("aria-hidden", "true");
  frame.innerHTML = `
    <div class="gcf__seg gcf__chalk" data-for="quickmath"><span>7 + 3 = 10 · 12 ÷ 4 · 6 × 8 − 5 · 9 + 9 · 15 − 7 · 3 × 3 = 9 · 81 ÷ 9 · 4 + 4</span></div>
    <div class="gcf__seg gcf__paper" data-for="tictactoe"><span><b>✕</b><i>○</i><b>✕</b><b>✕</b><i>○</i><i>○</i><b>✕</b><i>○</i><b>✕</b><i>○</i><b>✕</b><i>○</i></span></div>
    <div class="gcf__seg gcf__felt" data-for="reversi"></div>
    <div class="gcf__seg gcf__board" data-for="checkers"></div>
    <div class="gcf__seg gcf__wood" data-for="chess"></div>
    <div class="gcf__seg gcf__velvet" data-for="wordguess"><span>${[..."SMETSURAWORDPLAY"].map((c) => `<b>${c}</b>`).join("")}</span></div>
    <div class="gcf__glow"></div>
    <div class="gcf__orn gcf__knight" data-for="chess">${pieceSVG("N")}</div>
    <div class="gcf__orn gcf__pen" data-for="tictactoe"><svg viewBox="0 0 40 40"><path d="M10 9c6 7 13 15 21 22M30 8c-5 8-12 16-20 23"/></svg></div>
    <div class="gcf__orn gcf__coins" data-for="reversi"><i></i><i></i><i></i></div>
    <div class="gcf__orn gcf__king" data-for="checkers"><i>${CROWN}</i></div>`;
  box.append(frame);
  ensureDefs();
  const gfr = document.createElement("div");
  gfr.className = "gfr";
  gfr.setAttribute("aria-hidden", "true");
  box.append(gfr);
  const hoverOn = (e) => { const id = e.target.closest?.(".gc-card")?.dataset.game; if (id) frame.dataset.hover = id; };
  hub.addEventListener("pointerover", hoverOn);
  hub.addEventListener("focusin", hoverOn);
  hub.addEventListener("pointerout", (e) => { if (!e.relatedTarget?.closest?.(".gc-card")) delete frame.dataset.hover; });
  hub.addEventListener("focusout", () => delete frame.dataset.hover);

  function renderHub() {
    loadFont("Itim");
    const last = read("smet-gc-last");
    const played = GAMES.filter((g) => META[g.id].stat()).length;
    hub.innerHTML = `
      <div class="gch__float" aria-hidden="true">${FLOAT.map((t, i) => `<span style="--x:${(i * 37) % 100}%;--d:${14 + (i % 5) * 3}s;--dl:${-i * 2.3}s;--s:${0.8 + (i % 4) * 0.25};--r:${(i % 2 ? 1 : -1) * (20 + i * 9)}deg">${t}</span>`).join("")}</div>
      <header class="gch__hero">
        <p class="gch__kicker"><i></i>${GAMES.length} เกม · เล่นแล้ว ${played} เกม</p>
        <h2 class="gch__title">${[..."GAME CENTER"].map((c, i) => (c === " " ? "<i class=\"is-sp\"> </i>" : `<i style="--i:${i}">${c}</i>`)).join("")}</h2>
      </header>
      <div class="gch__grid">${GAMES.map((g, i) => {
        const m = META[g.id];
        const stat = m.stat();
        return `<button class="gc-card" data-game="${g.id}" style="--gc:${g.color};--n:${i}">
          <span class="gc-card__pv" data-theme="${g.id}">${PREVIEWS[g.id]()}${last === g.id ? `<span class="gc-card__last">เล่นล่าสุด</span>` : ""}<span class="gc-card__play"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" /></svg></span></span>
          <span class="gc-card__body">
            <span class="gc-card__name"><strong>${g.title}</strong><span>${g.th}</span></span>
            <small class="gc-card__desc">${m.short}</small>
            <span class="gc-card__tags"><em>${m.players}</em><em>${m.time}</em></span>
            <span class="gc-card__stat${stat ? "" : " is-empty"}">${stat || "ยังไม่เคยเล่น"}</span>
          </span>
        </button>`;
      }).join("")}</div>`;
  }

  // short "launch" pop on the chosen card before the game takes over
  async function launch(el, entry) {
    el.classList.add("is-launch");
    sfx("select");
    const [game] = await Promise.all([entry.load().catch(() => null), new Promise((r) => setTimeout(r, 260))]);
    if (hub.hidden || modal.hidden) return;
    if (!game) { el.classList.remove("is-launch"); return; }
    play(game);
  }

  // start downloading a game as soon as the pointer or focus reaches its card
  const prefetch = (e) => { const id = e.target.closest?.("[data-game]")?.dataset.game; if (id) GAMES.find((g) => g.id === id)?.load().catch(() => {}); };
  hub.addEventListener("pointerover", prefetch);
  hub.addEventListener("focusin", prefetch);
  hub.addEventListener("click", (e) => {
    const b = e.target.closest("[data-game]");
    if (b) launch(b, GAMES.find((g) => g.id === b.dataset.game));
  });

  function play(game) {
    stop();
    try { localStorage.setItem("smet-gc-last", game.id); } catch {}
    hub.hidden = true;
    view.hidden = false;
    back.hidden = false;
    title.textContent = game.title;
    sub.textContent = game.desc;
    view.replaceChildren();
    const root = document.createElement("div");
    root.className = `gc-game gc-game--${game.id}`;
    view.append(root);
    box.classList.remove("is-hub");
    box.classList.add("is-game");
    box.dataset.game = game.id;
    dressFrame(gfr, game.id);
    sfx("select");
    current = { game, cleanup: game.mount(root, { back: showHub, accent: game.color }) };
  }
  function stop() {
    if (!current) return;
    try { current.cleanup?.(); } catch (err) { console.error(err); }
    current = null;
    view.replaceChildren();
  }
  function showHub() {
    stop();
    renderHub();
    view.hidden = true;
    box.classList.remove("is-game");
    box.classList.add("is-hub");
    delete box.dataset.game;
    hub.hidden = false;
    back.hidden = true;
    title.textContent = HUB_TITLE;
    sub.textContent = HUB_SUB;
  }
  back.addEventListener("click", showHub);

  window.addEventListener("keydown", (e) => {
    if (modal.hidden || e.key !== "Escape") return;
    if (current) showHub();
    else close();
  });
  modal.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", close));
  doneBtn.addEventListener("click", () => {
    close();
    onDone?.();
  });

  function open({ progress = false } = {}) {
    modal.hidden = false;
    progWrap.hidden = !progress;
    doneBtn.hidden = true;
    showHub();
    window.dispatchEvent(new CustomEvent("modal", { detail: true }));
  }
  function close() {
    stop();
    box.classList.remove("is-hub", "is-game");
    modal.hidden = true;
    window.dispatchEvent(new CustomEvent("modal", { detail: false }));
  }

  return {
    open,
    close,
    isOpen: () => !modal.hidden,
    setProgress(p) {
      const v = Math.round(p * 100);
      progBar.style.width = `${v}%`;
      progPct.textContent = `${v}%`;
    },
    markDone(cb) {
      onDone = cb;
      progBar.style.width = "100%";
      progPct.textContent = "100%";
      doneBtn.hidden = false;
    },
    detachProgress() { progWrap.hidden = true; },
  };
}
