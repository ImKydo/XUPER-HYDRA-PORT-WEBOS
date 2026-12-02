/* src/modules/anime.js — decide si un ítem del portal es anime de verdad.
 *
 * El portal mezcla películas familiares occidentales en sus filas de anime
 * (Mickey, He-Man, True…) y a la vez publica anime legítimo con el género
 * "Anime" pero sin la etiqueta de categoría. Un regex sobre el título, como
 * hace el port original, no alcanza: aquí se combinan las señales que el
 * propio portal entrega, en orden de fiabilidad.
 *
 *   1. `category` o `row` dicen "anime"  → anime (etiqueta curada del portal).
 *   2. El título es de una franquicia familiar conocida → no es anime.
 *   3. `genres` trae "Anime" y no trae Family/Kids/Cartoon → anime.
 *   4. Sin señales → se respeta la fila del portal (no se expulsa nada).
 *
 * Cada decisión deja un motivo, así el rechazo es auditable en el televisor.
 */
;(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    raiz.ZephyrAnime = api;
  }
})(typeof window !== "undefined" ? window : this, function () {
  "use strict";

  /* Franquicias familiares que el portal etiqueta como anime. */
  var FAMILIAR = /mickey|minnie|dasher|duggee|curious george|incredibles|tinker bell|hermanastras|gungo|bluey|peppa|paw patrol|cocomelon|chicken little|home on the range|he-man|masters of the universe|dbillions/i;

  /* Señal fuerte: el portal lo clasificó como anime. */
  var ETIQUETA = /(^|[^a-z])(anime|shonen|seinen|isekai|mecha|tokusatsu)([^a-z]|$)/i;

  /* Género "Anime" suelto y géneros que delatan contenido infantil. */
  var GENERO_ANIME = /(^|[^a-z])anime([^a-z]|$)/i;
  var GENERO_INFANTIL = /family|kids|infantil|cartoon|children/i;

  var MAX_LOG = 50;
  var registro = [];
  var resumen = { anime: 0, familiares: 0, sinSenal: 0 };

  function texto(valor) {
    if (valor === null || valor === undefined) return "";
    return String(valor)
      .replace(/[áàäâ]/gi, "a")
      .replace(/[éèëê]/gi, "e")
      .replace(/[íìïî]/gi, "i")
      .replace(/[óòöô]/gi, "o")
      .replace(/[úùüû]/gi, "u")
      .replace(/ñ/gi, "n")
      .toLowerCase();
  }

  function generos(item) {
    var g = item && item.genres;
    if (!g) return "";
    if (typeof g === "string") return texto(g);
    var out = [];
    for (var i = 0; i < g.length; i++) out.push(texto(g[i]));
    return out.join(" ");
  }

  function anotar(titulo, esAnime, motivo) {
    resumen[esAnime ? "anime" : "familiares"] += 1;
    if (!esAnime) {
      registro.push({ t: String(titulo || "").slice(0, 60), m: motivo });
      if (registro.length > MAX_LOG) registro.shift();
    }
  }

  function clasificar(item) {
    if (!item) return { anime: false, motivo: "sin-item" };

    var titulo = texto(item.title || item.alias || "");
    var etiqueta = texto(item.category || "") + " " + texto(item.row || "");
    var gen = generos(item);

    /* La franquicia familiar va antes que la etiqueta: el portal también
       publica «The Incredibles» dentro de su fila de anime. */
    if (FAMILIAR.test(titulo)) {
      anotar(titulo, false, "familiar");
      return { anime: false, motivo: "familiar" };
    }

    if (ETIQUETA.test(etiqueta)) {
      anotar(titulo, true, "portal");
      return { anime: true, motivo: "portal" };
    }

    if (GENERO_ANIME.test(gen)) {
      if (GENERO_INFANTIL.test(gen)) {
        anotar(titulo, false, "genero-infantil");
        return { anime: false, motivo: "genero-infantil" };
      }
      anotar(titulo, true, "genero");
      return { anime: true, motivo: "genero" };
    }

    /* Sin señales no se expulsa: se respeta lo que decidió el portal. */
    resumen.sinSenal += 1;
    return { anime: true, motivo: "sin-senal" };
  }

  function esAnime(item) {
    return clasificar(item).anime;
  }

  return {
    clasificar: clasificar,
    esAnime: esAnime,
    log: function () {
      return registro.slice(0);
    },
    resumen: function () {
      return {
        anime: resumen.anime,
        familiares: resumen.familiares,
        sinSenal: resumen.sinSenal
      };
    },
    reiniciar: function () {
      registro = [];
      resumen = { anime: 0, familiares: 0, sinSenal: 0 };
    }
  };
});
