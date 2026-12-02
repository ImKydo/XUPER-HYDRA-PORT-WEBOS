#!/usr/bin/env node
// tests/e2e/anime.mjs — la fila Anime no debe traer dibujos familiares.
// Uso: node tests/e2e/anime.mjs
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

await chrome.browser.goto(sid, `http://127.0.0.1:${port}/index.html?screen=home&tab=0`);
await sleep(6000);

const datos = JSON.parse(
  await chrome.browser.eval(
    sid,
    `(() => {
      const a = window.ZephyrAnime;
      if (!a) return JSON.stringify({ error: "sin ZephyrAnime" });
      const muestra = [
        { title: "Mickey's Christmas Carol", genres: ["Animation"] },
        { title: "Dasher", genres: ["Family"] },
        { title: "One Piece T1", category: "destacado,serie,anime", genres: ["Anime"] },
        { title: "Naruto Shippuden S1", genres: ["Animation", "Anime"] },
        { title: "True: Friendship Day", genres: ["Animation", "Family", "Anime"] }
      ];
      return JSON.stringify({
        veredictos: muestra.map((m) => a.clasificar(m).anime),
        resumen: a.resumen()
      });
    })()`
  )
);

check("ZephyrAnime cargado", !datos.error, datos.error || "");
check(
  "Mickey y Dasher fuera; One Piece y Naruto dentro",
  JSON.stringify(datos.veredictos) === JSON.stringify([false, false, true, true, false]),
  JSON.stringify(datos.veredictos)
);

// Catálogo: los títulos del portal que son familiares no deben aparecer en Anime.
const catalogo = JSON.parse(
  await chrome.browser.eval(
    sid,
    `(() => {
      const a = window.ZephyrAnime;
      const items = ((window.XUPERTV_PORTAL || {}).items) || [];
      const enAnime = items.filter((i) => a.esAnime(i));
      const sospechosos = enAnime
        .filter((i) => /mickey|dasher|duggee|curious george|incredibles|he-man|dbillions/i.test(i.title || ""))
        .map((i) => i.title);
      return JSON.stringify({ total: items.length, anime: enAnime.length, sospechosos: sospechosos.slice(0, 5) });
    })()`
  )
);
check("el catálogo real no deja familiares en Anime", catalogo.sospechosos.length === 0, JSON.stringify(catalogo.sospechosos));
check("el anime legítimo sigue presente", catalogo.anime > 20, "anime: " + catalogo.anime + " de " + catalogo.total);

chrome.close();
server.close();
console.log(fallos.length ? `\n${fallos.length} comprobaciones fallan` : "\nanime OK");
process.exit(fallos.length ? 1 : 0);
