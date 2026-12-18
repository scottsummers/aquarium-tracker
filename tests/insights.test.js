import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as I from "../src/insights.js";
import { createDemoState, createEmptyTank, validateState } from "../src/demo.js";
import { VOLUME_UNITS, MASS_UNITS, DOSING_UNITS } from "../src/units.js";

const NOW = new Date("2026-12-18T12:00:00").getTime();
const day = (n) => new Date(NOW - n * 86400000).toISOString();
const ids = (res) => res.insights.map((i) => i.id);

function tank(type, series, maintenance = [], targets) {
  return {
    id: "t", name: "T", type, volume: 40, volumeUnit: "gal_us",
    targets: targets || JSON.parse(JSON.stringify(I.DEFAULT_TARGETS[type])),
    logs: series.map((values, i) => ({ id: "l" + i, date: day((series.length - 1 - i) * 3), values })),
    maintenance,
  };
}
const wc = (d) => ({ id: "m" + d, date: day(d), type: "water_change", percent: 30 });

test("critical ammonia and nitrite alerts", () => {
  const res = I.analyzeTank(tank("freshwater", [
    { ammonia: 0, nitrite: 0, nitrate: 10, temp: 77, ph: 7.2 },
    { ammonia: 0.5, nitrite: 0.25, nitrate: 10, temp: 77, ph: 7.2 },
    { ammonia: 0.25, nitrite: 0.5, nitrate: 10, temp: 77, ph: 7.2 },
  ], [wc(2)]), { now: NOW });
  assert.ok(ids(res).includes("ammonia"));
  assert.ok(ids(res).includes("nitrite"));
  assert.equal(res.insights[0].severity, "critical");
  assert.equal(res.status, "Action needed");
  assert.ok(res.insights.find((i) => i.id === "ammonia").actions.join(" ").includes("Prime"));
});

test("rising nitrate trend is detected with a suggested water change", () => {
  const res = I.analyzeTank(tank("freshwater", [10, 14, 18, 22, 26].map((n) => ({ nitrate: n, ammonia: 0, nitrite: 0, temp: 77 }))), { now: NOW });
  const r = res.insights.find((i) => i.id === "nitrate-rising");
  assert.ok(r, JSON.stringify(ids(res)));
  assert.match(r.detail, /water change/);
});

test("high nitrate suggests a water-change percentage", () => {
  const res = I.analyzeTank(tank("freshwater", [30, 40, 50, 60].map((n) => ({ nitrate: n, ammonia: 0, nitrite: 0 }))), { now: NOW });
  const r = res.insights.find((i) => i.id === "nitrate-high");
  assert.ok(r);
  // 60 -> 30 (75% of 40): 50%
  assert.match(r.detail, /about 50%/);
  assert.equal(I.suggestedWaterChangePct(60, 30), 50);
  assert.equal(I.suggestedWaterChangePct(20, 30), 0);
});

test("KH declining toward < 3 dKH warns of pH crash", () => {
  const res = I.analyzeTank(tank("freshwater", [5.5, 5.0, 4.5, 4.0, 3.6].map((k) => ({ kh: k, ammonia: 0, nitrite: 0, nitrate: 10 }))), { now: NOW });
  const r = res.insights.find((i) => i.id === "kh-declining");
  assert.ok(r, JSON.stringify(ids(res)));
  assert.match(r.detail, /pH crash/);
});

test("temperature variance over 2 °F", () => {
  const res = I.analyzeTank(tank("freshwater", [76, 79, 76.5, 78.8].map((t) => ({ temp: t, ammonia: 0, nitrite: 0, nitrate: 10 }))), { now: NOW });
  assert.ok(ids(res).includes("temp-variance"));
});

test("reef calcium / alkalinity imbalance", () => {
  const res = I.analyzeTank(tank("reef", [
    { calcium: 420, alk: 8.5, magnesium: 1350, salinity: 1.0255, ammonia: 0, nitrite: 0 },
    { calcium: 410, alk: 8.6, magnesium: 1340, salinity: 1.0255, ammonia: 0, nitrite: 0 },
    { calcium: 370, alk: 10.4, magnesium: 1340, salinity: 1.0255, ammonia: 0, nitrite: 0 },
  ], [wc(1)]), { now: NOW });
  assert.ok(ids(res).includes("reef-ca-alk"), JSON.stringify(ids(res)));
});

test("planted low nitrate / phosphate flagged", () => {
  const res = I.analyzeTank(tank("planted", [0, 1, 2].map(() => ({ nitrate: 3, phosphate: 0.1, ammonia: 0, nitrite: 0 }))), { now: NOW });
  assert.ok(ids(res).includes("nitrate-low-planted"));
  assert.ok(ids(res).includes("phosphate-low-planted"));
});

