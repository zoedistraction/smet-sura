import { sfx, haptic, intro, result } from "./fx.js";
// REVERSI — flank your opponent's discs to flip them. Most discs when the board fills up wins.
const N = 8;
const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
// corners are gold, squares next to corners are risky
const W = [
  [100, -20, 10, 5, 5, 10, -20, 100],
  [-20, -50, -2, -2, -2, -2, -50, -20],
  [10, -2, 1, 1, 1, 1, -2, 10],
  [5, -2, 1, 0, 0, 1, -2, 5],
  [5, -2, 1, 0, 0, 1, -2, 5],
  [10, -2, 1, 1, 1, 1, -2, 10],
  [-20, -50, -2, -2, -2, -2, -50, -20],
  [100, -20, 10, 5, 5, 10, -20, 100],
];
const other = (p) => (p === 1 ? 2 : 1);
function flips(b, r, c, p) {
  if (b[r][c]) return [];
  const out = [];
  for (const [dr, dc] of DIRS) {
    const line = [];
    let y = r + dr, x = c + dc;
    while (y >= 0 && y < N && x >= 0 && x < N && b[y][x] === other(p)) { line.push([y, x]); y += dr; x += dc; }
    if (line.length && y >= 0 && y < N && x >= 0 && x < N && b[y][x] === p) out.push(...line);
  }
  return out;
}
function moves(b, p) {
  const m = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const f = flips(b, r, c, p); if (f.length) m.push({ r, c, f }); }
  return m;
}
function play(b, m, p) {
  const nb = b.map((row) => [...row]);
  nb[m.r][m.c] = p;
  m.f.forEach(([y, x]) => (nb[y][x] = p));
  return nb;
}
function evalBoard(b, p) {
  let s = 0;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (b[r][c]) s += (b[r][c] === p ? 1 : -1) * W[r][c];
  return s + (moves(b, p).length - moves(b, other(p)).length) * 5;
}
function search(b, p, me, depth, a, z) {
  const ms = moves(b, p);
  if (!depth || (!ms.length && !moves(b, other(p)).length)) return { s: evalBoard(b, me) };
  if (!ms.length) return { s: search(b, other(p), me, depth - 1, a, z).s };
  let best = { s: p === me ? -Infinity : Infinity, m: ms[0] };
  for (const m of ms) {
    const s = search(play(b, m, p), other(p), me, depth - 1, a, z).s;
    if (p === me ? s > best.s : s < best.s) best = { s, m };
    if (p === me) a = Math.max(a, s); else z = Math.min(z, s);
    if (z <= a) break;
  }
  return best;
}

const bump = (k) => { try { localStorage.setItem(k, String((+localStorage.getItem(k) || 0) + 1)); } catch {} };

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const FLIP_STEP = 85;

