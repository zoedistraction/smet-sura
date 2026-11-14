import { sfx, haptic, intro, result, confetti, loadFont } from "./fx.js";
// QUICK MATH — combine four random numbers with + − × ÷ to reach the target.
// Tap a number, an operator, then another number: the two merge into the result.
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const frac = (n, d = 1) => {
  if (d < 0) { n = -n; d = -d; }
  const g = gcd(n, d) || 1;
  return { n: n / g, d: d / g };
};
const OPS = {
  "+": (a, b) => frac(a.n * b.d + b.n * a.d, a.d * b.d),
  "−": (a, b) => frac(a.n * b.d - b.n * a.d, a.d * b.d),
  "×": (a, b) => frac(a.n * b.n, a.d * b.d),
  "÷": (a, b) => (b.n === 0 ? null : frac(a.n * b.d, a.d * b.n)),
};
const show = (f) => (f.d === 1 ? String(f.n) : `${f.n}/${f.d}`);

// every value reachable using all numbers, with one expression for each
function solve(items, out = new Map()) {
  if (items.length === 1) {
    const k = show(items[0].v);
    if (!out.has(k)) out.set(k, items[0].e);
    return out;
  }
  for (let i = 0; i < items.length; i++) {
    for (let j = 0; j < items.length; j++) {
      if (i === j) continue;
      const rest = items.filter((_, k) => k !== i && k !== j);
      for (const [op, fn] of Object.entries(OPS)) {
        if ((op === "+" || op === "×") && i > j) continue; // commutative: skip mirror
        const v = fn(items[i].v, items[j].v);
        if (!v) continue;
        solve([...rest, { v, e: `(${items[i].e} ${op} ${items[j].e})` }], out);
      }
    }
  }
  return out;
}

