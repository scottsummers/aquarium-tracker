// app.js — UI layer. All math lives in units.js / dosing.js / insights.js.
import * as U from "./units.js";
import * as D from "./dosing.js";
import * as I from "./insights.js";
import { renderChart } from "./charts.js";
import { createDemoState, createEmptyTank, validateState, STORAGE_KEY, SCHEMA_VERSION } from "./demo.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = (p) => p + "-" + Math.random().toString(36).slice(2, 9);

let catalog = [];
let state = loadState();
const ui = {
  tab: "dashboard",
  dashParam: null,
  metricsParam: null,
  chemId: null,
  chemRateId: null,
  chemQuery: "",
  chemCategory: "",
  chemMine: false,
  doseUnit: null,
  changePct: null,
  customPct: false,
  convCat: "volume",
  histFilter: "all",
};

// ---------------- storage ----------------
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const obj = JSON.parse(raw);
      if (!validateState(obj) && obj.tanks.length) return obj;
    }
  } catch (e) { console.warn("Could not load saved data", e); }
  return createDemoState();
}
function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { toast("Could not save to localStorage"); }
}
function activeTank() {
  let t = state.tanks.find((x) => x.id === state.activeTankId);
  if (!t) { t = state.tanks[0]; state.activeTankId = t?.id; }
  return t;
}
function tankVolumeGal(t) { return U.convertVolume(Number(t.volume) || 0, t.volumeUnit || "gal_us", "gal_us"); }

