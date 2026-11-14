import QRCodeStyling from "qr-code-styling";
import { toast } from "../fx/interact.js";
import { initSeg, initChips } from "../fx/seg.js";

const PRESETS = {
  acid: { c1: "#2e8bff", c2: "#2ee6ff", bg: "#0b0b10", dot: "square" },
  neon: { c1: "#8a5cff", c2: "#ff3d7f", bg: "#0b0b10", dot: "dots" },
  ocean: { c1: "#1e4bd8", c2: "#00b8d9", bg: "#ffffff", dot: "classy-rounded" },
  classic: { c1: "#111111", c2: "#111111", bg: "#ffffff", dot: "square" },
};

export function initQr() {
  const $ = (id) => document.getElementById(id);
  const host = $("qr-canvas");
  const st = { type: "text", dot: "square", logo: null };

  const qr = new QRCodeStyling({
    width: 1024,
    height: 1024,
    type: "canvas",
    margin: 40,
    qrOptions: { errorCorrectionLevel: "H" },
    imageOptions: { margin: 10, imageSize: 0.32, hideBackgroundDots: true, crossOrigin: "anonymous" },
  });
  qr.append(host);

  initSeg($("qr-types"), (b) => {
    st.type = b.dataset.type;
    $("qr-text-fields").hidden = st.type !== "text";
    $("qr-wifi-fields").hidden = st.type !== "wifi";
    $("qr-caption-type").textContent = st.type === "wifi" ? "WIFI" : "LINK";
    update(true);
  });
  const dotGroup = $("qr-dots");
  initChips(dotGroup, (c) => { st.dot = c.dataset.dot; update(true); });

  ["qr-text", "qr-ssid", "qr-pass"].forEach((id) => $(id).addEventListener("input", () => update()));
  ["qr-c1", "qr-c2", "qr-bg"].forEach((id) => $(id).addEventListener("input", () => update()));

  $("qr-presets").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-preset]");
    if (!b) return;
    const p = PRESETS[b.dataset.preset];
    $("qr-c1").value = p.c1;
    $("qr-c2").value = p.c2;
    $("qr-bg").value = p.bg;
    st.dot = p.dot;
    dotGroup.querySelectorAll("button").forEach((c) => c.classList.toggle("is-active", c.dataset.dot === p.dot));
    update(true);
  });

  $("qr-logo").addEventListener("change", (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      st.logo = r.result;
      $("qr-logo-clear").hidden = false;
      update(true);
    };
    r.readAsDataURL(f);
  });
  $("qr-logo-clear").addEventListener("click", () => {
    st.logo = null;
    $("qr-logo-clear").hidden = true;
    update(true);
  });

  function data() {
    if (st.type === "wifi") {
      const esc = (s) => s.replace(/([\\;,:"])/g, "\\$1");
      const ssid = $("qr-ssid").value.trim();
      const pass = $("qr-pass").value;
      return `WIFI:T:${pass ? "WPA" : "nopass"};S:${esc(ssid || "SMET_Lab")};P:${esc(pass)};;`;
    }
    return $("qr-text").value.trim() || "https://smet-sura.online/";
  }

  let t;
  function update(bump = false) {
    clearTimeout(t);
    t = setTimeout(() => {
      const c1 = $("qr-c1").value, c2 = $("qr-c2").value, bg = $("qr-bg").value;
      const gradient = { type: "linear", rotation: Math.PI / 4, colorStops: [{ offset: 0, color: c1 }, { offset: 1, color: c2 }] };
      const square = st.dot === "square";
      qr.update({
        data: data(),
        image: st.logo || undefined,
        dotsOptions: { type: st.dot, gradient },
        cornersSquareOptions: { type: square ? "square" : "extra-rounded", gradient },
        cornersDotOptions: { type: square ? "square" : "dot", color: c1 },
        backgroundOptions: { color: bg },
      });
      if (bump) {
        host.classList.remove("is-bump");
        void host.offsetWidth;
        host.classList.add("is-bump");
      }
    }, bump ? 0 : 120);
  }

  $("qr-png").addEventListener("click", () => { qr.download({ name: "smetsura-qr", extension: "png" }); toast("ดาวน์โหลด QR Code เรียบร้อยแล้ว"); });
  $("qr-svg").addEventListener("click", () => { qr.download({ name: "smetsura-qr", extension: "svg" }); toast("ดาวน์โหลด QR Code เรียบร้อยแล้ว"); });

  update();
}