export default {
  id: "reversi",
  title: "REVERSI",
  th: "หมากพลิก",
  desc: "วางหมากให้ประกบหมากของฝ่ายตรงข้ามเพื่อพลิกเป็นสีของเรา ใครมีหมากมากกว่าชนะ",
  icon: "◐",
  color: "#59e3a7",
  mount(root, ctx = {}) {
    const st = { b: null, turn: 1, mode: "ai", over: false, last: null, busy: false, moves: 0 };
    root.innerHTML = `
      <div class="rvx">
        <div class="rvx__top">
          <div class="rvx__side" data-k="side1"><div class="rvx__stack rvx__stack--1"><i data-k="fill1"></i></div><span><b data-k="name1"></b><strong data-k="n1">2</strong></span></div>
          <div class="rvx__ctrl">
            <div class="rvx__mode" data-k="mode"><button class="is-active" data-mode="ai">คอมพิวเตอร์</button><button data-mode="pvp">2 คน</button></div>
            <button class="rvx__btn" data-act="new">เริ่มใหม่</button>
          </div>
          <div class="rvx__side rvx__side--r" data-k="side2"><span><b data-k="name2"></b><strong data-k="n2">2</strong></span><div class="rvx__stack rvx__stack--2"><i data-k="fill2"></i></div></div>
        </div>
        <div class="rvx__table"><div class="rvx__board" data-k="board"></div></div>
        <p class="rvx__msg" data-k="msg"></p>
      </div>`;
    const $ = (k) => root.querySelector(`[data-k="${k}"]`);
    const board = $("board");
    const msg = (t, cls = "") => { $("msg").textContent = t; $("msg").className = `rvx__msg ${cls}`; };
    const name = (p) => (st.mode === "ai" ? (p === 1 ? "คุณ" : "คอมพิวเตอร์") : p === 1 ? "ฝ่ายดำ" : "ฝ่ายขาว");
    const humanTurn = () => !(st.mode === "ai" && st.turn === 2);

    // the 64 cells are built once; coins flip in place with CSS 3D
    const cells = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const b = document.createElement("button");
      b.dataset.r = r;
      b.dataset.c = c;
      b.innerHTML = '<i class="rvx__coin"><s class="f1"></s><s class="f2"></s></i>';
      board.append(b);
      cells.push(b);
    }
    const at = (r, c) => cells[r * N + c];

    function paint() {
      const legal = st.over || st.busy || !humanTurn() ? [] : moves(st.b, st.turn);
      const legalSet = new Set(legal.map((m) => m.r * N + m.c));
      board.dataset.turn = st.turn;
      cells.forEach((el, i) => {
        const v = st.b[Math.floor(i / N)][i % N];
        el.dataset.v = v;
        el.classList.toggle("is-legal", legalSet.has(i));
        el.classList.toggle("is-last", !!st.last && st.last.r * N + st.last.c === i);
        el.tabIndex = legalSet.has(i) ? 0 : -1;
      });
      let a = 0, b = 0;
      st.b.flat().forEach((v) => (v === 1 ? a++ : v === 2 && b++));
      $("name1").textContent = name(1);
      $("name2").textContent = name(2);
      $("n1").textContent = a;
      $("n2").textContent = b;
      $("fill1").style.height = `${(a / (a + b || 1)) * 100}%`;
      $("fill2").style.height = `${(b / (a + b || 1)) * 100}%`;
      $("side1").classList.toggle("is-turn", !st.over && st.turn === 1);
      $("side2").classList.toggle("is-turn", !st.over && st.turn === 2);
      return { a, b };
    }

    function reset() {
      st.b = Array.from({ length: N }, () => Array(N).fill(0));
      st.b[3][3] = st.b[4][4] = 2;
      st.b[3][4] = st.b[4][3] = 1;
      st.turn = 1;
      st.over = false;
      st.last = null;
      st.busy = false;
      st.moves = 0;
      root.querySelector(".gx-result")?.remove();
      cells.forEach((el) => { el.querySelector(".rvx__coin").style.transitionDelay = "0ms"; });
      msg(`ตาของ${name(1)} · วางได้ในช่องที่มีจุดเรืองแสง`);
      paint();
    }

    async function step(m) {
      const p = st.turn;
      st.b = play(st.b, m, p);
      st.last = m;
      st.busy = true;
      st.moves++;
      // placed coin drops in, the rest flip outward like a wave
      const placed = at(m.r, m.c).querySelector(".rvx__coin");
      placed.style.transition = "none";
      let far = 0;
      m.f.forEach(([y, x]) => {
        const d = Math.max(Math.abs(y - m.r), Math.abs(x - m.c));
        far = Math.max(far, d);
        const coin = at(y, x).querySelector(".rvx__coin");
        coin.style.transitionDelay = `${120 + d * FLIP_STEP}ms`;
        coin.animate([{ translate: "0 0", scale: 1 }, { translate: "0 -6px", scale: 1.22, offset: 0.45 }, { translate: "0 0", scale: 1 }], { duration: 480, delay: 120 + d * FLIP_STEP, easing: "ease-out" });
        sfx("coin", (120 + d * FLIP_STEP) / 1000);
      });
      placed.animate([{ scale: 1.8, opacity: 0, translate: "0 -14px" }, { scale: 0.92, opacity: 1, translate: "0 0", offset: 0.7 }, { scale: 1 }], { duration: 300, easing: "cubic-bezier(.3,.7,.4,1)" });
      sfx("wood");
      haptic(10);
      paint();
      void placed.offsetWidth;
      placed.style.transition = "";
      await wait(120 + far * FLIP_STEP + 480);
      if (!root.isConnected || st.over) return;
      st.busy = false;
      st.turn = other(p);
      if (!moves(st.b, st.turn).length) {
        if (!moves(st.b, p).length) return end();
        msg(`${name(st.turn)}ไม่มีช่องให้วาง ข้ามตา`, "is-info");
        st.turn = p;
      } else msg(`ตาของ${name(st.turn)}`);
      paint();
      if (!humanTurn()) {
        st.busy = true;
        paint();
        await wait(380);
        if (st.over || !root.isConnected) return;
        const empties = st.b.flat().filter((v) => !v).length;
        const best = search(st.b, 2, 2, empties <= 10 ? 6 : 4, -Infinity, Infinity).m;
        step(best);
      }
    }

    function end() {
      st.over = true;
      const { a, b } = paint();
      if (st.mode === "ai" && a > b) bump("smet-rv-wins");
      const kind = a === b ? "draw" : st.mode !== "ai" || a > b ? "win" : "lose";
      const title = a === b ? "เสมอกัน!" : st.mode === "ai" ? (a > b ? "คุณชนะ!" : "คอมพิวเตอร์ชนะ") : `${a > b ? "ฝ่ายดำ" : "ฝ่ายขาว"}ชนะ!`;
      msg(`${title} ${Math.max(a, b)} ต่อ ${Math.min(a, b)}`, kind === "lose" ? "is-bad" : "is-good");
      setTimeout(() => {
        if (!root.isConnected || !st.over) return;
        result(root, {
          kind,
          title,
          detail: kind === "lose" ? "ลองยึดมุมกระดานให้ได้ก่อน มุมพลิกกลับไม่ได้" : kind === "draw" ? "สูสีจนนับหมากได้เท่ากันพอดี" : "ยึดพื้นที่บนกระดานได้มากกว่า",
          accent: ctx.accent || "#59e3a7",
          stats: [[name(1), a], [name(2), b]],
          again: reset,
          back: ctx.back,
        });
      }, 700);
    }

    root.addEventListener("click", (e) => {
      const cell = e.target.closest("[data-r]");
      if (cell && !st.over && !st.busy && humanTurn()) {
        const m = moves(st.b, st.turn).find((x) => x.r === +cell.dataset.r && x.c === +cell.dataset.c);
        if (m) step(m);
        else if (!st.b[+cell.dataset.r][+cell.dataset.c]) { sfx("error"); haptic(25); msg("วางช่องนี้ไม่ได้ ต้องประกบหมากของอีกฝ่ายอย่างน้อย 1 ตัว", "is-bad"); }
      }
      const md = e.target.closest("[data-mode]");
      if (md) { st.mode = md.dataset.mode; $("mode").querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b === md)); sfx("tap"); reset(); }
      if (e.target.closest('[data-act="new"]')) { sfx("tap"); reset(); }
    });
    reset();
    intro(root, { title: "REVERSI", th: "หมากพลิก", accent: ctx.accent || "#59e3a7" });
    return () => { st.over = true; };
  },
};
