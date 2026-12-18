import { test } from "node:test";
import assert from "node:assert/strict";
import * as U from "../src/units.js";

const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), a + " != " + b);

test("volume: known equivalences", () => {
  close(U.convertVolume(1, "gal_us", "L"), 3.785411784);
  close(U.convertVolume(1, "gal_uk", "L"), 4.54609);
  close(U.convertVolume(1, "gal_us", "floz_us"), 128);
  close(U.convertVolume(1, "gal_us", "qt_us"), 4);
  close(U.convertVolume(1, "gal_us", "cup_us"), 16);
  close(U.convertVolume(1, "gal_us", "in3"), 231);
  close(U.convertVolume(1, "ft3", "gal_us"), 7.480519, 1e-5);
  close(U.convertVolume(1, "L", "mL"), 1000);
  close(U.convertVolume(1, "gal_uk", "gal_us"), 1.20095, 1e-4);
});

test("volume: round-trip for every unit pair", () => {
  const keys = Object.keys(U.VOLUME_UNITS);
  for (const a of keys) for (const b of keys) close(U.convertVolume(U.convertVolume(37.5, a, b), b, a), 37.5, 1e-9);
});

test("liquid dosing: known equivalences", () => {
  close(U.convertDosing(1, "mL", "drops"), 20);
  close(U.convertDosing(5, "mL", "cap_seachem"), 1);
  close(U.convertDosing(1, "tsp", "mL"), 4.92892159375);
  close(U.convertDosing(1, "tbsp", "tsp"), 3);
  close(U.convertDosing(1, "floz_us", "tbsp"), 2);
  close(U.convertDosing(1, "mL", "uL"), 1000);
  close(U.convertDosing(1, "cc", "mL"), 1);
  close(U.convertDosing(1, "cap", "mL", 10), 10);
  close(U.convertDosing(1, "cap", "mL", 5), 5);
});

test("liquid dosing: round-trip", () => {
  const keys = Object.keys(U.DOSING_UNITS);
  for (const a of keys) for (const b of keys) close(U.convertDosing(U.convertDosing(3.3, a, b), b, a), 3.3, 1e-9);
});

test("mass: known equivalences and dry tsp density", () => {
  close(U.convertMass(1, "oz", "g"), 28.349523125);
  close(U.convertMass(1, "g", "mg"), 1000);
  close(U.convertMass(1, "lb", "oz"), 16);
  close(U.convertMass(1, "grain", "mg"), 64.79891);
  close(U.convertMass(1, "tsp_dry", "g", 6), 6);
  close(U.convertMass(1, "tbsp_dry", "tsp_dry"), 3);
});

test("mass: round-trip", () => {
  const keys = Object.keys(U.MASS_UNITS);
  for (const a of keys) for (const b of keys) close(U.convertMass(U.convertMass(9.1, a, b), b, a), 9.1, 1e-9);
});

test("hardness conversions", () => {
  close(U.convertHardness(1, "dKH", "ppm_kh"), 17.848, 1e-6);
  close(U.convertHardness(1, "meq_L", "dKH"), 2.8040, 1e-3);
  close(U.convertHardness(2, "meq_L", "dKH"), 5.608, 1e-3); // Seachem: 2 meq/L = 5.6 dKH
  close(U.convertHardness(1, "dGH", "ppm_gh"), 17.848);
  close(U.convertHardness(1, "gpg", "ppm_gh"), 17.118, 1e-4);
  close(U.convertHardness(1, "dGH", "gpg"), 1.04265, 1e-4);
  close(U.convertHardness(10, "ppm", "mg_L"), 10);
  const keys = Object.keys(U.HARDNESS_UNITS);
  for (const a of keys) for (const b of keys) close(U.convertHardness(U.convertHardness(4.2, a, b), b, a), 4.2, 1e-9);
});

test("conductivity to TDS with selectable factor", () => {
  close(U.conductivityToTds(500, 0.5), 250);
  close(U.conductivityToTds(500, 0.64), 320);
  close(U.conductivityToTds(500, 0.7), 350);
  close(U.tdsToConductivity(320, 0.64), 500);
});

test("salinity SG <-> ppt anchored to 35 ppt = 1.0264", () => {
  close(U.convertSalinity(35, "ppt", "sg"), 1.0264, 1e-6);
  close(U.convertSalinity(1.0264, "sg", "ppt"), 35, 1e-6);
  close(U.convertSalinity(1.0249, "sg", "ppt"), 33, 1e-3);
  close(U.convertSalinity(30, "ppt", "sg"), 1.0226, 1e-4);
  close(U.convertSalinity(35, "ppt", "psu"), 35);
  close(U.convertSalinity(0, "ppt", "sg"), 1.0);
  for (const ppt of [2, 8, 15, 22, 29, 34.5, 38, 42]) close(U.sgToPpt(U.pptToSg(ppt)), ppt, 1e-9);
});

test("temperature conversions", () => {
  close(U.convertTemp(32, "F", "C"), 0);
  close(U.convertTemp(77, "F", "C"), 25);
  close(U.convertTemp(0, "C", "K"), 273.15);
  close(U.convertTemp(25, "C", "F"), 77);
  close(U.convertTemp(300, "K", "C"), 26.85);
  for (const [a, b] of [["F", "C"], ["C", "K"], ["F", "K"]]) close(U.convertTemp(U.convertTemp(78.5, a, b), b, a), 78.5, 1e-9);
});

test("unknown units throw", () => {
  assert.throws(() => U.convertVolume(1, "gal_us", "furlong"));
  assert.throws(() => U.convertTemp(1, "F", "R"));
});
