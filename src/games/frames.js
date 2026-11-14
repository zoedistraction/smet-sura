// Per-game frame dressing: small motifs along the edges, a plate on the top edge and a piece in each bottom corner.
import { pieceSVG } from "./chess-pieces.js";

const T = 14; // motifs are drawn in a 14-unit band and scaled to the real frame width
const svg = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`)}")`;
// lay items evenly along one tile; vertical strips get the same motifs stacked downwards
function strip(step, items, vertical) {
  const len = step * items.length;
  const body = items.map((fn, i) => { const c = (i + 0.5) * step; return vertical ? fn(T / 2, c) : fn(c, T / 2); }).join("");
  return vertical ? svg(T, len, body) : svg(len, T, body);
}

// ---- motifs ----
const etched = (t) => (x, y) => `<text x='${x + 0.5}' y='${y + 4.6}' font-family='Arial,Helvetica,sans-serif' font-weight='700' font-size='11' text-anchor='middle' fill='rgba(255,255,255,0.55)'>${t}</text><text x='${x}' y='${y + 4}' font-family='Arial,Helvetica,sans-serif' font-weight='700' font-size='11' text-anchor='middle' fill='rgba(38,43,50,0.62)'>${t}</text>`;
const penX = (x, y) => `<path d='M${x - 3.6} ${y - 3.4}L${x + 3.8} ${y + 3.6}M${x + 3.6} ${y - 3.8}L${x - 3.4} ${y + 3.4}' stroke='#b3c4ff' stroke-width='1.8' stroke-linecap='round' fill='none'/>`;
const penO = (x, y) => `<circle cx='${x}' cy='${y}' r='3.8' stroke='#ff9da3' stroke-width='1.7' fill='none'/>`;
const coin = (dark) => (x, y) => `<circle cx='${x}' cy='${y + 0.7}' r='4.6' fill='${dark ? "#000" : "#8f8a7d"}'/><circle cx='${x}' cy='${y}' r='4.6' fill='${dark ? "#26262b" : "#f4f1e8"}'/><circle cx='${x - 1.4}' cy='${y - 1.5}' r='1.4' fill='rgba(255,255,255,${dark ? 0.25 : 0.8})'/>`;
const TILE = { g: ["#4fc26c", "#1d6b34", "#fff"], o: ["#f6953a", "#a34a0c", "#fff"], m: ["#f3ddb0", "#a27342", "#4a2c12"] };
const tile = (ch, k) => (x, y) => { const [bg, edge, fg] = TILE[k]; return `<rect x='${x - 5}' y='${y - 4.4}' width='10' height='10' rx='2' fill='${edge}'/><rect x='${x - 5}' y='${y - 5.4}' width='10' height='10' rx='2' fill='${bg}'/><text x='${x}' y='${y + 2.2}' font-family='Arial,Helvetica,sans-serif' font-weight='800' font-size='7' text-anchor='middle' fill='${fg}'>${ch}</text>`; };
const sq = (dark, piece) => (x, y) => `<rect x='${x - 7}' y='${y - 7}' width='14' height='14' fill='${dark ? "#85552f" : "#e8c995"}'/>${piece ? `<circle cx='${x}' cy='${y + 0.6}' r='4.8' fill='${piece === "r" ? "#7c1218" : "#000"}'/><circle cx='${x}' cy='${y}' r='4.6' fill='${piece === "r" ? "#c42a33" : "#2a2b31"}'/><circle cx='${x}' cy='${y}' r='2.8' fill='none' stroke='rgba(255,255,255,0.22)' stroke-width='0.8'/>` : ""}`;
const pawn = (white) => (x, y) => `<g fill='${white ? "#f7efe0" : "#1d1c22"}' stroke='${white ? "#8a6a3a" : "#d9b26a"}' stroke-width='0.8' stroke-linejoin='round'><path d='M${x - 2.4} ${y - 0.6}Q${x} ${y + 0.8} ${x + 2.4} ${y - 0.6}L${x + 3.2} ${y + 4.4}H${x - 3.2}Z'/><circle cx='${x}' cy='${y - 2.8}' r='2.3'/></g>`;

const CROWN = `<svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z"/></svg>`;
const DRESS = {
  quickmath: {
    step: 10, items: [..."7+3×2=13÷4−1"].map(etched),
    plate: `<span>+ − × ÷</span>`,
    cl: `<b>+</b>`, cr: `<b>=</b>`,
  },
  tictactoe: {
    step: 16, items: [penX, penO, penO, penX, penO, penX],
    plate: `<b>✕</b><i>○</i><b>✕</b>`,
    cl: `<b>✕</b>`, cr: `<i>○</i>`,
  },
  reversi: {
    step: 22, items: [coin(true), coin(false)],
    plate: `<i class="is-b"></i><i class="is-w"></i>`,
    cl: `<i class="is-w"></i><i class="is-b"></i><i class="is-w"></i>`, cr: `<i class="is-b"></i><i class="is-w"></i><i class="is-b"></i>`,
  },
  wordguess: {
    step: 13, items: ["W:g", "O:o", "R:m", "D:g", "G:m", "U:o", "E:g", "S:m", "S:o"].map((s) => tile(...s.split(":"))),
    plate: `<b class="is-g">W</b><b class="is-o">O</b><b>R</b><b class="is-g">D</b>`,
    cl: `<b class="is-g">A</b>`, cr: `<b class="is-o">?</b>`,
  },
  checkers: {
    step: 14, items: [sq(true, "r"), sq(false), sq(true), sq(false), sq(true, "b"), sq(false), sq(true), sq(false)],
    plate: `<i class="is-r">${CROWN}</i>`,
    cl: `<i class="is-r"></i>`, cr: `<i class="is-b">${CROWN}</i>`,
  },
  chess: {
    step: 16, items: [pawn(true), pawn(false)],
    plate: `${pieceSVG("K")}${pieceSVG("k")}`,
    cl: pieceSVG("R"), cr: pieceSVG("r"),
  },
};

export function dressFrame(el, id) {
  const d = DRESS[id];
  el.dataset.game = id;
  if (!d) { el.innerHTML = ""; return; }
  el.innerHTML = `<div class="gfr__plate">${d.plate}</div><div class="gfr__c gfr__c--l">${d.cl}</div><div class="gfr__c gfr__c--r">${d.cr}</div>`;
  el.style.setProperty("--ph", strip(d.step, d.items, false));
  el.style.setProperty("--pv", strip(d.step, d.items, true));
}
