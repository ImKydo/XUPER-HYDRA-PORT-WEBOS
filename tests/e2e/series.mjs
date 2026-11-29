#!/usr/bin/env node
// tests/e2e/series.mjs — temporadas agrupadas en una sola tarjeta y tira de
// temporadas en el detalle, sobre el motor real (Chromium emulado).
// Uso: node tests/e2e/series.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve, launchChromium, sleep } from "../../tools/perf/cdp.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { server, port } = await serve(path.join(ROOT, "webos/fidelity"));
const chrome = await launchChromium();
const { sid } = await chrome.browser.newTvPage({ throttle: 1 });
await chrome.browser.goto(sid, `http://127.0.0.1:${port}/index.html?screen=home&tab=0`);
await sleep(6000);

const fallos = [];
const check = (n, ok, det) => {
  console.log(`${ok ? "OK  " : "FALLA"} ${n}${det ? "  " + det : ""}`);
  if (!ok) fallos.push(n);
};

const grupo = JSON.parse(
  await chrome.browser.eval(
    sid,
    `(() => {
      const g = window.__zephyrAplicarSeries([
        { id: 'h1', title: 'House T1', kind: 'serie', year: '2005', poster: '' },
        { id: 'h2', title: 'House Temp 2', kind: 'serie', year: '2005', poster: '' },
        { id: 'h3', title: 'House Temporada 3', kind: 'serie', year: '2005', poster: '' },
        { id: 'c1', title: 'House of Cards T1', kind: 'serie', year: '2013', poster: '' }
      ]);
      return JSON.stringify({
        total: g.length,
        titulo: g[0].title,
        cuenta: g[0]._seasonCount,
        mapa: (window.__zephyrSeasons['h2'] || []).length
      });
    })()`
  )
);
check("tres temporadas en una tarjeta", grupo.total === 2, JSON.stringify(grupo));
check("el título pierde el sufijo", grupo.titulo === "House", grupo.titulo);
check("se cuentan las temporadas", grupo.cuenta === 3, String(grupo.cuenta));
check("el mapa de hermanos se registra", grupo.mapa === 3, String(grupo.mapa));

const detalle = JSON.parse(
  await chrome.browser.eval(
    sid,
    `(() => {
      window.__zephyrAbrirDetalle(window.__zephyrSeasons['h1'][0]);
      const chips = [...document.querySelectorAll('.seasons-strip .season-chip')];
      return JSON.stringify({
        chips: chips.length,
        activo: (document.querySelector('.season-chip.is-active') || {}).textContent || null,
        pantalla: (document.querySelector('.screen.is-active') || {}).id
      });
    })()`
  )
);
await sleep(600);
check("el detalle muestra la tira de temporadas", detalle.chips === 3, JSON.stringify(detalle));
check("la primera temporada queda activa", detalle.activo === "T1", String(detalle.activo));

chrome.close();
server.close();
console.log(fallos.length ? `\n${fallos.length} comprobaciones fallan` : "\nseries agrupadas OK");
process.exit(fallos.length ? 1 : 0);
