import { h, icon } from "./dom.js";
import { initHeader } from "./header.js";
import { getLeaderboard, getCurrentUser } from "./user.js";
import { isCloudEnabled, fetchGlobalLeaderboard } from "./cloud.js";

initHeader();
const app = document.getElementById("app");
const me = getCurrentUser();
let tab = "local";
const medals = ["🥇", "🥈", "🥉"];

function board(rows) {
  if (!rows.length) return h("div", { class: "state" }, h("p", { class: "state__title" }, "Поки порожньо"), h("p", {}, "Створи профіль і пройди тест — ти потрапиш у рейтинг."), h("a", { class: "btn btn--primary", href: "./login.html" }, "Створити профіль"));
  return h("ol", { class: "board" }, rows.map((r, i) => h("li", { class: `board__row${me && r.name.toLowerCase() === me.name.toLowerCase() ? " is-me" : ""}` },
    h("span", { class: "board__rank" }, medals[i] ? h("span", { "aria-hidden": "true" }, medals[i]) : String(i + 1), medals[i] ? h("span", { class: "sr-only" }, `${i + 1} місце`) : null),
    h("span", { class: "board__avatar", "aria-hidden": "true" }, r.avatar),
    h("span", { class: "board__who" }, h("strong", {}, r.name), h("span", { class: "muted" }, `Рівень ${r.level} · тестів ${r.testsPlayed} · найкращий ${r.bestScore}%${r.streak ? ` · серія ${r.streak}` : ""}`)),
    h("span", { class: "board__xp" }, `${r.xp} XP`))));
}

async function draw() {
  const cloud = isCloudEnabled();
  const tabs = cloud ? h("div", { class: "tabs", role: "tablist", "aria-label": "Тип рейтингу" }, [["local", "На цьому пристрої"], ["global", "Глобальний"]].map(([k, t]) =>
    h("button", { class: "tab", role: "tab", type: "button", "aria-selected": String(tab === k), onclick: () => { tab = k; draw(); } }, t))) : null;
  const body = h("div", { "aria-live": "polite" });
  app.replaceChildren(h("div", { class: "page-narrow" }, h("h1", { class: "page-title" }, "Рейтинг"),
    cloud ? null : h("p", { class: "muted" }, "Показано гравців цього браузера. Щоб бачити всіх, підключи хмару (див. README)."), tabs, body));
  if (tab === "local" || !cloud) body.replaceChildren(board(getLeaderboard()));
  else {
    body.replaceChildren(h("p", { class: "muted" }, "Завантажуємо…"));
    try { body.replaceChildren(board(await fetchGlobalLeaderboard(20))); }
    catch (e) { console.error(e); body.replaceChildren(h("div", { class: "state", role: "alert" }, icon("alert", 28), h("p", {}, "Не вдалося завантажити глобальний рейтинг. Перевір з'єднання."))); }
  }
}
draw();
