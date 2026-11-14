import { sfx, haptic, intro, result } from "./fx.js";
// WORD GUESS — guess the hidden 5-letter English word in six tries.
// Blue = right letter, right spot · violet = in the word, wrong spot · dim = not in the word.
const WORDS = {
  ABOUT: "เกี่ยวกับ", ABOVE: "ข้างบน", ACTOR: "นักแสดง", AFTER: "หลังจาก", AGAIN: "อีกครั้ง", ALARM: "สัญญาณเตือน",
  ALONE: "ลำพัง", ANGRY: "โกรธ", APPLE: "แอปเปิล", BEACH: "ชายหาด", BEGIN: "เริ่ม", BLACK: "สีดำ",
  BLOCK: "ก้อน / บล็อก", BOARD: "กระดาน", BOOKS: "หนังสือ", BRAVE: "กล้าหาญ", BREAD: "ขนมปัง", BREAK: "แตก / พัก",
  BRING: "นำมา", BROWN: "สีน้ำตาล", BUILD: "สร้าง", CANDY: "ลูกอม", CHAIR: "เก้าอี้", CHEAP: "ราคาถูก",
  CHECK: "ตรวจสอบ", CHILD: "เด็ก", CLEAN: "สะอาด", CLEAR: "ชัดเจน", CLOSE: "ปิด / ใกล้", COLOR: "สี",
  COUNT: "นับ", CRAZY: "บ้า", CREAM: "ครีม", DANCE: "เต้นรำ", DREAM: "ความฝัน", DRESS: "ชุดเดรส",
  DRINK: "ดื่ม", DRIVE: "ขับรถ", EARLY: "เช้า / แต่เนิ่นๆ", EIGHT: "แปด", EMPTY: "ว่างเปล่า", ENJOY: "สนุกกับ",
  ENTER: "เข้า", EVERY: "ทุกๆ", EXTRA: "พิเศษ", FAITH: "ความศรัทธา", FALSE: "ผิด / เท็จ", FAULT: "ความผิด",
  FEAST: "งานเลี้ยง", FIGHT: "ต่อสู้", FINAL: "สุดท้าย", FIRST: "แรก", FLOOR: "พื้น", FOCUS: "จดจ่อ",
  FRESH: "สด", FRIED: "ทอด", FRONT: "ด้านหน้า", FRUIT: "ผลไม้", FUNNY: "ตลก", GHOST: "ผี",
  GIANT: "ยักษ์", GIVEN: "ที่ได้รับ", GLASS: "แก้ว", GRADE: "เกรด / ระดับชั้น", GRASS: "หญ้า", GREAT: "ยอดเยี่ยม",
  GREEN: "สีเขียว", GROUP: "กลุ่ม", GUESS: "เดา", GUEST: "แขก", HAPPY: "มีความสุข", HEAVY: "หนัก",
  HELLO: "สวัสดี", HONEY: "น้ำผึ้ง", HORSE: "ม้า", HOTEL: "โรงแรม", HOUSE: "บ้าน", HUMAN: "มนุษย์",
  IMAGE: "ภาพ", JUICE: "น้ำผลไม้", KNIFE: "มีด", LARGE: "ใหญ่", LATER: "ภายหลัง", LAUGH: "หัวเราะ",
  LEARN: "เรียนรู้", LEMON: "มะนาว", LEVEL: "ระดับ", LUCKY: "โชคดี", LUNCH: "อาหารกลางวัน", MAGIC: "เวทมนตร์",
  MANGO: "มะม่วง", MARCH: "เดินแถว / มีนาคม", MATCH: "การแข่งขัน / ไม้ขีด", MONEY: "เงิน", MONTH: "เดือน", MOUSE: "หนู",
  MOUTH: "ปาก", MOVIE: "ภาพยนตร์", MUSIC: "ดนตรี", NEVER: "ไม่เคย", NIGHT: "กลางคืน", NOISE: "เสียงดัง",
  NORTH: "ทิศเหนือ", NURSE: "พยาบาล", OCEAN: "มหาสมุทร", OFTEN: "บ่อยๆ", ORDER: "สั่ง / ลำดับ", OTHER: "อื่นๆ",
  PAINT: "ทาสี", PAPER: "กระดาษ", PARTY: "งานปาร์ตี้", PEACE: "สันติภาพ", PHONE: "โทรศัพท์", PIANO: "เปียโน",
  PIZZA: "พิซซ่า", PLACE: "สถานที่", PLANT: "พืช", PLATE: "จาน", POINT: "จุด / คะแนน", PRICE: "ราคา",
  PROUD: "ภูมิใจ", QUEEN: "ราชินี", QUICK: "รวดเร็ว", QUIET: "เงียบ", RADIO: "วิทยุ", RAISE: "ยกขึ้น",
  REACH: "เอื้อมถึง", READY: "พร้อม", RIGHT: "ขวา / ถูกต้อง", RIVER: "แม่น้ำ", ROUND: "กลม / รอบ", SALAD: "สลัด",
  SAUCE: "ซอส", SCARY: "น่ากลัว", SHARE: "แบ่งปัน", SHARP: "คม", SHEEP: "แกะ", SHIRT: "เสื้อเชิ้ต",
  SHOES: "รองเท้า", SHORT: "สั้น", SIGHT: "การมองเห็น", SLEEP: "นอนหลับ", SMALL: "เล็ก", SMART: "ฉลาด",
  SMILE: "ยิ้ม", SNAKE: "งู", SOUND: "เสียง", SOUTH: "ทิศใต้", SPEAK: "พูด", SPOON: "ช้อน",
  SPORT: "กีฬา", STAND: "ยืน", START: "เริ่มต้น", STORE: "ร้านค้า", STORM: "พายุ", STORY: "เรื่องราว",
  STUDY: "เรียน", SUGAR: "น้ำตาล", SUNNY: "แดดจัด", SWEET: "หวาน", TABLE: "โต๊ะ", TASTE: "รสชาติ",
  TEACH: "สอน", THANK: "ขอบคุณ", THINK: "คิด", THREE: "สาม", TIGER: "เสือ", TIRED: "เหนื่อย",
  TODAY: "วันนี้", TOOTH: "ฟัน", TOUCH: "สัมผัส", TOWER: "หอคอย", TRAIN: "รถไฟ", TRUCK: "รถบรรทุก",
  TRUST: "ไว้ใจ", TRUTH: "ความจริง", UNCLE: "ลุง / น้า / อา", UNDER: "ข้างใต้", VOICE: "เสียงพูด", WATCH: "ดู / นาฬิกาข้อมือ",
  WATER: "น้ำ", WHALE: "วาฬ", WHEEL: "ล้อ", WHITE: "สีขาว", WORLD: "โลก", WORRY: "กังวล",
  WRITE: "เขียน", WRONG: "ผิด", YOUNG: "อายุน้อย", YOUTH: "วัยหนุ่มสาว", ZEBRA: "ม้าลาย",
};
const LIST = Object.keys(WORDS);
const ROWS = ["QWERTYUIOP", "ASDFGHJKL", "↵ZXCVBNM⌫"];

