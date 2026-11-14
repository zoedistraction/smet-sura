import { sfx, haptic, intro, result } from "./fx.js";
// หมากฮอส (Thai checkers) — 8 pieces each on the dark squares of the first two rows.
// · men move one step diagonally forward and capture forward only
// · capturing is compulsory; a capture can chain into more captures
// · a man that reaches the far row becomes a ฮอส (king): it moves any distance diagonally and,
//   when capturing, must land on the square right behind the captured piece
const N = 8;
const HUMAN = 1, AI = 2; // human plays from the bottom
const fwd = (p) => (p === HUMAN ? -1 : 1);
const inside = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
const owner = (v) => (v ? (v.p) : 0);

function initial() {
  const b = Array.from({ length: N }, () => Array(N).fill(null));
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if ((r + c) % 2 === 0) continue;
    if (r <= 1) b[r][c] = { p: AI, k: false };
    if (r >= N - 2) b[r][c] = { p: HUMAN, k: false };
  }
  return b;
}
const clone = (b) => b.map((row) => row.map((v) => (v ? { ...v } : null)));

// all capture chains starting from (r, c); each is { path: [[r,c],...], caps: [[r,c],...] }
function captureChains(b, r, c, piece, taken = [], path = [[r, c]]) {
  const out = [];
  const dirs = piece.k ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : [[fwd(piece.p), -1], [fwd(piece.p), 1]];
  const isTaken = (y, x) => taken.some(([a, b2]) => a === y && b2 === x);
  for (const [dr, dc] of dirs) {
    let y = r + dr, x = c + dc;
    if (piece.k) while (inside(y, x) && !b[y][x]) { y += dr; x += dc; } // fly to the first piece
    if (!inside(y, x) || !b[y][x] || owner(b[y][x]) === piece.p || isTaken(y, x)) continue;
    const ly = y + dr, lx = x + dc; // land right behind it
    if (!inside(ly, lx) || b[ly][lx]) continue;
    const caps = [...taken, [y, x]];
    const p2 = [...path, [ly, lx]];
    // a man promoted mid-chain stops there
    const promotes = !piece.k && (ly === 0 || ly === N - 1) && ly !== (piece.p === HUMAN ? N - 1 : 0);
    const nb = clone(b);
    nb[ly][lx] = nb[r][c];
    nb[r][c] = null;
    const more = promotes ? [] : captureChains(nb, ly, lx, piece, caps, p2);
    if (more.length) out.push(...more);
    else out.push({ path: p2, caps });
  }
  return out;
}

function legalMoves(b, p) {
  const caps = [], steps = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const v = b[r][c];
    if (!v || v.p !== p) continue;
    caps.push(...captureChains(b, r, c, v));
    const dirs = v.k ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : [[fwd(p), -1], [fwd(p), 1]];
    for (const [dr, dc] of dirs) {
      let y = r + dr, x = c + dc;
      while (inside(y, x) && !b[y][x]) {
        steps.push({ path: [[r, c], [y, x]], caps: [] });
        if (!v.k) break;
        y += dr; x += dc;
      }
    }
  }
  return caps.length ? caps : steps; // capturing is compulsory
}

function apply(b, m) {
  const nb = clone(b);
  const [r0, c0] = m.path[0];
  const [r1, c1] = m.path[m.path.length - 1];
  const piece = nb[r0][c0];
  nb[r0][c0] = null;
  m.caps.forEach(([y, x]) => (nb[y][x] = null));
  if (!piece.k && r1 === (piece.p === HUMAN ? 0 : N - 1)) piece.k = true;
  nb[r1][c1] = piece;
  return nb;
}