// ---------------- helpers ----------------
let toastTimer;
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}
const fmtDate = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const fmtDateTime = (d) => new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
function localDateInput(d = new Date()) { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); }
function localTimeInput(d = new Date()) { return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
function combineDateTime(dateStr, timeStr) {
  if (!dateStr) return new Date().toISOString();
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = (timeStr || "12:00").split(":").map(Number);
  return new Date(y, m - 1, d, hh || 0, mm || 0).toISOString();
}
function daysAgo(d) { return Math.floor((Date.now() - new Date(d).getTime()) / 86400000); }
function fmtParam(v, p) { const dec = I.PARAMS[p]?.decimals ?? 2; return String(Number(Number(v).toFixed(dec))); }
function volLabel(t) {
  const u = U.VOLUME_UNITS[t.volumeUnit] || U.VOLUME_UNITS.gal_us;
  const alt = t.volumeUnit === "L" ? U.convertVolume(t.volume, "L", "gal_us").toFixed(1) + " US gal" : U.convertVolume(t.volume, t.volumeUnit, "L").toFixed(0) + " L";
  return t.volume + " " + u.short + " (" + alt + ")";
}
function download(filename, text) {
  const blob = new Blob([text], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

const MAINT_TYPES = {
  water_change: { label: "Water change", ico: "💧" },
  filter: { label: "Filter maintenance", ico: "🧽" },
  dose: { label: "Chemical dose", ico: "🧪" },
  equipment: { label: "Equipment check", ico: "🔧" },
  livestock: { label: "Livestock / plant note", ico: "🐟" },
};

// ---------------- tabs ----------------
function setTab(tab, push = true) {
  ui.tab = tab;
  $$(".tab").forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle("active", on); b.setAttribute("aria-selected", on); });
  $$(".panel").forEach((p) => { p.hidden = p.id !== "panel-" + tab; });
  if (push) history.replaceState(null, "", "#" + tab);
  renderActive();
  window.scrollTo({ top: 0 });
}
function renderActive() {
  renderTankSelect();
  if (ui.tab === "dashboard") renderDashboard();
  if (ui.tab === "chemicals") renderChemicals();
  if (ui.tab === "converter") renderConverter();
  if (ui.tab === "metrics") renderMetrics();
}

function renderTankSelect() {
  const sel = $("#tank-select");
  sel.innerHTML = state.tanks.map((t) => '<option value="' + esc(t.id) + '"' + (t.id === state.activeTankId ? " selected" : "") + ">" + esc(t.name) + "</option>").join("");
}

// ---------------- dashboard ----------------
function paramsForTank(t) { return I.paramsForType(t.type); }

function paramSwitch(container, current, onPick) {
  const t = activeTank();
  container.innerHTML = paramsForTank(t).map((p) => '<button type="button" class="chip' + (p === current ? " active" : "") + '" data-param="' + p + '">' + esc(I.PARAMS[p].short) + "</button>").join("");
  $$("button", container).forEach((b) => b.addEventListener("click", () => onPick(b.dataset.param)));
}

function chartFor(container, param) {
  const t = activeTank();
  const pts = I.series(t.logs, param).map((p) => {
    const log = t.logs.find((l) => l.date === p.date);
    return { ...p, notes: log?.notes };
  });
  const markers = (t.maintenance || []).filter((m) => m.type === "water_change").map((m) => ({ t: new Date(m.date).getTime(), label: (m.percent ? m.percent + "%" : "") }));
  renderChart(container, pts, { param, target: (t.targets || {})[param], markers });
}

function defaultParam(t) {
  const ps = paramsForTank(t);
  return ps.includes("nitrate") ? "nitrate" : ps[0];
}

function renderDashboard() {
  const t = activeTank();
  if (!t) return;
  const res = I.analyzeTank(t);
  const typeLabel = I.TANK_TYPES[t.type]?.label || t.type;
  $("#tank-hero").innerHTML =
    '<div><h2>' + esc(t.name) + '</h2><div class="hero-meta"><span class="pill">' + esc(typeLabel) + '</span><span class="pill alt">' + esc(volLabel(t)) + "</span>" +
    (t.dimensions ? '<span class="pill">' + esc(t.dimensions) + "</span>" : "") +
    '<span class="pill">' + t.logs.length + " tests · " + t.maintenance.length + " maintenance entries</span></div>" +
    (t.notes ? '<p class="hero-notes">' + esc(t.notes) + "</p>" : "") + "</div>" +
    '<div class="hero-actions"><button class="btn secondary" data-goto="chemicals" type="button">🧪 Dose calculator</button><button class="btn primary" data-goto="metrics" type="button">＋ Log test</button></div>';

  // health gauge
  const score = res.score;
  const R = 54, C = 2 * Math.PI * R;
  const frac = score == null ? 0 : score / 100;
  const color = score == null ? "#9bb8c5" : score >= 85 ? "#1f8a4c" : score >= 65 ? "#d08a00" : "#c0322b";
  const lastTest = I.sortedLogs(t.logs).slice(-1)[0];
  const lastWC = [...t.maintenance].filter((m) => m.type === "water_change").sort((a, b) => new Date(b.date) - new Date(a.date))[0];
  const crit = res.insights.filter((i) => i.severity === "critical").length;
  const warn = res.insights.filter((i) => i.severity === "warning").length;
  $("#health-card").innerHTML =
    '<div class="health"><div class="gauge"><svg viewBox="0 0 132 132" width="100%" height="100%" aria-hidden="true"><circle class="track" cx="66" cy="66" r="' + R + '" fill="none" stroke-width="12"/><circle class="val" cx="66" cy="66" r="' + R + '" fill="none" stroke-width="12" stroke="' + color + '" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - frac)).toFixed(1) + '"/></svg>' +
    '<div class="gauge-text"><strong>' + (score == null ? "—" : score) + '</strong><span>health score</span></div></div>' +
    '<div class="health-info"><h2>Tank health</h2><span class="status-badge status-' + esc(res.status.split(" ")[0]) + '">' + esc(res.status) + "</span>" +
    '<div class="health-stats"><div><span>Last test</span>' + (lastTest ? (daysAgo(lastTest.date) <= 0 ? "Today" : daysAgo(lastTest.date) + " days ago") : "—") + "</div>" +
    '<div><span>Last water change</span>' + (lastWC ? (daysAgo(lastWC.date) <= 0 ? "Today" : daysAgo(lastWC.date) + " days ago") : "—") + "</div>" +
    "<div><span>Critical alerts</span>" + crit + "</div><div><span>Warnings</span>" + warn + "</div></div></div></div>";

  $("#insight-count").textContent = res.insights.length + " item" + (res.insights.length === 1 ? "" : "s") + ", prioritized";
  const sevLabel = { critical: "Critical", warning: "Warning", info: "Info", good: "Good" };
  $("#insights-list").innerHTML = res.insights.map((i) =>
    '<article class="insight ' + i.severity + '"><div class="insight-title"><span class="sev">' + sevLabel[i.severity] + "</span><span>" + esc(i.title) + "</span></div><p>" + esc(i.detail) + "</p>" +
    (i.actions && i.actions.length ? "<ul>" + i.actions.map((a) => "<li>" + esc(a) + "</li>").join("") + "</ul>" : "") + "</article>").join("");

  if (!ui.dashParam || !paramsForTank(t).includes(ui.dashParam)) ui.dashParam = defaultParam(t);
  paramSwitch($("#dash-param-switch"), ui.dashParam, (p) => { ui.dashParam = p; renderDashboard(); });
  chartFor($("#dash-chart"), ui.dashParam);

  // latest readings
  $("#latest-grid").innerHTML = paramsForTank(t).map((p) => {
    const lv = res.latest[p];
    const tg = (t.targets || {})[p];
    const meta = I.PARAMS[p];
    if (!lv) return '<div class="latest"><div class="k">' + esc(meta.short) + '</div><div class="v">—</div><div class="t">no data</div></div>';
    let cls = "";
    if (tg && (lv.v < tg[0] || lv.v > tg[1])) cls = (p === "ammonia" || p === "nitrite") ? " crit" : " out";
    const tr = res.trends[p];
    let trendHtml = "";
    if (tr) {
      const pw = tr.perWeek;
      const eps = Math.max(Math.abs(tr.last.v) * 0.02, meta.decimals >= 4 ? 0.0003 : 0.05);
      const dir = pw > eps ? "up" : pw < -eps ? "down" : "flat";
      trendHtml = ' · <span class="trend ' + dir + '">' + (dir === "up" ? "▲" : dir === "down" ? "▼" : "▶") + " " + (pw > 0 ? "+" : "") + fmtParam(pw, p) + "/wk</span>";
    }
    return '<button type="button" class="latest' + cls + '" data-chart-param="' + p + '"><div class="k">' + esc(meta.short) + '</div><div class="v">' + fmtParam(lv.v, p) + (meta.unit ? " <small>" + esc(meta.unit) + "</small>" : "") + '</div><div class="t">' +
      (tg ? "target " + tg[0] + "–" + tg[1] : "") + trendHtml + "</div></button>";
  }).join("");
  $$("[data-chart-param]").forEach((b) => b.addEventListener("click", () => { ui.dashParam = b.dataset.chartParam; renderDashboard(); $("#dash-chart").scrollIntoView({ behavior: "smooth", block: "center" }); }));

  // recent activity
  const items = [
    ...t.logs.map((l) => ({ date: l.date, ico: "📈", title: "Water test", detail: paramsForTank(t).filter((p) => l.values?.[p] != null && l.values[p] !== "").slice(0, 5).map((p) => I.PARAMS[p].short + " " + fmtParam(l.values[p], p)).join(" · ") + (l.notes ? " — " + l.notes : "") })),
    ...t.maintenance.map((m) => ({ date: m.date, ico: MAINT_TYPES[m.type]?.ico || "•", title: MAINT_TYPES[m.type]?.label || m.type, detail: [m.type === "water_change" && m.percent ? m.percent + "%" : "", m.chemical ? m.chemical + (m.amount ? " — " + m.amount : "") : "", m.notes && m.notes !== (m.percent + "% water change") ? m.notes : ""].filter(Boolean).join(" · ") })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 8);
  $("#recent-activity").innerHTML = items.length ? items.map((it) => '<li><span class="ico">' + it.ico + '</span><div><strong>' + esc(it.title) + "</strong> " + esc(it.detail) + '<div class="when">' + esc(fmtDateTime(it.date)) + "</div></div></li>").join("") : '<li><span class="ico">🗒️</span><div>No activity yet.</div></li>';
}

// ---------------- chemicals ----------------
function allChemicals(t) {
  return [...catalog, ...((t && t.customChemicals) || []).map((c) => ({ ...c, custom: true }))];
}
function findChem(id) { return allChemicals(activeTank()).find((c) => c.id === id); }

function doseUnitFor(chem) {
  const opts = D.doseUnitOptions(chem.form, { capMl: state.settings.capMl });
  const pref = ui.doseUnit && opts.some((o) => o.key === ui.doseUnit) ? ui.doseUnit : (chem.form === "dry" ? state.settings.doseUnitDry : state.settings.doseUnitLiquid);
  return opts.some((o) => o.key === pref) ? pref : opts[0].key;
}

function unitShort(key, form) {
  if (form === "dry") return U.MASS_UNITS[key]?.short || key;
  return U.dosingUnits(state.settings.capMl)[key]?.short || key;
}

function fmtDose(v) {
  if (!Number.isFinite(v)) return "—";
  if (v === 0) return "0";
  if (v >= 100) return v.toFixed(0);
  if (v >= 10) return v.toFixed(1);
  if (v >= 1) return v.toFixed(2).replace(/0$/, "");
  return U.formatNumber(v, 3);
}

function doseAlternates(native, nativeUnit, form, chosen) {
  const keys = form === "dry" ? ["g", "tsp_dry", "oz"] : ["mL", "drops", nativeUnit === "mL" && native >= 2 ? "cap_seachem" : "tsp", "tsp"];
  const out = [];
  for (const k of [...new Set(keys)]) {
    if (k === chosen) continue;
    try {
      const v = D.convertDose(native, nativeUnit, k, { capMl: state.settings.capMl });
      out.push(fmtDose(v) + " " + unitShort(k, form) + (k === "tsp_dry" ? "*" : ""));
    } catch (e) { /* skip */ }
    if (out.length >= 3) break;
  }
  return out;
}

function renderChemicals() {
  const t = activeTank();
  $("#inv-tank-name").textContent = t.name;
  const catSel = $("#chem-category");
  if (catSel.options.length <= 1) {
    const cats = [...new Set(catalog.map((c) => c.category))];
    catSel.innerHTML = '<option value="">All categories</option>' + cats.map((c) => "<option>" + esc(c) + "</option>").join("");
  }
  const all = allChemicals(t);
  let list = D.searchChemicals(all, ui.chemQuery, ui.chemCategory);
  if (ui.chemMine) list = list.filter((c) => t.chemicals.includes(c.id));
  $("#chem-count").textContent = list.length + " of " + all.length;
  if (!ui.chemId || !findChem(ui.chemId)) ui.chemId = (t.chemicals.find((id) => findChem(id))) || catalog[0]?.id;
  $("#chem-list").innerHTML = list.length ? list.map((c) =>
    '<li><button type="button" class="chem-item' + (c.id === ui.chemId ? " active" : "") + '" data-chem="' + esc(c.id) + '">' +
    (t.chemicals.includes(c.id) ? '<span class="mine">★ mine</span>' : "") +
    '<span class="n">' + esc(c.name) + '</span><span class="b">' + esc(c.brand) + " · " + esc(c.category) + (c.custom ? " · custom" : "") + "</span></button></li>").join("")
    : '<li class="muted small" style="padding:.5rem">No catalog match. Try <button class="btn small secondary" type="button" id="no-match-custom">Pull / Parse custom dosing</button></li>';
  $$("[data-chem]").forEach((b) => b.addEventListener("click", () => { ui.chemId = b.dataset.chem; ui.chemRateId = null; renderChemicals(); if (window.innerWidth < 900) $("#chem-detail").scrollIntoView({ behavior: "smooth" }); }));
  $("#no-match-custom")?.addEventListener("click", () => openCustom(ui.chemQuery));
  renderChemDetail();
  renderInventory();
}

function renderChemDetail() {
  const t = activeTank();
  const c = findChem(ui.chemId);
  const box = $("#chem-detail");
  if (!c) { box.innerHTML = '<div class="card">Select a chemical.</div>'; return; }
  const rate = c.rates.find((r) => r.id === ui.chemRateId) || D.defaultRate(c);
  const outUnit = doseUnitFor(c);
  const pct = ui.changePct ?? state.settings.waterChangePct ?? 25;
  const opts = { capMl: state.settings.capMl };
  const res = D.doseForTankAndChange(rate, Number(t.volume), t.volumeUnit, pct, outUnit, opts);
  const unitOpts = D.doseUnitOptions(c.form, opts);
  const mine = t.chemicals.includes(c.id);
  const form = c.form;
  const card = (label, d, vol, highlight) =>
    '<div class="dose-card' + (highlight ? " highlight" : "") + '"><div class="lbl">' + label + "</div>" +
    '<div class="big">' + fmtDose(d.value) + " <small>" + esc(unitShort(d.unit, form)) + "</small></div>" +
    '<div class="muted small">for ' + U.formatNumber(vol.value, 4) + " " + esc(vol.unit) + (d.unit !== d.nativeUnit ? " · " + fmtDose(d.native) + " " + esc(unitShort(d.nativeUnit, form)) : "") + "</div>" +
    '<div class="alts">' + doseAlternates(d.native, d.nativeUnit, form, d.unit).filter((a) => !(d.unit !== d.nativeUnit && a.startsWith(fmtDose(d.native) + " " + unitShort(d.nativeUnit, form)))).map((a) => "<span>≈ " + esc(a) + "</span>").join("") + "</div>" +
    '<div class="btn-row"><button class="btn small secondary" type="button" data-log-dose="' + (highlight ? "change" : "full") + '">Log dose now</button></div></div>';

  box.innerHTML =
    '<div class="card"><div class="detail-head"><div><h2>' + esc(c.brand) + " " + esc(c.name) + '</h2><div class="hero-meta"><span class="pill">' + esc(c.category) + '</span><span class="pill alt">' + (form === "dry" ? "Dry / powder" : "Liquid") + "</span>" +
    (c.waterTypes ? '<span class="pill">' + c.waterTypes.map(esc).join(", ") + "</span>" : "") + (c.custom ? '<span class="pill">custom</span>' : "") + "</div></div>" +
    '<button class="btn ' + (mine ? "ghost" : "secondary") + '" type="button" id="btn-toggle-mine">' + (mine ? "★ In my chemicals" : "☆ Add to my chemicals") + "</button></div>" +
    (c.rates.length > 1 ? '<div class="field" style="margin-top:.7rem"><label for="rate-select">Dosing scenario</label><select id="rate-select">' + c.rates.map((r) => '<option value="' + esc(r.id) + '"' + (r.id === rate.id ? " selected" : "") + ">" + esc(r.label) + "</option>").join("") + "</select></div>" : "") +
    '<div class="rate-box"><strong>Label rate:</strong> <q>' + esc(rate.labelText) + "</q>" +
    '<div class="muted small">= ' + rate.amount + " " + esc(unitShort(rate.amountUnit, form)) + " per " + rate.perVolume + " " + esc(U.VOLUME_UNITS[rate.perVolumeUnit].short) + " · " + esc(rate.label) + "</div></div>" +
    '<dl class="kv"><dt>Frequency</dt><dd>' + esc(c.frequency || "—") + "</dd><dt>Notes</dt><dd>" + esc(c.notes || "—") + "</dd>" +
    (c.sourceUrl ? '<dt>Source</dt><dd><a href="' + esc(c.sourceUrl) + '" target="_blank" rel="noopener noreferrer">Manufacturer / product page ↗</a></dd>' : "") + "</dl></div>" +
    '<div class="card"><div class="card-head"><h2>Dose for ' + esc(t.name) + '</h2><span class="muted small">' + esc(volLabel(t)) + "</span></div>" +
    '<div class="dose-controls">' +
    '<div class="field"><label for="dose-unit">Show dose in</label><select id="dose-unit">' + unitOpts.map((o) => '<option value="' + o.key + '"' + (o.key === outUnit ? " selected" : "") + ">" + esc(o.label) + "</option>").join("") + "</select></div>" +
    '<div class="field"><label>Water change size</label><div class="seg" id="pct-seg">' + [25, 50].map((p) => '<button type="button" class="seg-btn' + (!ui.customPct && Number(pct) === p ? " active" : "") + '" data-pct="' + p + '">' + p + "%</button>").join("") +
    '<button type="button" class="seg-btn' + (ui.customPct ? " active" : "") + '" data-pct="custom">Custom</button></div></div>' +
    (ui.customPct ? '<div class="field"><label for="pct-custom">Custom %</label><input type="number" id="pct-custom" min="0" max="100" step="1" value="' + pct + '" /></div>' : "") +
    '<div class="field"><label for="dose-tank-vol">Tank volume</label><div style="display:flex;gap:.35rem"><input type="number" id="dose-tank-vol" step="any" min="0" value="' + t.volume + '" /><select id="dose-tank-unit" style="width:auto">' + ["gal_us", "gal_uk", "L"].map((u) => '<option value="' + u + '"' + (u === t.volumeUnit ? " selected" : "") + ">" + U.VOLUME_UNITS[u].short + "</option>").join("") + "</select></div></div>" +
    "</div>" +
    '<div class="dose-results">' +
    card("Full tank volume", res.full, { value: t.volume, unit: U.VOLUME_UNITS[t.volumeUnit].short }, false) +
    card("Water change · " + res.changePercent + "%", res.change, { value: res.changeVolume, unit: U.VOLUME_UNITS[t.volumeUnit].short }, true) +
    "</div>" +
    (c.basis === "new_water" ? '<p class="muted small" style="margin:.6rem 0 0">This product is normally dosed on the <strong>new water</strong> added during a water change — use the water-change dose.</p>' : '<p class="muted small" style="margin:.6rem 0 0">This product is normally dosed on <strong>total tank volume</strong>.</p>') +
    (form === "dry" ? '<p class="muted small">* Dry teaspoons are approximate and depend on powder density.</p>' : '<p class="muted small">Drops assume 20 drops = 1 mL; drop size varies by dropper.</p>') +
    (c.concentrationBased ? '<p class="muted small">Concentration-based product: scale this amount by how much you need to raise the parameter.</p>' : "") +
    '<p class="small" style="margin:.5rem 0 0">⚠️ <strong>Always verify against your bottle label.</strong></p></div>';

  $("#rate-select")?.addEventListener("change", (e) => { ui.chemRateId = e.target.value; renderChemDetail(); });
  $("#dose-unit").addEventListener("change", (e) => { ui.doseUnit = e.target.value; renderChemDetail(); });
  $$("#pct-seg .seg-btn").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.pct === "custom") { ui.customPct = true; }
    else { ui.customPct = false; ui.changePct = Number(b.dataset.pct); }
    renderChemDetail();
  }));
  $("#pct-custom")?.addEventListener("input", (e) => { ui.changePct = Math.max(0, Math.min(100, Number(e.target.value) || 0)); updateDoseNumbers(); });
  const applyVol = () => {
    const v = Number($("#dose-tank-vol").value), u = $("#dose-tank-unit").value;
    if (v >= 0) { t.volume = v; t.volumeUnit = u; saveState(); renderChemDetail(); renderTankSelect(); }
  };
  $("#dose-tank-vol").addEventListener("change", applyVol);
  $("#dose-tank-unit").addEventListener("change", applyVol);
  $("#btn-toggle-mine").addEventListener("click", () => {
    if (mine) t.chemicals = t.chemicals.filter((id) => id !== c.id); else t.chemicals.push(c.id);
    saveState(); renderChemicals();
  });
  $$("[data-log-dose]").forEach((b) => b.addEventListener("click", () => {
    const which = b.dataset.logDose;
    const d = which === "change" ? res.change : res.full;
    t.maintenance.push({ id: uid("m"), date: new Date().toISOString(), type: "dose", chemicalId: c.id, chemical: c.brand + " " + c.name,
      amount: fmtDose(d.value) + " " + unitShort(d.unit, form), notes: which === "change" ? "Dosed for " + res.changePercent + "% water change" + (rate.label ? " (" + rate.label + ")" : "") : "Dosed for full tank" + (rate.label ? " (" + rate.label + ")" : "") });
    saveState();
    toast("Logged dose: " + c.name + " " + fmtDose(d.value) + " " + unitShort(d.unit, form));
  }));
}
function updateDoseNumbers() {
  // re-render detail but keep focus in custom % input
  const v = $("#pct-custom")?.value;
  renderChemDetail();
  const el = $("#pct-custom");
  if (el) { el.value = v; el.focus(); }
}

