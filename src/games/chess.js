// CHESS — full international rules against the computer (three levels) or a friend on the same device.
import { START, parseFEN, toFEN, posKey, legalMoves, makeMove, status, san, isWhite, sqName } from "./chess-engine.js";
import { sfx, haptic, intro, result, loadFont } from "./fx.js";
import { pieceSVG, ensureDefs } from "./chess-pieces.js";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const bump = (k) => { try { localStorage.setItem(k, String((+localStorage.getItem(k) || 0) + 1)); } catch {} };

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const REASON = {
  mate: "รุกจน",
  stalemate: "อับ · ไม่มีตาเดินแต่คิงไม่ถูกรุก",
  material: "หมากเหลือไม่พอที่จะรุกจน",
  fifty: "เดินครบ 50 ตาโดยไม่มีการกินหรือเดินเบี้ย",
  repetition: "ตำแหน่งเดิมซ้ำ 3 ครั้ง",
};

export default {
  id: "chess",
  title: "CHESS",
  th: "หมากรุกสากล",
  desc: "หมากรุกสากลกติกาครบ เล่นกับคอมพิวเตอร์ 3 ระดับหรือกับเพื่อน",
  icon: "♞",
  color: "#d9b26a",
  mount(root, ctx = {}) {
    loadFont("Playfair Display:wght@700;900");
    ensureDefs();
    const st = { s: parseFEN(START), stack: [], keys: [], mode: "ai", level: "medium", human: "w", sel: null, over: false, busy: false, reqId: 0, last: null };
    let worker = null;

    root.innerHTML = `
      <div class="chx">
        <div class="chx__layout">
          <div class="chx__main">
            <div class="chx__player" data-k="top"></div>
            <div class="chx__frame" data-k="frame">
              <div class="chx__board" data-k="board"></div>
              <div class="chx__files" data-k="files"></div><div class="chx__ranks" data-k="ranks"></div>
            </div>
            <div class="chx__player" data-k="bottom"></div>
          </div>
          <aside class="chx__side">
            <div class="chx__opts">
              <div class="chx__seg" data-k="mode"><button data-mode="ai" class="is-on">คอมพิวเตอร์</button><button data-mode="pvp">2 คน</button></div>
              <div class="chx__seg" data-k="level"><button data-level="easy">ง่าย</button><button data-level="medium" class="is-on">กลาง</button><button data-level="hard">ยาก</button></div>
              <div class="chx__seg" data-k="color"><button data-color="w" class="is-on">เล่นฝ่ายขาว</button><button data-color="b">ฝ่ายดำ</button></div>
            </div>
            <p class="chx__msg" data-k="msg"></p>
            <ol class="chx__moves" data-k="moves"></ol>
            <div class="chx__acts"><button data-act="undo">ย้อนตา</button><button data-act="new" class="is-main">เกมใหม่</button></div>
          </aside>
        </div>
      </div>`;
    const $ = (k) => root.querySelector(`[data-k="${k}"]`);
    const board = $("board");
    const msg = (t, cls = "") => { $("msg").textContent = t; $("msg").className = `chx__msg ${cls}`; };
    const flipped = () => st.human === "b" && st.mode === "ai";
    const humanTurn = () => st.mode === "pvp" || st.s.turn === st.human;
    const nameOf = (c) => (st.mode === "ai" ? (c === st.human ? "คุณ" : "คอมพิวเตอร์") : c === "w" ? "ฝ่ายขาว" : "ฝ่ายดำ");
    // board square index → visual position (0..7 row/col on screen)
    const view = (i) => { const r = i >> 3, c = i & 7; return flipped() ? [7 - r, 7 - c] : [r, c]; };
    const place = (el, i) => { const [r, c] = view(i); el.style.left = `${c * 12.5}%`; el.style.top = `${r * 12.5}%`; };

    // squares are built once; pieces are absolutely positioned on top so they can glide
    const squares = [];
    for (let i = 0; i < 64; i++) {
      const sq = document.createElement("button");
      sq.className = "chx__sq";
      sq.dataset.sq = i;
      board.append(sq);
      squares.push(sq);
    }
    const layer = document.createElement("div");
    layer.className = "chx__layer";
    board.append(layer);

    function coords() {
      const files = flipped() ? "hgfedcba" : "abcdefgh";
      const ranks = flipped() ? "12345678" : "87654321";
      $("files").innerHTML = [...files].map((f) => `<span>${f}</span>`).join("");
      $("ranks").innerHTML = [...ranks].map((r) => `<span>${r}</span>`).join("");
      squares.forEach((sq, i) => { place(sq, i); sq.classList.toggle("is-dark", ((i >> 3) + (i & 7)) % 2 === 1); });
    }

    function capturedBy(color) {
      // pieces of the other colour missing from the board
      const full = { p: 8, n: 2, b: 2, r: 2, q: 1 };
      const left = {};
      st.s.b.forEach((p) => { if (p && (color === "w" ? !isWhite(p) : isWhite(p))) left[p.toLowerCase()] = (left[p.toLowerCase()] || 0) + 1; });
      const out = [];
      for (const t of "qrbnp") for (let k = 0; k < Math.max(0, full[t] - (left[t] || 0)); k++) out.push(color === "w" ? t : t.toUpperCase());
      return out;
    }
    function material(color) {
      return st.s.b.reduce((a, p) => a + (p ? (isWhite(p) === (color === "w") ? 1 : -1) * VAL[p.toLowerCase()] : 0), 0);
    }

    function players() {
      const topColor = flipped() ? "w" : "b";
      const bottomColor = topColor === "w" ? "b" : "w";
      for (const [k, c] of [["top", topColor], ["bottom", bottomColor]]) {
        const caps = capturedBy(c);
        const diff = material(c);
        const thinking = st.busy && st.mode === "ai" && c !== st.human && !st.over;
        $(k).className = `chx__player${!st.over && st.s.turn === c ? " is-turn" : ""}`;
        $(k).innerHTML = `<span class="chx__avatar">${pieceSVG(c === "w" ? "K" : "k")}</span>
          <span class="chx__who"><b>${nameOf(c)}</b><small>${thinking ? '<em class="chx__think">กำลังคิด<i>.</i><i>.</i><i>.</i></em>' : c === "w" ? "ขาว" : "ดำ"}</small></span>
          <span class="chx__caps">${caps.map((p) => `<i>${pieceSVG(p)}</i>`).join("")}${diff > 0 ? `<b>+${diff}</b>` : ""}</span>`;
      }
    }

    function render() {
      const legal = st.over || st.busy || !humanTurn() ? [] : legalMoves(st.s);
      const targets = st.sel !== null ? legal.filter((m) => m.from === st.sel) : [];
      const checkSq = status(st.s).check ? st.s.b.indexOf(st.s.turn === "w" ? "K" : "k") : -1;
      squares.forEach((sq, i) => {
        const t = targets.find((m) => m.to === i);
        sq.classList.toggle("is-sel", st.sel === i);
        sq.classList.toggle("is-last", !!st.last && (st.last.from === i || st.last.to === i));
        sq.classList.toggle("is-move", !!t && !t.cap);
        sq.classList.toggle("is-cap", !!t && !!t.cap);
        sq.classList.toggle("is-check", i === checkSq);
        sq.classList.toggle("is-mine", legal.some((m) => m.from === i));
      });
      layer.innerHTML = "";
      st.s.b.forEach((p, i) => {
        if (!p) return;
        const el = document.createElement("div");
        el.className = "chx__piece";
        el.dataset.sq = i;
        el.innerHTML = pieceSVG(p);
        place(el, i);
        layer.append(el);
      });
      players();
      $("moves").innerHTML = st.stack.reduce((html, h, n) => (n % 2 === 0 ? html + `<li><span>${h.san}</span>` : html + `<span>${h.san}</span></li>`), "");
      $("moves").scrollTop = $("moves").scrollHeight;
      $("level").hidden = st.mode !== "ai";
      $("color").hidden = st.mode !== "ai";
      root.querySelector('[data-act="undo"]').disabled = !st.stack.length || st.busy;
    }
    const pieceAt = (i) => layer.querySelector(`.chx__piece[data-sq="${i}"]`);

    // glide the moved piece (and the rook when castling); captured piece tips over and fades
    async function animate(m, before) {
      const size = board.clientWidth / 8;
      const slide = (el, from, to, dur) => {
        if (!el) return null;
        const [r0, c0] = view(from), [r1, c1] = view(to);
        el.style.zIndex = 5;
        return el.animate([{ transform: `translate(${(c0 - c1) * size}px, ${(r0 - r1) * size}px) scale(1.08)` }, { transform: "translate(0,0) scale(1)" }], { duration: dur, easing: "cubic-bezier(.3,.7,.3,1)" }).finished.catch(() => {}).then(() => (el.style.zIndex = ""));
      };
      if (m.cap) {
        const capSq = m.flag === "ep" ? m.to + (before.turn === "w" ? 8 : -8) : m.to;
        const g = document.createElement("div");
        g.className = "chx__piece chx__ghost";
        g.innerHTML = pieceSVG(before.b[capSq]);
        place(g, capSq);
        layer.prepend(g);
        g.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(10px) rotate(25deg) scale(0.6)" }], { duration: 380, delay: 150, easing: "ease-in", fill: "both" }).finished.then(() => g.remove());
      }
      const dist = Math.hypot((m.to >> 3) - (m.from >> 3), (m.to & 7) - (m.from & 7));
      const dur = Math.min(360, 160 + dist * 30);
      const jobs = [slide(pieceAt(m.to), m.from, m.to, dur)];
      if (m.flag === "castle") {
        const [rf, rt] = m.to > m.from ? [m.from + 3, m.from + 1] : [m.from - 4, m.from - 1];
        jobs.push(slide(pieceAt(rt), rf, rt, dur + 80));
      }
      await Promise.all(jobs);
    }

    async function commit(m, instant = false) {
      const before = st.s;
      const text = san(before, m);
      st.s = makeMove(before, m);
      st.stack.push({ s: before, san: text, move: m });
      st.keys.push(posKey(st.s));
      st.last = m;
      st.sel = null;
      st.busy = true;
      render();
      if (!instant) await animate(m, before);
      if (!root.isConnected) return;
      const info = status(st.s, st.keys);
      if (m.flag === "castle") sfx("whoosh");
      if (m.cap) { sfx("capture"); haptic(18); } else { sfx("wood"); haptic(8); }
      if (m.promo) sfx("king");
      if (info.check && !info.over) { sfx("check"); pieceAt(st.s.b.indexOf(st.s.turn === "w" ? "K" : "k"))?.animate([{ transform: "translateX(0)" }, { transform: "translateX(-3px)" }, { transform: "translateX(3px)" }, { transform: "none" }], { duration: 280 }); }
      st.busy = false;
      if (info.over) return finish(info);
      msg(info.check ? `${nameOf(st.s.turn)}ถูกรุก! ต้องป้องกันคิง` : `ตาของ${nameOf(st.s.turn)}`, info.check ? "is-warn" : "");
      render();
      if (!humanTurn()) think();
    }

    function think() {
      st.busy = true;
      const id = ++st.reqId;
      render();
      worker ||= new Worker(new URL("./chess-worker.js", import.meta.url), { type: "module" });
      worker.onmessage = async ({ data }) => {
        if (data.id !== st.reqId || st.over || !root.isConnected) return;
        await wait(120);
        const m = legalMoves(st.s).find((x) => x.from === data.move.from && x.to === data.move.to && x.promo === data.move.promo);
        st.busy = false;
        if (m) commit(m);
      };
      worker.postMessage({ id, fen: toFEN(st.s), history: st.keys.slice(0, -1), level: st.level });
    }

    function finish(info) {
      st.over = true;
      render();
      const youWin = st.mode === "ai" && info.result === st.human;
      if (youWin) bump("smet-chess-wins");
      const kind = info.result === "draw" ? "draw" : st.mode === "pvp" || youWin ? "win" : "lose";
      const title = info.result === "draw" ? "เสมอ" : st.mode === "ai" ? (youWin ? "รุกฆาต! คุณชนะ" : "คอมพิวเตอร์ชนะ") : `${info.result === "w" ? "ฝ่ายขาว" : "ฝ่ายดำ"}ชนะ!`;
      msg(`${title} · ${REASON[info.reason]}`, kind === "lose" ? "is-bad" : "is-good");
      setTimeout(() => {
        if (!st.over || !root.isConnected) return;
        result(root, {
          kind,
          title,
          detail: REASON[info.reason] + (kind === "lose" ? " · ลองระดับที่ง่ายลง หรือกดย้อนตาเพื่อลองทางอื่น" : ""),
          accent: ctx.accent || "#d9b26a",
          stats: [["จำนวนตา", Math.ceil(st.stack.length / 2)], ["ระดับ", st.mode === "ai" ? { easy: "ง่าย", medium: "กลาง", hard: "ยาก" }[st.level] : "2 คน"]],
          again: reset,
          back: ctx.back,
        });
      }, 900);
    }

    function reset() {
      st.reqId++;
      st.s = parseFEN(START);
      st.stack = [];
      st.keys = [posKey(st.s)];
      st.sel = null;
      st.over = false;
      st.busy = false;
      st.last = null;
      root.querySelector(".gx-result")?.remove();
      root.querySelector(".chx__promo")?.remove();
      coords();
      msg(st.mode === "ai" ? (st.human === "w" ? "คุณเดินก่อน · แตะหรือลากหมากเพื่อเดิน" : "คอมพิวเตอร์เดินก่อน") : "ฝ่ายขาวเดินก่อน");
      render();
      if (!humanTurn()) think();
    }

    function undo() {
      if (!st.stack.length || st.busy) return;
      st.reqId++;
      // against the computer, take back its reply too so it is your turn again
      let n = st.mode === "ai" ? (st.s.turn === st.human ? 2 : 1) : 1;
      while (n-- > 0 && st.stack.length) { st.s = st.stack.pop().s; st.keys.pop(); }
      if (st.mode === "ai" && st.s.turn !== st.human && !st.stack.length) { reset(); return; }
      st.over = false;
      st.sel = null;
      st.last = st.stack.at(-1)?.move || null;
      root.querySelector(".gx-result")?.remove();
      sfx("whoosh");
      msg(`ย้อนกลับแล้ว · ตาของ${nameOf(st.s.turn)}`);
      render();
    }

    // promotion: a small picker of four pieces over the target square
    function choosePromo(moves) {
      return new Promise((res) => {
        const color = st.s.turn;
        const el = document.createElement("div");
        el.className = "chx__promo";
        el.innerHTML = `<div><p>เลื่อนขั้นเบี้ยเป็น</p>${"qrbn".split("").map((t) => `<button data-p="${t}">${pieceSVG(color === "w" ? t.toUpperCase() : t)}</button>`).join("")}<button class="chx__promo-x" data-p="">ยกเลิก</button></div>`;
        root.querySelector(".chx__frame").append(el);
        el.addEventListener("click", (e) => {
          const b = e.target.closest("[data-p]");
          if (!b) return;
          el.remove();
          res(b.dataset.p ? moves.find((m) => m.promo.toLowerCase() === b.dataset.p) : null);
        });
      });
    }

    async function tryMove(from, to, instant = false) {
      const ms = legalMoves(st.s).filter((m) => m.from === from && m.to === to);
      if (!ms.length) return false;
      const m = ms.length > 1 ? await choosePromo(ms) : ms[0];
      if (!m) { st.sel = null; render(); return true; }
      commit(m, instant && ms.length === 1);
      return true;
    }

    // pointer: tap to select / tap target, or drag a piece and drop it
    let drag = null;
    const sqFromPoint = (x, y) => {
      const r = board.getBoundingClientRect();
      const c = Math.floor(((x - r.left) / r.width) * 8), row = Math.floor(((y - r.top) / r.height) * 8);
      if (c < 0 || c > 7 || row < 0 || row > 7) return -1;
      return flipped() ? (7 - row) * 8 + (7 - c) : row * 8 + c;
    };
    board.addEventListener("pointerdown", (e) => {
      if (st.over || st.busy || !humanTurn()) return;
      const i = sqFromPoint(e.clientX, e.clientY);
      if (i < 0) return;
      const p = st.s.b[i];
      if (st.sel !== null && st.sel !== i && (!p || (isWhite(p) ? "w" : "b") !== st.s.turn)) {
        tryMove(st.sel, i).then((ok) => { if (!ok) { st.sel = null; sfx("tap"); render(); } });
        return;
      }
      if (!p || (isWhite(p) ? "w" : "b") !== st.s.turn) return;
      if (!legalMoves(st.s).some((m) => m.from === i)) { sfx("error"); msg(status(st.s).check ? "ต้องแก้รุกก่อน หมากตัวนี้ช่วยไม่ได้" : "หมากตัวนี้ยังเดินไม่ได้", "is-bad"); return; }
      st.sel = i;
      sfx("select");
      render();
      const el = pieceAt(i);
      drag = { from: i, el, x: e.clientX, y: e.clientY, moved: false };
      board.setPointerCapture(e.pointerId);
    });
    board.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      drag.moved = true;
      drag.el.classList.add("is-drag");
      drag.el.style.transform = `translate(${dx}px, ${dy}px) scale(1.15)`;
    });
    const endDrag = async (e) => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (!d.moved) return;
      const to = sqFromPoint(e.clientX, e.clientY);
      d.el.classList.remove("is-drag");
      if (to >= 0 && to !== d.from) {
        d.el.style.transform = "";
        // the dropped piece is already over its square, so skip the glide
        d.el.style.visibility = "hidden";
        const ok = await tryMove(d.from, to, true);
        if (ok) return;
        d.el.style.visibility = "";
      }
      d.el.animate([{ transform: d.el.style.transform || "none" }, { transform: "none" }], { duration: 180, easing: "ease-out" });
      d.el.style.transform = "";
    };
    board.addEventListener("pointerup", endDrag);
    board.addEventListener("pointercancel", endDrag);

    root.addEventListener("click", (e) => {
      const md = e.target.closest("[data-mode]");
      const lv = e.target.closest("[data-level]");
      const cl = e.target.closest("[data-color]");
      const act = e.target.closest("[data-act]")?.dataset.act;
      const seg = (k, el) => $(k).querySelectorAll("button").forEach((b) => b.classList.toggle("is-on", b === el));
      if (md) { st.mode = md.dataset.mode; seg("mode", md); sfx("tap"); reset(); }
      if (lv) { st.level = lv.dataset.level; seg("level", lv); sfx("tap"); if (!st.stack.length) reset(); else msg(`ระดับ${lv.textContent} · มีผลตั้งแต่ตาถัดไป`); }
      if (cl) { st.human = cl.dataset.color; seg("color", cl); sfx("tap"); reset(); }
      if (act === "undo") undo();
      if (act === "new") { sfx("tap"); reset(); }
    });

    reset();
    intro(root, { title: "CHESS", th: "หมากรุกสากล", accent: ctx.accent || "#d9b26a" });
    return () => { st.over = true; st.reqId++; worker?.terminate(); };
  },
};
