// tests/unit/anime.test.mjs — clasificador de anime con señales del portal.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const anime = require("../../src/modules/anime.js");

const item = (extra) => Object.assign({ title: "", category: "", row: "", genres: [] }, extra);

test("Mickey: la etiqueta del portal no salva a una franquicia familiar", () => {
  const r = anime.clasificar(item({ title: "Mickey's Christmas Carol", genres: ["Animation"] }));
  assert.equal(r.anime, false);
  assert.equal(r.motivo, "familiar");
});

test("One Piece: category con anime manda", () => {
  const r = anime.clasificar(
    item({ title: "One Piece T1", category: "destacado,serie,anime", genres: ["Animation", "Anime"] })
  );
  assert.equal(r.anime, true);
  assert.equal(r.motivo, "portal");
});

test("Naruto: sin etiqueta, el género Anime sin infantil basta", () => {
  const r = anime.clasificar(
    item({ title: "Naruto Shippuden S1", genres: ["Animation", "Action", "Anime"] })
  );
  assert.equal(r.anime, true);
  assert.equal(r.motivo, "genero");
});

test("True: Friendship Day cae por género familiar", () => {
  const r = anime.clasificar(
    item({ title: "True: Friendship Day", genres: ["Animation", "Family", "Anime"] })
  );
  assert.equal(r.anime, false);
  assert.equal(r.motivo, "genero-infantil");
});

test("He-Man es familiar aunque el portal le ponga Anime", () => {
  assert.equal(anime.esAnime(item({ title: "He-Man e os Mestres do Universo Temp.2" })), false);
});

test("Dbillions Kids Songs cae por Cartoon", () => {
  const r = anime.clasificar(
    item({ title: "Dbillions Kids Songs T1", genres: ["Cartoon", "Music", "Anime"] })
  );
  assert.equal(r.anime, false);
});

test("sin señales se respeta la fila del portal", () => {
  const r = anime.clasificar(item({ title: "Contenido sin metadatos" }));
  assert.equal(r.anime, true);
  assert.equal(r.motivo, "sin-senal");
});

test("row con anime también es señal fuerte", () => {
  const r = anime.clasificar(item({ title: "Black Clover", row: "Anime TOP" }));
  assert.equal(r.anime, true);
  assert.equal(r.motivo, "portal");
});

test("acentos y mayúsculas no afectan", () => {
  const r = anime.clasificar(item({ title: "POKÉMON", genres: ["Anime"] }));
  assert.equal(r.anime, true);
});

test("el registro de descartes se acota a 50", () => {
  anime.reiniciar();
  for (let i = 0; i < 80; i++) {
    anime.clasificar(item({ title: "Mickey " + i }));
  }
  assert.equal(anime.log().length, 50);
  assert.equal(anime.resumen().familiares, 80);
});
