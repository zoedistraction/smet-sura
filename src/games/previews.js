import { pieceSVG, ensureDefs } from "./chess-pieces.js";
// Small looping animations shown on the Game Center cards — each one hints at how its game plays.
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");

export const PREVIEWS = {
  quickmath: () => `
    <div class="pv pv-qm">
      ${["6", "4", "2", "1"].map((n, i) => `<b style="--i:${i}">${n}</b>`).join("")}
      <span class="pv-qm__eq">= <em>24</em></span>
    </div>`,

  wordguess: () => {
    const word = "SMILE";
    const look = ["hit", "absent", "near", "hit", "hit"];
    return `<div class="pv pv-wg">${[...word].map((ch, i) => `<b class="is-${look[i]}" style="--i:${i}">${ch}</b>`).join("")}</div>`;
  },

  tictactoe: () => {
    // X wins on the diagonal; marks appear in play order
    const marks = { 0: ["X", 0], 1: ["O", 1], 4: ["X", 2], 2: ["O", 3], 8: ["X", 4] };
    return `<div class="pv pv-ttt">${range(9, (i) => {
      const m = marks[i];
      return `<span>${m ? `<i class="is-${m[0]}" style="--i:${m[1]}">${m[0] === "X" ? "✕" : "○"}</i>` : ""}</span>`;
    })}<em class="pv-ttt__line"></em></div>`;
  },

  reversi: () => `<div class="pv pv-rv">${range(16, (i) => `<i style="--i:${(i % 4) + Math.floor(i / 4)}" class="${(i + Math.floor(i / 4)) % 2 ? "is-w" : "is-b"}"></i>`)}</div>`,

  checkers: () => `
    <div class="pv pv-ck">
      ${range(16, (i) => `<span class="${(Math.floor(i / 4) + i) % 2 ? "is-d" : ""}"></span>`)}
      <i class="pv-ck__foe"></i>
      <i class="pv-ck__me"></i>
    </div>`,

  chess: () => {
    ensureDefs();
    const set = { 0: "r", 3: "k", 5: "p", 6: "p", 9: "B", 14: "P", 15: "K" };
    return `<div class="pv pv-chx">${range(16, (i) => `<span class="${(Math.floor(i / 4) + i) % 2 ? "is-d" : ""}">${set[i] ? pieceSVG(set[i]) : ""}</span>`)}<i class="pv-chx__n">${pieceSVG("N")}</i></div>`;
  },
};
