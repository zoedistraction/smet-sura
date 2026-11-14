// Custom cursor, magnetic buttons, 3D tilt cards, toast.
const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function initCursor() {
  if (!fine) return;
  const root = document.querySelector(".cursor");
  const ring = root.querySelector(".cursor__ring");
  const label = root.querySelector(".cursor__label");
  document.body.classList.add("has-cursor");
  let mx = -100, my = -100, rx = -100, ry = -100;

  let first = true;
  window.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    mx = e.clientX;
    my = e.clientY;
    if (first) { rx = mx; ry = my; first = false; } // no fly-in from the corner
    root.classList.remove("is-away");
  });
  window.addEventListener("pointerdown", () => root.classList.add("is-down"));
  const release = () => root.classList.remove("is-down");
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  window.addEventListener("blur", release);
  // while dragging a file or selected text the browser stops sending pointermove,
  // so keep following the drag position too
  window.addEventListener("dragover", (e) => { mx = e.clientX; my = e.clientY; });
  window.addEventListener("dragend", release);
  document.documentElement.addEventListener("mouseleave", () => root.classList.add("is-away"));
  window.addEventListener("blur", () => root.classList.add("is-away"));

  (function tick() {
    // follow tightly so the ring never feels detached from the real cursor
    rx += (mx - rx) * 0.45;
    ry += (my - ry) * 0.45;
    ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
    requestAnimationFrame(tick);
  })();

  document.addEventListener("pointerover", (e) => {
    const labelled = e.target.closest("[data-cursor]");
    const hov = e.target.closest("a, button, label, input, [data-magnetic], .member");
    if (labelled && !labelled.closest(".is-hidden-drop")) {
      label.textContent = labelled.dataset.cursor;
      root.classList.add("is-label");
      root.classList.remove("is-hover");
    } else {
      root.classList.remove("is-label");
      root.classList.toggle("is-hover", !!hov);
    }
  });
}

export function initMagnetic(scope = document) {
  if (!fine || reduce) return;
  scope.querySelectorAll("[data-magnetic]").forEach((el) => {
    if (el.__mag) return;
    el.__mag = true;
    const strength = 0.3;
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left - r.width / 2) * strength;
      const y = (e.clientY - r.top - r.height / 2) * strength;
      el.style.transform = `translate(${x}px, ${y}px)`;
    });
    el.addEventListener("pointerleave", () => {
      el.style.transition = "transform .6s cubic-bezier(.22,1,.36,1)";
      el.style.transform = "";
      setTimeout(() => (el.style.transition = ""), 600);
    });
  });
}

export function attachTilt(el, max = 10, glare = true) {
  if (!fine || reduce) return;
  el.addEventListener("pointermove", (e) => {
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.classList.add("is-tilting");
    el.style.setProperty("--ry", `${(px - 0.5) * max * 2}deg`);
    el.style.setProperty("--rx", `${(0.5 - py) * max * 2}deg`);
    if (glare) {
      el.style.setProperty("--gx", `${px * 100}%`);
      el.style.setProperty("--gy", `${py * 100}%`);
    }
  });
  el.addEventListener("pointerleave", () => {
    el.classList.remove("is-tilting");
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  });
}

export function initTilt(scope = document) {
  scope.querySelectorAll("[data-tilt]").forEach((el) => attachTilt(el));
}

let toastTimer;
export function toast(msg, ms = 2600) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("is-show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("is-show"), ms);
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Shared drag & drop wiring for <label class="drop">
export function wireDrop(label, input, onFiles) {
  ["dragenter", "dragover"].forEach((t) =>
    label.addEventListener(t, (e) => { e.preventDefault(); label.classList.add("is-over"); })
  );
  ["dragleave", "drop"].forEach((t) =>
    label.addEventListener(t, (e) => { e.preventDefault(); label.classList.remove("is-over"); })
  );
  label.addEventListener("drop", (e) => {
    const files = [...(e.dataTransfer?.files || [])];
    if (files.length) onFiles(files);
  });
  input.addEventListener("change", () => {
    const files = [...input.files];
    input.value = "";
    if (files.length) onFiles(files);
  });
}

/* ---------- Ctrl+V router ----------
   Each tool registers its section; a pasted image goes to the registered section that
   covers the most of the viewport. If none is on screen, the default tool (background removal) gets it. */
const pasteTargets = [];
export function onPaste(sectionId, handler, { isDefault = false } = {}) {
  pasteTargets.push({ sectionId, handler, isDefault });
  if (pasteTargets.length > 1) return;
  window.addEventListener("paste", (e) => {
    const t = e.target;
    if (t && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && t.type !== "file") || t.isContentEditable)) {
      // text fields keep normal paste unless the clipboard holds only an image
      if (e.clipboardData?.types?.includes("text/plain")) return;
    }
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
    if (!item) return;
    const file = item.getAsFile();
    if (!file) return;
    e.preventDefault();
    let best = null, bestVis = 0;
    for (const p of pasteTargets) {
      const r = document.getElementById(p.sectionId)?.getBoundingClientRect();
      if (!r) continue;
      const vis = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      if (vis > bestVis) { bestVis = vis; best = p; }
    }
    if (!best || bestVis < innerHeight * 0.2) best = pasteTargets.find((p) => p.isDefault) || best;
    best?.handler(file, best.sectionId);
  });
}
