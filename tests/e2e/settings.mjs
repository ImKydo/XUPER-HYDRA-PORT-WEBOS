#!/usr/bin/env node
// tests/e2e/settings.mjs — cinco subvistas, Mi cuenta limpia y los ajustes de
// +18 y pantalla absorbidos en Configuración global.
// Uso: node tests/e2e/settings.mjs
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

await chrome.browser.goto(sid, `http://127.0.0.1:${port}/index.html?screen=settings`);
await sleep(5000);

const menu = JSON.parse(
  await chrome.browser.eval(
    sid,
    `(() => JSON.stringify({ items: [...document.querySelectorAll('#settings-menu .settings-item')].map((e) => e.textContent.trim()) }))()`
  )
);
check("el menú tiene cinco entradas", menu.items.length === 5, JSON.stringify(menu.items));
check(
  "sin Addons, Compartir ni Ayuda",
  !/addons|compartir|feedback|ayuda/i.test(menu.items.join(" ")),
  menu.items.map((t) => t.slice(0, 18)).join(" | ")
);

const cuenta = JSON.parse(
  await chrome.browser.eval(
    sid,
    `(() => {
      const p = document.querySelector('.account-panel');
      const t = (p ? p.textContent : '').toLowerCase();
      return JSON.stringify({
        heredado: /plan|suscrip|motor de video|seguridad|almacenamiento/.test(t),
        acciones: !!(p && p.querySelector('.account-actions-row')),
        avatar: !!document.querySelector('.account-avatar'),
        nombre: /perfil local/.test(t)
      });
    })()`
  )
);
check("Mi cuenta sin bloques heredados", !cuenta.heredado && !cuenta.acciones, JSON.stringify(cuenta));
check("Mi cuenta conserva avatar y nombre", cuenta.avatar && cuenta.nombre);

const global = JSON.parse(
  await chrome.browser.eval(
    sid,
    `(() => {
      window.openSettingsCategory('playback', false);
      const p = [...document.querySelectorAll('.settings-panel')].filter((e) => e.classList.contains('is-active'))[0];
      const t = p ? p.textContent : '';
      const sw = p ? p.querySelector('.prefs-extra .sp-switch') : null;
      const r = sw ? sw.getBoundingClientRect() : { width: 0 };
      return JSON.stringify({
        adulto: /contenido \\+18/i.test(t),
        pantalla: /tamaño de interfaz/i.test(t),
        switch: Math.round(r.width)
      });
    })()`
  )
);
check("Configuración global absorbe +18 y pantalla", global.adulto && global.pantalla, JSON.stringify(global));
check("el interruptor de +18 tiene tamaño", global.switch >= 50, String(global.switch));

const paneles = JSON.parse(
  await chrome.browser.eval(sid, `(() => JSON.stringify([...document.querySelectorAll('.settings-panel')].map((p) => p.className)))()`)
);
check(
  "no quedan paneles de addons, compartir, ayuda, parental ni pantalla",
  !paneles.some((c) => /addons|share|feedback|parent|display/.test(c)),
  paneles.length + " paneles"
);

chrome.close();
server.close();
console.log(fallos.length ? `\n${fallos.length} comprobaciones fallan` : "\najustes OK");
process.exit(fallos.length ? 1 : 0);