function renderInventory() {
  const t = activeTank();
  const items = t.chemicals.map((id) => findChem(id)).filter(Boolean);
  $("#inventory").innerHTML = items.length ? items.map((c) => {
    const rate = D.defaultRate(c);
    const outUnit = c.form === "dry" ? state.settings.doseUnitDry : state.settings.doseUnitLiquid;
    const res = D.doseForTankAndChange(rate, Number(t.volume), t.volumeUnit, ui.changePct ?? state.settings.waterChangePct ?? 25, outUnit, { capMl: state.settings.capMl });
    const last = [...t.maintenance].filter((m) => m.type === "dose" && (m.chemicalId === c.id || (m.chemical || "").includes(c.name))).sort((a, b) => new Date(b.date) - new Date(a.date))[0];
    return '<div class="inv-item"><div class="n">' + esc(c.brand) + " " + esc(c.name) + '</div><div class="d">' + esc(c.frequency || "") + "</div>" +
      '<div class="d">Full tank: <strong>' + fmtDose(res.full.value) + " " + esc(unitShort(outUnit, c.form)) + "</strong> · " + res.changePercent + "% change: <strong>" + fmtDose(res.change.value) + " " + esc(unitShort(outUnit, c.form)) + "</strong></div>" +
      '<div class="d">Last dosed: ' + (last ? esc(fmtDate(last.date)) + " (" + daysAgo(last.date) + " d ago)" : "—") + "</div>" +
      '<div class="btn-row"><button class="btn small secondary" type="button" data-open-chem="' + esc(c.id) + '">Open</button><button class="btn small ghost" type="button" data-remove-chem="' + esc(c.id) + '">Remove</button></div></div>';
  }).join("") : '<p class="muted">No chemicals added yet. Open a chemical and choose “Add to my chemicals”.</p>';
  $$("[data-open-chem]").forEach((b) => b.addEventListener("click", () => { ui.chemId = b.dataset.openChem; ui.chemRateId = null; renderChemicals(); $("#chem-detail").scrollIntoView({ behavior: "smooth" }); }));
  $$("[data-remove-chem]").forEach((b) => b.addEventListener("click", () => { t.chemicals = t.chemicals.filter((id) => id !== b.dataset.removeChem); saveState(); renderChemicals(); }));
}

