// Chess rules + search. Board is 64 squares, index 0 = a8 … 63 = h1.
// White pieces are upper case (PNBRQK), black lower case. Pure functions, shared by the UI and the AI worker.
export const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const N = -8, S = 8, E = 1, W = -1;
const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const rowOf = (i) => i >> 3, colOf = (i) => i & 7;
const at = (r, c) => (r >= 0 && r < 8 && c >= 0 && c < 8 ? r * 8 + c : -1);
export const isWhite = (p) => p && p === p.toUpperCase();
const colorOf = (p) => (p ? (isWhite(p) ? "w" : "b") : null);
export const sqName = (i) => "abcdefgh"[colOf(i)] + (8 - rowOf(i));
export const sqIndex = (n) => (8 - +n[1]) * 8 + "abcdefgh".indexOf(n[0]);

export function parseFEN(fen) {
  const [pl, turn, cas, ep, half, full] = fen.split(" ");
  const b = [];
  for (const ch of pl.replace(/\//g, "")) {
    if (/\d/.test(ch)) for (let k = 0; k < +ch; k++) b.push(null);
    else b.push(ch);
  }
  return { b, turn, castle: cas === "-" ? "" : cas, ep: ep === "-" ? -1 : sqIndex(ep), half: +half || 0, full: +full || 1 };
}
export function toFEN(s) {
  let out = "";
  for (let r = 0; r < 8; r++) {
    let e = 0;
    for (let c = 0; c < 8; c++) {
      const p = s.b[r * 8 + c];
      if (!p) e++;
      else { if (e) out += e; e = 0; out += p; }
    }
    if (e) out += e;
    if (r < 7) out += "/";
  }
  return `${out} ${s.turn} ${s.castle || "-"} ${s.ep < 0 ? "-" : sqName(s.ep)} ${s.half} ${s.full}`;
}
// position identity for repetition (no move counters)
export const posKey = (s) => s.b.map((p) => p || ".").join("") + s.turn + s.castle + s.ep;

export function attacked(b, sq, by) {
  const r = rowOf(sq), c = colOf(sq);
  const up = by === "w" ? 1 : -1; // white pawns attack upward (towards row 0)
  for (const dc of [-1, 1]) {
    const i = at(r + up, c + dc);
    if (i >= 0 && b[i] === (by === "w" ? "P" : "p")) return true;
  }
  const n = by === "w" ? "N" : "n", k = by === "w" ? "K" : "k";
  for (const [dr, dc] of KNIGHT) { const i = at(r + dr, c + dc); if (i >= 0 && b[i] === n) return true; }
  for (const [dr, dc] of KING) { const i = at(r + dr, c + dc); if (i >= 0 && b[i] === k) return true; }
  const bq = by === "w" ? "BQ" : "bq", rq = by === "w" ? "RQ" : "rq";
  for (const [dirs, set] of [[DIAG, bq], [ORTH, rq]]) {
    for (const [dr, dc] of dirs) {
      let y = r + dr, x = c + dc;
      while (y >= 0 && y < 8 && x >= 0 && x < 8) {
        const p = b[y * 8 + x];
        if (p) { if (set.includes(p)) return true; break; }
        y += dr; x += dc;
      }
    }
  }
  return false;
}
export const kingSq = (b, color) => b.indexOf(color === "w" ? "K" : "k");
export const inCheck = (s, color = s.turn) => attacked(s.b, kingSq(s.b, color), color === "w" ? "b" : "w");

function pseudo(s) {
  const { b, turn } = s;
  const out = [];
  const foe = turn === "w" ? "b" : "w";
  const add = (from, to, flag = null) => {
    const piece = b[from];
    const pr = piece.toLowerCase() === "p" && (rowOf(to) === 0 || rowOf(to) === 7);
    const cap = flag === "ep" ? b[to + (turn === "w" ? S : N)] : b[to];
    if (pr) for (const q of "qrbn") out.push({ from, to, piece, cap, promo: turn === "w" ? q.toUpperCase() : q, flag });
    else out.push({ from, to, piece, cap, promo: null, flag });
  };
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p || colorOf(p) !== turn) continue;
    const r = rowOf(i), c = colOf(i), t = p.toLowerCase();
    if (t === "p") {
      const dir = turn === "w" ? -1 : 1;
      const one = at(r + dir, c);
      if (one >= 0 && !b[one]) {
        add(i, one);
        const startRow = turn === "w" ? 6 : 1;
        const two = at(r + 2 * dir, c);
        if (r === startRow && !b[two]) add(i, two, "double");
      }
      for (const dc of [-1, 1]) {
        const x = at(r + dir, c + dc);
        if (x < 0) continue;
        if (b[x] && colorOf(b[x]) === foe) add(i, x);
        else if (x === s.ep) add(i, x, "ep");
      }
    } else if (t === "n" || t === "k") {
      for (const [dr, dc] of t === "n" ? KNIGHT : KING) {
        const x = at(r + dr, c + dc);
        if (x >= 0 && colorOf(b[x]) !== turn) add(i, x);
      }
      if (t === "k") {
        const home = turn === "w" ? 60 : 4;
        if (i === home && !attacked(b, i, foe)) {
          const [K, Q] = turn === "w" ? ["K", "Q"] : ["k", "q"];
          const rook = turn === "w" ? "R" : "r";
          if (s.castle.includes(K) && !b[i + 1] && !b[i + 2] && b[i + 3] === rook && !attacked(b, i + 1, foe) && !attacked(b, i + 2, foe)) add(i, i + 2, "castle");
          if (s.castle.includes(Q) && !b[i - 1] && !b[i - 2] && !b[i - 3] && b[i - 4] === rook && !attacked(b, i - 1, foe) && !attacked(b, i - 2, foe)) add(i, i - 2, "castle");
        }
      }
    } else {
      const dirs = t === "b" ? DIAG : t === "r" ? ORTH : [...DIAG, ...ORTH];
      for (const [dr, dc] of dirs) {
        let y = r + dr, x = c + dc;
        while (y >= 0 && y < 8 && x >= 0 && x < 8) {
          const j = y * 8 + x;
          if (b[j]) { if (colorOf(b[j]) === foe) add(i, j); break; }
          add(i, j);
          y += dr; x += dc;
        }
      }
    }
  }
  return out;
}

