// tests/unit/seed-health.test.mjs — evaluación del pool sin red.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { evaluar, leerUrlServicio } from "../../tools/seed-health.mjs";

const cargar = (n) => JSON.parse(fs.readFileSync(new URL(`../fixtures/seeds/${n}`, import.meta.url), "utf8"));

test("pool sano supera el umbral", () => {
  const r = evaluar(cargar("sano.json"), { minLive: 20 });
  assert.equal(r.vivas, 30);
  assert.equal(r.ok, true);
  assert.equal(r.edadMin, 10);
});

test("pool corto queda bajo el umbral", () => {
  const r = evaluar(cargar("bajo.json"), { minLive: 20 });
  assert.equal(r.vivas, 5);
  assert.equal(r.ok, false);
});

test("una semilla a 5 minutos no cuenta como viva pero tampoco está vencida", () => {
  const r = evaluar(cargar("por-vencer.json"), { minLive: 20 });
  assert.equal(r.vivas, 25);
  assert.equal(r.porVencer, 1);
  assert.equal(r.vencidas, 0);
  assert.equal(r.ok, true);
});

test("una semilla sin exp invalida el pool", () => {
  const r = evaluar(cargar("sin-exp.json"), { minLive: 20 });
  assert.equal(r.sinExp, 1);
  assert.equal(r.ok, false);
});

test("duplicados se detectan y strict los penaliza", () => {
  const doc = cargar("duplicado.json");
  const suave = evaluar(doc, { minLive: 20 });
  const estricto = evaluar(doc, { minLive: 20, strict: true });
  assert.equal(suave.duplicadas, 1);
  assert.equal(suave.ok, true);
  assert.equal(estricto.ok, false);
});

test("un pool viejo falla en modo strict", () => {
  const doc = cargar("sano.json");
  const r = evaluar(doc, { minLive: 20, strict: true, ahora: doc.at + 25 * 3600 * 1000 });
  assert.equal(r.ok, false);
});

test("la url se lee del servicio, no del script", () => {
  const url = leerUrlServicio();
  assert.match(url, /raw\.githubusercontent\.com\/.+\/seeds\.json$/);
});