// ---------------- custom dosing dialog ----------------
const custom = { parsed: null };
function fillUnitSelect(sel, keys, labels) { sel.innerHTML = keys.map((k) => '<option value="' + k + '">' + esc(labels[k]) + "</option>").join(""); }
const DOSE_UNIT_LABELS = { mL: "mL", drops: "drops", cap_seachem: "Seachem capful (5 mL)", cap: "capful", tsp: "teaspoon", tbsp: "tablespoon", floz_us: "fl oz", uL: "µL", cc: "cc", g: "grams", mg: "mg", oz: "oz (weight)", tsp_dry: "tsp (dry)", tbsp_dry: "tbsp (dry)", pump: "pump (≈1 mL)", scoop: "scoop" };
const VOL_LABELS = { gal_us: "US gallons", gal_uk: "UK gallons", L: "liters", mL: "mL", qt_us: "quarts" };

function openCustom(prefill = "") {
  $("#custom-query").value = prefill || "";
  renderLookupLinks();
  $("#dlg-custom").showModal();
  updateCustom();
}
function renderLookupLinks() {
  const q = $("#custom-query").value;
  $("#lookup-links").innerHTML = D.lookupLinks(q).map((l) => '<a href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label) + " ↗</a>").join("");
}
function updateCustom() {
  const text = $("#label-text").value;
  const pr = $("#parse-result");
  if (text.trim()) {
    const p = D.parseLabel(text);
    custom.parsed = p;
    if (p.ok) {
      pr.innerHTML = '<span class="ok">✓ Parsed:</span> ' + p.amount + " " + esc(DOSE_UNIT_LABELS[p.amountUnit] || p.amountUnit) + " per " + p.perVolume + " " + esc(VOL_LABELS[p.perVolumeUnit] || p.perVolumeUnit) +
        (p.equivalents.length ? ' <span class="muted">(also stated: ' + p.equivalents.map((e) => e.amount + " " + esc(DOSE_UNIT_LABELS[e.unit] || e.unit)).join(", ") + ")</span>" : "") +
        (p.warnings.length ? "<ul>" + p.warnings.map((w) => "<li>" + esc(w) + "</li>").join("") + "</ul>" : "");
      if ([...$("#c-amt-unit").options].some((o) => o.value === p.amountUnit)) $("#c-amt-unit").value = p.amountUnit;
      $("#c-amt").value = p.amount;
      $("#c-per").value = p.perVolume;
      $("#c-per-unit").value = p.perVolumeUnit;
    } else {
      pr.innerHTML = '<span class="bad">' + esc(p.error) + "</span> You can enter the rule manually below.";
    }
  } else { pr.innerHTML = ""; custom.parsed = null; }
  computeCustomDose();
}
function customRule() {
  const amount = Number($("#c-amt").value), per = Number($("#c-per").value);
  let unit = $("#c-amt-unit").value;
  if (unit === "pump") unit = "mL"; // Aquarium Co-Op style pumps are 1 mL; flagged in parser warnings
  if (!(amount > 0) || !(per > 0) || unit === "scoop") return null;
  return { amount, amountUnit: unit, perVolume: per, perVolumeUnit: $("#c-per-unit").value };
}
function computeCustomDose() {
  const rule = customRule();
  const box = $("#custom-dose");
  const t = activeTank();
  if (!rule) { box.innerHTML = '<span class="muted">Paste label text or enter a dosing rule to calculate.</span>'; return null; }
  const form = D.isMassUnit(rule.amountUnit) ? "dry" : "liquid";
  const out = form === "dry" ? "g" : "mL";
  try {
    const pct = ui.changePct ?? state.settings.waterChangePct ?? 25;
    const r = D.doseForTankAndChange(rule, Number(t.volume), t.volumeUnit, pct, out);
    box.innerHTML = '<div class="muted small">For ' + esc(t.name) + " · " + esc(volLabel(t)) + '</div><div class="big">' + fmtDose(r.full.value) + " " + out + '</div><div class="small">full tank · <strong>' + fmtDose(r.change.value) + " " + out + "</strong> for a " + r.changePercent + "% water change" +
      (form === "liquid" ? " · ≈ " + fmtDose(D.convertDose(r.full.native, r.full.nativeUnit, "drops")) + " drops (full tank)" : " · ≈ " + fmtDose(D.convertDose(r.full.native, r.full.nativeUnit, "tsp_dry")) + " tsp dry (approx.)") + "</div>";
    return { rule, form, r, out };
  } catch (e) { box.innerHTML = '<span class="err">' + esc(e.message) + "</span>"; return null; }
}

// ---------------- converter ----------------
const CONV_CATS = {
  volume: { label: "Tank volume", units: U.VOLUME_UNITS, note: "US gallon = 3.785 L · UK (Imperial) gallon = 4.546 L." },
  dosing: { label: "Liquid dosing", units: null, note: "Drops assume the standard 0.05 mL drop (20 drops per mL); real droppers vary with tip size and liquid. Seachem capful = 5 mL; the “capful (configurable)” size can be changed below." },
  mass: { label: "Dry / mass", units: null, note: "Dry teaspoons are approximate — powder density varies by product (e.g. Seachem lists Alkaline Buffer at 6 g/tsp). Weigh grams when precision matters." },
  hardness: { label: "Hardness / water chemistry", units: U.HARDNESS_UNITS, note: "ppm ≈ mg/L in aquarium water. 1 °dKH = 17.85 ppm CaCO₃; 1 meq/L = 2.8 °dKH = 50.04 ppm; 1 °dGH = 17.85 ppm; 1 gpg = 17.12 ppm. KH and GH units are interconvertible as CaCO₃ equivalents." },
  conductivity: { label: "Conductivity ↔ TDS", units: { us: { label: "Conductivity (µS/cm)", short: "µS/cm" }, tds: { label: "TDS (ppm)", short: "ppm TDS" } }, note: "TDS meters estimate ppm from conductivity using a factor (typically 0.5, 0.64 or 0.7). Pick the factor your meter uses." },
  salinity: { label: "Salinity", units: U.SALINITY_UNITS, note: "Specific gravity at 25 °C (77 °F). Anchored to 35 ppt = SG 1.0264. ppt and PSU are numerically equivalent for aquarium use." },
  temp: { label: "Temperature", units: U.TEMP_UNITS, note: "" },
};
function convUnits(cat) {
  if (cat === "dosing") return U.dosingUnits(state.settings.capMl);
  if (cat === "mass") return U.massUnits(Number(state.settings.dryTspGrams) || 5);
  return CONV_CATS[cat].units;
}
function convConvert(cat, v, from, to) {
  switch (cat) {
    case "volume": return U.convertVolume(v, from, to);
    case "dosing": return U.convertDosing(v, from, to, state.settings.capMl);
    case "mass": return U.convertMass(v, from, to, Number(state.settings.dryTspGrams) || 5);
    case "hardness": return U.convertHardness(v, from, to);
    case "conductivity": return from === to ? v : from === "us" ? U.conductivityToTds(v, Number(state.settings.tdsFactor) || 0.5) : U.tdsToConductivity(v, Number(state.settings.tdsFactor) || 0.5);
    case "salinity": return U.convertSalinity(v, from, to);
    case "temp": return U.convertTemp(v, from, to);
  }
}
const CONV_DEFAULTS = { volume: ["gal_us", "L"], dosing: ["mL", "drops"], mass: ["g", "tsp_dry"], hardness: ["dKH", "ppm_kh"], conductivity: ["us", "tds"], salinity: ["sg", "ppt"], temp: ["F", "C"] };

function renderConverter() {
  $("#conv-cats").innerHTML = Object.entries(CONV_CATS).map(([k, c]) => '<button type="button" class="chip' + (ui.convCat === k ? " active" : "") + '" data-cat="' + k + '">' + esc(c.label) + "</button>").join("");
  $$("#conv-cats .chip").forEach((b) => b.addEventListener("click", () => { ui.convCat = b.dataset.cat; setupConvUnits(); renderConverter(); }));
  if (!$("#conv-from").options.length || $("#conv-from").dataset.cat !== ui.convCat) setupConvUnits();
  computeConverter();
  setupRatioOnce();
  computeRatio();
}
function setupConvUnits() {
  const units = convUnits(ui.convCat);
  const opts = Object.entries(units).map(([k, u]) => '<option value="' + k + '">' + esc(u.label) + "</option>").join("");
  $("#conv-from").innerHTML = opts; $("#conv-to").innerHTML = opts;
  $("#conv-from").dataset.cat = ui.convCat;
  const [f, t] = CONV_DEFAULTS[ui.convCat];
  $("#conv-from").value = f; $("#conv-to").value = t;
  const o = $("#conv-options");
  o.innerHTML = "";
  if (ui.convCat === "dosing") o.innerHTML = '<div class="field"><label for="opt-cap">Configurable capful size (mL)</label><select id="opt-cap"><option value="5">5 mL</option><option value="10">10 mL</option></select></div>';
  if (ui.convCat === "mass") o.innerHTML = '<div class="field"><label for="opt-density">Dry teaspoon weight (product)</label><select id="opt-density">' + Object.entries(U.DRY_TSP_DENSITIES).map(([k, d]) => '<option value="' + d.gPerTsp + '">' + esc(d.label) + "</option>").join("") + "</select></div>";
  if (ui.convCat === "conductivity") o.innerHTML = '<div class="field"><label for="opt-tds">TDS conversion factor</label><select id="opt-tds">' + U.TDS_FACTORS.map((f) => '<option value="' + f.value + '">' + esc(f.label) + "</option>").join("") + "</select></div>";
  $("#opt-cap") && ($("#opt-cap").value = String(state.settings.capMl || 5), $("#opt-cap").addEventListener("change", (e) => { state.settings.capMl = Number(e.target.value); saveState(); setupConvUnitsKeep(); computeConverter(); }));
  $("#opt-density") && ($("#opt-density").value = String(state.settings.dryTspGrams || 5), $("#opt-density").addEventListener("change", (e) => { state.settings.dryTspGrams = Number(e.target.value); saveState(); setupConvUnitsKeep(); computeConverter(); }));
  $("#opt-tds") && ($("#opt-tds").value = String(state.settings.tdsFactor || 0.5), $("#opt-tds").addEventListener("change", (e) => { state.settings.tdsFactor = Number(e.target.value); saveState(); computeConverter(); }));
}
function setupConvUnitsKeep() {
  const f = $("#conv-from").value, t = $("#conv-to").value;
  const units = convUnits(ui.convCat);
  const opts = Object.entries(units).map(([k, u]) => '<option value="' + k + '">' + esc(u.label) + "</option>").join("");
  $("#conv-from").innerHTML = opts; $("#conv-to").innerHTML = opts;
  $("#conv-from").value = f; $("#conv-to").value = t;
}
function computeConverter() {
  const cat = ui.convCat;
  const v = Number($("#conv-value").value);
  const from = $("#conv-from").value, to = $("#conv-to").value;
  const units = convUnits(cat);
  const res = $("#conv-result");
  if ($("#conv-value").value === "" || !Number.isFinite(v)) { res.innerHTML = '<span class="muted">Enter a value.</span>'; $("#conv-all").innerHTML = ""; return; }
  try {
    const out = convConvert(cat, v, from, to);
    const dec = cat === "salinity" && to === "sg" ? 4 : null;
    res.innerHTML = '<div class="muted small">' + U.formatNumber(v, 6) + " " + esc(units[from].short) + ' =</div><div class="big">' + (dec ? out.toFixed(dec) : U.formatNumber(out, 5)) + " " + esc(units[to].short) + "</div>";
    $("#conv-all").innerHTML = Object.entries(units).map(([k, u]) => {
      const val = convConvert(cat, v, from, k);
      return '<div><div class="k">' + esc(u.label) + '</div><div class="v">' + (cat === "salinity" && k === "sg" ? val.toFixed(4) : U.formatNumber(val, 5)) + "</div></div>";
    }).join("");
  } catch (e) { res.innerHTML = '<span class="err">' + esc(e.message) + "</span>"; }
  $("#conv-note").textContent = CONV_CATS[cat].note;
}

let ratioReady = false;
function setupRatioOnce() {
  if (ratioReady) return;
  ratioReady = true;
  const doseKeys = ["mL", "drops", "cap_seachem", "tsp", "tbsp", "floz_us", "g", "tsp_dry"];
  fillUnitSelect($("#r-amt-unit"), doseKeys, DOSE_UNIT_LABELS);
  fillUnitSelect($("#r-out"), ["mL", "drops", "cap_seachem", "tsp", "tbsp", "floz_us", "g", "mg", "tsp_dry"], DOSE_UNIT_LABELS);
  const vk = ["gal_us", "gal_uk", "L"];
  fillUnitSelect($("#r-ref-unit"), vk, VOL_LABELS);
  fillUnitSelect($("#r-tank-unit"), vk, VOL_LABELS);
  ["#r-amt", "#r-amt-unit", "#r-ref", "#r-ref-unit", "#r-tank", "#r-tank-unit", "#r-out"].forEach((s) => $(s).addEventListener("input", computeRatio));
  $("#r-amt-unit").addEventListener("change", () => {
    const dry = D.isMassUnit($("#r-amt-unit").value);
    $("#r-out").value = dry ? "g" : "mL";
    computeRatio();
  });
  $("#r-use-tank").addEventListener("click", () => { const t = activeTank(); $("#r-tank").value = t.volume; $("#r-tank-unit").value = t.volumeUnit; computeRatio(); });
}
function computeRatio() {
  const box = $("#ratio-result");
  const amount = Number($("#r-amt").value), ref = Number($("#r-ref").value), tank = Number($("#r-tank").value);
  if (!(amount > 0) || !(ref > 0) || !(tank >= 0)) { box.innerHTML = '<span class="muted">Enter the label amount, reference volume and your tank volume.</span>'; return; }
  const amountUnit = $("#r-amt-unit").value;
  try {
    const r = D.ratioDose({ amount, amountUnit, refVolume: ref, refUnit: $("#r-ref-unit").value, tankVolume: tank, tankUnit: $("#r-tank-unit").value, outputUnit: $("#r-out").value });
    const form = D.isMassUnit(amountUnit) ? "dry" : "liquid";
    box.innerHTML = '<div class="muted small">Label: ' + amount + " " + esc(DOSE_UNIT_LABELS[amountUnit]) + " per " + ref + " " + esc(VOL_LABELS[$("#r-ref-unit").value]) + " → for " + tank + " " + esc(VOL_LABELS[$("#r-tank-unit").value]) + '</div><div class="big">use ' + fmtDose(r.value) + " " + esc(DOSE_UNIT_LABELS[r.unit] || r.unit) + "</div>" +
      (r.unit !== r.nativeUnit ? '<div class="small muted">= ' + fmtDose(r.native) + " " + esc(DOSE_UNIT_LABELS[r.nativeUnit] || r.nativeUnit) + "</div>" : "") +
      '<div class="alts small muted">Also: ' + doseAlternates(r.native, r.nativeUnit, form, r.unit).map(esc).join(" · ") + "</div>";
  } catch (e) { box.innerHTML = '<span class="err">' + esc(e.message) + " — pick an output unit of the same kind (liquid vs dry).</span>"; }
}

// ---------------- metrics ----------------
function renderMetrics() {
  const t = activeTank();
  $("#metrics-tank-name").textContent = t.name;
  if (!ui.metricsParam || !paramsForTank(t).includes(ui.metricsParam)) ui.metricsParam = defaultParam(t);
  paramSwitch($("#metrics-param-switch"), ui.metricsParam, (p) => { ui.metricsParam = p; renderMetrics(); });
  chartFor($("#metrics-chart"), ui.metricsParam);
  renderParamInputs();
  renderTargetsEditor();
  renderHistory();
  if (!$("#log-date").value) { $("#log-date").value = localDateInput(); $("#log-time").value = localTimeInput(); }
  if (!$("#maint-date").value) $("#maint-date").value = localDateInput();
}

let paramInputsType = null;
function renderParamInputs(values = null) {
  const t = activeTank();
  const key = t.id + ":" + t.type;
  if (paramInputsType === key && !values) return;
  paramInputsType = key;
  $("#param-inputs").innerHTML = paramsForTank(t).map((p) => {
    const meta = I.PARAMS[p];
    const step = meta.decimals >= 4 ? "0.0001" : meta.decimals === 0 ? "1" : "0.01";
    return '<div class="field"><label for="pi-' + p + '">' + esc(meta.short) + (meta.unit ? " (" + esc(meta.unit) + ")" : "") + '</label><input type="number" step="' + step + '" inputmode="decimal" id="pi-' + p + '" data-param="' + p + '" value="' + (values && values[p] != null ? values[p] : "") + '" /></div>';
  }).join("");
}

function renderTargetsEditor() {
  const t = activeTank();
  $("#targets-editor").innerHTML = paramsForTank(t).map((p) => {
    const tg = (t.targets || {})[p] || I.DEFAULT_TARGETS[t.type][p];
    return '<div class="target-row"><span>' + esc(I.PARAMS[p].short) + (I.PARAMS[p].unit ? ' <span class="muted">(' + esc(I.PARAMS[p].unit) + ")</span>" : "") + '</span><input type="number" step="any" data-target="' + p + '" data-idx="0" value="' + tg[0] + '" aria-label="' + esc(I.PARAMS[p].short) + ' minimum" /><span class="muted">to</span><input type="number" step="any" data-target="' + p + '" data-idx="1" value="' + tg[1] + '" aria-label="' + esc(I.PARAMS[p].short) + ' maximum" /></div>';
  }).join("");
}

function renderHistory() {
  const t = activeTank();
  const ps = paramsForTank(t);
  const rows = [];
  if (ui.histFilter !== "maint") t.logs.forEach((l) => rows.push({ kind: "test", date: l.date, ref: l }));
  if (ui.histFilter !== "tests") t.maintenance.forEach((m) => rows.push({ kind: "maint", date: m.date, ref: m }));
  rows.sort((a, b) => new Date(b.date) - new Date(a.date));
  const head = "<thead><tr><th>Date</th><th>Type</th>" + ps.map((p) => "<th>" + esc(I.PARAMS[p].short) + "</th>").join("") + "<th>Details</th><th></th></tr></thead>";
  const body = rows.map((r) => {
    if (r.kind === "test") {
      const l = r.ref;
      return '<tr><td>' + esc(fmtDateTime(l.date)) + '</td><td><span class="kind test">Test</span></td>' + ps.map((p) => "<td>" + (l.values?.[p] != null && l.values[p] !== "" ? fmtParam(l.values[p], p) : "") + "</td>").join("") +
        '<td class="notes">' + esc(l.notes || "") + '</td><td><div class="row-actions"><button class="btn small ghost" type="button" data-edit-log="' + esc(l.id) + '">Edit</button><button class="btn small danger" type="button" data-del-log="' + esc(l.id) + '">Delete</button></div></td></tr>';
    }
    const m = r.ref;
    const detail = [m.type === "water_change" && m.percent != null ? m.percent + "% changed" : "", m.chemical ? m.chemical + (m.amount ? " — " + m.amount : "") : "", m.notes || ""].filter(Boolean).join(" · ");
    return '<tr><td>' + esc(fmtDateTime(m.date)) + '</td><td><span class="kind">' + esc(MAINT_TYPES[m.type]?.label || m.type) + '</span></td><td colspan="' + ps.length + '"></td><td class="notes">' + esc(detail) + '</td><td><div class="row-actions"><button class="btn small danger" type="button" data-del-maint="' + esc(m.id) + '">Delete</button></div></td></tr>';
  }).join("");
  $("#history-table").innerHTML = head + "<tbody>" + (body || '<tr><td colspan="' + (ps.length + 4) + '" class="muted">No entries yet.</td></tr>') + "</tbody>";
  $$("[data-edit-log]").forEach((b) => b.addEventListener("click", () => editLog(b.dataset.editLog)));
  $$("[data-del-log]").forEach((b) => b.addEventListener("click", () => { if (confirm("Delete this water test?")) { t.logs = t.logs.filter((l) => l.id !== b.dataset.delLog); saveState(); renderMetrics(); } }));
  $$("[data-del-maint]").forEach((b) => b.addEventListener("click", () => { if (confirm("Delete this maintenance entry?")) { t.maintenance = t.maintenance.filter((m) => m.id !== b.dataset.delMaint); saveState(); renderMetrics(); } }));
}

function editLog(id) {
  const t = activeTank();
  const l = t.logs.find((x) => x.id === id);
  if (!l) return;
  $("#log-id").value = l.id;
  const d = new Date(l.date);
  $("#log-date").value = localDateInput(d);
  $("#log-time").value = localTimeInput(d);
  $("#log-notes").value = l.notes || "";
  paramInputsType = null;
  renderParamInputs(l.values || {});
  $("#log-form-title").textContent = "Edit water test";
  $("#log-save").textContent = "Update test";
  $("#log-cancel").hidden = false;
  $("#log-form").scrollIntoView({ behavior: "smooth", block: "center" });
}
function resetLogForm() {
  $("#log-id").value = "";
  $("#log-notes").value = "";
  $("#log-date").value = localDateInput();
  $("#log-time").value = localTimeInput();
  paramInputsType = null;
  renderParamInputs();
  $("#log-form-title").textContent = "Log a water test";
  $("#log-save").textContent = "Save test";
  $("#log-cancel").hidden = true;
}

// ---------------- tanks & data dialog ----------------
function renderTankList() {
  $("#tank-list").innerHTML = state.tanks.map((t) => '<li class="' + (t.id === state.activeTankId ? "active" : "") + '"><div><strong>' + esc(t.name) + '</strong><div class="muted small">' + esc(I.TANK_TYPES[t.type]?.label || t.type) + " · " + esc(volLabel(t)) + "</div></div>" +
    '<div class="acts">' + (t.id === state.activeTankId ? "" : '<button class="btn small secondary" type="button" data-activate="' + esc(t.id) + '">Switch</button>') +
    '<button class="btn small ghost" type="button" data-edit-tank="' + esc(t.id) + '">Edit</button>' +
    (state.tanks.length > 1 ? '<button class="btn small danger" type="button" data-del-tank="' + esc(t.id) + '">Delete</button>' : "") + "</div></li>").join("");
  $$("[data-activate]").forEach((b) => b.addEventListener("click", () => { state.activeTankId = b.dataset.activate; saveState(); renderTankList(); renderActive(); }));
  $$("[data-edit-tank]").forEach((b) => b.addEventListener("click", () => {
    const t = state.tanks.find((x) => x.id === b.dataset.editTank);
    $("#tf-id").value = t.id; $("#tf-name").value = t.name; $("#tf-type").value = t.type; $("#tf-vol").value = t.volume; $("#tf-vol-unit").value = t.volumeUnit; $("#tf-dims").value = t.dimensions || ""; $("#tf-notes").value = t.notes || "";
    $(".add-tank").open = true; $("#tf-save").textContent = "Update tank";
  }));
  $$("[data-del-tank]").forEach((b) => b.addEventListener("click", () => {
    const t = state.tanks.find((x) => x.id === b.dataset.delTank);
    if (!confirm('Delete tank "' + t.name + '" and all its logs?')) return;
    state.tanks = state.tanks.filter((x) => x.id !== t.id);
    if (state.activeTankId === t.id) state.activeTankId = state.tanks[0].id;
    saveState(); renderTankList(); renderActive();
  }));
}

// ---------------- init ----------------
async function init() {
  try {
    const resp = await fetch("data/chemicals.json");
    if (!resp.ok) throw new Error("HTTP " + resp.status);
    catalog = (await resp.json()).chemicals;
  } catch (e) {
    console.error("Failed to load chemical catalog", e);
    catalog = [];
  }

  // tabs
  $$(".tab").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
  document.addEventListener("click", (e) => { const g = e.target.closest("[data-goto]"); if (g) setTab(g.dataset.goto); });
  $("#tank-select").addEventListener("change", (e) => { state.activeTankId = e.target.value; saveState(); paramInputsType = null; renderActive(); });

  // chemicals
  $("#chem-search").addEventListener("input", (e) => { ui.chemQuery = e.target.value; renderChemicals(); });
  $("#chem-category").addEventListener("change", (e) => { ui.chemCategory = e.target.value; renderChemicals(); });
  $("#chem-mine").addEventListener("change", (e) => { ui.chemMine = e.target.checked; renderChemicals(); });
  $("#btn-custom").addEventListener("click", () => openCustom(ui.chemQuery));

  // custom dialog
  fillUnitSelect($("#c-amt-unit"), ["mL", "drops", "cap_seachem", "cap", "tsp", "tbsp", "floz_us", "uL", "g", "mg", "oz", "tsp_dry", "tbsp_dry", "pump"], DOSE_UNIT_LABELS);
  fillUnitSelect($("#c-per-unit"), ["gal_us", "gal_uk", "L", "qt_us"], VOL_LABELS);
  const examples = ["Use 1 capful (5 mL) for each 50 US gallons", "10 drops per 10 gallons", "1 tsp per 20 gal", "Add 1/4 teaspoon (2g) for every 80 L"];
  $("#label-examples").innerHTML = examples.map((x) => '<button type="button" class="chip" data-example="' + esc(x) + '">' + esc(x) + "</button>").join("");
  $$("[data-example]").forEach((b) => b.addEventListener("click", () => { $("#label-text").value = b.dataset.example; updateCustom(); }));
  $("#label-text").addEventListener("input", updateCustom);
  $("#custom-query").addEventListener("input", renderLookupLinks);
  ["#c-amt", "#c-amt-unit", "#c-per", "#c-per-unit"].forEach((s) => $(s).addEventListener("input", computeCustomDose));
  $("#btn-save-custom").addEventListener("click", () => {
    const c = computeCustomDose();
    if (!c) { toast("Enter a valid dosing rule first"); return; }
    const t = activeTank();
    const name = $("#c-name").value.trim() || $("#custom-query").value.trim() || "Custom chemical";
    const entry = { id: uid("custom"), brand: "Custom", name, category: "Custom", form: c.form, frequency: $("#c-freq").value.trim() || "See label",
      notes: $("#label-text").value.trim() ? "Parsed from label: “" + $("#label-text").value.trim() + "”" : "User-entered dosing rule.",
      rates: [{ id: "custom", label: "Label dose", ...c.rule, labelText: $("#label-text").value.trim() || (c.rule.amount + " " + c.rule.amountUnit + " per " + c.rule.perVolume + " " + c.rule.perVolumeUnit), isDefault: true }], custom: true };
    t.customChemicals.push(entry);
    t.chemicals.push(entry.id);
    ui.chemId = entry.id;
    saveState();
    $("#dlg-custom").close();
    toast("Saved " + name + " to my chemicals");
    renderChemicals();
  });
  $("#btn-log-custom").addEventListener("click", () => {
    const c = computeCustomDose();
    if (!c) { toast("Enter a valid dosing rule first"); return; }
    const t = activeTank();
    const name = $("#c-name").value.trim() || $("#custom-query").value.trim() || "Custom chemical";
    t.maintenance.push({ id: uid("m"), date: new Date().toISOString(), type: "dose", chemical: name, amount: fmtDose(c.r.full.value) + " " + c.out, notes: "Custom dosing rule" });
    saveState();
    toast("Logged dose of " + name);
  });

  // converter
  ["#conv-value", "#conv-from", "#conv-to"].forEach((s) => $(s).addEventListener("input", computeConverter));
  $("#conv-swap").addEventListener("click", () => { const f = $("#conv-from").value; $("#conv-from").value = $("#conv-to").value; $("#conv-to").value = f; computeConverter(); });

  // metrics forms
  $("#log-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const t = activeTank();
    const values = {};
    $$("#param-inputs input").forEach((inp) => { if (inp.value !== "" && Number.isFinite(Number(inp.value))) values[inp.dataset.param] = Number(inp.value); });
    if (!Object.keys(values).length) { toast("Enter at least one reading"); return; }
    const date = combineDateTime($("#log-date").value, $("#log-time").value);
    const id = $("#log-id").value;
    if (id) {
      const l = t.logs.find((x) => x.id === id);
      if (l) Object.assign(l, { date, values, notes: $("#log-notes").value.trim() });
      toast("Test updated");
    } else {
      t.logs.push({ id: uid("log"), date, values, notes: $("#log-notes").value.trim() });
      toast("Test saved");
    }
    saveState();
    resetLogForm();
    renderMetrics();
  });
  $("#log-cancel").addEventListener("click", resetLogForm);
  $("#maint-type").addEventListener("change", (e) => {
    $("#maint-pct-field").hidden = e.target.value !== "water_change";
    $("#maint-chem-field").hidden = e.target.value !== "dose";
  });
  $("#maint-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const t = activeTank();
    const type = $("#maint-type").value;
    const entry = { id: uid("m"), date: combineDateTime($("#maint-date").value, localTimeInput()), type, notes: $("#maint-notes").value.trim() };
    if (type === "water_change") entry.percent = Number($("#maint-pct").value) || 0;
    if (type === "dose") entry.chemical = $("#maint-chem").value.trim();
    t.maintenance.push(entry);
    saveState();
    $("#maint-notes").value = ""; $("#maint-chem").value = "";
    toast("Added to timeline");
    renderMetrics();
  });
  $$("[data-hist]").forEach((b) => b.addEventListener("click", () => { ui.histFilter = b.dataset.hist; $$("[data-hist]").forEach((x) => x.classList.toggle("active", x === b)); renderHistory(); }));
  $("#btn-save-targets").addEventListener("click", () => {
    const t = activeTank();
    t.targets = t.targets || {};
    $$("#targets-editor input").forEach((inp) => {
      const p = inp.dataset.target;
      t.targets[p] = t.targets[p] ? [...t.targets[p]] : [...I.DEFAULT_TARGETS[t.type][p]];
      if (inp.value !== "") t.targets[p][Number(inp.dataset.idx)] = Number(inp.value);
    });
    saveState(); toast("Targets saved"); renderMetrics();
  });
  $("#btn-reset-targets").addEventListener("click", () => { const t = activeTank(); t.targets = JSON.parse(JSON.stringify(I.DEFAULT_TARGETS[t.type])); saveState(); renderMetrics(); toast("Targets reset"); });

  // tanks & data
  $("#tf-type").innerHTML = Object.entries(I.TANK_TYPES).map(([k, v]) => '<option value="' + k + '">' + esc(v.label) + "</option>").join("");
  $("#btn-manage-tanks").addEventListener("click", () => { renderTankList(); $("#dlg-tanks").showModal(); });
  $("#tank-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const id = $("#tf-id").value;
    const name = $("#tf-name").value.trim();
    if (!name) { toast("Give the tank a name"); return; }
    const type = $("#tf-type").value;
    if (id) {
      const t = state.tanks.find((x) => x.id === id);
      const typeChanged = t.type !== type;
      Object.assign(t, { name, type, volume: Number($("#tf-vol").value) || 0, volumeUnit: $("#tf-vol-unit").value, dimensions: $("#tf-dims").value.trim(), notes: $("#tf-notes").value.trim() });
      if (typeChanged) t.targets = JSON.parse(JSON.stringify(I.DEFAULT_TARGETS[type]));
    } else {
      const t = createEmptyTank(name, type, Number($("#tf-vol").value) || 0, $("#tf-vol-unit").value);
      t.dimensions = $("#tf-dims").value.trim(); t.notes = $("#tf-notes").value.trim();
      state.tanks.push(t); state.activeTankId = t.id;
    }
    $("#tf-id").value = ""; $("#tank-form").reset(); $("#tf-save").textContent = "Save tank";
    saveState(); renderTankList(); paramInputsType = null; renderActive(); toast("Tank saved");
  });
  $("#btn-export").addEventListener("click", () => { download("aquarium-tracker-backup-" + localDateInput() + ".json", JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2)); toast("Backup exported"); });
  $("#btn-import").addEventListener("click", () => $("#import-file").click());
  $("#import-file").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const obj = JSON.parse(await f.text());
      const err = validateState(obj);
      if (err) throw new Error(err);
      if (!obj.tanks.length) throw new Error("Backup has no tanks.");
      state = { version: SCHEMA_VERSION, ...obj };
      if (!state.tanks.some((t) => t.id === state.activeTankId)) state.activeTankId = state.tanks[0].id;
      saveState(); renderTankList(); paramInputsType = null; renderActive(); toast("Imported " + state.tanks.length + " tank(s)");
    } catch (err) { toast("Import failed: " + err.message); }
    e.target.value = "";
  });
  $("#btn-fresh").addEventListener("click", () => {
    if (!confirm("Start fresh? This clears all tanks and logs and creates one empty tank. Export a backup first if you want to keep your data.")) return;
    const t = createEmptyTank("My Aquarium", "freshwater", 20, "gal_us");
    state = { version: SCHEMA_VERSION, activeTankId: t.id, settings: { ...state.settings }, tanks: [t], demo: false };
    saveState(); renderTankList(); paramInputsType = null; renderActive(); toast("Started fresh");
  });
  $("#btn-reset-demo").addEventListener("click", () => {
    if (!confirm("Reset to the demo data? Your current changes will be replaced.")) return;
    state = createDemoState();
    saveState(); renderTankList(); paramInputsType = null; renderActive(); toast("Demo data restored");
  });

  let resizeTimer;
  window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (ui.tab === "dashboard" || ui.tab === "metrics") renderActive(); }, 150); });

  const hash = location.hash.replace("#", "");
  setTab(["dashboard", "chemicals", "converter", "metrics"].includes(hash) ? hash : "dashboard", false);
}

init();
