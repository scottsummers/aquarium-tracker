import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as D from "../src/dosing.js";

const catalog = JSON.parse(readFileSync(new URL("../data/chemicals.json", import.meta.url), "utf8")).chemicals;
const byId = (id) => catalog.find((c) => c.id === id);
const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), a + " != " + b);

test("Prime: full tank and water-change doses", () => {
  const rate = D.defaultRate(byId("seachem-prime"));
  const r = D.doseForTankAndChange(rate, 40, "gal_us", 25, "mL");
  close(r.full.value, 4);      // 5 mL per 50 gal -> 40 gal = 4 mL
  close(r.change.value, 1);    // 10 gal change = 1 mL
  close(r.changeVolume, 10);
  const r50 = D.doseForTankAndChange(rate, 40, "gal_us", 50, "mL");
  close(r50.change.value, 2);
});

test("dose unit switching (drops, caps, tsp)", () => {
  const rate = D.defaultRate(byId("seachem-prime"));
  close(D.calculateDose(rate, 50, "gal_us", "drops").value, 100);
  close(D.calculateDose(rate, 50, "gal_us", "cap_seachem").value, 1);
  close(D.calculateDose(rate, 50, "gal_us", "tsp").value, 5 / 4.92892159375);
});

test("tank volume units are normalized (liters, UK gallons)", () => {
  const rate = D.defaultRate(byId("seachem-flourish")); // 5 mL per 250 L (60 US gal)
  close(D.calculateDose(rate, 60 * 3.785411784, "L", "mL").value, 5);
  close(D.calculateDose(rate, 60, "gal_us", "mL").value, 5);
  const prime = D.defaultRate(byId("seachem-prime"));
  close(D.calculateDose(prime, 1, "gal_uk", "mL").value, 5 * (4.54609 / 3.785411784) / 50, 1e-9);
});

test("dry products stay in grams; tsp_dry uses density", () => {
  const eq = D.defaultRate(byId("seachem-equilibrium")); // 16 g per 20 gal
  close(D.calculateDose(eq, 40, "gal_us", "g").value, 32);
  close(D.calculateDose(eq, 20, "gal_us", "tbsp_dry", { dryTspGrams: 16 / 3 }).value, 1, 1e-9);
  assert.throws(() => D.calculateDose(eq, 20, "gal_us", "mL"));
});

test("ratio calculator", () => {
  const r = D.ratioDose({ amount: 5, amountUnit: "mL", refVolume: 50, refUnit: "gal_us", tankVolume: 40, tankUnit: "gal_us", outputUnit: "mL" });
  close(r.value, 4);
  const r2 = D.ratioDose({ amount: 1, amountUnit: "tsp", refVolume: 20, refUnit: "gal_us", tankVolume: 10, tankUnit: "gal_us", outputUnit: "mL" });
  close(r2.value, 4.92892159375 / 2);
  const r3 = D.ratioDose({ amount: 10, amountUnit: "drops", refVolume: 10, refUnit: "gal_us", tankVolume: 100, tankUnit: "L", outputUnit: "mL" });
  close(r3.value, (10 * 0.05) * (100 / 3.785411784) / 10);
});

test("label parser: catalog label texts round-trip to the stored rate", () => {
  let checked = 0;
  for (const c of catalog) {
    for (const rate of c.rates) {
      const p = D.parseLabel(rate.labelText);
      if (!p.ok) continue;
      // compare dose per US gallon in base units
      const parsedNative = (() => {
        try { return D.convertDose(p.amount, p.amountUnit, rate.amountUnit); } catch { return null; }
      })();
      if (parsedNative == null) continue;
      const a = D.calculateDose({ amount: parsedNative, amountUnit: rate.amountUnit, perVolume: p.perVolume, perVolumeUnit: p.perVolumeUnit }, 10, "gal_us").native;
      const b = D.calculateDose(rate, 10, "gal_us").native;
      if (Math.abs(a - b) <= 0.03 * b) checked++;
    }
  }
  assert.ok(checked >= 25, "only " + checked + " label texts parsed consistently");
});

test("label parser: required examples", () => {
  let p = D.parseLabel("Use 1 capful (5 mL) for each 50 US gallons");
  assert.equal(p.ok, true); assert.equal(p.amount, 5); assert.equal(p.amountUnit, "mL"); assert.equal(p.perVolume, 50); assert.equal(p.perVolumeUnit, "gal_us");
  p = D.parseLabel("10 drops per 10 gallons");
  assert.equal(p.amount, 10); assert.equal(p.amountUnit, "drops"); assert.equal(p.perVolume, 10);
  p = D.parseLabel("1 tsp per 20 gal");
  assert.equal(p.amount, 1); assert.equal(p.amountUnit, "tsp"); assert.equal(p.perVolume, 20);
});

test("label parser: fractions, metric, 'to', dry powders, failures", () => {
  let p = D.parseLabel("Add 1/4 teaspoon (2g) for every 80 L");
  assert.equal(p.amount, 2); assert.equal(p.amountUnit, "g"); assert.equal(p.perVolume, 80); assert.equal(p.perVolumeUnit, "L");
  p = D.parseLabel("½ cap per 5 gallons");
  assert.equal(p.amount, 0.5); assert.equal(p.amountUnit, "cap");
  p = D.parseLabel("add one (1) teaspoon (~5 mL) of Ich-X to 10 gallons (38 L)");
  assert.equal(p.ok, true); assert.equal(p.amount, 5); assert.equal(p.perVolume, 10);
  p = D.parseLabel("Dose 2 ml per 1 UK gallon");
  assert.equal(p.perVolumeUnit, "gal_uk");
  p = D.parseLabel("Use 1 tablespoon per gallon");
  assert.equal(p.perVolume, 1); assert.equal(p.amountUnit, "tbsp");
  assert.equal(D.parseLabel("Shake well before use").ok, false);
  assert.equal(D.parseLabel("").ok, false);
});

test("parsed rule feeds the dose calculator", () => {
  const p = D.parseLabel("10 drops per 10 gallons");
  const r = D.doseForTankAndChange(p, 40, "gal_us", 25, "mL");
  close(r.full.value, 2);    // 40 drops = 2 mL
  close(r.change.value, 0.5);
});

test("search and lookup links", () => {
  assert.ok(D.searchChemicals(catalog, "prime").some((c) => c.id === "seachem-prime"));
  assert.ok(D.searchChemicals(catalog, "", "Beneficial Bacteria").every((c) => c.category === "Beneficial Bacteria"));
  assert.equal(D.searchChemicals(catalog, "seachem reef").length >= 4, true);
  const links = D.lookupLinks("Some Product");
  assert.ok(links[0].url.includes("Some%20Product"));
});
