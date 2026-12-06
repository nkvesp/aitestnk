// Згенеровано scripts/build.mjs — не редагуйте вручну.
const CACHE = "itest-33c0d489ad";
const ASSETS = [
  "./daily.html",
  "./index.html",
  "./leaderboard.html",
  "./login.html",
  "./multiplayer.html",
  "./profile.html",
  "./quiz_page.html",
  "./random.html",
  "./result.html",
  "./study.html",
  "./tasks.html",
  "./teacher.html",
  "./manifest.json",
  "./css/fonts.css",
  "./css/print.css",
  "./css/reset.css",
  "./css/style.css",
  "./dist/dailyPage.js",
  "./dist/leaderboardPage.js",
  "./dist/loginPage.js",
  "./dist/main.js",
  "./dist/multiplayerPage.js",
  "./dist/profilePage.js",
  "./dist/quizPage.js",
  "./dist/randomPage.js",
  "./dist/resultPage.js",
  "./dist/studyPage.js",
  "./dist/tasksPage.js",
  "./dist/teacherPage.js",
  "./assets/images/favicon.svg",
  "./assets/images/icon-algorithms.svg",
  "./assets/images/icon-cards.svg",
  "./assets/images/icon-css.svg",
  "./assets/images/icon-daily.svg",
  "./assets/images/icon-git.svg",
  "./assets/images/icon-html.svg",
  "./assets/images/icon-js.svg",
  "./assets/images/icon-mistakes.svg",
  "./assets/images/icon-python.svg",
  "./assets/images/icon-sql.svg",
  "./assets/images/icon-typescript.svg",
  "./assets/images/pattern-background-desktop-dark.svg",
  "./assets/images/pattern-background-desktop-light.svg",
  "./assets/images/pattern-background-mobile-dark.svg",
  "./assets/images/pattern-background-mobile-light.svg",
  "./assets/images/pattern-background-tablet-dark.svg",
  "./assets/images/pattern-background-tablet-light.svg",
  "./js/theme-init.js",
  "./js/questions-data.js"
];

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
