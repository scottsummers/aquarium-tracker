// demo.js — demo tanks and storage schema helpers. Dates are generated relative to "now"
// so the demo always shows the last ~4 weeks of data.
import { DEFAULT_TARGETS } from "./insights.js";

export const STORAGE_KEY = "aquarium-tracker:v1";
export const SCHEMA_VERSION = 1;

const DAY = 86400000;
const uid = (p) => p + "-" + Math.random().toString(36).slice(2, 9);

function isoAt(now, daysAgo, hour = 9) {
  const d = new Date(now - daysAgo * DAY);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

// Deterministic pseudo-noise so demo data looks natural but is reproducible.
function noise(seed) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return (x - Math.floor(x)) - 0.5;
}
const r = (v, d) => Number(v.toFixed(d));

export function createDemoState(now = Date.now()) {
  // 40 gal planted community: nitrate climbing over the last 3 weeks; weekly tests (every 3-4 days)
  const plantedLogs = [];
  const days = [27, 24, 20, 17, 13, 10, 6, 3, 0];
  const nitrate = [12, 14, 11, 15, 17, 20, 23, 26, 29];
  days.forEach((dAgo, i) => {
    plantedLogs.push({
      id: uid("log"),
      date: isoAt(now, dAgo, 8 + (i % 3)),
      values: {
        temp: r(77 + noise(i + 1) * 1.2, 1),
        ph: r(6.9 + noise(i + 5) * 0.15, 2),
        ammonia: 0,
        nitrite: 0,
        nitrate: nitrate[i],
        gh: r(6 + noise(i + 9) * 0.8, 1),
        kh: r(4 - i * 0.12 + noise(i + 3) * 0.2, 1),
        tds: Math.round(210 + i * 6 + noise(i + 7) * 10),
        phosphate: r(0.8 + noise(i + 11) * 0.3, 2),
      },
      notes: i === 0 ? "Post water change baseline" : i === 4 ? "Trimmed stem plants" : "",
    });
  });

  const plantedMaint = [];
  [26, 19, 12, 5].forEach((d, i) => plantedMaint.push({ id: uid("m"), date: isoAt(now, d, 10), type: "water_change", percent: 30, notes: "30% water change" + (i === 2 ? ", gravel vacuum" : "") }));
  [25, 18, 11, 4].forEach((d) => plantedMaint.push({ id: uid("m"), date: isoAt(now, d, 18), type: "dose", chemicalId: "aco-easy-green", chemical: "Aquarium Co-Op Easy Green", amount: "4 mL", notes: "Weekly fertilizer" }));
  [24, 21, 17, 14, 10, 7, 3].forEach((d) => plantedMaint.push({ id: uid("m"), date: isoAt(now, d, 19), type: "dose", chemicalId: "seachem-flourish-excel", chemical: "Seachem Flourish Excel", amount: "4 mL", notes: "Liquid carbon" }));
  plantedMaint.push({ id: uid("m"), date: isoAt(now, 19, 11), type: "filter", notes: "Rinsed pre-filter sponge in tank water" });
  plantedMaint.push({ id: uid("m"), date: isoAt(now, 13, 12), type: "livestock", notes: "Added 6 cherry shrimp" });
  plantedMaint.push({ id: uid("m"), date: isoAt(now, 8, 20), type: "equipment", notes: "Checked heater — holding 77 °F" });

  // 20 gal nano reef: alkalinity & calcium drifting, salinity a touch high, phosphate creeping
  const reefLogs = [];
  const rdays = [28, 25, 21, 18, 14, 11, 7, 4, 1];
  const alk = [8.9, 8.8, 8.6, 8.7, 8.4, 8.2, 8.0, 7.8, 7.6];
  const ca = [435, 430, 432, 425, 420, 415, 408, 398, 392];
  const po4 = [0.05, 0.06, 0.06, 0.08, 0.09, 0.11, 0.13, 0.16, 0.19];
  rdays.forEach((dAgo, i) => {
    reefLogs.push({
      id: uid("log"),
      date: isoAt(now, dAgo, 19),
      values: {
        temp: r(78 + noise(i + 21) * 0.8, 1),
        ph: r(8.15 + noise(i + 25) * 0.1, 2),
        ammonia: 0,
        nitrite: 0,
        nitrate: r(4 + i * 0.5 + noise(i + 23) * 1, 1),
        phosphate: po4[i],
        salinity: r(1.0255 + i * 0.00012 + noise(i + 27) * 0.0002, 4),
        alk: alk[i],
        calcium: ca[i],
        magnesium: Math.round(1350 - i * 6 + noise(i + 29) * 10),
      },
      notes: i === 6 ? "Noticed coralline growth slowing" : "",
    });
  });
  const reefMaint = [];
  [27, 13].forEach((d) => reefMaint.push({ id: uid("m"), date: isoAt(now, d, 11), type: "water_change", percent: 15, notes: "15% water change with mixed reef salt" }));
  [26, 22, 18, 14, 10, 6, 2].forEach((d) => reefMaint.push({ id: uid("m"), date: isoAt(now, d, 21), type: "dose", chemicalId: "redsea-foundation-b", chemical: "Red Sea Reef Foundation B (KH/Alkalinity)", amount: "4 mL", notes: "Alkalinity supplement" }));
  [25, 21, 17, 13, 9, 5, 1].forEach((d) => reefMaint.push({ id: uid("m"), date: isoAt(now, d, 21), type: "dose", chemicalId: "redsea-foundation-a", chemical: "Red Sea Reef Foundation A (Ca/Sr)", amount: "4 mL", notes: "Calcium supplement" }));
  reefMaint.push({ id: uid("m"), date: isoAt(now, 20, 12), type: "equipment", notes: "Cleaned protein skimmer cup" });
  reefMaint.push({ id: uid("m"), date: isoAt(now, 15, 12), type: "livestock", notes: "Added zoanthid frag" });
  reefMaint.push({ id: uid("m"), date: isoAt(now, 13, 13), type: "filter", notes: "Replaced filter floss" });

  const tanks = [
    {
      id: "tank-planted-40",
      name: "Planted Community 40",
      type: "planted",
      volume: 40,
      volumeUnit: "gal_us",
      dimensions: '36" × 18" × 16"',
      notes: "Planted community with tetras, corydoras and cherry shrimp. Pressurized CO₂, medium light.",
      targets: structuredCloneSafe(DEFAULT_TARGETS.planted),
      logs: plantedLogs,
      maintenance: plantedMaint,
      chemicals: ["seachem-prime", "aco-easy-green", "seachem-flourish-excel", "seachem-flourish", "seachem-stability"],
      customChemicals: [],
    },
    {
      id: "tank-reef-20",
      name: "Nano Reef 20",
      type: "reef",
      volume: 20,
      volumeUnit: "gal_us",
      dimensions: '24" × 12" × 16" (+ 5 gal sump)',
      notes: "Nano reef with clownfish pair, zoas, hammer and frogspawn. RO/DI water, ATO.",
      targets: structuredCloneSafe(DEFAULT_TARGETS.reef),
      logs: reefLogs,
      maintenance: reefMaint,
      chemicals: ["seachem-prime", "redsea-foundation-a", "redsea-foundation-b", "redsea-foundation-c", "brightwell-microbacter7"],
      customChemicals: [],
    },
  ];
  return {
    version: SCHEMA_VERSION,
    activeTankId: tanks[0].id,
    settings: { doseUnitLiquid: "mL", doseUnitDry: "g", capMl: 5, waterChangePct: 25 },
    tanks,
    demo: true,
  };
}

