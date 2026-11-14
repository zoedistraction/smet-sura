// Chess piece artwork, shared by the game and its hub preview (kept tiny so the preview stays cheap).
const isWhite = (p) => p === p.toUpperCase();
// original piece silhouettes (45×45), filled with ivory or ebony gradients
const BASE = "M10 38.5h25a2.5 2.5 0 0 1 2.5 2.5v1.5H7.5V41a2.5 2.5 0 0 1 2.5-2.5z";
const SHAPES = {
  p: `<circle cx="22.5" cy="12.5" r="5.6"/><path d="M17.5 20.5h10l-1 2.2c2.6 4 4.3 9 4.6 15.8H13.9c.3-6.8 2-11.8 4.6-15.8z"/>`,
  r: `<path d="M12 8.5h4.2v3.3h3.4V8.5h5.8v3.3h3.4V8.5H33v8H12z"/><path d="M14.2 16.5h16.6l1.6 22H12.6z"/><path class="ln" d="M14 21h17"/>`,
  n: `<path d="M13.5 38.5c0-7 2.8-11.5 7-14.6-3 .2-5.7 1.4-7.8 3.4l-2.5-3.3c.9-5 4.8-9.8 9.6-11.8l1-3.7 2.6 3.4c6.8.9 11.4 7 11.4 15.6v11z"/><circle class="eye" cx="23.6" cy="15.6" r="1.25"/>`,
  b: `<circle cx="22.5" cy="6.6" r="2.4"/><path d="M22.5 9.3c4.4 3.2 7.4 8 7.4 12 0 3.2-2.6 5.4-7.4 5.4s-7.4-2.2-7.4-5.4c0-4 3-8.8 7.4-12z"/><path d="M18.6 26.4h7.8c1.6 3.6 3 7.4 3.3 12.1H15.3c.3-4.7 1.7-8.5 3.3-12.1z"/><path class="ln" d="M22.5 14.5v6M19.5 17.5h6"/>`,
  q: `<path d="M11.8 38.5l2.7-13.2-5.6-10.6 7.4 6.3 2.4-10.6 3.8 9.8 3.8-9.8 2.4 10.6 7.4-6.3-5.6 10.6 2.7 13.2z"/><circle cx="8.9" cy="13.6" r="2.3"/><circle cx="18.7" cy="9.3" r="2.3"/><circle cx="26.3" cy="9.3" r="2.3"/><circle cx="36.1" cy="13.6" r="2.3"/><path class="ln" d="M15 29h15"/>`,
  k: `<path d="M21.3 3.5h2.4v3.2h3.1v2.4h-3.1v6.1h-2.4V9.1h-3.1V6.7h3.1z"/><path d="M13 38.5l1.8-13.6c-4-2-5.3-7-2.4-9.4 3.2-2.6 7.6 0 10.1 3.6 2.5-3.6 6.9-6.2 10.1-3.6 2.9 2.4 1.6 7.4-2.4 9.4L32 38.5z"/><path class="ln" d="M15 29h15"/>`,
};
export const pieceSVG = (p) => `<svg viewBox="0 0 45 45" class="chx__pc chx__pc--${isWhite(p) ? "w" : "b"}"><g>${SHAPES[p.toLowerCase()]}<path d="${BASE}"/></g></svg>`;

// ivory + ebony gradients referenced by every piece
export function ensureDefs() {
  if (document.getElementById("chx-defs")) return;
  const d = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  d.id = "chx-defs";
  d.setAttribute("width", "0");
  d.setAttribute("height", "0");
  d.style.position = "absolute";
  d.innerHTML = `<defs>
    <linearGradient id="chx-ivory" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffbf2"/><stop offset=".55" stop-color="#efe2c8"/><stop offset="1" stop-color="#c9b48d"/></linearGradient>
    <linearGradient id="chx-ebony" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#55545c"/><stop offset=".45" stop-color="#1d1c22"/><stop offset="1" stop-color="#08080a"/></linearGradient>
  </defs>`;
  document.body.append(d);
}
