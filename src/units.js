// units.js — pure conversion math. No DOM access, so it can be unit-tested in Node
// and ported to Swift / Kotlin / Dart almost line for line.

// ---------- Volume (base: liter) ----------
export const VOLUME_UNITS = {
  gal_us: { label: "US gallons", short: "US gal", toBase: 3.785411784 },
  gal_uk: { label: "UK (Imperial) gallons", short: "UK gal", toBase: 4.54609 },
  L: { label: "Liters", short: "L", toBase: 1 },
  mL: { label: "Milliliters", short: "mL", toBase: 0.001 },
  floz_us: { label: "US fluid ounces", short: "fl oz", toBase: 0.0295735295625 },
  qt_us: { label: "US quarts", short: "qt", toBase: 0.946352946 },
  cup_us: { label: "US cups", short: "cup", toBase: 0.2365882365 },
  in3: { label: "Cubic inches", short: "in³", toBase: 0.016387064 },
  ft3: { label: "Cubic feet", short: "ft³", toBase: 28.316846592 },
};

// ---------- Liquid dosing (base: milliliter) ----------
export const DROP_ML = 0.05; // 20 drops per mL (standard pharmacy/metric drop)
export const SEACHEM_CAP_ML = 5;
export function dosingUnits(capMl = 5) {
  return {
    mL: { label: "Milliliters (mL)", short: "mL", toBase: 1 },
    drops: { label: "Drops (0.05 mL)", short: "drops", toBase: DROP_ML },
    cap_seachem: { label: "Seachem capfuls (5 mL)", short: "Seachem caps", toBase: SEACHEM_CAP_ML },
    cap: { label: "Capfuls (configurable)", short: "caps", toBase: capMl },
    tsp: { label: "US teaspoons", short: "tsp", toBase: 4.92892159375 },
    tbsp: { label: "US tablespoons", short: "tbsp", toBase: 14.78676478125 },
    floz_us: { label: "US fluid ounces", short: "fl oz", toBase: 29.5735295625 },
    uL: { label: "Microliters (µL)", short: "µL", toBase: 0.001 },
    cc: { label: "Cubic centimeters (cc)", short: "cc", toBase: 1 },
    L: { label: "Liters", short: "L", toBase: 1000 },
  };
}
export const DOSING_UNITS = dosingUnits(5);

// ---------- Dry / mass (base: gram) ----------
// Dry teaspoon weights are APPROXIMATE and product-specific. Defaults come from
// manufacturer label equivalences (e.g. Seachem Alkaline Buffer: 1 tsp = 6 g).
export const DRY_TSP_DENSITIES = {
  generic: { label: "Generic powder (~5 g/tsp, rough)", gPerTsp: 5 },
  alkaline_buffer: { label: "Seachem Alkaline Buffer (6 g/tsp)", gPerTsp: 6 },
  acid_buffer: { label: "Seachem Acid Buffer (8 g/tsp)", gPerTsp: 8 },
  equilibrium: { label: "Seachem Equilibrium (~5.3 g/tsp)", gPerTsp: 16 / 3 },
  reef_builder: { label: "Seachem Reef Builder (6 g/tsp)", gPerTsp: 6 },
  reef_adv_calcium: { label: "Seachem Reef Advantage Calcium (5 g/tsp)", gPerTsp: 5 },
};
export function massUnits(dryTspGrams = 5) {
  return {
    g: { label: "Grams", short: "g", toBase: 1 },
    mg: { label: "Milligrams", short: "mg", toBase: 0.001 },
    kg: { label: "Kilograms", short: "kg", toBase: 1000 },
    oz: { label: "Ounces (weight)", short: "oz", toBase: 28.349523125 },
    lb: { label: "Pounds", short: "lb", toBase: 453.59237 },
    grain: { label: "Grains", short: "gr", toBase: 0.06479891 },
    tsp_dry: { label: "Dry teaspoons (approx.)", short: "tsp (dry)", toBase: dryTspGrams },
    tbsp_dry: { label: "Dry tablespoons (approx.)", short: "tbsp (dry)", toBase: dryTspGrams * 3 },
  };
}
export const MASS_UNITS = massUnits(5);