function structuredCloneSafe(o) { return JSON.parse(JSON.stringify(o)); }

export function createEmptyTank(name = "My Aquarium", type = "freshwater", volume = 20, volumeUnit = "gal_us") {
  return {
    id: uid("tank"),
    name, type, volume, volumeUnit,
    dimensions: "", notes: "",
    targets: structuredCloneSafe(DEFAULT_TARGETS[type] || DEFAULT_TARGETS.freshwater),
    logs: [], maintenance: [], chemicals: [], customChemicals: [],
  };
}

export function validateState(obj) {
  if (!obj || typeof obj !== "object") return "Not a valid backup file.";
  if (!Array.isArray(obj.tanks)) return "Backup is missing the tanks list.";
  for (const t of obj.tanks) {
    if (!t || typeof t !== "object" || !t.id || !t.name) return "A tank entry is invalid.";
    if (!Array.isArray(t.logs)) t.logs = [];
    if (!Array.isArray(t.maintenance)) t.maintenance = [];
    if (!Array.isArray(t.chemicals)) t.chemicals = [];
    if (!Array.isArray(t.customChemicals)) t.customChemicals = [];
    if (!t.targets) t.targets = structuredCloneSafe(DEFAULT_TARGETS[t.type] || DEFAULT_TARGETS.freshwater);
  }
  if (!obj.settings) obj.settings = { doseUnitLiquid: "mL", doseUnitDry: "g", capMl: 5, waterChangePct: 25 };
  return null;
}