function score(guess, answer) {
  const res = Array(5).fill("absent");
  const left = {};
  for (let i = 0; i < 5; i++) {
    if (guess[i] === answer[i]) res[i] = "hit";
    else left[answer[i]] = (left[answer[i]] || 0) + 1;
  }
  for (let i = 0; i < 5; i++) {
    if (res[i] !== "hit" && left[guess[i]]) { res[i] = "near"; left[guess[i]]--; }
  }
  return res;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default {
  id: "wordguess",
  title: "WORD GUESS",
  th: "ทายคำศัพท์",
  desc: "ทายคำศัพท์ภาษาอังกฤษ 5 ตัวอักษรให้ถูกภายใน 6 ครั้ง พร้อมคำแปล",
  icon: "Aa",
  color: "#8a7dff",
  mount(root, ctx = {}) {
    let stats = { played: 0, won: 0, streak: 0 };
    try { stats = { ...stats, ...JSON.parse(localStorage.getItem("smet-wl") || "{}") }; } catch {}
    const st = { answer: "", row: 0, cur: "", over: false, busy: false, keys: {} };

    root.innerHTML = `
      <div class="wgx">
        <div class="wgx__stats">
          <span><small>เล่น</small><b data-k="played"></b></span>
          <span><small>ชนะ</small><b data-k="won"></b></span>
          <span><small>ต่อเนื่อง</small><b data-k="streak"></b></span>
        </div>
        <div class="wgx__grid" data-k="grid"></div>
        <p class="wgx__msg" data-k="msg"></p>
        <div class="wgx__kb" data-k="kb"></div>
      </div>`;
    const $ = (k) => root.querySelector(`[data-k="${k}"]`);
    const msg = (t, cls = "") => { $("msg").textContent = t; $("msg").className = `wgx__msg ${cls}`; };

    // grid and keyboard are built once and updated in place so each tile can animate
    const tiles = [];
    for (let r = 0; r < 6; r++) {
      const row = document.createElement("div");
      row.className = "wgx__row";
      const cells = [];
      for (let c = 0; c < 5; c++) {
        const t = document.createElement("span");
        t.className = "wgx__tile";
        row.append(t);
        cells.push(t);
      }
      $("grid").append(row);
      tiles.push(cells);
    }
    $("kb").innerHTML = ROWS.map(
      (row) => `<div>${[...row].map((k) => `<button data-key="${k}" class="${k === "↵" || k === "⌫" ? "is-wide" : ""}">${k === "↵" ? "Enter" : k}</button>`).join("")}</div>`
    ).join("");
    const keyEl = (k) => $("kb").querySelector(`[data-key="${k}"]`);

    function showStats() {
      $("played").textContent = stats.played;
      $("won").textContent = stats.won;
      $("streak").textContent = stats.streak;
    }
    function save() { try { localStorage.setItem("smet-wl", JSON.stringify(stats)); } catch {} }

    function start() {
      st.answer = LIST[Math.floor(Math.random() * LIST.length)];
      st.row = 0;
      st.cur = "";
      st.over = false;
      st.busy = false;
      st.keys = {};
      root.querySelector(".gx-result")?.remove();
      tiles.flat().forEach((t, i) => {
        t.className = "wgx__tile";
        t.textContent = "";
        t.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 260, delay: (i % 5) * 25 + Math.floor(i / 5) * 35, fill: "backwards" });
      });
      $("kb").querySelectorAll("button").forEach((b) => b.classList.remove("is-absent", "is-near", "is-hit"));
      msg("พิมพ์คำภาษาอังกฤษ 5 ตัวอักษร แล้วกด Enter");
      showStats();
    }

    function press(k) {
      if (st.over || st.busy) return;
      if (k === "↵") return submit();
      const row = tiles[st.row];
      if (k === "⌫") {
        if (!st.cur.length) return;
        st.cur = st.cur.slice(0, -1);
        const t = row[st.cur.length];
        t.textContent = "";
        t.classList.remove("is-filled");
        sfx("tap");
        return;
      }
      if (!/^[A-Z]$/.test(k) || st.cur.length >= 5) return;
      const t = row[st.cur.length];
      st.cur += k;
      t.textContent = k;
      t.classList.add("is-filled");
      t.animate([{ transform: "translateY(-10px) scale(1.12)", opacity: 0.4 }, { transform: "translateY(0) scale(0.96)", offset: 0.7 }, { transform: "none" }], { duration: 170, easing: "ease-out" });
      sfx("wood");
      haptic(6);
    }

    async function submit() {
      const row = tiles[st.row];
      if (st.cur.length < 5) {
        sfx("error");
        haptic(30);
        msg("ต้องมีครบ 5 ตัวอักษร", "is-bad");
        row[0].parentElement.animate([{ transform: "translateX(0)" }, { transform: "translateX(-8px)" }, { transform: "translateX(7px)" }, { transform: "translateX(-4px)" }, { transform: "translateX(0)" }], { duration: 320 });
        return;
      }
      st.busy = true;
      const word = st.cur;
      const res = score(word, st.answer);
      // flip each wooden tile over to show its stained side
      for (let i = 0; i < 5; i++) {
        const t = row[i];
        await t.animate([{ transform: "rotateX(0)" }, { transform: "rotateX(90deg)" }], { duration: 150, easing: "ease-in" }).finished.catch(() => {});
        t.classList.add(`is-${res[i]}`);
        sfx("flip");
        t.animate([{ transform: "rotateX(-90deg)" }, { transform: "rotateX(0)" }], { duration: 170, easing: "ease-out" });
        await wait(60);
      }
      await wait(180);
      if (!root.isConnected) return;
      const rank = { absent: 1, near: 2, hit: 3 };
      [...word].forEach((ch, i) => {
        if (!st.keys[ch] || rank[res[i]] > rank[st.keys[ch]]) {
          st.keys[ch] = res[i];
          const el = keyEl(ch);
          el.classList.remove("is-absent", "is-near", "is-hit");
          el.classList.add(`is-${res[i]}`);
        }
      });
      const win = res.every((x) => x === "hit");
      const used = st.row + 1;
      st.row++;
      st.cur = "";
      st.busy = false;
      if (!win && st.row < 6) {
        msg(res.some((x) => x !== "absent") ? `ใกล้แล้ว · เหลืออีก ${6 - st.row} ครั้ง` : `ไม่มีตัวไหนอยู่ในคำเลย · เหลืออีก ${6 - st.row} ครั้ง`);
        return;
      }
      st.over = true;
      stats.played++;
      if (win) { stats.won++; stats.streak++; } else stats.streak = 0;
      save();
      showStats();
      if (win) {
        row.forEach((t, i) => t.animate([{ transform: "translateY(0)" }, { transform: "translateY(-16px)", offset: 0.4 }, { transform: "translateY(0)" }], { duration: 420, delay: i * 80, easing: "cubic-bezier(.3,.7,.4,1)" }));
        await wait(900);
      } else {
        msg(`คำตอบคือ ${st.answer}`, "is-info");
        await wait(500);
      }
      if (!root.isConnected || !st.over) return;
      result(root, {
        kind: win ? "win" : "lose",
        title: win ? ["อัจฉริยะ!", "สุดยอด!", "เก่งมาก!", "เยี่ยมเลย!", "ดีมาก!", "รอดหวุดหวิด!"][used - 1] : "เกือบแล้ว!",
        detail: `<span class="wgx__answer">${st.answer}</span>แปลว่า “${WORDS[st.answer]}”`,
        accent: ctx.accent || "#8a7dff",
        stats: [["ใช้ไป", win ? `${used}/6` : "—"], ["ชนะ", `${stats.won}/${stats.played}`], ["ต่อเนื่อง", stats.streak]],
        again: start,
        back: ctx.back,
      });
    }

    root.addEventListener("click", (e) => {
      const k = e.target.closest("[data-key]")?.dataset.key;
      if (k) press(k);
    });
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, textarea")) return;
      if (e.key === "Enter") {
        e.preventDefault();
        if (st.over) { if (root.querySelector(".gx-result")) start(); }
        else press("↵");
      } else if (e.key === "Backspace") { e.preventDefault(); press("⌫"); }
      else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toUpperCase());
    };
    window.addEventListener("keydown", onKey);
    start();
    intro(root, { title: "WORD GUESS", th: "ทายคำศัพท์", accent: ctx.accent || "#8a7dff" });
    return () => window.removeEventListener("keydown", onKey);
  },
};
