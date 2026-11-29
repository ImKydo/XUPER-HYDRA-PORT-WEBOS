"use strict";
/* imgcache.js — caché LRU en memoria para las portadas que sirve el proxy.
 *
 * Las imágenes no pasaban por el proxy: el televisor las pedía al CDN con su
 * propio resolver DNS, así que en redes con DNS interceptado cada póster
 * esperaba el resolver del equipo (o fallaba). Con esta caché, el servicio las
 * pide una vez por DoH y las reparte desde memoria.
 */

var crearCache = function (opciones) {
  opciones = opciones || {};
  var maxBytes = opciones.max || 48 * 1024 * 1024,
    maxItem = opciones.maxItem || 4 * 1024 * 1024,
    mapa = {},
    orden = [],
    bytes = 0,
    aciertos = 0,
    fallos = 0;

  var get = function (clave) {
    var e = mapa[clave];
    if (!e) {
      fallos++;
      return null;
    }
    aciertos++;
    return e;
  };

  var put = function (clave, buf, tipo) {
    if (!clave || !buf || !buf.length || buf.length > maxItem || mapa[clave]) return;
    mapa[clave] = { buf: buf, tipo: tipo || "image/jpeg" };
    orden.push(clave);
    bytes += buf.length;
    while (bytes > maxBytes && orden.length) {
      var viejo = orden.shift();
      var e = mapa[viejo];
      if (e) {
        bytes -= e.buf.length;
        delete mapa[viejo];
      }
    }
  };

  var stats = function () {
    return { items: orden.length, bytes: bytes, max: maxBytes, aciertos: aciertos, fallos: fallos };
  };

  var limpiar = function () {
    mapa = {};
    orden = [];
    bytes = 0;
  };

  return {
    get: get,
    put: put,
    stats: stats,
    limpiar: limpiar,
    tiene: function (clave) {
      return !!(clave && mapa[clave]);
    },
  };
};

module.exports = { crearCache: crearCache };
