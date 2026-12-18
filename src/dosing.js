// dosing.js — dose calculations + label-text parser. Pure functions, no DOM.
import {
  VOLUME_UNITS, MASS_UNITS, dosingUnits, convertVolume, convertDosing, convertMass,
} from "./units.js";

export const SAFETY_NOTE = "Always verify against your bottle label.";

export function defaultRate(chem) {
  return chem.rates.find((r) => r.isDefault) || chem.rates[0];
}

export function isMassUnit(unit) {
  return unit in MASS_UNITS;
}

/** Convert a dose expressed in its native unit into the requested output unit. */
export function convertDose(value, fromUnit, toUnit, opts = {}) {
  if (fromUnit === toUnit) return value;
  const fromMass = isMassUnit(fromUnit), toMass = isMassUnit(toUnit);
  if (fromMass !== toMass) {
    throw new Error("Cannot convert a " + (fromMass ? "dry" : "liquid") + " dose to " + toUnit);
  }
  return fromMass
    ? convertMass(value, fromUnit, toUnit, opts.dryTspGrams)
    : convertDosing(value, fromUnit, toUnit, opts.capMl);
}

export function doseUnitOptions(form, opts = {}) {
  if (form === "dry") {
    return ["g", "mg", "oz", "tsp_dry", "tbsp_dry"].map((k) => ({ key: k, ...MASS_UNITS[k] }));
  }
  const t = dosingUnits(opts.capMl ?? 5);
  return ["mL", "drops", "cap_seachem", "cap", "tsp", "tbsp", "floz_us", "uL", "cc"].map((k) => ({ key: k, ...t[k] }));
}

/**
 * Compute a dose.
 * rate: { amount, amountUnit, perVolume, perVolumeUnit }
 */
export function calculateDose(rate, tankVolume, tankUnit = "gal_us", outputUnit = null, opts = {}) {
  if (!(rate.amount > 0) || !(rate.perVolume > 0)) throw new Error("Rate must be positive");
  if (!(tankVolume >= 0)) throw new Error("Volume must be zero or positive");
  const tankInRef = convertVolume(tankVolume, tankUnit, rate.perVolumeUnit);
  const native = (rate.amount / rate.perVolume) * tankInRef;
  const unit = outputUnit || rate.amountUnit;
  const value = convertDose(native, rate.amountUnit, unit, opts);
  return { native, nativeUnit: rate.amountUnit, value, unit, tankInRef };
}

/** Full-tank dose plus dose for a water-change volume (percent of tank). */
export function doseForTankAndChange(rate, tankVolume, tankUnit, changePercent, outputUnit = null, opts = {}) {
  const pct = Math.max(0, Math.min(100, Number(changePercent) || 0));
  const full = calculateDose(rate, tankVolume, tankUnit, outputUnit, opts);
  const changeVolume = (tankVolume * pct) / 100;
  const change = calculateDose(rate, changeVolume, tankUnit, outputUnit, opts);
  return { full, change, changePercent: pct, changeVolume, changeVolumeUnit: tankUnit };
}

/** Dosing ratio calculator: label amount per reference volume -> amount for my tank. */
export function ratioDose({ amount, amountUnit, refVolume, refUnit, tankVolume, tankUnit, outputUnit }, opts = {}) {
  return calculateDose({ amount, amountUnit, perVolume: refVolume, perVolumeUnit: refUnit }, tankVolume, tankUnit, outputUnit, opts);
}

// ---------------- Label-text parser ----------------
const FRACTIONS = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };

