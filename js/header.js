// Спільна шапка: перемикач теми, чип користувача, реєстрація service worker.
import { h, icon } from "./dom.js";
import { getProfile, calculateLevel } from "./user.js";
import { getTheme, setTheme, applyAccent, getAccent } from "./settings.js";

export function initHeader() {
  applyAccent(getAccent(), false);
  const btn = document.getElementById("themeToggle");
  if (btn) {
    const sync = () => {
      const dark = getTheme() === "dark";
      btn.setAttribute("aria-checked", String(dark));
      btn.setAttribute("aria-label", dark ? "Увімкнути світлу тему" : "Увімкнути темну тему");
    };
    sync();
    btn.addEventListener("click", () => { setTheme(getTheme() === "dark" ? "light" : "dark"); sync(); });
  }
  const slot = document.getElementById("headerSlot");
  if (slot && !slot.dataset.custom) {
    const { user, guest } = getProfile();
    slot.replaceChildren(guest
      ? h("a", { class: "user-chip", href: "./login.html" }, icon("user", 18), h("span", {}, "Увійти"))
      : h("a", { class: "user-chip", href: "./profile.html", "aria-label": `Профіль: ${user.name}, рівень ${calculateLevel(user.xp).level}` },
          h("span", { class: "user-chip__avatar", "aria-hidden": "true" }, user.avatar),
          h("span", { class: "user-chip__name" }, user.name),
          h("span", { class: "user-chip__lvl" }, `Рів. ${calculateLevel(user.xp).level}`)));
  }
  if (getProfile().user.role === "teacher") {
    const ul = document.querySelector(".main-nav ul");
    if (ul) { const li = document.createElement("li"), a = document.createElement("a"); a.href = "./teacher.html"; a.dataset.page = "teacher"; a.textContent = "Кабінет викладача"; li.append(a); ul.append(li); }
  }
  const page = document.body.dataset.nav;
  document.querySelectorAll(".main-nav a").forEach((a) => { if (a.dataset.page === page) a.setAttribute("aria-current", "page"); });
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("./sw.js").catch(() => {});
}