function evaluate(b) {
  let s = 0;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const v = b[r][c];
    if (!v) continue;
    const adv = v.p === AI ? r : N - 1 - r;
    s += (v.p === AI ? 1 : -1) * (v.k ? 3.2 : 1 + adv * 0.06);
  }
  return s;
}
function search(b, p, depth, a, z) {
  const ms = legalMoves(b, p);
  if (!ms.length) return { s: p === AI ? -100 - depth : 100 + depth };
  if (!depth) return { s: evaluate(b) };
  let best = { s: p === AI ? -Infinity : Infinity, m: ms[0] };
  for (const m of ms) {
    const s = search(apply(b, m), p === AI ? HUMAN : AI, depth - 1, a, z).s + (Math.random() - 0.5) * 0.01;
    if (p === AI ? s > best.s : s < best.s) best = { s, m };
    if (p === AI) a = Math.max(a, s); else z = Math.min(z, s);
    if (z <= a) break;
  }
  return best;
}

const bump = (k) => { try { localStorage.setItem(k, String((+localStorage.getItem(k) || 0) + 1)); } catch {} };

const CROWN = `<svg class="ckx__crown" viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z" /><circle cx="3" cy="7.5" r="1.4" /><circle cx="12" cy="4.4" r="1.4" /><circle cx="21" cy="7.5" r="1.4" /></svg>`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default {
  id: "checkers",
  title: "THAI CHECKERS",
  th: "หมากฮอส",
  desc: "หมากฮอสกติกาไทย บังคับกิน หมากเดินถึงฝั่งตรงข้ามกลายเป็นฮอส",
  icon: "⛀",
  color: "#e0a458",
  mount(root, ctx = {}) {
    const st = { b: initial(), turn: HUMAN, mode: "ai", sel: null, over: false, busy: false, last: null, moves: 0 };
    root.innerHTML = `
      <div class="ckx">
        <div class="ckx__bar">
          <div class="ckx__side ckx__side--2" data-k="side2"><i class="ckx__p ckx__p--2 is-mini"></i><span><b data-k="name2"></b><small data-k="left2"></small></span><div class="ckx__tray" data-k="tray1"></div></div>
          <div class="ckx__mode" data-k="mode"><button class="is-active" data-mode="ai">คอมพิวเตอร์</button><button data-mode="pvp">2 คน</button></div>
        </div>
        <div class="ckx__frame"><div class="ckx__board" data-k="board"></div></div>
        <div class="ckx__bar">
          <div class="ckx__side ckx__side--1" data-k="side1"><i class="ckx__p ckx__p--1 is-mini"></i><span><b data-k="name1"></b><small data-k="left1"></small></span><div class="ckx__tray" data-k="tray2"></div></div>
          <button class="ckx__btn" data-act="new">เริ่มใหม่</button>
        </div>
        <p class="ckx__msg" data-k="msg"></p>
      </div>`;
    const $ = (k) => root.querySelector(`[data-k="${k}"]`);
    const board = $("board");
    const msg = (t, cls = "") => { $("msg").textContent = t; $("msg").className = `ckx__msg ${cls}`; };
    const name = (p) => (st.mode === "ai" ? (p === HUMAN ? "คุณ" : "คอมพิวเตอร์") : p === HUMAN ? "ฝ่ายแดง" : "ฝ่ายดำ");
    const humanTurn = () => !(st.mode === "ai" && st.turn === AI);
    const cellOf = (r, c) => board.querySelector(`[data-r="${r}"][data-c="${c}"]`);

    function render() {
      const ms = st.over || st.busy || !humanTurn() ? [] : legalMoves(st.b, st.turn);
      const movable = new Set(ms.map((m) => m.path[0].join()));
      const targets = st.sel ? ms.filter((m) => m.path[0].join() === st.sel.join()) : [];
      const targetSet = new Set(targets.map((m) => m.path[m.path.length - 1].join()));
      const lastSet = new Set((st.last?.path || []).map((p) => p.join()));
      let html = "";
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const dark = (r + c) % 2 === 1;
        const v = st.b[r][c];
        const key = `${r},${c}`;
        const cls = [dark ? "is-dark" : "is-light", movable.has(key) ? "is-movable" : "", st.sel && st.sel.join() === key ? "is-sel" : "", targetSet.has(key) ? "is-target" : "", lastSet.has(key) ? "is-last" : ""].join(" ");
        html += `<button data-r="${r}" data-c="${c}" class="${cls}" ${dark ? "" : 'tabindex="-1"'}>${v ? `<i class="ckx__p ckx__p--${v.p}${v.k ? " is-king" : ""}">${v.k ? CROWN : ""}</i>` : ""}</button>`;
      }
      board.innerHTML = html;
      let a = 0, b = 0;
      st.b.flat().forEach((v) => v && (v.p === HUMAN ? a++ : b++));
      $("name1").textContent = name(HUMAN);
      $("name2").textContent = name(AI);
      $("left1").textContent = `เหลือ ${a} ตัว`;
      $("left2").textContent = `เหลือ ${b} ตัว`;
      // captured pieces sit beside the capturer
      $("tray2").innerHTML = '<i class="ckx__p ckx__p--2 is-tiny"></i>'.repeat(8 - b);
      $("tray1").innerHTML = '<i class="ckx__p ckx__p--1 is-tiny"></i>'.repeat(8 - a);
      $("side1").classList.toggle("is-turn", !st.over && st.turn === HUMAN);
      $("side2").classList.toggle("is-turn", !st.over && st.turn === AI);
    }

    function reset() {
      st.b = initial();
      st.turn = HUMAN;
      st.sel = null;
      st.over = false;
      st.busy = false;
      st.last = null;
      st.moves = 0;
      root.querySelector(".gx-result")?.remove();
      msg(`ตาของ${name(HUMAN)} · แตะหมากที่มีวงแสงเพื่อเลือก`);
      render();
    }

    // slide the moved piece along its path and knock captured pieces off the board
    async function animate(m, before) {
      const [r1, c1] = m.path[m.path.length - 1];
      const piece = cellOf(r1, c1)?.querySelector(".ckx__p");
      const size = board.clientWidth / N;
      const hop = m.caps.length ? 240 : 200;
      m.caps.forEach(([y, x], i) => {
        const v = before[y][x];
        const g = document.createElement("i");
        g.className = `ckx__p ckx__p--${v.p} ckx__ghost${v.k ? " is-king" : ""}`;
        g.innerHTML = v.k ? CROWN : "";
        g.style.left = `${(x / N) * 100}%`;
        g.style.top = `${(y / N) * 100}%`;
        board.append(g);
        const dir = v.p === AI ? -1 : 1;
        g.animate(
          [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(1.25) translateY(-10px)", opacity: 1, offset: 0.35 }, { transform: `translate(${dir * size * 1.2}px, ${dir * size * 3}px) scale(0.4) rotate(${dir * 120}deg)`, opacity: 0 }],
          { duration: 520, delay: hop * (i + 0.6), easing: "cubic-bezier(.3,.6,.3,1)", fill: "both" }
        ).finished.then(() => g.remove());
        setTimeout(() => { sfx("capture"); haptic(18); }, hop * (i + 0.6));
      });
      if (!piece) return;
      const pts = m.path.map(([r, c]) => [(c - c1) * size, (r - r1) * size]);
      const frames = [];
      pts.forEach(([x, y], i) => {
        frames.push({ transform: `translate(${x}px, ${y}px) scale(${i === 0 ? 1.12 : 1.05})`, offset: i / (pts.length - 1) });
        if (i < pts.length - 1) {
          const [nx, ny] = pts[i + 1];
          frames.push({ transform: `translate(${(x + nx) / 2}px, ${(y + ny) / 2}px) scale(1.22)`, offset: (i + 0.5) / (pts.length - 1) });
        }
      });
      frames[frames.length - 1].transform = "translate(0px, 0px) scale(1)";
      piece.style.zIndex = 5;
      await piece.animate(frames, { duration: hop * (pts.length - 1), easing: "ease-in-out" }).finished.catch(() => {});
      piece.style.zIndex = "";
      sfx("wood");
      haptic(10);
    }

    async function step(m) {
      const before = st.b;
      const wasKing = before[m.path[0][0]][m.path[0][1]].k;
      st.b = apply(st.b, m);
      st.last = m;
      st.sel = null;
      st.busy = true;
      st.moves++;
      render();
      await animate(m, before);
      if (!root.isConnected) return;
      const [r1, c1] = m.path[m.path.length - 1];
      if (!wasKing && st.b[r1][c1].k) {
        sfx("king");
        cellOf(r1, c1)?.querySelector(".ckx__p")?.classList.add("is-crowned");
        msg("ได้ฮอส! เดินได้หลายช่องและกินได้ทุกทิศทาง", "is-good");
        await wait(500);
      }
      st.busy = false;
      const next = st.turn === HUMAN ? AI : HUMAN;
      if (!legalMoves(st.b, next).length) return finish(st.turn);
      st.turn = next;
      const mustCap = legalMoves(st.b, next)[0].caps.length > 0;
      msg(`ตาของ${name(next)}${mustCap ? " · มีหมากที่ต้องกิน (บังคับกิน)" : ""}`, mustCap ? "is-warn" : "");
      render();
      if (!humanTurn()) {
        st.busy = true;
        render();
        await wait(420);
        if (st.over || !root.isConnected) return;
        const best = search(st.b, AI, 5, -Infinity, Infinity).m;
        step(best);
      }
    }

    function finish(winner) {
      st.over = true;
      render();
      if (st.mode === "ai" && winner === HUMAN) bump("smet-ck-wins");
      let a = 0, b = 0;
      st.b.flat().forEach((v) => v && (v.p === HUMAN ? a++ : b++));
      const youWin = st.mode !== "ai" || winner === HUMAN;
      result(root, {
        kind: youWin ? "win" : "lose",
        title: st.mode === "ai" ? (winner === HUMAN ? "คุณชนะ!" : "คอมพิวเตอร์ชนะ") : `${name(winner)}ชนะ!`,
        detail: winner === HUMAN || st.mode !== "ai" ? "เดินได้เฉียบขาดมาก" : "ลองวางแผนให้หมากเดินเป็นกลุ่ม จะโดนกินยากขึ้น",
        accent: ctx.accent,
        stats: [["จำนวนตา", st.moves], ["หมากที่เหลือ", `${Math.max(a, b)} ตัว`]],
        again: reset,
        back: ctx.back,
      });
    }

    root.addEventListener("click", (e) => {
      const cell = e.target.closest("[data-r]");
      if (cell && !st.over && !st.busy && humanTurn()) {
        const pos = [+cell.dataset.r, +cell.dataset.c];
        const ms = legalMoves(st.b, st.turn);
        if (st.sel) {
          const chosen = ms
            .filter((m) => m.path[0].join() === st.sel.join() && m.path[m.path.length - 1].join() === pos.join())
            .sort((a, b) => b.caps.length - a.caps.length)[0];
          if (chosen) return step(chosen);
        }
        if (ms.some((m) => m.path[0].join() === pos.join())) { st.sel = pos; sfx("select"); }
        else if (st.b[pos[0]][pos[1]]?.p === st.turn) {
          sfx("error");
          haptic(30);
          msg(ms[0]?.caps.length ? "ต้องกินหมากก่อน (บังคับกิน) เลือกหมากที่มีวงแสง" : "หมากตัวนี้ยังเดินไม่ได้", "is-bad");
          cell.querySelector(".ckx__p")?.animate([{ transform: "translateX(0)" }, { transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "translateX(0)" }], { duration: 260 });
          return;
        } else st.sel = null;
        render();
      }
      const md = e.target.closest("[data-mode]");
      if (md) { st.mode = md.dataset.mode; $("mode").querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b === md)); sfx("tap"); reset(); }
      if (e.target.closest('[data-act="new"]')) { sfx("tap"); reset(); }
    });
    reset();
    intro(root, { title: "THAI CHECKERS", th: "หมากฮอส", accent: ctx.accent || "#e0a458" });
    return () => { st.over = true; };
  },
};
