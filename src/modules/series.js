/* src/modules/series.js — agrupa temporadas que el portal entrega sueltas.
 *
 * El portal publica cada temporada como un ítem con título propio
 * ("House T1", "House Temp 4", "House Temporada 6"). Aquí se deriva la clave
 * de la serie y se agrupan, sin tocar los ids: el representante conserva su id
 * y los hermanos quedan en `_siblings` para la tira de temporadas del detalle.
 */
;(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === "object" && module.exports) {
    module.exports = { crearAgrupador: function () { return api; } };
  } else {
    raiz.ZephyrSeries = api;
  }
})(typeof window !== "undefined" ? window : this, function () {
  "use strict";

  /* "Temporada 4", "Temp 4", "Season 4", "Serie 2", "T4". */
  var SUFIJO = /(?:temporada|temp|season|parte|part|serie)\s*#?\s*(\d{1,2})\s*$/;
  var CORTO = /\bt\s*(\d{1,2})\s*$/;

  function normalizar(texto) {
    var t = String(texto == null ? "" : texto).toLowerCase();
    if (t.normalize) t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return t;
  }

  function limpiar(texto) {
    return normalizar(texto)
      .replace(/[\(\[\{][^\)\]\}]*[\)\]\}]/g, " ")
      .replace(/\s+-\s+/g, " ")
      .replace(/[^a-z0-9ñ]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  /* Clave de agrupación: el título sin el sufijo de temporada. */
  function seriesKey(titulo) {
    var t = normalizar(titulo);
    t = t.replace(/[\(\[\{][^\)\]\}]*[\)\]\}]/g, " ");
    t = t.replace(/\s+-\s+(?:temporada|temp|season|t)\s*\d{1,2}\s*$/i, " ");
    t = t.replace(SUFIJO, " ");
    t = t.replace(CORTO, " ");
    return limpiar(t);
  }

  function seasonNumber(titulo) {
    var t = normalizar(titulo);
    var m = t.match(SUFIJO) || t.match(CORTO);
    return m ? parseInt(m[1], 10) || 0 : 0;
  }

  /* Título presentable del representante: sin el sufijo de temporada. */
  function tituloBase(titulo) {
    var t = String(titulo || "");
    t = t.replace(/\s*[\(\[]\s*(?:temporada|temp|season|t)\s*\d{1,2}\s*[\)\]]\s*$/i, "");
    t = t.replace(/\s+-\s+(?:temporada|temp|season|t)\s*\d{1,2}\s*$/i, "");
    t = t.replace(/\s+(?:temporada|temp|season|parte|part|serie)\s*\d{1,2}\s*$/i, "");
    t = t.replace(/\s+t\s*\d{1,2}\s*$/i, "");
    return t.trim();
  }

  function esSerie(item) {
    var k = normalizar(item && (item.kind || item.type || ""));
    return k.indexOf("serie") !== -1 || k.indexOf("teleplay") !== -1;
  }

  function anio(item) {
    return parseInt((item && item.year) || 0, 10) || 0;
  }

  /* Devuelve una lista nueva: los grupos se colapsan en su primera temporada
   * (con `_siblings` y `_seasonCount`) y el resto se copia tal cual.
   */
  function groupSeasons(items) {
    if (!items || !items.length) return items || [];
    var grupos = {};
    var orden = [];
    var i;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it) continue;
      var clave = esSerie(it) ? seriesKey(it.title) : "";
      if (!clave || clave.length < 3) {
        orden.push({ tipo: "solo", item: it });
        continue;
      }
      if (!grupos[clave]) {
        grupos[clave] = [];
        orden.push({ tipo: "clave", clave: clave });
      }
      grupos[clave].push(it);
    }
    var salida = [];
    for (i = 0; i < orden.length; i++) {
      var o = orden[i];
      if (o.tipo === "solo") {
        salida.push(o.item);
        continue;
      }
      var hermanos = grupos[o.clave].slice().sort(function (a, b) {
        var da = seasonNumber(a.title) || 99;
        var db = seasonNumber(b.title) || 99;
        return da - db;
      });
      if (hermanos.length === 1) {
        salida.push(hermanos[0]);
        continue;
      }
      /* Años muy distintos = reboot o película homónima: no se fusiona. */
      var base = hermanos[0];
      var salto = false;
      for (var h = 1; h < hermanos.length; h++) {
        var a1 = anio(base);
        var a2 = anio(hermanos[h]);
        if (a1 && a2 && Math.abs(a1 - a2) > 2) salto = true;
      }
      if (salto) {
        for (h = 0; h < hermanos.length; h++) salida.push(hermanos[h]);
        continue;
      }
      var copia = {};
      for (var k in base) {
        if (Object.prototype.hasOwnProperty.call(base, k)) copia[k] = base[k];
      }
      copia.title = tituloBase(base.title) || base.title;
      copia._siblings = hermanos;
      copia._seasonCount = hermanos.length;
      salida.push(copia);
    }
    return salida;
  }

  return {
    normalizar: normalizar,
    seriesKey: seriesKey,
    seasonNumber: seasonNumber,
    tituloBase: tituloBase,
    groupSeasons: groupSeasons
  };
});
