// tests/unit/seed-health.test.mjs — evaluación del pool sin red.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { evaluar, leerUrlServicio } from "../../tools/seed-health.mjs";

const cargar = (n) => JSON.parse(fs.readFileSync(new URL(`../fixtures/seeds/${n}`, import.meta.url), "utf8"));
/* Las fixtures son relativas a su propio instante de publicación: se evalúan
   siempre 10 minutos después de ese `at`, no en el reloj real. */
const DIEZ_MIN = 10 * 60 * 1000;
const medir = (doc, extra = {}) => evaluar(doc, Object.assign({ minLive: 20, ahora: doc.at + DIEZ_MIN }, extra));

test("pool sano supera el umbral", () => {
  const r = medir(cargar("sano.json"));
  assert.equal(r.vivas, 30);
  assert.equal(r.ok, true);
  assert.equal(r.edadMin, 10);
});

test("pool corto queda bajo el umbral", () => {
  const r = medir(cargar("bajo.json"));
  assert.equal(r.vivas, 5);
  assert.equal(r.ok, false);
});

test("una semilla a 5 minutos no cuenta como viva pero tampoco está vencida", () => {
  const r = medir(cargar("por-vencer.json"));
  assert.equal(r.vivas, 25);
  assert.equal(r.porVencer, 1);
  assert.equal(r.vencidas, 0);
  assert.equal(r.ok, true);
});

test("una semilla sin exp invalida el pool", () => {
  const r = medir(cargar("sin-exp.json"));
  assert.equal(r.sinExp, 1);
  assert.equal(r.ok, false);
});

test("duplicados se detectan y strict los penaliza", () => {
  const doc = cargar("duplicado.json");
  const suave = medir(doc);
  const estricto = medir(doc, { strict: true });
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
