// Hero background: slow-flowing aurora ribbons rendered with a WebGL shader.
// Colours follow the theme tokens; the pointer gently bends the flow.
const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform vec3 uBg;
uniform float uLight;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.02 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  float t = uTime * 0.05;
  vec2 m = (uMouse - 0.5) * 0.8;

  // domain-warped noise -> soft flowing ribbons
  vec2 q = vec2(fbm(p * 1.3 + vec2(t, -t)), fbm(p * 1.3 + vec2(-t * 0.8, t * 1.1) + 5.2));
  vec2 r = vec2(fbm(p * 1.1 + 2.2 * q + vec2(1.7, 9.2) + t * 1.4 + m),
                fbm(p * 1.1 + 2.2 * q + vec2(8.3, 2.8) - t * 1.1 + m));
  float f = fbm(p * 1.0 + 2.6 * r);

  // stretched curtains (aurora feel)
  float curtain = 0.5 + 0.5 * sin((p.x + r.y * 1.6) * 3.2 + t * 6.0);
  curtain = pow(curtain, 3.0);

  // violet edges -> blue body -> cyan highlights
  vec3 col = mix(uC2, uC1, smoothstep(0.35, 0.65, r.x + (uv.x - 0.5) * 0.4));
  col = mix(col, uC3, smoothstep(0.62, 0.9, f) * 0.85);

  // keep lots of dark space: only the brighter parts of the noise glow
  float intensity = smoothstep(0.42, 0.88, f) * 0.85 + curtain * smoothstep(0.38, 0.8, f) * 0.7;

  // ribbons live in the upper part of the hero and fade out toward the bottom
  float fall = smoothstep(0.15, 1.0, uv.y) * (0.55 + 0.45 * smoothstep(0.0, 0.8, uv.x));
  intensity *= fall;

  // pointer glow
  vec2 d = (uv - uMouse) * vec2(aspect, 1.0);
  intensity += 0.12 * exp(-dot(d, d) * 6.0);

  float strength = mix(0.95, 0.5, uLight);
  vec3 c = mix(uBg, col, clamp(intensity * strength, 0.0, 1.0));

  // vignette (dark theme only)
  float vig = smoothstep(1.25, 0.25, length((uv - vec2(0.55, 0.5)) * vec2(1.0, 1.2)));
  c = mix(c, c * vig, 1.0 - uLight);

  // fine dithering to avoid banding
  c += (hash(gl_FragCoord.xy + uTime) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}
`;

export function initAurora(canvas) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const gl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: false, alpha: false });
  if (!gl) {
    canvas.hidden = true;
    return { refreshColors() {} };
  }
  canvas.closest(".hero")?.classList.add("has-aurora");

  const prog = link(gl, VERT, FRAG);
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const U = {};
  ["uRes", "uTime", "uMouse", "uC1", "uC2", "uC3", "uBg", "uLight"].forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));

  // render at reduced resolution — aurora is soft, so this is invisible and much cheaper
  const SCALE = 0.5;
  function resize() {
    const w = Math.max(1, Math.round(canvas.clientWidth * SCALE));
    const h = Math.max(1, Math.round(canvas.clientHeight * SCALE));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.uniform2f(U.uRes, w, h);
  }

  function refreshColors() {
    const s = getComputedStyle(document.documentElement);
    const v = (name, fb) => hexToRgb(s.getPropertyValue(name).trim() || fb);
    const light = document.documentElement.dataset.theme === "light";
    gl.uniform3fv(U.uC1, v("--acid", "#2e8bff"));
    gl.uniform3fv(U.uC2, v("--violet", "#5b5cff"));
    gl.uniform3fv(U.uC3, v("--cyan", "#2ee6ff"));
    gl.uniform3fv(U.uBg, v("--bg", "#06060a"));
    gl.uniform1f(U.uLight, light ? 1 : 0);
    if (reduce) draw(8);
  }

  const mouse = { x: 0.7, y: 0.6, tx: 0.7, ty: 0.6 };
  canvas.parentElement.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.tx = (e.clientX - r.left) / r.width;
    mouse.ty = 1 - (e.clientY - r.top) / r.height;
  });
  canvas.parentElement.addEventListener("pointerleave", () => { mouse.tx = 0.7; mouse.ty = 0.6; });

  const start = performance.now();
  function draw(time) {
    mouse.x += (mouse.tx - mouse.x) * 0.04;
    mouse.y += (mouse.ty - mouse.y) * 0.04;
    gl.uniform1f(U.uTime, time);
    gl.uniform2f(U.uMouse, mouse.x, mouse.y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  let running = false, raf = 0;
  function loop(now) {
    if (!running) return;
    draw((now - start) / 1000);
    raf = requestAnimationFrame(loop);
  }
  function play() { if (!running && !reduce) { running = true; raf = requestAnimationFrame(loop); } }
  function pause() { running = false; cancelAnimationFrame(raf); }

  resize();
  refreshColors();
  if (reduce) draw(8);
  else play();

  window.addEventListener("resize", () => { resize(); if (reduce) draw(8); });
  new IntersectionObserver(([e]) => (e.isIntersecting ? play() : pause())).observe(canvas);
  document.addEventListener("visibilitychange", () => (document.hidden ? pause() : play()));

  return { refreshColors };
}

function link(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

function hexToRgb(hex) {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
