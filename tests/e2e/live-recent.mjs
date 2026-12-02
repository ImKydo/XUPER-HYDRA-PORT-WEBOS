#!/usr/bin/env node
// tests/e2e/live-recent.mjs — tira de canales recientes en TV en vivo.
// Uso: node tests/e2e/live-recent.mjs
//
// Localmente no hay canales del portal, así que se verifica lo que no depende
// de la red: lectura del almacenamiento, caducidad, tope, render de la tira con
// canales ausentes y el contraste del foco.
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

const CLAVE = "xupertv.liveRecent.v1";
const ahora = Date.now();
const recents = [
  { k: "canal-a", n: "Canal A", l: "", t: ahora - 1000 },
  { k: "canal-b", n: "Canal B", l: "", t: ahora - 2000 },
  { k: "viejo", n: "Canal caducado", l: "", t: ahora - 40 * 864e5 }
];

await chrome.browser.goto(sid, `http://127.0.0.1:${port}/index.html?screen=home&tab=0`);
await sleep(5500);
await chrome.browser.eval(sid, `localStorage.setItem(${JSON.stringify(CLAVE)}, ${JSON.stringify(JSON.stringify(recents))})`);
await chrome.browser.goto(sid, `http://127.0.0.1:${port}/index.html?screen=player&channels=1`);
await sleep(6000);
await chrome.browser.eval(sid, `window.__zephyrAbrirCanales && window.__zephyrAbrirCanales()`);
await sleep(900);

const tira = JSON.parse(
  await chrome.browser.eval(
    sid,
    `(() => {
      const host = document.querySelector('.pc-list .pc-recent');
      const chips = host ? [...host.querySelectorAll('.pc-recent-chip')] : [];
      return JSON.stringify({
        existe: !!host,
        titulo: host ? (host.querySelector('.pc-recent-title') || {}).textContent : '',
        chips: chips.map((c) => c.textContent.trim()),
        ausentes: chips.filter((c) => c.classList.contains('is-missing')).length
      });
    })()`
  )
);

check("la tira aparece dentro de la lista", tira.existe, JSON.stringify(tira).slice(0, 80));
check("rotulada «Recientes»", tira.titulo === "Recientes", tira.titulo);
check("solo dos chips: el caducado se descarta", tira.chips.length === 2, JSON.stringify(tira.chips));
check("los canales ausentes se marcan", tira.ausentes === 2, String(tira.ausentes));

const contraste = JSON.parse(
  await chrome.browser.eval(
    sid,
    `(() => {
      const chip = document.querySelector('.pc-recent-chip');
      if (!chip) return JSON.stringify({ error: "sin chip" });
      chip.classList.add('is-focused');
      const cs = getComputedStyle(chip);
      const fondo = cs.backgroundColor.match(/\\d+/g).map(Number);
      const texto = cs.color.match(/\\d+/g).map(Number);
      const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      return JSON.stringify({ delta: Math.round(Math.abs(lum(fondo) - lum(texto))) });
    })()`
  )
);
check("el chip enfocado tiene contraste legible", contraste.delta > 120, "delta " + contraste.delta);

const tope = JSON.parse(
  await chrome.browser.eval(
    sid,
    `(() => {
      const clave = ${JSON.stringify(CLAVE)};
      const muchos = [];
      for (let i = 0; i < 12; i++) muchos.push({ k: "c" + i, n: "Canal " + i, l: "", t: Date.now() });
      localStorage.setItem(clave, JSON.stringify(muchos));
      window.__zephyrAbrirCanales && window.__zephyrAbrirCanales();
      return JSON.stringify({ chips: document.querySelectorAll('.pc-recent-chip').length });
    })()`
  )
);
check("el tope es de seis chips", tope.chips === 6, String(tope.chips));

chrome.close();
server.close();
console.log(fallos.length ? `\n${fallos.length} comprobaciones fallan` : "\nrecientes OK");
process.exit(fallos.length ? 1 : 0);
