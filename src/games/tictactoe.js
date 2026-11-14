import { sfx, haptic, intro, result, loadFont } from "./fx.js";
// TIC-TAC-TOE — against the computer (easy / hard) or a friend on the same device.
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const winner = (b) => {
  for (const l of LINES) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return { p: b[l[0]], line: l };
  return b.every(Boolean) ? { p: "draw" } : null;
};
function minimax(b, turn, me) {
  const w = winner(b);
  if (w) return { s: w.p === "draw" ? 0 : w.p === me ? 10 : -10 };
  let best = { s: turn === me ? -99 : 99, i: -1 };
  for (let i = 0; i < 9; i++) {
    if (b[i]) continue;
    b[i] = turn;
    const r = minimax(b, turn === "X" ? "O" : "X", me);
    b[i] = null;
    const s = r.s - Math.sign(r.s) * 0.1; // prefer quicker wins
    if (turn === me ? s > best.s : s < best.s) best = { s, i };
  }
  return best;
}

const bump = (k) => { try { localStorage.setItem(k, String((+localStorage.getItem(k) || 0) + 1)); } catch {} };

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// hand-drawn shapes: pathLength=1 lets CSS "draw" each stroke like a pen
const X_SVG = `<svg viewBox="0 0 100 100" class="tttx__mark tttx__mark--X"><path pathLength="1" d="M24 22 C40 38, 58 58, 78 79" /><path pathLength="1" d="M77 23 C60 39, 42 60, 23 78" /></svg>`;
const O_SVG = `<svg viewBox="0 0 100 100" class="tttx__mark tttx__mark--O"><path pathLength="1" d="M52 17 C73 15, 85 33, 83 52 C81 73, 63 85, 46 83 C26 81, 15 64, 18 45 C21 28, 36 17, 57 20" /></svg>`;
const GRID = `<svg class="tttx__grid" viewBox="0 0 300 300" preserveAspectRatio="none"><path pathLength="1" d="M101 10 C99 90, 103 200, 99 290" /><path pathLength="1" d="M199 12 C202 100, 197 210, 201 291" /><path pathLength="1" d="M10 100 C90 102, 200 97, 290 101" /><path pathLength="1" d="M11 199 C100 196, 210 203, 291 198" /></svg>`;
const center = (i) => [(i % 3) * 100 + 50, Math.floor(i / 3) * 100 + 50];

