// charts.js — tiny dependency-free SVG trend chart with target band + hover/tap tooltip.
import { PARAMS } from "./insights.js";

const NS = "http://www.w3.org/2000/svg";
function el(name, attrs = {}, text) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}

const fmtDate = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export function renderChart(container, points, opts = {}) {
  container.innerHTML = "";
  const param = opts.param || "nitrate";
  const meta = PARAMS[param] || { short: param, unit: "", decimals: 2 };
  const target = opts.target;
  const markers = opts.markers || []; // [{t, label}]
  const W = Math.max(300, container.clientWidth || 640);
  const H = opts.height || (W < 480 ? 240 : 300);
  const m = { l: 48, r: 16, t: 16, b: 34 };
  const svg = el("svg", { viewBox: "0 0 " + W + " " + H, width: "100%", height: H, role: "img", "aria-label": meta.short + " trend chart", class: "chart-svg" });
  container.appendChild(svg);

  if (!points.length) {
    svg.appendChild(el("text", { x: W / 2, y: H / 2, "text-anchor": "middle", class: "chart-empty" }, "No " + meta.short.toLowerCase() + " readings logged yet"));
    return;
  }

  const xs = points.map((p) => p.t);
  let x0 = Math.min(...xs), x1 = Math.max(...xs);
  if (x0 === x1) { x0 -= 86400000; x1 += 86400000; }
  const vals = points.map((p) => p.v);
  let y0 = Math.min(...vals), y1 = Math.max(...vals);
  if (target) { y0 = Math.min(y0, target[0]); y1 = Math.max(y1, Math.min(target[1], y1 + (target[1] - target[0]) || target[1])); }
  if (param === "ammonia" || param === "nitrite") { y0 = 0; y1 = Math.max(y1, 0.5); }
  const pad = (y1 - y0) * 0.15 || Math.max(Math.abs(y1) * 0.1, 0.5);
  y0 -= pad; y1 += pad;
  if (["ammonia", "nitrite", "nitrate", "phosphate", "gh", "kh", "tds", "calcium", "magnesium", "alk"].includes(param) && y0 < 0) y0 = 0;

  const X = (t) => m.l + ((t - x0) / (x1 - x0)) * (W - m.l - m.r);
  const Y = (v) => m.t + (1 - (v - y0) / (y1 - y0)) * (H - m.t - m.b);

  // grid + y labels
  const ticks = 4;
  for (let i = 0; i <= ticks; i++) {
    const v = y0 + ((y1 - y0) * i) / ticks;
    const y = Y(v);
    svg.appendChild(el("line", { x1: m.l, x2: W - m.r, y1: y, y2: y, class: "chart-grid" }));
    const dec = meta.decimals > 2 ? 4 : Math.max(meta.decimals, (y1 - y0) < 1 ? 2 : 0);
    svg.appendChild(el("text", { x: m.l - 6, y: y + 4, "text-anchor": "end", class: "chart-axis" }, String(Number(v.toFixed(dec)))));
  }
  // x labels
  const nLab = Math.min(points.length, W < 480 ? 4 : 6);
  for (let i = 0; i < nLab; i++) {
    const t = x0 + ((x1 - x0) * i) / Math.max(1, nLab - 1);
    svg.appendChild(el("text", { x: X(t), y: H - 10, "text-anchor": i === 0 ? "start" : i === nLab - 1 ? "end" : "middle", class: "chart-axis" }, fmtDate(t)));
  }

  // target band
  if (target && (target[1] > target[0] || target[1] === 0)) {
    const top = Math.min(target[1], y1), bot = Math.max(target[0], y0);
    if (target[1] === target[0]) {
      svg.appendChild(el("line", { x1: m.l, x2: W - m.r, y1: Y(target[1]), y2: Y(target[1]), class: "chart-target-line" }));
    } else if (top >= bot) {
      svg.appendChild(el("rect", { x: m.l, y: Y(top), width: W - m.l - m.r, height: Math.max(1, Y(bot) - Y(top)), class: "chart-band" }));
      svg.appendChild(el("text", { x: W - m.r - 4, y: Y(top) + 12, "text-anchor": "end", class: "chart-band-label" }, "target " + target[0] + "–" + target[1] + (meta.unit ? " " + meta.unit : "")));
    }
  }

  // maintenance markers (water changes)
  for (const mk of markers) {
    if (mk.t < x0 || mk.t > x1) continue;
    const x = X(mk.t);
    svg.appendChild(el("line", { x1: x, x2: x, y1: m.t, y2: H - m.b, class: "chart-marker" }));
    svg.appendChild(el("text", { x: x + 3, y: H - m.b - 4, class: "chart-marker-label" }, mk.label || ""));
  }

  // area + line
  const d = points.map((p, i) => (i ? "L" : "M") + X(p.t).toFixed(1) + " " + Y(p.v).toFixed(1)).join(" ");
  if (points.length > 1) {
    svg.appendChild(el("path", { d: d + " L" + X(points[points.length - 1].t).toFixed(1) + " " + (H - m.b) + " L" + X(points[0].t).toFixed(1) + " " + (H - m.b) + " Z", class: "chart-area" }));
    svg.appendChild(el("path", { d, class: "chart-line" }));
  }
  const dots = points.map((p) => {
    const out = target && (p.v < target[0] - 1e-9 || p.v > target[1] + 1e-9);
    const c = el("circle", { cx: X(p.t), cy: Y(p.v), r: 4.5, class: "chart-dot" + (out ? " out" : "") });
    svg.appendChild(c);
    return c;
  });

  // tooltip
  const tip = document.createElement("div");
  tip.className = "chart-tip";
  tip.hidden = true;
  container.appendChild(tip);
  const guide = el("line", { y1: m.t, y2: H - m.b, class: "chart-guide" });
  guide.style.display = "none";
  svg.appendChild(guide);

  function show(clientX) {
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * W;
    let best = 0, bd = Infinity;
    points.forEach((p, i) => { const dd = Math.abs(X(p.t) - sx); if (dd < bd) { bd = dd; best = i; } });
    const p = points[best];
    guide.setAttribute("x1", X(p.t)); guide.setAttribute("x2", X(p.t)); guide.style.display = "";
    dots.forEach((c, i) => c.classList.toggle("active", i === best));
    const inBand = target ? (p.v >= target[0] && p.v <= target[1]) : null;
    tip.innerHTML = "<strong>" + new Date(p.t).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + "</strong><br>" +
      meta.short + ": " + Number(p.v.toFixed(meta.decimals > 2 ? 4 : 2)) + (meta.unit ? " " + meta.unit : "") +
      (inBand == null ? "" : inBand ? ' <span class="ok">✓ in range</span>' : ' <span class="bad">outside target</span>') +
      (p.notes ? "<br><em>" + String(p.notes).replace(/[<>&]/g, "") + "</em>" : "");
    tip.hidden = false;
    const cx = (X(p.t) / W) * rect.width;
    tip.style.left = Math.max(4, Math.min(rect.width - tip.offsetWidth - 4, cx - tip.offsetWidth / 2)) + "px";
    tip.style.top = Math.max(0, (Y(p.v) / H) * rect.height - tip.offsetHeight - 12) + "px";
  }
  svg.addEventListener("pointermove", (e) => show(e.clientX));
  svg.addEventListener("pointerdown", (e) => show(e.clientX));
  svg.addEventListener("pointerleave", () => { tip.hidden = true; guide.style.display = "none"; dots.forEach((c) => c.classList.remove("active")); });
}
