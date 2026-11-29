import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const RUTA = "../../webos/services/com.webosflux.xuptertv.fidelity.service/imgcache.js";
const { crearCache } = require(RUTA);

test("guarda y devuelve la imagen", () => {
  const c = crearCache({ max: 1000, maxItem: 500 });
  c.put("a", Buffer.alloc(100), "image/jpeg");
  const e = c.get("a");
  assert.ok(e);
  assert.equal(e.tipo, "image/jpeg");
  assert.equal(e.buf.length, 100);
  assert.equal(c.stats().aciertos, 1);
});

test("desaloja lo más viejo al pasarse del tope", () => {
  const c = crearCache({ max: 100, maxItem: 60 });
  c.put("a", Buffer.alloc(40));
  c.put("b", Buffer.alloc(40));
  c.put("c", Buffer.alloc(40));
  assert.equal(c.tiene("a"), false);
  assert.equal(c.tiene("b"), true);
  assert.equal(c.tiene("c"), true);
  assert.ok(c.stats().bytes <= 100);
});

test("no cachea elementos mayores que el máximo individual", () => {
  const c = crearCache({ max: 1000, maxItem: 10 });
  c.put("grande", Buffer.alloc(50));
  assert.equal(c.tiene("grande"), false);
  assert.equal(c.stats().items, 0);
});

test("limpiar vacía el caché", () => {
  const c = crearCache({ max: 1000, maxItem: 500 });
  c.put("a", Buffer.alloc(10));
  c.limpiar();
  assert.equal(c.stats().items, 0);
  assert.equal(c.stats().bytes, 0);
});
