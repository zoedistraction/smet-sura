// Edge colour decontamination ("defringe").
//
// A semi-transparent edge pixel I is a blend of the subject colour F and the old
// background colour B:   I = a·F + (1 − a)·B
// The model gives us a. We estimate B from nearby background pixels, then solve
//   F = (I − (1 − a)·B) / a
// so a blue backdrop no longer tints hair edges. Where a is very small the solve is
// noisy, so those pixels lean on the colour of nearby solid subject pixels instead.

export function defringe(srcCanvas, mask, W, H) {
  const sctx = srcCanvas.getContext("2d", { willReadFrequently: true });
  const I = sctx.getImageData(0, 0, W, H).data;
  const side = Math.max(W, H);

  // weighted local averages via the canvas: drawing with alpha = weight and scaling down
  // averages premultiplied colour, so reading it back gives Σ(w·I)/Σ(w)
  const bg = weightedBlur(I, mask, W, H, true, side / 28); // background colour around each pixel
  const fg = weightedBlur(I, mask, W, H, false, side / 120); // nearby solid subject colour

  const out = new ImageData(W, H);
  const O = out.data;
  for (let i = 0, j = 0; i < mask.length; i++, j += 4) {
    const a = mask[i] / 255;
    O[j + 3] = 255;
    if (a <= 0.01 || a >= 0.985 || bg[j + 3] === 0) {
      O[j] = I[j];
      O[j + 1] = I[j + 1];
      O[j + 2] = I[j + 2];
      continue;
    }
    // trust the solve more as the pixel becomes more opaque
    const t = Math.min(1, Math.max(0, (a - 0.06) / 0.4));
    const w = t * t * (3 - 2 * t);
    for (let c = 0; c < 3; c++) {
      let f = (I[j + c] - (1 - a) * bg[j + c]) / a;
      f = f < 0 ? 0 : f > 255 ? 255 : f;
      const nb = fg[j + 3] ? fg[j + c] : f;
      O[j + c] = w * f + (1 - w) * nb;
    }
  }
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  c.getContext("2d").putImageData(out, 0, 0);
  return c;
}

function weightedBlur(I, mask, W, H, inverse, radius) {
  const src = document.createElement("canvas");
  src.width = W;
  src.height = H;
  const id = new ImageData(W, H);
  const d = id.data;
  for (let i = 0, j = 0; i < mask.length; i++, j += 4) {
    d[j] = I[j];
    d[j + 1] = I[j + 1];
    d[j + 2] = I[j + 2];
    // only "pure" pixels count: clear background for B, solid subject for the neighbour colour
    d[j + 3] = inverse ? (mask[i] <= 6 ? 255 : 0) : mask[i] >= 250 ? 255 : 0;
  }
  src.getContext("2d").putImageData(id, 0, 0);

  // shrink in halves (cheap, alias-free box filter) down to roughly W/radius
  const target = Math.max(2, Math.round(W / Math.max(1, radius)));
  let cur = src, cw = W, ch = H;
  while (cw / 2 >= target) {
    const nw = Math.max(1, cw >> 1), nh = Math.max(1, ch >> 1);
    const n = document.createElement("canvas");
    n.width = nw;
    n.height = nh;
    const nx = n.getContext("2d");
    nx.imageSmoothingQuality = "high";
    nx.drawImage(cur, 0, 0, nw, nh);
    cur = n; cw = nw; ch = nh;
  }
  const big = document.createElement("canvas");
  big.width = W;
  big.height = H;
  const bx = big.getContext("2d", { willReadFrequently: true });
  bx.imageSmoothingQuality = "high";
  bx.drawImage(cur, 0, 0, W, H);
  return bx.getImageData(0, 0, W, H).data;
}