export default {
  id: "tictactoe",
  title: "TIC-TAC-TOE",
  th: "โอเอกซ์",
  desc: "เรียง X หรือ O ให้ครบ 3 ช่องในแนวเดียวกัน เล่นกับคอมพิวเตอร์หรือเพื่อน",
  icon: "✕○",
  color: "#2ee6ff",
  mount(root, ctx = {}) {
    loadFont("Itim");
    const st = { b: Array(9).fill(null), turn: "X", mode: "ai", level: "hard", over: false, busy: false, round: 0, score: { X: 0, O: 0, draw: 0 } };
    root.innerHTML = `
      <div class="tttx">
        <div class="tttx__paper">
          <div class="tttx__tabs">
            <div data-k="mode"><button class="is-active" data-mode="ai">เล่นกับคอม</button><button data-mode="pvp">เล่น 2 คน</button></div>
            <div data-k="level"><button data-level="easy">ง่าย</button><button class="is-active" data-level="hard">ยาก</button></div>
          </div>
          <div class="tttx__score">
            <span class="is-X"><small data-k="nameX"></small><b data-k="sX">0</b></span>
            <span><small>เสมอ</small><b data-k="sD">0</b></span>
            <span class="is-O"><small data-k="nameO"></small><b data-k="sO">0</b></span>
          </div>
          <div class="tttx__board" data-k="board">
            ${GRID}
            ${Array.from({ length: 9 }, (_, i) => `<button data-i="${i}" aria-label="ช่อง ${i + 1}"></button>`).join("")}
            <svg class="tttx__strike" viewBox="0 0 300 300"><path data-k="strike" pathLength="1" d="" /></svg>
          </div>
          <p class="tttx__msg" data-k="msg"></p>
          <button class="tttx__new" data-act="new">เกมใหม่</button>
        </div>
      </div>`;
    const $ = (k) => root.querySelector(`[data-k="${k}"]`);
    const board = $("board");
    const cells = [...board.querySelectorAll("[data-i]")];
    // ruled lines are spaced so every grid line of the board sits exactly on a ruled line
    const paper = root.querySelector(".tttx__paper");
    const align = () => {
      const rule = board.clientWidth / 9;
      if (!rule) return;
      paper.style.setProperty("--rule", `${rule}px`);
      paper.style.setProperty("--rule-off", `${board.offsetTop % rule}px`);
    };
    const ro = new ResizeObserver(align);
    ro.observe(paper);
    const msg = (t, cls = "") => { $("msg").textContent = t; $("msg").className = `tttx__msg ${cls}`; };
    const nameOf = (p) => (st.mode === "ai" ? (p === "X" ? "คุณ" : "คอมพิวเตอร์") : `ผู้เล่น ${p === "X" ? "✕" : "○"}`);

    function scoreboard() {
      $("nameX").textContent = `${nameOf("X")} ✕`;
      $("nameO").textContent = `${nameOf("O")} ○`;
      $("sX").textContent = st.score.X;
      $("sO").textContent = st.score.O;
      $("sD").textContent = st.score.draw;
      $("level").hidden = st.mode !== "ai";
    }
    function sync() {
      cells.forEach((c, i) => { c.disabled = !!st.b[i] || st.over || st.busy; });
      board.dataset.turn = st.turn;
    }

    async function reset() {
      root.querySelector(".gx-result")?.remove();
      const marks = board.querySelectorAll(".tttx__mark");
      // rub out the old game before drawing a new grid
      if (marks.length) {
        sfx("whoosh");
        board.classList.add("is-erasing");
        await wait(260);
      }
      st.b = Array(9).fill(null);
      st.turn = st.round % 2 && st.mode === "pvp" ? "O" : "X";
      st.over = false;
      st.busy = false;
      cells.forEach((c) => { c.innerHTML = ""; c.classList.remove("is-win"); });
      $("strike").setAttribute("d", "");
      $("strike").parentElement.classList.remove("is-on");
      board.classList.remove("is-erasing", "is-done");
      board.classList.remove("is-drawn");
      void board.offsetWidth;
      board.classList.add("is-drawn");
      sfx("pen");
      msg(st.mode === "ai" ? "ตาของคุณ · เลือกช่องเพื่อวาง ✕" : `ตาของ ${st.turn === "X" ? "✕" : "○"}`);
      scoreboard();
      sync();
    }

    async function move(i) {
      if (st.over || st.b[i]) return;
      const p = st.turn;
      st.b[i] = p;
      cells[i].innerHTML = p === "X" ? X_SVG : O_SVG;
      sfx("pen");
      if (p === "X") sfx("pen", 0.2);
      haptic(8);
      const w = winner(st.b);
      if (w) return finish(w);
      st.turn = p === "X" ? "O" : "X";
      if (st.mode === "ai" && st.turn === "O") {
        st.busy = true;
        sync();
        msg("คอมพิวเตอร์กำลังคิด…");
        await wait(520);
        if (st.over || !root.isConnected) return;
        const free = st.b.map((v, j) => (v ? -1 : j)).filter((j) => j >= 0);
        const j = st.level === "easy" && Math.random() < 0.55 ? free[Math.floor(Math.random() * free.length)] : minimax([...st.b], "O", "O").i;
        st.busy = false;
        await move(j);
        if (!st.over) msg("ตาของคุณ");
        return;
      }
      msg(st.mode === "ai" ? "ตาของคุณ" : `ตาของ ${st.turn === "X" ? "✕" : "○"}`);
      sync();
    }

    async function finish(w) {
      st.over = true;
      st.round++;
      st.score[w.p]++;
      sync();
      scoreboard();
      if (w.p === "X" && st.mode === "ai") bump("smet-ttt-wins");
      if (w.line) {
        // a quick pen stroke through the winning row, a little past each end
        const [x1, y1] = center(w.line[0]);
        const [x2, y2] = center(w.line[2]);
        const dx = (x2 - x1) * 0.18, dy = (y2 - y1) * 0.18;
        $("strike").setAttribute("d", `M${x1 - dx} ${y1 - dy} Q${(x1 + x2) / 2 + 6} ${(y1 + y2) / 2 - 6} ${x2 + dx} ${y2 + dy}`);
        $("strike").parentElement.classList.toggle("is-O", w.p === "O");
        $("strike").parentElement.classList.add("is-on");
        w.line.forEach((j) => cells[j].classList.add("is-win"));
        await wait(450);
        sfx("pen");
      }
      board.classList.add("is-done");
      await wait(w.line ? 900 : 500);
      if (!root.isConnected || !st.over) return;
      const draw = w.p === "draw";
      const youWin = st.mode !== "ai" || w.p === "X";
      result(root, {
        kind: draw ? "draw" : youWin ? "win" : "lose",
        title: draw ? "เสมอกัน!" : st.mode === "ai" ? (w.p === "X" ? "คุณชนะ!" : "คอมพิวเตอร์ชนะ") : `${w.p === "X" ? "✕" : "○"} ชนะ!`,
        detail: draw ? "ไม่มีใครยอมใคร" : st.mode === "ai" && w.p === "O" ? "ลองยึดช่องกลางหรือมุมก่อน จะได้เปรียบ" : st.mode === "ai" && st.level === "hard" ? "ชนะโหมดยากได้ ไม่ธรรมดาเลย" : "เรียงครบ 3 ช่องได้สวยมาก",
        accent: ctx.accent || "#2ee6ff",
        stats: [[`${nameOf("X")} ✕`, st.score.X], ["เสมอ", st.score.draw], [`${nameOf("O")} ○`, st.score.O]],
        again: reset,
        back: ctx.back,
      });
    }

    root.addEventListener("click", (e) => {
      const cell = e.target.closest("[data-i]");
      if (cell && !st.busy && !(st.mode === "ai" && st.turn === "O")) return move(+cell.dataset.i);
      const m = e.target.closest("[data-mode]");
      const l = e.target.closest("[data-level]");
      if (m) { st.mode = m.dataset.mode; st.round = 0; st.score = { X: 0, O: 0, draw: 0 }; $("mode").querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b === m)); sfx("tap"); reset(); }
      if (l) { st.level = l.dataset.level; $("level").querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b === l)); sfx("tap"); reset(); }
      if (e.target.closest('[data-act="new"]')) { sfx("tap"); reset(); }
    });
    reset();
    intro(root, { title: "TIC-TAC-TOE", th: "โอเอกซ์", accent: ctx.accent || "#2ee6ff" });
    return () => { st.over = true; ro.disconnect(); };
  },
};
