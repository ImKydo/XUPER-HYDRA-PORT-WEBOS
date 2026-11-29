#!/usr/bin/env node
// tests/e2e/img-proxy.mjs — la ruta /img del servicio sirve la portada por el
// proxy y la segunda visita sale de la caché en memoria.
// Uso: node tests/e2e/img-proxy.mjs
import { createRequire } from "node:module";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const proxy = require(path.join(ROOT, "webos/services/com.webosflux.xuptertv.fidelity.service/proxy.js"));

const fallos = [];
const check = (n, ok, det) => {
  console.log(`${ok ? "OK  " : "FALLA"} ${n}${det ? "  " + det : ""}`);
  if (!ok) fallos.push(n);
};

const FOTO = Buffer.alloc(120 * 1024, 7);
const origen = http.createServer((req, res) => {
  setTimeout(() => {
    res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": FOTO.length });
    res.end(FOTO);
  }, 250);
});
await new Promise((r) => origen.listen(0, "127.0.0.1", r));
const puertoOrigen = origen.address().port;

await new Promise((r) => proxy.start(r));
const base = proxy.baseUrl();
const destino = `http://127.0.0.1:${puertoOrigen}/foto.jpg`;
const url = `${base}/img?u=${encodeURIComponent(destino)}`;

const pedir = async () => {
  const t0 = Date.now();
  const r = await fetch(url);
  const buf = Buffer.from(await r.arrayBuffer());
  return { ms: Date.now() - t0, status: r.status, tipo: r.headers.get("content-type"), bytes: buf.length };
};

const primera = await pedir();
const segunda = await pedir();

check("la primera portada llega por el proxy", primera.status === 200 && primera.bytes === FOTO.length, JSON.stringify(primera));
check("el tipo se conserva", primera.tipo === "image/jpeg", String(primera.tipo));
check("la segunda visita sale de la caché", segunda.ms < primera.ms / 2 && segunda.ms < 120, `primera ${primera.ms} ms, segunda ${segunda.ms} ms`);

const mala = await fetch(`${base}/img?u=ftp://x/y`);
check("una URL inválida se rechaza", mala.status === 400, String(mala.status));

origen.close();
console.log(fallos.length ? `\n${fallos.length} comprobaciones fallan` : "\nproxy de portadas OK");
process.exit(fallos.length ? 1 : 0);
