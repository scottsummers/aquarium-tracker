// insights.js — data-driven decision & improvement engine. Pure functions, no DOM.
// analyzeTank(tank, { now }) -> { score, status, insights: [...], latest, trends }
// Each insight: { id, severity: "critical"|"warning"|"info"|"good", priority, title, detail, actions: [] }

export const DAY = 86400000;

export const TANK_TYPES = {
  freshwater: { label: "Freshwater Community", water: "freshwater" },
  planted: { label: "Planted Freshwater", water: "freshwater" },
  reef: { label: "Reef / Saltwater", water: "saltwater" },
  brackish: { label: "Brackish", water: "brackish" },
};

// Default target ranges. Temperature stored in °F. Hardness in °dGH / °dKH. Salinity as SG @25 °C.
export const DEFAULT_TARGETS = {
  freshwater: {
    temp: [74, 80], ph: [6.8, 7.8], ammonia: [0, 0], nitrite: [0, 0], nitrate: [0, 40],
    gh: [4, 12], kh: [3, 8], tds: [100, 400], phosphate: [0, 1],
  },
  planted: {
    temp: [72, 80], ph: [6.2, 7.4], ammonia: [0, 0], nitrite: [0, 0], nitrate: [10, 30],
    gh: [3, 8], kh: [2, 7], tds: [80, 350], phosphate: [0.5, 2],
  },
  reef: {
    temp: [76, 80], ph: [7.9, 8.4], ammonia: [0, 0], nitrite: [0, 0], nitrate: [1, 10],
    phosphate: [0.02, 0.1], salinity: [1.024, 1.026], alk: [7.5, 9.5], calcium: [400, 450], magnesium: [1280, 1400],
  },
  brackish: {
    temp: [74, 82], ph: [7.5, 8.4], ammonia: [0, 0], nitrite: [0, 0], nitrate: [0, 40],
    gh: [8, 20], kh: [6, 12], salinity: [1.005, 1.012], phosphate: [0, 1],
  },
};

export const PARAMS = {
  temp: { label: "Temperature", short: "Temp", unit: "°F", decimals: 1 },
  ph: { label: "pH", short: "pH", unit: "", decimals: 2 },
  ammonia: { label: "Ammonia (NH₃/NH₄⁺)", short: "Ammonia", unit: "ppm", decimals: 2 },
  nitrite: { label: "Nitrite (NO₂⁻)", short: "Nitrite", unit: "ppm", decimals: 2 },
  nitrate: { label: "Nitrate (NO₃⁻)", short: "Nitrate", unit: "ppm", decimals: 1 },
  gh: { label: "General hardness (GH)", short: "GH", unit: "°dGH", decimals: 1 },
  kh: { label: "Carbonate hardness (KH)", short: "KH", unit: "°dKH", decimals: 1 },
  tds: { label: "TDS", short: "TDS", unit: "ppm", decimals: 0 },
  phosphate: { label: "Phosphate (PO₄³⁻)", short: "Phosphate", unit: "ppm", decimals: 2 },
  salinity: { label: "Salinity (SG @ 25 °C)", short: "Salinity", unit: "SG", decimals: 4 },
  alk: { label: "Alkalinity", short: "Alkalinity", unit: "°dKH", decimals: 1 },
  calcium: { label: "Calcium", short: "Calcium", unit: "ppm", decimals: 0 },
  magnesium: { label: "Magnesium", short: "Magnesium", unit: "ppm", decimals: 0 },
};

export function paramsForType(type) {
  return Object.keys(DEFAULT_TARGETS[type] || DEFAULT_TARGETS.freshwater);
}

const ts = (d) => new Date(d).getTime();

export function sortedLogs(logs) {
  return [...(logs || [])].sort((a, b) => ts(a.date) - ts(b.date));
}

/** Series of { t, v, date } for a parameter, oldest first. */
export function series(logs, param) {
  return sortedLogs(logs)
    .filter((l) => l.values && l.values[param] != null && l.values[param] !== "" && Number.isFinite(Number(l.values[param])))
    .map((l) => ({ t: ts(l.date), v: Number(l.values[param]), date: l.date }));
}

export function latestValue(logs, param) {
  const s = series(logs, param);
  return s.length ? s[s.length - 1] : null;
}