function convertLinear(table, value, from, to) {
  const f = table[from], t = table[to];
  if (!f) throw new Error("Unknown unit: " + from);
  if (!t) throw new Error("Unknown unit: " + to);
  if (!Number.isFinite(value)) throw new Error("Value must be a number");
  return (value * f.toBase) / t.toBase;
}
export const convertVolume = (v, from, to) => convertLinear(VOLUME_UNITS, v, from, to);
export const convertDosing = (v, from, to, capMl = 5) => convertLinear(dosingUnits(capMl), v, from, to);
export const convertMass = (v, from, to, dryTspGrams = 5) => convertLinear(massUnits(dryTspGrams), v, from, to);

// ---------- Water chemistry / hardness ----------
export const PPM_PER_DKH = 17.848; // 1 °dKH = 17.848 mg/L CaCO3
export const PPM_PER_MEQ = 50.0445; // 1 meq/L = 50.0445 mg/L CaCO3 (=> 1 meq/L ≈ 2.804 dKH)
export const PPM_PER_DGH = 17.848; // 1 °dGH = 17.848 mg/L CaCO3
export const PPM_PER_GPG = 17.118; // 1 grain/US gal = 64.79891 mg / 3.785411784 L

export const HARDNESS_UNITS = {
  dKH: { label: "Degrees carbonate hardness (°dKH)", short: "°dKH", group: "KH" },
  meq_L: { label: "Milliequivalents per liter (meq/L)", short: "meq/L", group: "KH" },
  ppm_kh: { label: "ppm CaCO₃ (alkalinity)", short: "ppm", group: "KH" },
  dGH: { label: "Degrees general hardness (°dGH)", short: "°dGH", group: "GH" },
  ppm_gh: { label: "ppm CaCO₃ (general hardness)", short: "ppm", group: "GH" },
  gpg: { label: "Grains per gallon (gpg)", short: "gpg", group: "GH" },
  ppm: { label: "ppm (parts per million)", short: "ppm", group: "conc" },
  mg_L: { label: "mg/L", short: "mg/L", group: "conc" },
};

export function hardnessToPpm(value, unit) {
  switch (unit) {
    case "dKH": return value * PPM_PER_DKH;
    case "meq_L": return value * PPM_PER_MEQ;
    case "ppm_kh":
    case "ppm_gh":
    case "ppm":
    case "mg_L": return value;
    case "dGH": return value * PPM_PER_DGH;
    case "gpg": return value * PPM_PER_GPG;
    default: throw new Error("Unknown hardness unit: " + unit);
  }
}
export function ppmToHardness(ppm, unit) {
  switch (unit) {
    case "dKH": return ppm / PPM_PER_DKH;
    case "meq_L": return ppm / PPM_PER_MEQ;
    case "ppm_kh":
    case "ppm_gh":
    case "ppm":
    case "mg_L": return ppm;
    case "dGH": return ppm / PPM_PER_DGH;
    case "gpg": return ppm / PPM_PER_GPG;
    default: throw new Error("Unknown hardness unit: " + unit);
  }
}
export function convertHardness(value, from, to) {
  if (!Number.isFinite(value)) throw new Error("Value must be a number");
  return ppmToHardness(hardnessToPpm(value, from), to);
}

export const TDS_FACTORS = [
  { value: 0.5, label: "0.50 — NaCl scale (common TDS pens)" },
  { value: 0.64, label: "0.64 — 442 natural-water scale" },
  { value: 0.7, label: "0.70 — KCl scale" },
];
export const conductivityToTds = (usCm, factor = 0.5) => usCm * factor;
export const tdsToConductivity = (ppm, factor = 0.5) => {
  if (!factor) throw new Error("Factor must be non-zero");
  return ppm / factor;
};