function newPuzzle() {
  for (;;) {
    const nums = Array.from({ length: 4 }, () => 1 + Math.floor(Math.random() * 9));
    const all = solve(nums.map((n) => ({ v: frac(n), e: String(n) })));
    const targets = [...all.keys()].map(Number).filter((t) => Number.isInteger(t) && t >= 10 && t <= 60);
    if (!targets.length) continue;
    // 24 shows up often as a classic; otherwise any reachable target
    const target = targets.includes(24) && Math.random() < 0.35 ? 24 : targets[Math.floor(Math.random() * targets.length)];
    return { nums, target, solution: all.get(String(target)).replace(/^\((.*)\)$/, "$1") };
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const TIME = 60;

export default {
  id: "quickmath",
  title: "QUICK MATH",
  th: "คิดเลขเร็ว",
  desc: "ใช้ตัวเลขทั้ง 4 ตัวกับ + − × ÷ ให้ได้ผลลัพธ์ตรงกับเป้าหมาย",
  icon: "±",
  color: "#5ca8ff",
  mount(root, ctx = {}) {
    loadFont("Itim");
    let best = 0, timeBest = 0;
    try { best = +localStorage.getItem("smet-qm-best") || 0; timeBest = +localStorage.getItem("smet-qm-time") || 0; } catch {}
    const st = { mode: "practice", puzzle: null, tiles: [], history: [], steps: [], pick: null, op: null, solved: 0, streak: 0, t0: 0, done: false, busy: false, left: TIME, timer: 0 };

    root.innerHTML = `
      <div class="qmx">
        <div class="qmx__board">
          <div class="qmx__top">
            <div class="qmx__tabs" data-k="mode"><button class="is-active" data-mode="practice">ฝึกคิด</button><button data-mode="time">จับเวลา ${TIME} วิ</button></div>
            <div class="qmx__stats" data-k="stats"></div>
          </div>
          <div class="qmx__clock" data-k="clock" hidden><i data-k="bar"></i><b data-k="sec">${TIME}</b></div>
          <div class="qmx__target"><small>ทำให้ได้</small><b data-k="target"></b></div>
          <div class="qmx__tiles" data-k="tiles"></div>
          <div class="qmx__ops">${Object.keys(OPS).map((o) => `<button data-op="${o}">${o}</button>`).join("")}</div>
          <ol class="qmx__steps" data-k="steps"></ol>
          <p class="qmx__msg" data-k="msg"></p>
        </div>
        <div class="qmx__ledge">
          <button data-act="undo"><span class="qmx__eraser"></span>ย้อนกลับ</button>
          <button data-act="reset">เริ่มข้อนี้ใหม่</button>
          <button data-act="reveal">ดูเฉลย</button>
          <button class="is-main" data-act="next">ข้อต่อไป</button>
        </div>
      </div>`;
    const $ = (k) => root.querySelector(`[data-k="${k}"]`);
    const act = (a) => root.querySelector(`[data-act="${a}"]`);
    const msg = (t, cls = "") => { $("msg").textContent = t; $("msg").className = `qmx__msg ${cls}`; };
    const timed = () => st.mode === "time";

    function stats() {
      $("stats").innerHTML = timed()
        ? `<span>ทำได้ <b>${st.solved}</b></span><span>สถิติ <b>${timeBest}</b></span>`
        : `<span>ทำได้ <b>${st.solved}</b></span><span>ต่อเนื่อง <b>${st.streak}</b></span><span>สูงสุด <b>${best}</b></span>`;
    }

    function load(p) {
      st.puzzle = p;
      st.tiles = p.nums.map((n, i) => ({ id: i, v: frac(n) }));
      st.history = [];
      st.steps = [];
      st.pick = st.op = null;
      st.done = false;
      st.busy = false;
      st.t0 = performance.now();
      const tg = $("target");
      tg.textContent = p.target;
      tg.animate([{ opacity: 0, filter: "blur(4px)", transform: "scale(1.2)" }, { opacity: 1, filter: "blur(0)", transform: "none" }], { duration: 380, easing: "ease-out" });
      sfx("chalk");
      msg(timed() ? "ทำให้ได้มากข้อที่สุดก่อนหมดเวลา" : "แตะตัวเลข เลือกเครื่องหมาย แล้วแตะตัวเลขอีกตัว");
      render(true);
    }

    function render(fresh = false) {
      $("tiles").innerHTML = st.tiles
        .map((t, i) => `<button class="qmx__tile${st.pick === t.id ? " is-picked" : ""}${t.v.d !== 1 ? " is-frac" : ""}" data-id="${t.id}" ${fresh ? `style="animation-delay:${i * 70}ms"` : ""}>${show(t.v)}</button>`)
        .join("");
      if (fresh) $("tiles").classList.add("is-fresh");
      else $("tiles").classList.remove("is-fresh");
      root.querySelectorAll("[data-op]").forEach((b) => b.classList.toggle("is-active", b.dataset.op === st.op));
      $("steps").innerHTML = st.steps.map((s) => `<li>${s}</li>`).join("");
      act("reveal").hidden = timed();
      act("next").textContent = timed() ? "ข้ามข้อนี้" : "ข้อต่อไป";
      stats();
    }

    // a tile slides onto the other one and they merge into the result
    async function combine(aId, bId, op) {
      const a = st.tiles.find((t) => t.id === aId);
      const b = st.tiles.find((t) => t.id === bId);
      const v = OPS[op](a.v, b.v);
      if (!v) { sfx("error"); msg("หารด้วยศูนย์ไม่ได้", "is-bad"); return; }
      st.busy = true;
      const ea = root.querySelector(`[data-id="${aId}"]`).getBoundingClientRect();
      const elB = root.querySelector(`[data-id="${bId}"]`);
      const eb = elB.getBoundingClientRect();
      await root.querySelector(`[data-id="${aId}"]`).animate([{ transform: "none" }, { transform: `translate(${eb.left - ea.left}px, ${eb.top - ea.top}px) scale(0.6)`, opacity: 0.2 }], { duration: 220, easing: "ease-in" }).finished.catch(() => {});
      st.history.push({ tiles: st.tiles.map((t) => ({ ...t })), steps: [...st.steps] });
      st.steps.push(`${show(a.v)} ${op} ${show(b.v)} = ${show(v)}`);
      st.tiles = st.tiles.filter((t) => t !== a).map((t) => (t === b ? { id: t.id, v } : t));
      st.pick = bId;
      st.op = null;
      st.busy = false;
      render();
      sfx("chalk");
      haptic(8);
      root.querySelector(`[data-id="${bId}"]`)?.animate([{ transform: "scale(1.3)", filter: "brightness(1.6)" }, { transform: "none", filter: "none" }], { duration: 300, easing: "ease-out" });
      check();
    }

    async function check() {
      if (st.tiles.length !== 1) return;
      const v = st.tiles[0].v;
      const tile = root.querySelector(".qmx__tile");
      if (!(v.d === 1 && v.n === st.puzzle.target)) {
        sfx("error");
        tile?.animate([{ transform: "translateX(0)" }, { transform: "translateX(-7px)" }, { transform: "translateX(6px)" }, { transform: "translateX(0)" }], { duration: 300 });
        msg(`ได้ ${show(v)} ยังไม่ใช่ ${st.puzzle.target} · กดย้อนกลับแล้วลองทางอื่น`, "is-bad");
        return;
      }
      st.done = true;
      st.solved++;
      tile?.classList.add("is-win");
      $("target").classList.add("is-hit");
      setTimeout(() => $("target")?.classList.remove("is-hit"), 900);
      if (timed()) {
        sfx("king");
        msg(`ถูกต้อง! +1`, "is-good");
        stats();
        await wait(650);
        if (timed() && st.left > 0 && root.isConnected) load(newPuzzle());
        return;
      }
      st.streak++;
      if (st.streak > best) { best = st.streak; try { localStorage.setItem("smet-qm-best", String(best)); } catch {} }
      const sec = ((performance.now() - st.t0) / 1000).toFixed(1);
      sfx("win");
      haptic([15, 30, 15]);
      confetti(root, ["#ffffff", "#ffe9a8", "#ffb8d0", "#b8e6ff", "#c8ffb8"]);
      msg(`ถูกต้อง! ใช้เวลา ${sec} วินาที · กด "ข้อต่อไป" เพื่อเล่นต่อ`, "is-good");
      stats();
    }

    function stopClock() { clearInterval(st.timer); st.timer = 0; }
    function startTimed() {
      stopClock();
      root.querySelector(".gx-result")?.remove();
      st.solved = 0;
      st.left = TIME;
      $("clock").hidden = false;
      $("clock").classList.remove("is-low");
      $("sec").textContent = TIME;
      $("bar").style.transform = "scaleX(1)";
      load(newPuzzle());
      const end = performance.now() + TIME * 1000;
      st.timer = setInterval(() => {
        const left = Math.max(0, (end - performance.now()) / 1000);
        const whole = Math.ceil(left);
        if (whole !== st.left) {
          st.left = whole;
          $("sec").textContent = whole;
          if (whole <= 10 && whole > 0) { sfx("tick"); $("clock").classList.add("is-low"); }
        }
        $("bar").style.transform = `scaleX(${left / TIME})`;
        if (left <= 0) timeUp();
      }, 100);
    }
    function timeUp() {
      stopClock();
      st.done = true;
      const record = st.solved > timeBest;
      if (record) { timeBest = st.solved; try { localStorage.setItem("smet-qm-time", String(timeBest)); } catch {} }
      stats();
      msg("หมดเวลา!", "is-info");
      result(root, {
        kind: st.solved ? "win" : "lose",
        title: record && st.solved ? "สถิติใหม่!" : `ทำได้ ${st.solved} ข้อ`,
        detail: st.solved ? `ภายใน ${TIME} วินาที คิดเร็วมาก` : "ลองเริ่มจากคูณเลขใหญ่ให้ใกล้เป้าหมายก่อน",
        accent: ctx.accent || "#5ca8ff",
        stats: [["รอบนี้", `${st.solved} ข้อ`], ["สถิติสูงสุด", `${timeBest} ข้อ`]],
        again: startTimed,
        back: ctx.back,
      });
    }

    function setMode(m) {
      st.mode = m;
      $("mode").querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b.dataset.mode === m));
      root.querySelector(".gx-result")?.remove();
      sfx("tap");
      if (m === "time") return startTimed();
      stopClock();
      $("clock").hidden = true;
      st.solved = 0;
      load(newPuzzle());
    }

    root.addEventListener("click", (e) => {
      const md = e.target.closest("[data-mode]");
      if (md) return md.dataset.mode !== st.mode && setMode(md.dataset.mode);
      if (st.busy) return;
      const tile = e.target.closest("[data-id]");
      const op = e.target.closest("[data-op]");
      const a = e.target.closest("[data-act]")?.dataset.act;
      if (tile && !st.done) {
        const id = +tile.dataset.id;
        if (st.pick === null || st.pick === id) { st.pick = st.pick === id ? null : id; st.op = null; sfx("tap"); return render(); }
        if (!st.op) { st.pick = id; sfx("tap"); return render(); }
        combine(st.pick, id, st.op);
      } else if (op && !st.done) {
        if (st.pick === null) return msg("เลือกตัวเลขก่อน แล้วค่อยเลือกเครื่องหมาย");
        st.op = st.op === op.dataset.op ? null : op.dataset.op;
        sfx("select");
        render();
      } else if (a === "undo") {
        if (!st.history.length || st.done) return;
        const h = st.history.pop();
        st.tiles = h.tiles;
        st.steps = h.steps;
        st.pick = st.op = null;
        sfx("whoosh");
        msg("ลบขั้นล่าสุดแล้ว");
        render();
      } else if (a === "reset") {
        if (st.done) return;
        sfx("whoosh");
        st.tiles = st.puzzle.nums.map((n, i) => ({ id: i, v: frac(n) }));
        st.history = [];
        st.steps = [];
        st.pick = st.op = null;
        render(true);
      } else if (a === "reveal") {
        if (st.done) return;
        st.done = true;
        st.streak = 0;
        msg(`เฉลย: ${st.puzzle.solution} = ${st.puzzle.target}`, "is-info");
        render();
      } else if (a === "next") {
        if (timed()) { if (st.left > 0) { sfx("whoosh"); load(newPuzzle()); } return; }
        if (!st.done) st.streak = 0;
        load(newPuzzle());
      }
    });

    load(newPuzzle());
    intro(root, { title: "QUICK MATH", th: "คิดเลขเร็ว", accent: ctx.accent || "#5ca8ff" });
    return () => stopClock();
  },
};
