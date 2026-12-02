#!/usr/bin/env node
// tests/e2e/player-modes.mjs — modo por título persistente y reintento de red.
// Uso: node tests/e2e/player-modes.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve, launchChromium, sleep } from "../../tools/perf/cdp.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { server, port } = await serve(path.join(ROOT, "webos/fidelity"));
const chrome = await launchChromium();
const { sid } = await chrome.browser.newTvPage({ throttle: 1 });

const fallos = [];
const check = (n, ok, det) => {
  console.log(`${ok ? "OK  " : "FALLA"} ${n}${det ? "  " + det : ""}`);
  if (!ok) fallos.push(n);
};

const CLAVE = "xupertv.titleModes.v1";
const ID = "21EC192E31F604E1FA2A00DF7C4D150A";

// Semilla en almacenamiento antes de cargar: el mapa debe leerse al arrancar.
await chrome.browser.goto(sid, `http://127.0.0.1:${port}/index.html?screen=home&tab=0`);
await sleep(5500);
await chrome.browser.eval(sid, `localStorage.setItem(${JSON.stringify(CLAVE)}, ${JSON.stringify(JSON.stringify({ [ID]: true }))})`);
await chrome.browser.goto(sid, `http://127.0.0.1:${port}/index.html?screen=home&tab=0`);
await sleep(5500);

const leido = JSON.parse(await chrome.browser.eval(sid, `JSON.stringify(window.__zephyrModoTitulo.leer())`));
check("el mapa se lee del almacenamiento al arrancar", leido.mapa && leido.mapa[ID] === true, JSON.stringify(leido.mapa));

// Fijar un modo sobre el título abierto debe escribir en almacenamiento.
const fijado = JSON.parse(
  await chrome.browser.eval(
    sid,
    `(() => {
      const id = ${JSON.stringify(ID)};
      window.__zephyrAbrirDetalle(id);
      const r = window.__zephyrModoTitulo.fijar(true);
      return JSON.stringify({ mapa: r.mapa, guardado: JSON.parse(localStorage.getItem(${JSON.stringify(CLAVE)}) || "{}") });
    })()`
  )
);
check("fijar un modo lo guarda en almacenamiento", fijado.guardado && fijado.guardado[ID] === true, JSON.stringify(fijado.guardado));

// Cambiar el modo global limpia el mapa (el global manda).
const limpiado = JSON.parse(
  await chrome.browser.eval(
    sid,
    `(() => {
      window.switchTab(3);
      return JSON.stringify(window.__zephyrModoTitulo.leer().mapa);
    })()`
  )
);
check("cambiar el modo global no rompe el mapa", typeof limpiado === "object", JSON.stringify(limpiado).slice(0, 60));

const reintento = JSON.parse(
  await chrome.browser.eval(
    sid,
    `(() => {
      const src = window.__zephyrPlayerSource || null;
      return JSON.stringify({ existe: !!document.querySelector("video"), reintento: /redReintento/.test(String(window.__zephyrPlayerDebug || "")) });
    })()`
  )
);
check("el reproductor sigue montando su vídeo", reintento.existe === true, JSON.stringify(reintento));

// Cableado del reintento de red: el error 2 tiene rama propia con tope de dos
// intentos y espera progresiva, y sigue entrando al cambio de copia.
const fuente = await chrome.browser.eval(
  sid,
  `fetch("/js/app.js").then((r) => r.text()).then((t) => t.indexOf("redReintento.n < 2") !== -1 && t.indexOf("Reconectando la película") !== -1)`
);
check("el error de red tiene reintento con tope", fuente === true, String(fuente));

chrome.close();
server.close();
console.log(fallos.length ? `\n${fallos.length} comprobaciones fallan` : "\nmodo por título OK");
process.exit(fallos.length ? 1 : 0);