export function parseNumber(s) {
  if (s == null) return NaN;
  s = String(s).trim().replace(/,/g, "");
  if (FRACTIONS[s] != null) return FRACTIONS[s];
  let m = s.match(/^(\d+(?:\.\d+)?)\s*([½¼¾⅓⅔⅛])$/);
  if (m) return Number(m[1]) + FRACTIONS[m[2]];
  m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = s.match(/^(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) / Number(m[2]);
  return Number(s);
}

const NUM = "(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:[.,]\\d+)?\\s*[½¼¾⅓⅔⅛]?|[½¼¾⅓⅔⅛]|\\.\\d+)";

const AMOUNT_UNITS = [
  [/^milli-?lit(?:er|re)s?$|^ml$|^mls$/i, "mL", "liquid"],
  [/^micro-?lit(?:er|re)s?$|^[uµ]l$/i, "uL", "liquid"],
  [/^cc$|^ccs$/i, "cc", "liquid"],
  [/^drops?$|^gtt$/i, "drops", "liquid"],
  [/^capfuls?$|^caps?$|^cap\s*fulls?$/i, "cap", "liquid"],
  [/^tea\s*spoons?(?:ful)?s?$|^tsp\.?$|^tsps?$/i, "tsp", "liquid"],
  [/^table\s*spoons?(?:ful)?s?$|^tbsp\.?$|^tbs\.?$/i, "tbsp", "liquid"],
  [/^(?:fl\.?\s*|fluid\s*)?(?:oz|ounces?)\.?$/i, "floz_us", "liquid"],
  [/^pumps?$|^pumpfuls?$|^squirts?$/i, "pump", "liquid"],
  [/^grams?$|^g$|^gms?$/i, "g", "dry"],
  [/^milligrams?$|^mg$/i, "mg", "dry"],
  [/^kilograms?$|^kg$/i, "kg", "dry"],
  [/^scoops?$|^measures?$/i, "scoop", "dry"],
];

const VOLUME_UNIT_RE = "(?:(?:us|u\\.s\\.|imperial|uk|imp\\.?)[-\\s]*)?(?:gallons?|gal\\.?|gals\\.?|lit(?:er|re)s?|l|millilit(?:er|re)s?|ml|quarts?|qt\\.?)";

function normAmountUnit(raw, context) {
  const r = raw.trim().toLowerCase().replace(/\s+/g, " ");
  const dryContext = /\b(powder|dry|grams?|dissolve)\b/i.test(context);
  for (const [re, key, kind] of AMOUNT_UNITS) {
    if (re.test(r)) {
      if (key === "floz_us" && dryContext && !/fl|fluid/.test(r)) return { key: "oz", kind: "dry" };
      if ((key === "tsp" || key === "tbsp") && dryContext) return { key: key + "_dry", kind: "dry" };
      return { key, kind };
    }
  }
  if (/^(?:oz|ounces?)\.?$/i.test(r) && dryContext) return { key: "oz", kind: "dry" };
  return null;
}

function normVolumeUnit(raw) {
  const r = raw.trim().toLowerCase().replace(/\./g, "");
  if (/gal/.test(r)) return /imperial|uk|imp/.test(r) ? "gal_uk" : "gal_us";
  if (/^ml$|millilit/.test(r)) return "mL";
  if (/quart|qt/.test(r)) return "qt_us";
  if (/lit|^l$/.test(r)) return "L";
  return null;
}

const UNIT_WORDS = "(?:milli-?lit(?:er|re)s?|ml|mls|micro-?lit(?:er|re)s?|[uµ]l|cc|drops?|gtt|capfuls?|caps?|cap\\s*fulls?|tea\\s*spoons?(?:ful)?s?|tsp\\.?|tsps?|table\\s*spoons?(?:ful)?s?|tbsp\\.?|tbs\\.?|(?:fl\\.?\\s*|fluid\\s*)?(?:oz|ounces?)\\.?|pumps?|pumpfuls?|squirts?|grams?|gms?|g|milligrams?|mg|kilograms?|kg|scoops?|measures?)";

/**
 * Parse a dosing instruction from a bottle label or web page.
 */
export function parseLabel(text) {
  const warnings = [];
  if (!text || !String(text).trim()) return { ok: false, error: "Paste a dosing sentence first." };
  const t = String(text)
    .replace(/\u00a0/g, " ")
    .replace(/[’‘]/g, "'")
    .replace(/[–—]/g, "-");
  const perRe = new RegExp(
    " (?:\\bof\\b|\\bper\\b|\\bfor\\s+(?:each|every)\\b|\\bfor\\b|\\bto\\s+(?:each|every)\\b|\\bin\\s+(?:each|every)\\b|\\bto\\b|\\beach\\b|\\bevery\\b|\\/)\\s*(?:each\\s+|every\\s+)?(" + NUM + ")?\\s*(" + VOLUME_UNIT_RE + ")\\b",
    "gi",
  );
  const amtRe = new RegExp("(" + NUM + ")\\s*(" + UNIT_WORDS + ")(?![a-z])", "gi");

  let perMatch = null;
  for (const m of t.matchAll(perRe)) {
    const vu = normVolumeUnit(m[2]);
    if (!vu) continue;
    const before = t.slice(0, m.index);
    if (![...before.matchAll(amtRe)].length) continue;
    if (!perMatch) perMatch = { m, vu };
    if (vu === "gal_us" || vu === "gal_uk") { perMatch = { m, vu }; break; }
  }
  if (!perMatch) return { ok: false, error: "Couldn't find a reference volume (e.g. \"per 10 gallons\"). Try including the volume the dose is for." };

  const before = t.slice(0, perMatch.m.index);
  const amounts = [...before.matchAll(amtRe)];
  if (!amounts.length) return { ok: false, error: "Couldn't find a dose amount (e.g. \"5 mL\", \"10 drops\", \"1 tsp\")." };

  const parsed = amounts.map((a) => ({ raw: a[0], n: parseNumber(a[1]), u: normAmountUnit(a[2], t) }));
  const valid = parsed.filter((p) => p.u && Number.isFinite(p.n) && p.n > 0);
  // Prefer an explicit metric equivalent (mL or g), e.g. "1 capful (5 mL)" or "1 tablespoon (16 g)".
  let chosen = [...valid].reverse().find((p) => p.u.key === "mL" || p.u.key === "g") || valid[valid.length - 1] || null;
  if (!chosen) return { ok: false, error: "Unrecognized dose unit." };

  const after0 = t.slice(perMatch.m.index + perMatch.m[0].length);
  const eq0 = after0.match(new RegExp("^\\s*(?:of\\s+(?:[a-z]+\\s+){0,2}water\\s*)?\\(\\s*(" + NUM + ")\\s*(" + VOLUME_UNIT_RE + ")\\s*\\)", "i"));
  if (eq0 && perMatch.vu === "L" && /^gal/.test(normVolumeUnit(eq0[2]) || "")) {
    perMatch = { m: { 0: eq0[0], index: perMatch.m.index + perMatch.m[0].length, 1: eq0[1] }, vu: normVolumeUnit(eq0[2]), shifted: true };
  }
  let perVolume = perMatch.m[1] ? parseNumber(perMatch.m[1]) : 1;
  if (!Number.isFinite(perVolume) || perVolume <= 0) perVolume = 1;
  if (!(chosen.n > 0)) return { ok: false, error: "Dose amount must be greater than zero." };

  const equivalents = parsed.filter((p) => p !== chosen && p.u).map((p) => ({ amount: p.n, unit: p.u.key, raw: p.raw.trim() }));

  let amountUnit = chosen.u.key;
  const kind = chosen.u.kind;
  if (amountUnit === "cap") {
    if (/seachem/i.test(t)) amountUnit = "cap_seachem";
    else warnings.push("Capful size varies by brand (Seachem caps are 5 mL). Check for a mL equivalent on the label.");
  }
  if (amountUnit === "pump") warnings.push("Pump volume varies by bottle (Aquarium Co-Op pumps are 1 mL). Check for a mL equivalent.");
  if (amountUnit === "scoop") warnings.push("Scoop size varies by product. Check for a gram equivalent.");
  if (/tsp_dry|tbsp_dry/.test(amountUnit)) warnings.push("Dry spoon measures are approximate; weight in grams is more accurate.");
  if (amountUnit === "drops") warnings.push("Drops vary with dropper and liquid; 20 drops ≈ 1 mL is assumed.");

  const after = perMatch.shifted ? "" : t.slice(perMatch.m.index + perMatch.m[0].length);
  const eq = after.match(new RegExp("^\\s*(?:of\\s+(?:[a-z]+\\s+){0,2}water\\s*)?\\(\\s*(" + NUM + ")\\s*(" + VOLUME_UNIT_RE + ")\\s*\\)", "i"));
  const volumeEquivalents = eq ? [{ volume: parseNumber(eq[1]), unit: normVolumeUnit(eq[2]) }] : [];

  return {
    ok: true,
    amount: chosen.n,
    amountUnit,
    amountKind: kind,
    perVolume,
    perVolumeUnit: perMatch.vu,
    equivalents,
    volumeEquivalents,
    matched: { amount: chosen.raw.trim(), per: perMatch.m[0].trim() },
    warnings,
  };
}

export function searchChemicals(chemicals, query, category = "") {
  const q = (query || "").trim().toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);
  return chemicals.filter((c) => {
    if (category && c.category !== category) return false;
    if (!tokens.length) return true;
    const hay = [c.brand, c.name, c.category, c.notes, ...(c.rates || []).map((r) => r.labelText)].join(" ").toLowerCase();
    return tokens.every((tok) => hay.includes(tok));
  });
}

export function lookupLinks(query) {
  const q = encodeURIComponent(((query || "aquarium").trim()) + " aquarium dosing directions");
  return [
    { label: "Web search", url: "https://duckduckgo.com/?q=" + q },
    { label: "Seachem", url: "https://www.seachem.com/" },
    { label: "API Fishcare", url: "https://apifishcare.com/" },
    { label: "Fritz Aquatics", url: "https://fritzaquatics.com/" },
    { label: "Aquarium Co-Op", url: "https://www.aquariumcoop.com/" },
  ];
}

export { VOLUME_UNITS };