test("freshwater high nitrate + phosphate algae risk", () => {
  const res = I.analyzeTank(tank("freshwater", [0, 1, 2].map(() => ({ nitrate: 38, phosphate: 2, ammonia: 0, nitrite: 0 }))), { now: NOW });
  assert.ok(ids(res).includes("algae-risk"));
});

test("healthy stable tank scores high", () => {
  const series = [0, 1, 2, 3, 4].map((i) => ({ temp: 77 + (i % 2) * 0.3, ph: 7.2, ammonia: 0, nitrite: 0, nitrate: 15 + (i % 2), gh: 7, kh: 5, tds: 220, phosphate: 0.3 }));
  const res = I.analyzeTank(tank("freshwater", series, [wc(2), { id: "f", date: day(10), type: "filter" }]), { now: NOW });
  assert.equal(res.status, "Healthy", JSON.stringify(res.insights));
  assert.ok(res.score >= 90, "score " + res.score);
  assert.ok(ids(res).includes("stable"));
});

test("maintenance cadence: overdue water change and test", () => {
  const t = tank("freshwater", [{ nitrate: 10 }, { nitrate: 10 }, { nitrate: 10 }], [wc(25)]);
  t.logs = t.logs.map((l) => ({ ...l, date: new Date(new Date(l.date).getTime() - 12 * 86400000).toISOString() }));
  const res = I.analyzeTank(t, { now: NOW });
  assert.ok(ids(res).includes("wc-overdue"));
  assert.ok(ids(res).includes("test-overdue"));
});

test("empty tank reports no data", () => {
  const res = I.analyzeTank(createEmptyTank(), { now: NOW });
  assert.equal(res.score, null);
  assert.equal(res.status, "No data");
});

test("demo data: two tanks with 3–4 weeks of logs and sensible insights", () => {
  const s = createDemoState(NOW);
  assert.equal(s.tanks.length, 2);
  for (const t of s.tanks) {
    assert.ok(t.logs.length >= 8);
    const span = (new Date(t.logs.at(-1).date) - new Date(t.logs[0].date)) / 86400000;
    assert.ok(span >= 21 && span <= 30, "span " + span);
    assert.ok(t.maintenance.length >= 5);
    assert.ok(t.chemicals.length >= 3);
  }
  const planted = I.analyzeTank(s.tanks[0], { now: NOW });
  assert.ok(ids(planted).includes("nitrate-rising"), JSON.stringify(ids(planted)));
  const reef = I.analyzeTank(s.tanks[1], { now: NOW });
  assert.ok(reef.insights.length >= 2);
  assert.ok(reef.score < 100);
  assert.equal(validateState(JSON.parse(JSON.stringify(s))), null);
  assert.ok(validateState({ foo: 1 }));
});

test("chemicals.json integrity", () => {
  const doc = JSON.parse(readFileSync(new URL("../data/chemicals.json", import.meta.url), "utf8"));
  const chems = doc.chemicals;
  assert.ok(chems.length >= 25, "count " + chems.length);
  const cats = new Set();
  const idsSeen = new Set();
  for (const c of chems) {
    for (const f of ["id", "brand", "name", "category", "form", "rates", "frequency", "notes", "sourceUrl"]) assert.ok(c[f], c.id + " missing " + f);
    assert.ok(!idsSeen.has(c.id), "duplicate " + c.id); idsSeen.add(c.id);
    assert.match(c.sourceUrl, /^https:\/\//);
    assert.ok(["liquid", "dry"].includes(c.form));
    assert.ok(c.rates.length >= 1);
    assert.ok(c.rates.some((r) => r.isDefault));
    cats.add(c.category);
    for (const r of c.rates) {
      assert.ok(r.amount > 0, c.id + " amount");
      assert.ok(r.perVolume > 0, c.id + " perVolume");
      assert.ok(r.labelText && r.label, c.id + " label text");
      assert.ok(VOLUME_UNITS[r.perVolumeUnit], c.id + " bad volume unit " + r.perVolumeUnit);
      const units = c.form === "dry" ? MASS_UNITS : DOSING_UNITS;
      assert.ok(units[r.amountUnit], c.id + " bad amount unit " + r.amountUnit);
    }
  }
  for (const cat of ["Water Conditioners", "Beneficial Bacteria", "Planted Fertilizers", "Buffers / Remineralizers", "Reef 2-Part / Trace", "Medications / Algae Control"]) assert.ok(cats.has(cat), "missing category " + cat);
  for (const brand of ["Seachem", "API", "Fritz", "Aquarium Co-Op", "Brightwell Aquatics", "Red Sea", "Hikari"]) assert.ok(chems.some((c) => c.brand === brand), "missing brand " + brand);
});
