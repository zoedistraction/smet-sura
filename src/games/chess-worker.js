// Runs the chess search off the main thread so the page never freezes while the computer thinks.
import { parseFEN, search } from "./chess-engine.js";

const LEVELS = {
  easy: { maxDepth: 2, timeMs: 300, noise: 0.45 },
  medium: { maxDepth: 3, timeMs: 700, noise: 0.08 },
  hard: { maxDepth: 6, timeMs: 1600, noise: 0 },
};

self.onmessage = ({ data }) => {
  const { id, fen, history, level } = data;
  const r = search(parseFEN(fen), { ...(LEVELS[level] || LEVELS.medium), history });
  const m = r.move;
  self.postMessage({ id, move: m && { from: m.from, to: m.to, promo: m.promo }, depth: r.depth });
};
