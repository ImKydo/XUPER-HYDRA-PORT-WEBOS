#!/usr/bin/env node
// tools/seed-health.mjs — salud del pool de semillas que consume la TV.
//
// Por defecto mide la MISMA url que descarga el servicio: se lee de
// magis.js, no se escribe aquí. Así el vigilante no puede desviarse de lo
// que la app realmente usa.
//
// Uso:
//   node tools/seed-health.mjs                 # informe legible
//   node tools/seed-health.mjs --json          # máquina
//   node tools/seed-health.mjs --file x.json   # sin red
//   node tools/seed-health.mjs --min-live 20 --strict
//   node tools/seed-health.mjs --report docs/seeds/health.md
//
// Salidas: 0 sano · 1 bajo el umbral · 2 no se pudo leer.
import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import http from "node:http";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SERVICIO = path.join(RAIZ, "webos/services/com.webosflux.xuptertv.fidelity.service/magis.js");
const GRACIA_MIN = 15;
const UMBRAL_MIN = 20;

export function leerUrlServicio(archivo = SERVICIO) {
  const fuente = fs.readFileSync(archivo, "utf8");
  const m = fuente.match(/["'](https:\/\/raw\.githubusercontent\.com\/[^"']+\/seeds\.json)["']/);
  return m ? m[1] : null;
}

/* doc = { at: ms, seeds: [{ sn, userId, exp }] } con exp en segundos. */
export function evaluar(doc, opciones = {}) {
  const minLive = opciones.minLive ?? UMBRAL_MIN;
  const graciaMin = opciones.graciaMin ?? GRACIA_MIN;
  const ahora = opciones.ahora ?? Date.now();
  const ahoraSeg = Math.floor(ahora / 1000);
  const lista = Array.isArray(doc) ? doc : doc && Array.isArray(doc.seeds) ? doc.seeds : [];
  const vistos = new Set();
  const salida = { total: lista.length, vivas: 0, porVencer: 0, vencidas: 0, sinExp: 0, duplicadas: 0, edadMin: null };

  for (const s of lista) {
    const clave = `${s && s.sn}|${s && s.userId}`;
    if (vistos.has(clave)) salida.duplicadas += 1;
    vistos.add(clave);
    const exp = s && typeof s.exp === "number" ? s.exp : 0;
    if (!exp) {
      salida.sinExp += 1;
      continue;
    }
    const restante = (exp - ahoraSeg) / 60;
    if (restante > graciaMin) salida.vivas += 1;
    else if (restante > 0) salida.porVencer += 1;
    else salida.vencidas += 1;
  }

  const publicado = doc && typeof doc.at === "number" ? doc.at : null;
  if (publicado) salida.edadMin = Math.round((ahora - publicado) / 60000);
  salida.ok = salida.vivas >= minLive && salida.sinExp === 0;

  /* Con --strict también falla si el pool está viejo o hay duplicados. */
  if (opciones.strict) {
    if (salida.duplicadas > 0) salida.ok = false;
    if (salida.edadMin !== null && salida.edadMin > 24 * 60) salida.ok = false;
  }
  return salida;
}

function descargar(url, redirecciones = 0) {
  return new Promise((resolve, reject) => {
    if (redirecciones > 5) return reject(new Error("demasiadas redirecciones"));
    const mod = url.startsWith("https:") ? https : http;
    const req = mod.get(url, { timeout: 15000, headers: { "User-Agent": "ZephyrTV/seed-health" } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return resolve(descargar(res.headers.location, redirecciones + 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error("HTTP " + res.statusCode));
      }
      let datos = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (datos += c));
      res.on("end", () => resolve(datos));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}

function argumento(nombre, porDefecto) {
  const i = process.argv.indexOf("--" + nombre);
  return i === -1 || i + 1 >= process.argv.length ? porDefecto : process.argv[i + 1];
}

function bandera(nombre) {
  return process.argv.indexOf("--" + nombre) !== -1;
}

async function principal() {
  const minLive = Number(argumento("min-live", UMBRAL_MIN));
  const graciaMin = Number(argumento("gracia", GRACIA_MIN));
  const strict = bandera("strict");
  const json = bandera("json");
  const archivo = argumento("file", null);

  let crudo;
  if (archivo) {
    crudo = fs.readFileSync(path.resolve(archivo), "utf8");
  } else {
    const url = argumento("url", null) || leerUrlServicio();
    if (!url) {
      console.error("seed-health: no encontré la url del pool en magis.js ni con --url");
      return 2;
    }
    try {
      crudo = await descargar(url);
    } catch (e) {
      console.error("seed-health: no se pudo leer el pool — " + e.message);
      return 2;
    }
  }

  let doc;
  try {
    doc = JSON.parse(crudo);
  } catch (e) {
    console.error("seed-health: el pool no es JSON válido — " + e.message);
    return 2;
  }

  const r = evaluar(doc, { minLive, graciaMin, strict });
  const informe = {
    url: archivo ? null : argumento("url", null) || leerUrlServicio(),
    minLive,
    graciaMin,
    strict,
    ...r
  };

  if (json) {
    console.log(JSON.stringify(informe, null, 2));
  } else {
    console.log(`semillas: ${r.vivas} vivas de ${r.total}` + (r.edadMin !== null ? ` · pool de hace ${r.edadMin} min` : ""));
    console.log(`  por vencer (<${graciaMin} min): ${r.porVencer} · vencidas: ${r.vencidas} · sin exp: ${r.sinExp} · duplicadas: ${r.duplicadas}`);
    console.log(r.ok ? `  OK (umbral ${minLive})` : `  BAJO EL UMBRAL (${minLive})`);
  }

  const destino = argumento("report", null);
  if (destino) {
    const lineas = [
      "# Salud del pool de semillas",
      "",
      `- Medido: ${new Date().toISOString()}`,
      `- Vivas: **${r.vivas}** de ${r.total}`,
      `- Por vencer: ${r.porVencer} · vencidas: ${r.vencidas} · sin exp: ${r.sinExp} · duplicadas: ${r.duplicadas}`,
      `- Edad del pool: ${r.edadMin === null ? "desconocida" : r.edadMin + " min"}`,
      `- Umbral: ${minLive} · estado: **${r.ok ? "sano" : "bajo"}**`,
      ""
    ];
    fs.mkdirSync(path.dirname(path.resolve(destino)), { recursive: true });
    fs.writeFileSync(path.resolve(destino), lineas.join("\n"));
  }

  return r.ok ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  principal().then((codigo) => process.exit(codigo));
}