/** Least-squares slope in units per day over the last n points (optionally within days). */
export function trend(logs, param, n = 5, days = 21, now = Date.now()) {
  let s = series(logs, param).filter((p) => now - p.t <= days * DAY + DAY);
  s = s.slice(-n);
  if (s.length < 3) return null;
  const t0 = s[0].t;
  const xs = s.map((p) => (p.t - t0) / DAY);
  const ys = s.map((p) => p.v);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0, den = 0;
  for (let i = 0; i < xs.length; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  const slope = den ? num / den : 0;
  let ups = 0, downs = 0;
  for (let i = 1; i < ys.length; i++) { if (ys[i] > ys[i - 1]) ups++; else if (ys[i] < ys[i - 1]) downs++; }
  return { slope, perWeek: slope * 7, points: s.length, ups, downs, first: s[0], last: s[s.length - 1], spanDays: xs[xs.length - 1] };
}

/** Water change % needed to bring current to target, assuming replacement water has source of the parameter. */
export function suggestedWaterChangePct(current, target, source = 0) {
  if (!(current > target)) return 0;
  if (target <= source) return 100;
  const f = (current - target) / (current - source);
  return Math.min(100, Math.max(0, Math.ceil(f * 100)));
}

function daysSince(dateStr, now) {
  return (now - ts(dateStr)) / DAY;
}

function fmt(v, param) {
  const d = PARAMS[param]?.decimals ?? 2;
  return String(Number(Number(v).toFixed(d)));
}

export function analyzeTank(tank, opts = {}) {
  const now = opts.now ? ts(opts.now) : Date.now();
  const type = tank.type || "freshwater";
  const targets = { ...(DEFAULT_TARGETS[type] || {}), ...(tank.targets || {}) };
  const logs = tank.logs || [];
  const maint = tank.maintenance || [];
  const out = [];
  const add = (severity, priority, id, title, detail, actions = []) => out.push({ id, severity, priority, title, detail, actions });

  const latest = {};
  for (const p of Object.keys(PARAMS)) {
    const lv = latestValue(logs, p);
    if (lv) latest[p] = lv;
  }
  const val = (p) => (latest[p] ? latest[p].v : null);
  const range = (p) => targets[p];

  if (!logs.length) {
    add("info", 50, "no-logs", "No water tests logged yet", "Log your first water test to unlock trends, health scoring and recommendations.", ["Open Water Metrics & Logs and add a test."]);
    return { score: null, status: "No data", insights: out, latest, trends: {} };
  }

  // ---- Critical: ammonia / nitrite ----
  const nh3 = val("ammonia"), no2 = val("nitrite");
  if (nh3 != null && nh3 > 0) {
    add("critical", 1, "ammonia", "Ammonia detected: " + fmt(nh3, "ammonia") + " ppm",
      "Any detectable ammonia is stressful or toxic to fish. Act today.",
      ["Do an immediate partial water change (about 30–50%), treating new tap water with a conditioner.",
       "Dose a detoxifier such as Seachem Prime (in an emergency Seachem allows up to 5× the normal dose to detoxify nitrite/ammonia) — follow the label.",
       "Stop or reduce feeding for a day or two and check filter flow / beneficial bacteria.",
       "Retest ammonia daily until it reads 0."]);
  }
  if (no2 != null && no2 > 0) {
    add("critical", 2, "nitrite", "Nitrite detected: " + fmt(no2, "nitrite") + " ppm",
      "Nitrite blocks oxygen transport in fish blood. It usually means the biofilter isn't keeping up (new tank, overfeeding, medication or a filter clean-out).",
      ["Do a partial water change now and retest.",
       "Use a detoxifying conditioner (e.g. Seachem Prime) per label.",
       "Add beneficial bacteria (e.g. Seachem Stability, API Quick Start) and avoid cleaning all filter media at once.",
       "Hold off on adding livestock until nitrite is 0."]);
  }

  // ---- Nitrate ----
  const no3 = val("nitrate");
  const no3Range = range("nitrate");
  const no3Trend = trend(logs, "nitrate", 5, 28, now);
  let nitrateHigh = false;
  if (no3 != null && no3Range) {
    if (no3 > no3Range[1]) {
      nitrateHigh = true;
      const pct = suggestedWaterChangePct(no3, no3Range[1] * 0.75);
      add(no3 > no3Range[1] * 2 ? "critical" : "warning", 10, "nitrate-high",
        "Nitrate high: " + fmt(no3, "nitrate") + " ppm (target ≤ " + no3Range[1] + ")",
        "A water change of about " + pct + "% with low-nitrate water would bring nitrate to roughly " + fmt(no3Range[1] * 0.75, "nitrate") + " ppm (assuming replacement water has ~0 ppm nitrate; split large changes over several days).",
        ["Change about " + pct + "% of the water.", "Review feeding amounts and stocking; vacuum debris from substrate.", "Consider more plants/refugium or nitrate-reducing media."]);
    } else if (type === "planted" && no3 < no3Range[0]) {
      add("warning", 20, "nitrate-low-planted", "Nitrate low for plants: " + fmt(no3, "nitrate") + " ppm (target " + no3Range.join("–") + ")",
        "Planted tanks do best with a steady supply of nitrogen. Low nitrate can stall growth and let algae take over.",
        ["Dose a nitrogen-containing fertilizer (e.g. Aquarium Co-Op Easy Green) per label.", "Reduce water-change size/frequency slightly if nitrate keeps bottoming out."]);
    }
  }
  if (no3Trend && no3 != null && no3Range && !nitrateHigh && no3Trend.slope > 0 && no3Trend.ups >= no3Trend.points - 2 && no3Trend.perWeek >= Math.max(1, no3Range[1] * 0.08)) {
    if (no3Trend.last.v > no3Trend.first.v) {
      const weeksToTop = no3 < no3Range[1] ? (no3Range[1] - no3) / no3Trend.perWeek : 0;
      const projected = no3 + no3Trend.perWeek;
      const pct = suggestedWaterChangePct(Math.max(no3, projected), (no3Range[0] + no3Range[1]) / 2);
      add("info", 15, "nitrate-rising",
        "Nitrate rising ~" + fmt(no3Trend.perWeek, "nitrate") + " ppm/week",
        "Across the last " + no3Trend.points + " tests nitrate went from " + fmt(no3Trend.first.v, "nitrate") + " to " + fmt(no3Trend.last.v, "nitrate") + " ppm." +
          (weeksToTop > 0 ? " At this rate it reaches the top of the target range in about " + (Math.round(weeksToTop * 10) / 10) + " weeks." : "") +
          (pct > 0 ? " A ~" + pct + "% water change would bring it back to the middle of the range." : ""),
        ["Increase water-change size or frequency.", "Check feeding, decaying plant matter and filter gunk."]);
    }
  }

  // ---- KH / alkalinity crash risk ----
  const khParam = type === "reef" ? "alk" : "kh";
  const kh = val(khParam);
  const khTrend = trend(logs, khParam, 5, 28, now);
  const khFloor = type === "reef" ? 7 : 3;
  if (kh != null) {
    const declining = khTrend && khTrend.slope < 0 && khTrend.downs >= khTrend.points - 2;
    if (kh < khFloor) {
      add("warning", 11, "kh-low", (type === "reef" ? "Alkalinity" : "KH") + " low: " + fmt(kh, khParam) + " °dKH",
        "Low carbonate buffering makes pH unstable and raises the risk of a pH crash.",
        type === "reef" ? ["Raise alkalinity gradually with a buffer (e.g. Seachem Reef Builder or Red Sea Reef Foundation B), retesting after each dose."]
          : ["Raise KH gradually with a buffer (e.g. Seachem Alkaline Buffer) or a KH-raising remineralizer; change water more regularly."]);
    } else if (declining && khTrend.perWeek < -0.15) {
      const weeksToFloor = (kh - khFloor) / (-khTrend.perWeek);
      if (weeksToFloor <= 4 || kh - khFloor < 1.5) {
        add("warning", 12, "kh-declining", (type === "reef" ? "Alkalinity" : "KH") + " declining toward " + khFloor + " °dKH",
          (type === "reef" ? "Alkalinity" : "KH") + " fell from " + fmt(khTrend.first.v, khParam) + " to " + fmt(khTrend.last.v, khParam) + " °dKH (~" + fmt(-khTrend.perWeek, khParam) + " °dKH/week). At this rate it drops below " + khFloor + " °dKH in about " + Math.max(0, Math.round(weeksToFloor * 10) / 10) + " weeks — watch for a pH crash.",
          type === "reef" ? ["Keep up with alkalinity dosing / 2-part and check your daily consumption.", "Retest alkalinity and pH in a few days."] : ["Increase buffering (regular water changes with buffered water, crushed coral, or a KH buffer per label).", "Retest KH and pH in a few days."]);
      }
    }
  }

  // ---- Temperature variance ----
  const temps = series(logs, "temp").filter((p) => now - p.t <= 21 * DAY).slice(-8);
  if (temps.length >= 3) {
    const vs = temps.map((p) => p.v);
    const spread = Math.max(...vs) - Math.min(...vs);
    if (spread > 2) {
      add("warning", 18, "temp-variance", "Temperature swings of " + fmt(spread, "temp") + " °F",
        "Temperature varied between " + fmt(Math.min(...vs), "temp") + " and " + fmt(Math.max(...vs), "temp") + " °F across the last " + temps.length + " readings. Swings over 2 °F stress fish.",
        ["Check the heater/thermostat and thermometer accuracy.", "Keep the tank away from drafts, windows and heat sources; consider a heater controller."]);
    }
  }
  const tLatest = val("temp");
  if (tLatest != null && range("temp") && (tLatest < range("temp")[0] - 1 || tLatest > range("temp")[1] + 1)) {
    add("warning", 17, "temp-range", "Temperature out of range: " + fmt(tLatest, "temp") + " °F",
      "Target is " + range("temp").join("–") + " °F.", ["Adjust heater or cooling; recheck in a few hours."]);
  }

  // ---- pH out of range ----
  const ph = val("ph");
  if (ph != null && range("ph") && (ph < range("ph")[0] || ph > range("ph")[1])) {
    add("info", 25, "ph-range", "pH outside target: " + fmt(ph, "ph"),
      "Target is " + range("ph").join("–") + ". Stable pH matters more than an exact number; adjust slowly.",
      ["Check KH — low buffering is a common cause of pH drift.", "Adjust gradually with buffers or water changes; avoid sudden swings."]);
  }

  // ---- Phosphate + nitrate algae risk / planted starvation ----
  const po4 = val("phosphate");
  const po4Range = range("phosphate");
  if (po4 != null && no3 != null && type !== "reef") {
    if (po4Range && no3Range && po4 > po4Range[1] && no3 > no3Range[1] * 0.75) {
      add("warning", 21, "algae-risk", "Algae risk: high nitrate + phosphate",
        "Nitrate " + fmt(no3, "nitrate") + " ppm and phosphate " + fmt(po4, "phosphate") + " ppm are both high, which fuels algae.",
        ["Do a water change and remove decaying matter.", "Reduce feeding and lighting duration.", "Add fast-growing plants to compete for nutrients."]);
    }
  }
  if (type === "planted" && po4 != null && po4Range && po4 < po4Range[0]) {
    add("info", 26, "phosphate-low-planted", "Phosphate low for plants: " + fmt(po4, "phosphate") + " ppm",
      "Target for planted tanks is " + po4Range.join("–") + " ppm.", ["Dose an all-in-one fertilizer per label and retest."]);
  }
  if (type === "reef" && po4 != null && po4Range && po4 > po4Range[1] * 2) {
    add("warning", 21, "reef-phosphate-high", "Phosphate high for reef: " + fmt(po4, "phosphate") + " ppm",
      "Elevated phosphate can inhibit coral calcification and feed algae. Target " + po4Range.join("–") + " ppm.",
      ["Use phosphate-removing media (GFO) and check feeding.", "Do a water change with RO/DI-mixed saltwater."]);
  }

  // ---- Reef Ca / Alk / Mg balance ----
  if (type === "reef") {
    const ca = val("calcium"), alk = val("alk"), mg = val("magnesium");
    const caR = range("calcium"), alkR = range("alk"), mgR = range("magnesium");
    if (ca != null && alk != null && caR && alkR) {
      const caLow = ca < caR[0], caHigh = ca > caR[1], alkLow = alk < alkR[0], alkHigh = alk > alkR[1];
      if ((caLow && alkHigh) || (caHigh && alkLow) || (caLow && alkLow)) {
        add("warning", 13, "reef-ca-alk", "Calcium / alkalinity imbalance",
          "Calcium " + fmt(ca, "calcium") + " ppm (target " + caR.join("–") + ") and alkalinity " + fmt(alk, "alk") + " dKH (target " + alkR.join("–") + ") are out of balance. Corals consume both together.",
          ["Adjust the low parameter gradually with a balanced 2-part or the appropriate supplement; don't mix calcium and alkalinity additives together.", "If both are low, a water change with a quality reef salt can restore balance."]);
      } else if (caLow || alkLow) {
        add("info", 22, "reef-low", (caLow ? "Calcium" : "Alkalinity") + " below target",
          "Latest: Ca " + fmt(ca, "calcium") + " ppm, alkalinity " + fmt(alk, "alk") + " dKH.", ["Dose the matching supplement per label and retest."]);
      }
    }
    if (mg != null && mgR && mg < mgR[0]) {
      add("warning", 19, "reef-mg-low", "Magnesium low: " + fmt(mg, "magnesium") + " ppm",
        "Low magnesium makes it hard to keep calcium and alkalinity stable. Target " + mgR.join("–") + " ppm.",
        ["Raise magnesium slowly (e.g. Seachem Reef Advantage Magnesium) — no more than ~100 ppm per day."]);
    }
    const sal = val("salinity");
    const salR = range("salinity");
    if (sal != null && salR && (sal < salR[0] || sal > salR[1])) {
      add("warning", 16, "salinity", "Salinity out of range: SG " + fmt(sal, "salinity"),
        "Target SG " + salR.join("–") + ". Salinity swings stress corals and fish.",
        [sal > salR[1] ? "Top off with fresh RO/DI water to lower salinity gradually." : "Replace evaporated or changed water with properly mixed saltwater.", "Check auto-top-off and refractometer calibration."]);
    }
  }

  // ---- GH ----
  const gh = val("gh");
  if (gh != null && range("gh") && gh < range("gh")[0]) {
    add("info", 27, "gh-low", "GH low: " + fmt(gh, "gh") + " °dGH",
      "Target " + range("gh").join("–") + " °dGH. Soft water can lack calcium/magnesium for fish, shrimp and plants.",
      ["Remineralize with a GH product such as Seachem Equilibrium (for RO/DI water) per label."]);
  }

  // ---- Maintenance cadence ----
  const lastWC = [...maint].filter((m) => m.type === "water_change").sort((a, b) => ts(b.date) - ts(a.date))[0];
  if (lastWC) {
    const d = daysSince(lastWC.date, now);
    if (d > 10) add(d > 21 ? "warning" : "info", 30, "wc-overdue", "Last water change " + Math.floor(d) + " days ago",
      "Regular weekly water changes keep nitrate and dissolved organics in check.", ["Schedule a 20–30% water change."]);
  } else {
    add("info", 31, "wc-none", "No water changes logged", "Log water changes so the app can track your maintenance cadence.", []);
  }
  const lastTest = sortedLogs(logs).slice(-1)[0];
  if (lastTest) {
    const d = daysSince(lastTest.date, now);
    if (d > 7) add(d > 14 ? "warning" : "info", 32, "test-overdue", "Last water test " + Math.floor(d) + " days ago",
      "Weekly testing catches problems early.", ["Run a test and log the results."]);
  }
  const lastFilter = [...maint].filter((m) => m.type === "filter").sort((a, b) => ts(b.date) - ts(a.date))[0];
  if (lastFilter && daysSince(lastFilter.date, now) > 35) {
    add("info", 35, "filter-due", "Filter maintenance " + Math.floor(daysSince(lastFilter.date, now)) + " days ago",
      "Rinse mechanical media in old tank water about monthly.", ["Clean filter sponges/floss; never replace all biological media at once."]);
  }

  // ---- Out-of-range general check for remaining params ----
  for (const p of ["gh", "tds"]) {
    const v = val(p), r = range(p);
    if (v == null || !r) continue;
    if (v > r[1]) {
      add("info", 28, p + "-high", PARAMS[p].short + " above target: " + fmt(v, p) + " " + PARAMS[p].unit,
        "Target " + r.join("–") + " " + PARAMS[p].unit + ".", ["Consider water changes with softer/RO water if livestock prefer softer water."]);
    }
  }

  // ---- Score ----
  let score = 100;
  const penalty = { critical: 35, warning: 12, info: 3, good: 0 };
  for (const i of out) score -= penalty[i.severity];
  score = Math.max(0, Math.min(100, score));
  const crit = out.filter((i) => i.severity === "critical").length;
  const warn = out.filter((i) => i.severity === "warning").length;
  if (!crit && !warn) {
    add("good", 90, "stable", "Parameters look stable", "No critical issues or concerning trends in the recent logs. Keep up the routine.", []);
  }
  const status = crit ? "Action needed" : warn >= 2 || score < 70 ? "Needs attention" : warn === 1 ? "Watch" : "Healthy";
  out.sort((a, b) => a.priority - b.priority);
  const trends = {};
  for (const p of Object.keys(PARAMS)) { const t = trend(logs, p, 5, 28, now); if (t) trends[p] = t; }
  return { score, status, insights: out, latest, trends };
}
