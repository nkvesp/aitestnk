/* Синхронний скрипт у <head>: тема й акцент ДО першого малювання (без «спалаху»). */
(function () {
  function read(k, legacy) {
    try { var v = localStorage.getItem("itest:" + k); if (v !== null) return JSON.parse(v); } catch (e) {}
    try { return localStorage.getItem(legacy); } catch (e) { return null; }
  }
  var t = read("theme", "theme");
  if (t !== "dark" && t !== "light") t = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  var a = read("accent", "accent");
  if (!/^(violet|blue|green|pink|orange|cyan|red|gold)$/.test(a)) a = "violet";
  document.documentElement.dataset.theme = t;
  document.documentElement.dataset.accent = a;
})();
