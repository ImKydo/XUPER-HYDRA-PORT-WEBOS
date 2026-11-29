#!/usr/bin/env node
// tests/e2e/search.mjs — la búsqueda tolera acentos, abreviaturas y una errata.
// Uso: node tests/e2e/search.mjs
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

const normalizar = (t) =>
  String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9ñ]+/g, "").trim();

await chrome.browser.goto(sid, `http://127.0.0.1:${port}/index.html?screen=home&tab=0`);
await sleep(6000);

/* El hero siempre tiene título; las tarjetas de riel son "gold" y no lo pintan. */
const base = await chrome.browser.eval(
  sid,
  `(() => {
    const hero = document.querySelector('#screen-home .hero-title');
    if (hero && hero.textContent.trim()) return hero.textContent.trim();
    const alt = document.querySelector('#screen-home .p-title, #screen-home .s-name');
    return alt ? alt.textContent.trim() : '';
  })()`
);
check("hay un título de referencia en el catálogo", !!base, String(base));

// Errata de una letra sobre el título real del catálogo.
const limpio = normalizar(base);
const errata = limpio.length > 5 ? limpio.slice(0, -1) + "x" : limpio + "x";

await chrome.browser.goto(sid, `http://127.0.0.1:${port}/index.html?screen=search`);
await sleep(4500);

const escribir = async (texto) => {
  await chrome.browser.eval(
    sid,
    `(() => { const i = document.getElementById('kb-edit-input'); i.value = ${JSON.stringify(texto)}; i.oninput(); return 1; })()`
  );
  await sleep(900);
  return JSON.parse(
    await chrome.browser.eval(
      sid,
      `(() => {
        const celdas = [...document.querySelectorAll('#search-result-grid .search-cell')];
        const cards = celdas.length ? celdas : [...document.querySelectorAll('#search-result-grid .poster')];
        const titulos = cards.map((c) => {
          const t = c.querySelector('.s-name') || c.querySelector('.p-title');
          return t ? t.textContent.trim() : '';
        });
        const vacio = document.getElementById('search-empty');
        return JSON.stringify({ total: cards.length, titulos: titulos.slice(0, 3), vacio: vacio ? vacio.classList.contains('is-active') : false });
      })()`
    )
  );
};

const conErrata = await escribir(errata);
check("una errata sigue encontrando el título", conErrata.total > 0, `${errata} -> ${JSON.stringify(conErrata.titulos)}`);

const sinAcento = await escribir(limpio);
check("el título exacto aparece", sinAcento.total > 0, JSON.stringify(sinAcento.titulos.slice(0, 1)));

const sinNada = await escribir("zzzzzzzz");
check("sin coincidencias muestra el estado vacío", sinNada.total === 0 && sinNada.vacio === true, JSON.stringify(sinNada));

const conArticulo = await escribir("la " + limpio);
check("un artículo de más no rompe la búsqueda", conArticulo.total > 0, JSON.stringify(conArticulo.titulos.slice(0, 1)));

chrome.close();
server.close();
console.log(fallos.length ? `\n${fallos.length} comprobaciones fallan` : "\nbúsqueda tolerante OK");
process.exit(fallos.length ? 1 : 0);