// ---------- Salinity ----------
// SG is specific gravity at 25 °C (77 °F). Anchored to the oceanographic reference
// 35 ppt = SG 1.0264 @ 25 °C (UNESCO EOS-80); near-linear across aquarium salinities.
// ppt (g salt / kg seawater) and PSU are numerically equivalent for hobby use.
export const SALINITY_TABLE_25C = [
  [0, 1.0], [5, 1.0038], [10, 1.0075], [15, 1.0113], [20, 1.015], [25, 1.0188],
  [28, 1.0211], [30, 1.0226], [31, 1.0233], [32, 1.0241], [33, 1.0249], [34, 1.0256],
  [35, 1.0264], [36, 1.0272], [37, 1.0279], [38, 1.0287], [39, 1.0294], [40, 1.0302],
];
export const SALINITY_UNITS = {
  sg: { label: "Specific gravity (SG @ 25 °C)", short: "SG" },
  ppt: { label: "Parts per thousand (ppt, ‰)", short: "ppt" },
  psu: { label: "Practical salinity units (PSU)", short: "PSU" },
};
export function pptToSg(ppt) {
  const t = SALINITY_TABLE_25C;
  if (ppt <= t[0][0]) return t[0][1] + (ppt - t[0][0]) * 0.000754;
  for (let i = 1; i < t.length; i++) {
    if (ppt <= t[i][0]) {
      const [p0, s0] = t[i - 1], [p1, s1] = t[i];
      return s0 + ((ppt - p0) / (p1 - p0)) * (s1 - s0);
    }
  }
  const [p0, s0] = t[t.length - 2], [p1, s1] = t[t.length - 1];
  return s1 + (ppt - p1) * ((s1 - s0) / (p1 - p0));
}
export function sgToPpt(sg) {
  const t = SALINITY_TABLE_25C;
  if (sg <= t[0][1]) return (sg - t[0][1]) / 0.000754;
  for (let i = 1; i < t.length; i++) {
    if (sg <= t[i][1]) {
      const [p0, s0] = t[i - 1], [p1, s1] = t[i];
      return p0 + ((sg - s0) / (s1 - s0)) * (p1 - p0);
    }
  }
  const [p0, s0] = t[t.length - 2], [p1, s1] = t[t.length - 1];
  return p1 + (sg - s1) / ((s1 - s0) / (p1 - p0));
}
export function convertSalinity(value, from, to) {
  if (!Number.isFinite(value)) throw new Error("Value must be a number");
  const ppt = from === "sg" ? sgToPpt(value) : (from === "ppt" || from === "psu") ? value : (() => { throw new Error("Unknown salinity unit: " + from); })();
  if (to === "sg") return pptToSg(ppt);
  if (to === "ppt" || to === "psu") return ppt;
  throw new Error("Unknown salinity unit: " + to);
}

// ---------- Temperature ----------
export const TEMP_UNITS = {
  F: { label: "Fahrenheit (°F)", short: "°F" },
  C: { label: "Celsius (°C)", short: "°C" },
  K: { label: "Kelvin (K)", short: "K" },
};
export function convertTemp(value, from, to) {
  if (!Number.isFinite(value)) throw new Error("Value must be a number");
  let c;
  if (from === "C") c = value;
  else if (from === "F") c = ((value - 32) * 5) / 9;
  else if (from === "K") c = value - 273.15;
  else throw new Error("Unknown temperature unit: " + from);
  if (to === "C") return c;
  if (to === "F") return (c * 9) / 5 + 32;
  if (to === "K") return c + 273.15;
  throw new Error("Unknown temperature unit: " + to);
}

// ---------- Formatting ----------
export function formatNumber(n, sig = 4) {
  if (!Number.isFinite(n)) return "—";
  if (n === 0) return "0";
  const a = Math.abs(n);
  if (a >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 1 });
  const digits = Math.max(0, sig - 1 - Math.floor(Math.log10(a)));
  const r = Number(n.toFixed(Math.min(digits, 6)));
  return r.toLocaleString("en-US", { maximumFractionDigits: Math.min(digits, 6) });
}