const CASTLE_CLEAR = { 60: "KQ", 4: "kq", 63: "K", 56: "Q", 7: "k", 0: "q" };
export function makeMove(s, m) {
  const b = s.b.slice();
  b[m.to] = m.promo || m.piece;
  b[m.from] = null;
  if (m.flag === "ep") b[m.to + (s.turn === "w" ? S : N)] = null;
  if (m.flag === "castle") {
    if (m.to > m.from) { b[m.from + 1] = b[m.from + 3]; b[m.from + 3] = null; }
    else { b[m.from - 1] = b[m.from - 4]; b[m.from - 4] = null; }
  }
  let castle = s.castle;
  for (const sq of [m.from, m.to]) if (CASTLE_CLEAR[sq]) castle = castle.replace(new RegExp(`[${CASTLE_CLEAR[sq]}]`, "g"), "");
  const pawn = m.piece.toLowerCase() === "p";
  return {
    b,
    turn: s.turn === "w" ? "b" : "w",
    castle,
    ep: m.flag === "double" ? (m.from + m.to) / 2 : -1,
    half: pawn || m.cap ? 0 : s.half + 1,
    full: s.full + (s.turn === "b" ? 1 : 0),
  };
}

export function legalMoves(s) {
  return pseudo(s).filter((m) => !inCheck(makeMove(s, m), s.turn));
}

export function insufficient(b) {
  const pcs = b.filter((p) => p && p.toLowerCase() !== "k");
  if (!pcs.length) return true;
  if (pcs.length === 1 && "nNbB".includes(pcs[0])) return true;
  if (pcs.every((p) => p.toLowerCase() === "b")) {
    const shades = new Set();
    b.forEach((p, i) => { if (p && p.toLowerCase() === "b") shades.add((rowOf(i) + colOf(i)) % 2); });
    return shades.size === 1;
  }
  return false;
}

// game state after the last move; history = list of posKeys of every position so far (including current)
export function status(s, history = []) {
  const moves = legalMoves(s);
  const check = inCheck(s);
  if (!moves.length) return check ? { over: true, result: s.turn === "w" ? "b" : "w", reason: "mate", check } : { over: true, result: "draw", reason: "stalemate", check };
  if (insufficient(s.b)) return { over: true, result: "draw", reason: "material", check };
  if (s.half >= 100) return { over: true, result: "draw", reason: "fifty", check };
  const key = posKey(s);
  if (history.filter((k) => k === key).length >= 3) return { over: true, result: "draw", reason: "repetition", check };
  return { over: false, check, moves };
}

export function san(s, m) {
  let out;
  if (m.flag === "castle") out = m.to > m.from ? "O-O" : "O-O-O";
  else {
    const t = m.piece.toUpperCase();
    const capture = !!m.cap;
    if (t === "P") out = (capture ? "abcdefgh"[colOf(m.from)] + "x" : "") + sqName(m.to) + (m.promo ? "=" + m.promo.toUpperCase() : "");
    else {
      const rivals = legalMoves(s).filter((o) => o.piece === m.piece && o.to === m.to && o.from !== m.from);
      let dis = "";
      if (rivals.length) {
        const sameFile = rivals.some((o) => colOf(o.from) === colOf(m.from));
        const sameRank = rivals.some((o) => rowOf(o.from) === rowOf(m.from));
        if (!sameFile) dis = "abcdefgh"[colOf(m.from)];
        else if (!sameRank) dis = String(8 - rowOf(m.from));
        else dis = sqName(m.from);
      }
      out = t + dis + (capture ? "x" : "") + sqName(m.to);
    }
  }
  const after = makeMove(s, m);
  if (inCheck(after)) out += legalMoves(after).length ? "+" : "#";
  return out;
}

