// Збірка: ES-модулі → класичні скрипти (dist/*.js, працюють і через file://) + генерація sw.js.
import { build } from "esbuild";
import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const entries = ["main", "quizPage", "resultPage", "dailyPage", "studyPage", "multiplayerPage", "leaderboardPage", "loginPage", "profilePage", "randomPage", "tasksPage", "teacherPage"];
await build({
  entryPoints: entries.map((e) => `js/${e}.js`), bundle: true, format: "iife", target: "es2020",
  outdir: "dist", minify: true, external: ["https://*"], logLevel: "info",
});

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = [
  ...readdirSync(".").filter((f) => f.endsWith(".html")), "manifest.json",
  ...["css", "dist", "assets/images"].flatMap(walk), "js/theme-init.js", "js/questions-data.js",
].filter((f) => !/\.(png|webp)$/.test(f) || f.includes("favicon")).map((f) => "./" + f.replace(/\\/g, "/"));
const version = createHash("sha1").update(files.map((f) => readFileSync(f)).join("")).digest("hex").slice(0, 10);

writeFileSync("sw.js", `// Згенеровано scripts/build.mjs — не редагуйте вручну.
const CACHE = "itest-${version}";
const ASSETS = ${JSON.stringify(files, null, 2)};

self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  // HTML — спочатку мережа (завжди свіжа сторінка), офлайн — з кешу. Решта — кеш, оновлення у фоні.
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return r; }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match("./index.html"))));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
`);
console.log(`sw.js: ${files.length} файлів, версія ${version}`);
