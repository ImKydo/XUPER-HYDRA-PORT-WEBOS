/* src/modules/search.js — búsqueda tolerante del catálogo.
 *
 * Reglas:
 *  - normaliza acentos, mayúsculas y puntuación;
 *  - los honoríficos y artículos (dr, doctor, la, the…) no son obligatorios;
 *  - admite prefijos y un error de tipeo en palabras de 4+ letras;
 *  - "spiderman" encuentra "Spider-Man" comparando el título sin espacios.
 */
;(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === "object" && module.exports) {
    module.exports = { crearBuscador: function () { return api; } };
  } else {
    raiz.ZephyrSearch = api;
  }
})(typeof window !== "undefined" ? window : this, function () {
  "use strict";

  /* Palabras que suman si aparecen pero no invalidan si faltan. */
  var OPCIONALES = {
    dr: 1, doctor: 1, dra: 1, doctora: 1, sr: 1, sra: 1, srta: 1,
    mr: 1, mrs: 1, ms: 1, la: 1, el: 1, los: 1, las: 1, lo: 1,
    de: 1, del: 1, al: 1, y: 1, the: 1, a: 1, an: 1, and: 1, of: 1
  };

  function normalizar(texto) {
    var t = String(texto == null ? "" : texto).toLowerCase();
    if (t.normalize) t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return t;
  }

  function tokens(texto) {
    var t = normalizar(texto).replace(/[^a-z0-9ñ]+/g, " ").trim();
    return t ? t.split(/\s+/) : [];
  }

  function distancia(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length, i, j;
    if (!m) return n;
    if (!n) return m;
    var prev = [], cur = [];
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(
          prev[j] + 1,
          cur[j - 1] + 1,
          prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1)
        );
      }
      for (j = 0; j <= n; j++) prev[j] = cur[j];
    }
    return prev[n];
  }

  function puntuarToken(token, palabras) {
    var mejor = 0;
    for (var i = 0; i < palabras.length; i++) {
      var p = palabras[i];
      if (p === token) { mejor = Math.max(mejor, 4); continue; }
      if (p.indexOf(token) === 0) { mejor = Math.max(mejor, 3); continue; }
      if (token.length >= 4 && p.length >= 4 && distancia(p, token) <= 1) mejor = Math.max(mejor, 2);
    }
    return mejor;
  }

  function score(consulta, item) {
    var titulo = (item && (item.title || item.name)) || "";
    var alias = (item && item.alias) || "";
    var q = tokens(consulta);
    if (!q.length) return 0;
    var palabras = tokens(titulo).concat(tokens(alias));
    if (!palabras.length) return 0;

    var total = 0, obligatorios = 0, cumplidos = 0, i;
    for (i = 0; i < q.length; i++) {
      var t = q[i];
      var puntos = puntuarToken(t, palabras);
      if (!OPCIONALES[t]) {
        obligatorios++;
        if (puntos > 0) cumplidos++;
      } else if (puntos === 0) {
        continue;
      }
      total += puntos;
    }

    if (obligatorios && cumplidos < obligatorios) {
      /* Atajo para "spiderman" contra "Spider-Man". */
      var junto = normalizar(titulo).replace(/[^a-z0-9ñ]/g, "");
      var busca = normalizar(consulta).replace(/[^a-z0-9ñ]/g, "");
      if (!(busca.length >= 3 && junto.indexOf(busca) !== -1)) return 0;
      total += 2;
    }
    if (!obligatorios) {
      /* Solo honoríficos: no hay nada que exigir, pero tampoco inventar. */
      if (!total) return 0;
    }

    var tituloNorm = normalizar(titulo).replace(/\s+/g, " ").trim();
    var consultaNorm = normalizar(consulta).replace(/\s+/g, " ").trim();
    if (tituloNorm === consultaNorm) total += 60;
    else if (tituloNorm.indexOf(consultaNorm) === 0) total += 30;
    return total;
  }

  return { normalizar: normalizar, tokens: tokens, distancia: distancia, score: score };
});