export function perft(s, depth) {
  if (!depth) return 1;
  let n = 0;
  for (const m of legalMoves(s)) n += depth === 1 ? 1 : perft(makeMove(s, m), depth - 1);
  return n;
}

// ---------- evaluation + search ----------
const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
// piece-square tables from white's point of view, index 0 = a8
const PST = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
  kEnd: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
};
export function evaluate(s) {
  let score = 0, mat = 0;
  for (const p of s.b) if (p && p.toLowerCase() !== "p" && p.toLowerCase() !== "k") mat += VAL[p.toLowerCase()];
  const endgame = mat <= 1300;
  for (let i = 0; i < 64; i++) {
    const p = s.b[i];
    if (!p) continue;
    const t = p.toLowerCase();
    const white = p !== t;
    const idx = white ? i : (7 - rowOf(i)) * 8 + colOf(i); // mirror for black
    const table = t === "k" && endgame ? PST.kEnd : PST[t];
    score += (white ? 1 : -1) * (VAL[t] + table[idx]);
  }
  return s.turn === "w" ? score : -score;
}

const MATE = 100000;
const order = (ms) => ms.sort((a, b) => (b.cap ? VAL[b.cap.toLowerCase()] * 10 - VAL[b.piece.toLowerCase()] : 0) + (b.promo ? 800 : 0) - ((a.cap ? VAL[a.cap.toLowerCase()] * 10 - VAL[a.piece.toLowerCase()] : 0) + (a.promo ? 800 : 0)));

export function search(s, { maxDepth = 4, timeMs = 1000, history = [], noise = 0 } = {}) {
  const t0 = Date.now();
  const seen = new Set(history);
  let nodes = 0, stop = false;
  const timeUp = () => (++nodes & 1023) === 0 && Date.now() - t0 > timeMs && (stop = true);

  function quiesce(st, a, z, qd) {
    const standing = evaluate(st);
    if (standing >= z) return standing;
    if (standing > a) a = standing;
    if (qd > 6) return a;
    const caps = order(legalMoves(st).filter((m) => m.cap || m.promo));
    for (const m of caps) {
      const v = -quiesce(makeMove(st, m), -z, -a, qd + 1);
      if (v >= z) return v;
      if (v > a) a = v;
    }
    return a;
  }
  function negamax(st, depth, a, z, ply, pv) {
    if (timeUp() || stop) return 0;
    if (ply && (seen.has(posKey(st)) || st.half >= 100)) return 0;
    const ms = legalMoves(st);
    if (!ms.length) return inCheck(st) ? -MATE + ply : 0;
    if (depth <= 0) return quiesce(st, a, z, 0);
    order(ms);
    if (pv) { const i = ms.findIndex((m) => m.from === pv.from && m.to === pv.to && m.promo === pv.promo); if (i > 0) ms.unshift(ms.splice(i, 1)[0]); }
    let best = -Infinity;
    for (const m of ms) {
      const v = -negamax(makeMove(st, m), depth - 1 + (inCheck(st) ? 0 : 0), -z, -a, ply + 1, null);
      if (stop) return best === -Infinity ? 0 : best;
      if (v > best) { best = v; if (!ply) rootBest = m; }
      if (v > a) a = v;
      if (a >= z) break;
    }
    return best;
  }

  let rootBest = null, chosen = null, score = 0, reached = 0;
  const rootMoves = legalMoves(s);
  if (rootMoves.length === 1) return { move: rootMoves[0], depth: 0, score: 0 };
  for (let d = 1; d <= maxDepth; d++) {
    rootBest = null;
    const v = negamax(s, d, -Infinity, Infinity, 0, chosen);
    if (stop && d > 1) break;
    if (rootBest) { chosen = rootBest; score = v; reached = d; }
    if (Math.abs(v) > MATE - 100) break;
  }
  // easy levels: sometimes pick a reasonable but not best move
  if (noise && Math.random() < noise) {
    const scored = rootMoves.map((m) => ({ m, v: -quiesce(makeMove(s, m), -Infinity, Infinity, 4) })).sort((a, b) => b.v - a.v);
    const pool = scored.slice(0, Math.min(5, scored.length)).filter((x) => x.v > scored[0].v - 250);
    chosen = pool[Math.floor(Math.random() * pool.length)].m;
  }
  return { move: chosen || rootMoves[0], depth: reached, score, nodes };
}
