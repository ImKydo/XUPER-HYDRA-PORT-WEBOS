import test from "node:test";
import assert from "node:assert/strict";
import { crearBuscador } from "../../src/modules/search.js";

const { tokens, distancia, score } = crearBuscador();
const puntuar = (q, titulo, alias) => score(q, { title: titulo, alias: alias || "" });

test("abreviaturas y artículos no bloquean la búsqueda", () => {
  assert.ok(puntuar("Dr. House", "House") > 0);
  assert.ok(puntuar("dr house", "House") > 0);
  assert.ok(puntuar("la casa de papel", "Casa de Papel") > 0);
  assert.ok(puntuar("the office", "Office") > 0);
});

test("acentos y puntuación dan igual", () => {
  assert.ok(puntuar("pasion", "Pasión de Gavilanes") > 0);
  assert.ok(puntuar("spiderman", "Spider-Man") > 0);
  assert.ok(puntuar("spider man", "Spider-Man") > 0);
  assert.ok(puntuar("rapidos y furiosos", "Rápidos y Furiosos 9") > 0);
});

test("tolera un error de tipeo en palabras largas", () => {
  assert.ok(puntuar("hause", "House") > 0);
  assert.ok(puntuar("interstelar", "Interstellar") > 0);
  assert.equal(puntuar("hse", "House"), 0, "las palabras cortas no admiten error");
});

test("no inventa coincidencias", () => {
  assert.equal(puntuar("avatar", "House"), 0);
  assert.equal(puntuar("zzzz", "House"), 0);
  assert.equal(puntuar("", "House"), 0);
});

test("el título exacto y el prefijo puntúan más", () => {
  assert.ok(puntuar("house", "House") > puntuar("house", "House of Cards"));
  assert.ok(puntuar("house", "House of Cards") > 0);
});

test("el alias también cuenta", () => {
  assert.ok(puntuar("doctor house", "House", "Doctor House MD") > puntuar("doctor house", "House"));
});

test("tokens y distancia funcionan", () => {
  assert.deepEqual(tokens("Dr. House"), ["dr", "house"]);
  assert.equal(distancia("casa", "casa"), 0);
  assert.equal(distancia("casa", "caza"), 1);
});
