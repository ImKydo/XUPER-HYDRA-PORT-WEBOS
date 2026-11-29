import test from "node:test";
import assert from "node:assert/strict";
import { crearAgrupador } from "../../src/modules/series.js";

const { seriesKey, seasonNumber, groupSeasons } = crearAgrupador();

test("seriesKey quita el sufijo de temporada", () => {
  const casos = [
    ["House T1", "house"],
    ["House Temp 4", "house"],
    ["House Temporada 6", "house"],
    ["House Season 2", "house"],
    ["House (Temporada 3)", "house"],
    ["House - Temporada 3", "house"],
    ["House of Cards", "house of cards"],
    ["The 100", "the 100"],
    ["Dr. House", "dr house"],
  ];
  for (const [entrada, esperado] of casos) {
    assert.equal(seriesKey(entrada), esperado, entrada);
  }
});

test("seasonNumber lee el número de la temporada", () => {
  assert.equal(seasonNumber("House T1"), 1);
  assert.equal(seasonNumber("House Temp 4"), 4);
  assert.equal(seasonNumber("House Temporada 6"), 6);
  assert.equal(seasonNumber("House Season 2"), 2);
  assert.equal(seasonNumber("House"), 0);
});

test("groupSeasons colapsa solo series y conserva películas", () => {
  const items = [
    { id: "h1", title: "House T1", kind: "serie", year: "2005" },
    { id: "h2", title: "House Temp 2", kind: "serie", year: "2005" },
    { id: "h3", title: "House", kind: "película", year: "1986" },
    { id: "c1", title: "House of Cards T1", kind: "serie", year: "2013" },
  ];
  const salida = groupSeasons(items);
  assert.equal(salida.length, 3);
  const house = salida.find((i) => i.id === "h1");
  assert.ok(house, "el representante es la primera temporada");
  assert.equal(house._seasonCount, 2);
  assert.equal(house._siblings.length, 2);
  assert.equal(house.title, "House");
  assert.ok(salida.find((i) => i.id === "h3"), "la película homónima sigue sola");
});

test("groupSeasons no fusiona series con años muy distintos", () => {
  const items = [
    { id: "a", title: "Battlestar Galactica T1", kind: "serie", year: "1978" },
    { id: "b", title: "Battlestar Galactica T1", kind: "serie", year: "2004" },
  ];
  assert.equal(groupSeasons(items).length, 2);
});

test("groupSeasons ordena las temporadas por número", () => {
  const items = [
    { id: "t3", title: "Lost Temporada 3", kind: "serie", year: "2006" },
    { id: "t1", title: "Lost T1", kind: "serie", year: "2004" },
    { id: "t2", title: "Lost Temp 2", kind: "serie", year: "2005" },
  ];
  const salida = groupSeasons(items);
  assert.equal(salida.length, 1);
  assert.deepEqual(salida[0]._siblings.map((s) => s.id), ["t1", "t2", "t3"]);
});
